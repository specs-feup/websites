package web;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.stream.Stream;

/**
 * Starts the weaver's dumper, the only program there is in the browser: sends it the source and the headers it can reach.
 * A tool that has one gives this to SpecsSystem.setProcessStarter, in its web.Tool.
 */
public record Dumper(String program) {
    private static final Set<String> CODE = Set.of("", "h", "hh", "hpp", "hxx", "inc", "def", "tcc", "c", "cc", "cpp", "cxx", "cl", "cu", "f90", "f", "for", "mod");

    /** Takes the place of ProcessBuilder.start. The process it returns has already finished. */
    public Process start(ProcessBuilder builder) throws IOException {
        List<String> command = builder.command();
        if (!command.get(0).equals(program)) throw new IOException("Programs cannot be started in the browser");
        var files = new TreeSet<Path>();
        var dirs = new LinkedHashSet<Path>();
        for (int i = 1; i < command.size(); i++) {
            String arg = command.get(i);
            String path = arg.startsWith("-I") ? arg.substring(2) : arg;
            if (!path.startsWith("/files/")) continue;
            Path p = Path.of(path);
            if (Files.isRegularFile(p)) { files.add(p); dirs.add(p.getParent()); }
            else if (Files.isDirectory(p)) dirs.add(p);
        }
        for (Path dir : dirs) collect(dir, files, 0);
        var data = new StringBuilder();
        for (Path file : files) {
            String text;
            try { text = new String(Files.readAllBytes(file), StandardCharsets.UTF_8); } catch (IOException e) { continue; }
            data.append(file).append('\n').append(text.length()).append('\n').append(text);
        }
        String result = Host.dump(String.join("\n", command), data.toString());
        // Exit code, length of the standard output, then both outputs
        String[] reply = result.split("\n", 3);
        int exitCode = Integer.parseInt(reply[0]), length = Integer.parseInt(reply[1]);
        var stdout = new ByteArrayInputStream(reply[2].substring(0, length).getBytes(StandardCharsets.UTF_8));
        var stderr = new ByteArrayInputStream(reply[2].substring(length).getBytes(StandardCharsets.UTF_8));
        return new Process() {
            @Override public OutputStream getOutputStream() { return OutputStream.nullOutputStream(); }
            @Override public InputStream getInputStream() { return stdout; }
            @Override public InputStream getErrorStream() { return stderr; }
            @Override public int waitFor() { return exitCode; }
            @Override public int exitValue() { return exitCode; }
            @Override public void destroy() { }
            @Override public Stream<ProcessHandle> descendants() { return Stream.empty(); }
        };
    }

    private static void collect(Path dir, Set<Path> files, int depth) {
        File[] children = dir.toFile().listFiles();
        if (children == null) return;
        for (File f : children) {
            String name = f.getName();
            String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase() : "";
            if (f.isDirectory()) { if (depth < 4) collect(f.toPath(), files, depth + 1); }
            else if (CODE.contains(ext)) files.add(f.toPath());
        }
    }
}
