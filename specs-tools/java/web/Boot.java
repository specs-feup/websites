package web;

import java.io.IOException;
import java.net.*;
import java.nio.file.*;
import java.util.*;

/** Starts the weaver from core.jar, fetching the rarely used libraries whole the first time one of their packages is needed. */
public class Boot extends URLClassLoader {
    static { registerAsParallelCapable(); }
    private final Map<String, Integer> packages = new HashMap<>(); // package -> number of the extra jar that has it
    private final Set<Integer> loaded = new HashSet<>();

    private Boot() throws IOException {
        super("weaver", new URL[] { Path.of("/str/core.jar").toUri().toURL() }, ClassLoader.getPlatformClassLoader());
        for (String line : Files.readAllLines(Path.of("/str/packages.txt"))) {
            int space = line.indexOf(' ');
            packages.put(line.substring(space + 1), Integer.parseInt(line.substring(0, space)));
        }
    }

    public static void main(String[] args) throws Exception {
        var loader = new Boot();
        Thread.currentThread().setContextClassLoader(loader);
        loader.loadClass("web.Server").getMethod("main", String[].class).invoke(null, (Object) args);
    }

    private synchronized boolean fetch(String pkg) {
        Integer jar = packages.get(pkg);
        if (jar == null || loaded.contains(jar) || !Libraries.fetch(jar)) return false;
        loaded.add(jar);
        try { addURL(Path.of("/str/extra" + jar + ".jar").toUri().toURL()); } catch (MalformedURLException e) { throw new IllegalStateException(e); }
        return true;
    }

    @Override protected Class<?> findClass(String name) throws ClassNotFoundException {
        try {
            return super.findClass(name);
        } catch (ClassNotFoundException e) {
            if (!fetch(name.substring(0, Math.max(0, name.lastIndexOf('.'))))) throw e;
            return super.findClass(name);
        }
    }

    @Override public URL findResource(String name) {
        URL found = super.findResource(name);
        return found == null && fetch(name.substring(0, Math.max(0, name.lastIndexOf('/'))).replace('/', '.')) ? super.findResource(name) : found;
    }
}
