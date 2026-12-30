package web;

import java.nio.file.*;
import pt.up.fe.specs.util.SpecsSystem;

/** Clava takes a dumper from the folder named in clang-dumper-release.tag, which resources/ points to /files/dumper. */
public class Tool {
    public static void setup() throws Exception {
        Files.createDirectories(Path.of("/files/dumper"));
        Files.writeString(Path.of("/files/dumper/tool"), "placeholder");
        SpecsSystem.setProcessStarter(new Dumper("/files/dumper/tool")::start);
    }
}
