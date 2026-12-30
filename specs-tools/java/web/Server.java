package web;

import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.logging.*;

/**
 * Serves the script worker's Java calls, one at a time, on a single thread.
 *
 * Values are encoded as: n null, u void, b0/b1, i&lt;int>; d&lt;double>; s&lt;length>:&lt;text>, a&lt;count>;&lt;items>,
 * o&lt;handle>,&lt;class id>; and, the first time a class is seen, c&lt;id>,&lt;name>,&lt;methods>,&lt;fields>; before it.
 */
public class Server {
    private static final List<Object> handles = new ArrayList<>();
    private static final Map<Class<?>, Integer> classIds = new HashMap<>();
    private static final Set<Integer> sentClasses = new HashSet<>();
    private static final Map<Class<?>, Map<String, Method[]>> methods = new HashMap<>();

    private static final Set<String> keep = new HashSet<>(Set.of("work")); // in /files

    private static String in;
    private static int pos;
    private static StringBuilder out;

    public static void main(String[] args) throws Exception {
        System.setOut(new PrintStream(new HostStream(), true, StandardCharsets.UTF_8));
        System.setErr(System.out);
        System.setProperty("java.io.tmpdir", "/files/tmp"); // the page's setting for it does not work
        Files.createDirectories(Path.of("/files/tmp"));
        try { Class.forName("web.Tool").getMethod("setup").invoke(null); } catch (ClassNotFoundException e) { /* only some tools need one */ }
        keep.addAll(List.of(new File("/files").list()));
        for (String request = Host.exchange(""); !request.isEmpty();) request = Host.exchange(handle(request));
    }

    /**
     * Sends the weaver's warnings and Java's own prints to the page. Its logger writes to the process output, which a
     * page does not have. Its information lines are left out. Call it after the weaver sets up its logger.
     */
    public static void logToPage() {
        pt.up.fe.specs.util.SpecsLogs.setRootHandlers(new Handler[] { new Handler() {
            @Override public void publish(LogRecord r) {
                boolean printed = r.getLoggerName() != null && r.getLoggerName().startsWith("System.");
                if (printed || r.getLevel().intValue() > Level.INFO.intValue()) Host.print(r.getMessage());
            }
            @Override public void flush() { }
            @Override public void close() { }
        } });
    }

    static String handle(String request) {
        in = request; pos = 1; out = new StringBuilder();
        try {
            switch (request.charAt(0)) {
                case 'I' -> { // import class
                    Class<?> c = Class.forName(string());
                    describe(c, true); out.append('o').append(add(c)).append(',').append(classIds.get(c)).append(';');
                }
                case 'M' -> { // instance call
                    Object target = handles.get(integer()); String name = string(); Object[] a = arguments();
                    invoke(target.getClass(), target, name, a);
                }
                case 'S' -> { Class<?> c = (Class<?>) handles.get(integer()); String name = string(); invoke(c, null, name, arguments()); }
                case 'N' -> { // constructor
                    Class<?> c = (Class<?>) handles.get(integer()); Object[] a = arguments();
                    Executable k = select(c.getConstructors(), a);
                    if (k == null) throw new NoSuchMethodException("No constructor of " + c.getName() + " for " + types(a));
                    encode(((Constructor<?>) k).newInstance(convert(k, a)));
                }
                case 'G' -> { Object t = handles.get(integer()); boolean s = integer() == 1; encode((s ? (Class<?>) t : t.getClass()).getField(string()).get(s ? null : t)); }
                case 'P' -> { Object t = handles.get(integer()); boolean s = integer() == 1; Field f = (s ? (Class<?>) t : t.getClass()).getField(string()); f.set(s ? null : t, adapt(value(), f.getType())); out.append('n'); }
                case 'C' -> encode(handles.get(integer())); // the java.lang.Class object itself
                case 'T' -> { String name = string(); encode(Class.forName(name).isInstance(value())); }
                case 'F' -> files(string());
                case 'R' -> { // new script worker
                    handles.clear(); sentClasses.clear(); removeWeaver();
                    clean();
                    out.append('n');
                }
                case 'X' -> { int n = integer(); for (int i = 0; i < n; i++) handles.set(integer(), null); out.append('n'); }
                default -> throw new IllegalArgumentException("Bad request");
            }
            return out.toString();
        } catch (Throwable t) {
            Throwable cause = t instanceof InvocationTargetException && t.getCause() != null ? t.getCause() : t;
            String text;
            // The error's own code can fail too: CheerpJ 5.1 has no messages for null pointer errors
            try { var trace = new StringWriter(); cause.printStackTrace(new PrintWriter(trace)); text = trace.toString(); } catch (Throwable e) { text = cause.getClass().getName(); }
            out = new StringBuilder("e"); encode(text); encodeObject(cause);
            return out.toString();
        }
    }

    /** Lara 3 keeps the weaver of the previous run and refuses another one until it is removed. Lara 4 does not have this method. */
    private static void removeWeaver() throws ReflectiveOperationException {
        Class<?> engine = Class.forName("org.lara.interpreter.weaver.interf.WeaverEngine");
        try {
            var remove = engine.getMethod("removeWeaver");
            if ((boolean) engine.getMethod("isWeaverSet").invoke(null)) remove.invoke(null);
        } catch (NoSuchMethodException e) { }
    }

    /** Deletes what the previous run wrote. Relative paths end up in /files, whatever user.dir says. Hidden folders are caches. */
    private static void clean() {
        for (File f : new File("/files").listFiles()) if (!keep.contains(f.getName()) && !f.isHidden()) delete(f);
        File[] runs = new File("/files/work").listFiles(); if (runs != null) for (File f : runs) delete(f);
    }

    // ---- file system for the fs module ----
    private static void files(String op) throws IOException {
        Path p = Path.of(string());
        switch (op) {
            case "exists" -> encode(Files.exists(p));
            case "read" -> encode(new String(Files.readAllBytes(p), StandardCharsets.UTF_8));
            case "write" -> { String text = string(); Files.write(p, text.getBytes(StandardCharsets.UTF_8)); out.append('n'); }
            case "mkdir" -> { Files.createDirectories(p); out.append('n'); }
            case "delete" -> { delete(p.toFile()); out.append('n'); }
            case "stat" -> encode(Files.isDirectory(p) ? "d" : Files.isRegularFile(p) ? "f" + Files.size(p) : "");
            case "list" -> { String[] names = p.toFile().list(); if (names == null) throw new NoSuchFileException(p.toString()); Arrays.sort(names); encode(names); }
            case "unzip" -> { // zip served by the site, extracted into p
                try (var zip = new java.util.zip.ZipInputStream(new ByteArrayInputStream(Files.readAllBytes(Path.of(string()))))) {
                    int n = 0;
                    for (var e = zip.getNextEntry(); e != null; e = zip.getNextEntry()) {
                        Path t = p.resolve(e.getName());
                        if (e.isDirectory()) Files.createDirectories(t); else { Files.createDirectories(t.getParent()); Files.write(t, zip.readAllBytes()); n++; }
                    }
                    encode(n);
                }
            }
            default -> throw new IllegalArgumentException(op);
        }
    }
    private static void delete(File f) { File[] c = f.listFiles(); if (c != null) for (File x : c) delete(x); f.delete(); }

    // ---- calls ----
    private static void invoke(Class<?> c, Object target, String name, Object[] a) throws Exception {
        Executable m = select(methodsOf(c).getOrDefault(name, new Method[0]), a);
        if (m == null) throw new NoSuchMethodException("No method " + name + " in " + c.getName() + " for " + types(a));
        Object result = ((Method) m).invoke(target, convert(m, a));
        if (((Method) m).getReturnType() == void.class) out.append('u'); else encode(result);
    }

    private static Map<String, Method[]> methodsOf(Class<?> c) {
        return methods.computeIfAbsent(c, k -> {
            var byName = new HashMap<String, List<Method>>();
            for (Method m : k.getMethods()) {
                if (m.isBridge()) continue;
                Method usable = accessible(m, k);
                if (usable != null) byName.computeIfAbsent(m.getName(), n -> new ArrayList<>()).add(usable);
            }
            var result = new HashMap<String, Method[]>();
            byName.forEach((n, l) -> result.put(n, l.toArray(new Method[0])));
            return result;
        });
    }

    /** Methods of non-public classes must be called through a public class or interface that declares them. */
    private static Method accessible(Method m, Class<?> c) {
        if (Modifier.isPublic(m.getDeclaringClass().getModifiers()) && exported(m.getDeclaringClass())) return m;
        for (Class<?> k = c; k != null; k = k.getSuperclass()) {
            var candidates = new ArrayDeque<Class<?>>(List.of(k.getInterfaces())); candidates.addFirst(k);
            while (!candidates.isEmpty()) {
                Class<?> x = candidates.poll(); candidates.addAll(List.of(x.getInterfaces()));
                if (!Modifier.isPublic(x.getModifiers()) || !exported(x)) continue;
                try { return x.getMethod(m.getName(), m.getParameterTypes()); } catch (NoSuchMethodException e) { /* keep looking */ }
            }
        }
        try { m.setAccessible(true); return m; } catch (RuntimeException e) { return null; }
    }
    private static boolean exported(Class<?> c) { return c.getModule().isExported(c.getPackageName()); }

    private static Executable select(Executable[] options, Object[] a) {
        Executable best = null; int bestCost = Integer.MAX_VALUE;
        for (Executable e : options) {
            int cost = cost(e, a);
            if (cost < bestCost) { best = e; bestCost = cost; }
        }
        return best;
    }

    private static int cost(Executable e, Object[] a) {
        Class<?>[] p = e.getParameterTypes();
        if (p.length == a.length) {
            int total = 0;
            for (int i = 0; i < a.length && total >= 0; i++) { int c = cost(a[i], p[i]); total = c < 0 ? -1 : total + c; }
            if (total >= 0) return total;
        }
        if (!e.isVarArgs() || a.length < p.length - 1) return Integer.MAX_VALUE;
        int total = 1000;
        for (int i = 0; i < a.length; i++) {
            int c = cost(a[i], i < p.length - 1 ? p[i] : p[p.length - 1].getComponentType());
            if (c < 0) return Integer.MAX_VALUE;
            total += c;
        }
        return total;
    }

    /** Cost of passing a value to a parameter type, or -1 if impossible. */
    private static int cost(Object v, Class<?> t) {
        if (v == null) return t.isPrimitive() ? -1 : 1;
        if (v instanceof Number n && !(t.isInstance(v) && t != Object.class && t != Number.class)) {
            if (t == Object.class) return 30;
            if (t == Number.class || t == Comparable.class) return 20;
            boolean whole = !(v instanceof Double);
            if (t == int.class || t == Integer.class) return v instanceof Integer ? 0 : -1;
            if (t == long.class || t == Long.class) return whole ? 2 : -1;
            if (t == double.class || t == Double.class) return whole ? 4 : 0;
            if (t == float.class || t == Float.class) return 5;
            if (t == short.class || t == Short.class || t == byte.class || t == Byte.class) return whole ? 6 : -1;
            return -1;
        }
        if (v instanceof Boolean) return t == boolean.class || t == Boolean.class ? 0 : t == Object.class ? 30 : -1;
        if (v instanceof Object[] items && v.getClass() == Object[].class) { // JavaScript array
            if (t == Object.class) return 30;
            if (!t.isArray()) return -1;
            int total = t.getComponentType() == Object.class ? 5 : 0;
            for (Object x : items) if (cost(x, t.getComponentType()) < 0) return -1;
            return total;
        }
        if (v instanceof String s && (t == char.class || t == Character.class)) return s.length() == 1 ? 8 : -1;
        if (!t.isInstance(v)) return -1;
        if (t == Object.class) return 30;
        int distance = 0;
        for (Class<?> c = v.getClass(); c != null && c != t && t.isAssignableFrom(c); c = c.getSuperclass()) distance++;
        return distance;
    }

    private static Object[] convert(Executable e, Object[] a) {
        Class<?>[] p = e.getParameterTypes();
        boolean direct = p.length == a.length;
        for (int i = 0; direct && i < a.length; i++) direct = cost(a[i], p[i]) >= 0;
        var r = new Object[p.length];
        int fixed = direct ? p.length : p.length - 1;
        for (int i = 0; i < fixed; i++) r[i] = adapt(a[i], p[i]);
        if (!direct) r[fixed] = adapt(Arrays.copyOfRange(a, fixed, a.length, Object[].class), p[fixed]);
        return r;
    }

    private static Object adapt(Object v, Class<?> t) {
        if (v instanceof Number n && !t.isInstance(v)) {
            if (t == long.class || t == Long.class) return n.longValue();
            if (t == double.class || t == Double.class) return n.doubleValue();
            if (t == float.class || t == Float.class) return n.floatValue();
            if (t == short.class || t == Short.class) return n.shortValue();
            if (t == byte.class || t == Byte.class) return n.byteValue();
        }
        if (v instanceof String s && (t == char.class || t == Character.class)) return s.charAt(0);
        if (v instanceof Object[] items && v.getClass() == Object[].class && t != Object[].class) {
            Class<?> item = t.isArray() ? t.getComponentType() : common(items);
            Object array = Array.newInstance(item, items.length);
            for (int i = 0; i < items.length; i++) Array.set(array, i, adapt(items[i], item));
            return array;
        }
        return v;
    }
    /** Like node-java, an array of strings or numbers passed as Object keeps that element type. */
    private static Class<?> common(Object[] items) {
        Class<?> c = items.length == 0 || items[0] == null ? Object.class : items[0].getClass();
        if (c != String.class && c != Integer.class && c != Double.class && c != Boolean.class) return Object.class;
        for (Object x : items) if (x == null || x.getClass() != c) return Object.class;
        return c;
    }
    private static String types(Object[] a) {
        var s = new StringJoiner(", ", "(", ")");
        for (Object x : a) s.add(x == null ? "null" : x.getClass().getName());
        return s.toString();
    }

    // ---- decoding ----
    private static int integer() { int end = in.indexOf(';', pos); int v = Integer.parseInt(in.substring(pos, end)); pos = end + 1; return v; }
    private static String string() { int end = in.indexOf(':', pos); int n = Integer.parseInt(in.substring(pos, end)); pos = end + 1 + n; return in.substring(end + 1, pos); }
    private static Object[] arguments() { var a = new Object[integer()]; for (int i = 0; i < a.length; i++) a[i] = value(); return a; }
    private static Object value() {
        switch (in.charAt(pos++)) {
            case 'n': return null;
            case 'b': return in.charAt(pos++) == '1';
            case 'i': return integer();
            case 'l': { int end = in.indexOf(';', pos); var v = Long.valueOf(in.substring(pos, end)); pos = end + 1; return v; }
            case 'd': { int end = in.indexOf(';', pos); var v = Double.valueOf(in.substring(pos, end)); pos = end + 1; return v; }
            case 's': return string();
            case 'a': return arguments();
            case 'o': return handles.get(integer());
            default: throw new IllegalArgumentException("Bad value at " + pos);
        }
    }

    // ---- encoding ----
    private static int add(Object o) { handles.add(o); return handles.size() - 1; }
    private static void encode(Object v) {
        if (v == null) out.append('n');
        else if (v instanceof Boolean b) out.append(b ? "b1" : "b0");
        else if (v instanceof Integer || v instanceof Short || v instanceof Byte) out.append('i').append(v).append(';');
        else if (v instanceof Double || v instanceof Float || v instanceof Long) out.append('d').append(v).append(';');
        else if (v instanceof String || v instanceof Character) { String s = v.toString(); out.append('s').append(s.length()).append(':').append(s); }
        else if (v.getClass().isArray()) {
            int n = Array.getLength(v); out.append('a').append(n).append(';');
            for (int i = 0; i < n; i++) encode(Array.get(v, i));
        } else encodeObject(v);
    }
    private static void encodeObject(Object v) {
        Class<?> c = v.getClass(); describe(c, false);
        out.append('o').append(add(v)).append(',').append(classIds.get(c)).append(';');
    }
    /** Sends the members of a class once, so that the script side can build its prototype. */
    private static void describe(Class<?> c, boolean statics) {
        int id = classIds.computeIfAbsent(c, k -> classIds.size());
        if (!sentClasses.add(id)) return;
        var names = new StringJoiner(" "); methodsOf(c).keySet().forEach(names::add);
        var fields = new StringJoiner(" ");
        for (Field f : c.getFields()) fields.add((Modifier.isStatic(f.getModifiers()) ? Modifier.isFinal(f.getModifiers()) ? "!" : "+" : "-") + f.getName());
        out.append('c').append(id).append(',').append(c.getName()).append(',').append(names).append(',').append(fields).append(';');
    }

    private static class HostStream extends OutputStream {
        private final ByteArrayOutputStream pending = new ByteArrayOutputStream();
        @Override public void write(int b) { pending.write(b); }
        @Override public void write(byte[] b, int off, int len) { pending.write(b, off, len); }
        @Override public void flush() { if (pending.size() > 0) { Host.print(pending.toString(StandardCharsets.UTF_8)); pending.reset(); } }
    }
}
