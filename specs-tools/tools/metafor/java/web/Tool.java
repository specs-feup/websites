package web;

import java.nio.file.*;
import pt.up.fe.specs.util.*;

/** Metafor runs flang-22 with a plugin that it downloads, unless the file is already there. */
public class Tool {
    public static void setup() throws Exception {
        Files.writeString(SpecsIo.getTempFolder("metafor").toPath().resolve("DumpASTPlugin.so"), "placeholder");
        SpecsSystem.setProcessStarter(new Dumper("flang-22")::start);
    }
}
