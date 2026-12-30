package web;

/** Implemented in JavaScript by the page. */
public class Host {
    /** Sends the reply to the previous request and waits for the next one. */
    public static native String exchange(String reply);
    public static native void print(String text);
    /** Runs the WebAssembly dumper. Arguments separated by newlines; see Dumper for the file format. */
    public static native String dump(String command, String files);
}
