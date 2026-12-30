package web;

import java.net.URI;
import java.nio.file.*;

/**
 * Spoon's compiler reads the JDK's classes from java.home, but only if it has lib/jrt-fs.jar and release, which the
 * browser's Java does not. Java opens its own classes once, here, and uses those for any java.home after that.
 */
public class Tool {
    public static void setup() throws Exception {
        Files.exists(Path.of(URI.create("jrt:/java.base")));
        Files.createDirectories(Path.of("/files/jdk/lib"));
        Files.writeString(Path.of("/files/jdk/lib/jrt-fs.jar"), "placeholder");
        Files.writeString(Path.of("/files/jdk/release"), "JAVA_VERSION=" + System.getProperty("java.version"));
        System.setProperty("java.home", "/files/jdk");
    }
}
