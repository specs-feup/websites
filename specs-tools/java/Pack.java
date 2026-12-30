import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.function.Predicate;
import java.util.regex.Pattern;
import java.util.stream.*;
import java.util.zip.*;

/**
 * Packs a weaver's jars for the page. usage: java Pack.java &lt;output> &lt;page classes> &lt;jars> &lt;jars needed to start, or "">
 *
 * core.jar has the page's classes and the jars needed to start. The rest goes into extra&lt;n>.jar files, which the page
 * downloads when something asks for a package that packages.txt says they have. boot.jar is the only one on the class path.
 */
public class Pack {
    private static final int LIMIT = 20 << 20; // some hosts, such as Cloudflare, limit files to 25 MiB; packing again changes sizes a little
    private static final Pattern SKIP = Pattern.compile("(META-INF/versions/\\d+/)?module-info\\.class|META-INF/(MANIFEST\\.MF|.*\\.(SF|RSA|DSA)|maven/.*)|.*\\.(so|dll|dylib|jnilib)");

    public static void main(String[] args) throws IOException {
        Path out = Files.createDirectories(Path.of(args[0])), classes = Path.of(args[1]);
        List<Path> jars;
        try (var files = Files.walk(Path.of(args[2]))) { jars = files.filter(f -> f.toString().endsWith(".jar")).sorted().toList(); }
        Set<String> start = args[3].isEmpty() ? null : Set.of(args[3].split(" "));
        Predicate<Path> needed = jar -> start == null || start.contains(name(jar));
        if (start != null) for (String s : start) if (jars.stream().noneMatch(j -> name(j).equals(s))) System.out.println("  startJars names a jar this version does not have: " + s);

        write(out.resolve("core.jar"), classes, jars.stream().filter(needed).toList());
        try (var boot = new ZipOutputStream(Files.newOutputStream(out.resolve("boot.jar")))) {
            for (String c : List.of("web/Boot.class", "web/Libraries.class")) { boot.putNextEntry(new ZipEntry(c)); Files.copy(classes.resolve(c), boot); }
        }

        // Largest first, each into the first file with room for it
        var extras = new ArrayList<List<Path>>();
        for (Path jar : jars.stream().filter(needed.negate()).sorted(Comparator.comparing(Pack::size).reversed()).toList()) {
            var fits = extras.stream().filter(e -> size(jar) + e.stream().mapToLong(Pack::size).sum() < LIMIT).findFirst();
            fits.orElseGet(() -> { extras.add(new ArrayList<>()); return extras.getLast(); }).add(jar);
        }
        var packages = new StringBuilder();
        for (int n = 1; n <= extras.size(); n++) {
            Path file = out.resolve("extra" + n + ".jar"); write(file, null, extras.get(n - 1));
            for (String p : packages(file)) packages.append(n).append(' ').append(p).append('\n');
        }
        Files.writeString(out.resolve("packages.txt"), packages);
    }

    /** guava-33.4.0-jre.jar -> guava */
    private static String name(Path jar) { return jar.getFileName().toString().replaceFirst("(-\\d.*)?\\.jar$", ""); }

    private static long size(Path jar) {
        try (var zip = new ZipFile(jar.toFile())) { return zip.stream().filter(e -> !SKIP.matcher(e.getName()).matches()).mapToLong(ZipEntry::getCompressedSize).sum(); } catch (IOException e) { throw new UncheckedIOException(e); }
    }

    private static Collection<String> packages(Path jar) throws IOException {
        try (var zip = new ZipFile(jar.toFile())) {
            return zip.stream().map(ZipEntry::getName).filter(n -> n.contains("/") && !n.startsWith("META-INF")).map(n -> n.substring(0, n.lastIndexOf('/')).replace('/', '.')).collect(Collectors.toCollection(TreeSet::new));
        }
    }

    /** Merges the jars into one. The first copy of a file wins, except for service files, which are joined. */
    private static void write(Path file, Path classes, List<Path> jars) throws IOException {
        var seen = new HashSet<String>();
        var services = new TreeMap<String, StringBuilder>();
        try (var zip = new ZipOutputStream(Files.newOutputStream(file))) {
            zip.setLevel(9);
            add(zip, seen, "META-INF/MANIFEST.MF", "Manifest-Version: 1.0\nMulti-Release: true\n\n".getBytes()); // some libraries have classes per Java version
            if (classes != null) try (var files = Files.walk(classes)) {
                for (Path f : files.filter(Files::isRegularFile).sorted().toList()) add(zip, seen, classes.relativize(f).toString().replace('\\', '/'), Files.readAllBytes(f));
            }
            for (Path jar : jars) try (var in = new ZipFile(jar.toFile())) {
                for (var e : Collections.list(in.entries())) {
                    if (e.isDirectory() || SKIP.matcher(e.getName()).matches()) continue;
                    byte[] data = in.getInputStream(e).readAllBytes();
                    if (e.getName().startsWith("META-INF/services/")) services.computeIfAbsent(e.getName(), k -> new StringBuilder()).append(new String(data, StandardCharsets.UTF_8)).append('\n');
                    else add(zip, seen, e.getName(), data);
                }
            }
            for (var s : services.entrySet()) add(zip, seen, s.getKey(), s.getValue().toString().getBytes(StandardCharsets.UTF_8));
        }
        System.out.printf("  %s %.1f MiB, %d jars%n", file.getFileName(), Files.size(file) / 1048576.0, jars.size());
    }

    private static void add(ZipOutputStream zip, Set<String> seen, String name, byte[] data) throws IOException {
        if (!seen.add(name)) return;
        var entry = new ZipEntry(name); entry.setTime(0); // the same input gives the same file
        zip.putNextEntry(entry); zip.write(data);
    }
}
