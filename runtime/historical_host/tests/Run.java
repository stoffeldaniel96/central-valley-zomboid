import cvhistorical.host.LineBridge;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

public final class Run {
    private static void check(boolean ok, String message) {
        if (!ok) throw new AssertionError(message);
    }
    private static List<String> child(String mode) {
        return List.of(System.getProperty("java.home") + java.io.File.separator + "bin" + java.io.File.separator + "java",
                "-cp", System.getProperty("java.class.path"), "Run", mode);
    }
    private static LineBridge.Completion take(LineBridge b) throws Exception {
        long end = System.nanoTime() + 5_000_000_000L;
        while (System.nanoTime() < end) {
            LineBridge.Completion c = b.poll();
            if (c != null) return c;
            Thread.sleep(2);
        }
        throw new AssertionError("Completion timeout: " + b.status());
    }
    private static void fixture(String mode) throws Exception {
        BufferedReader r = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
        BufferedWriter w = new BufferedWriter(new OutputStreamWriter(System.out, StandardCharsets.UTF_8));
        for (String line; (line = r.readLine()) != null;) {
            if (mode.equals("exit")) { Thread.sleep(200); return; }
            if (mode.equals("oversize")) { w.write("x".repeat(512)); w.newLine(); w.flush(); continue; }
            if (mode.equals("stall")) { Thread.sleep(60_000); continue; }
            w.write(line); w.newLine(); w.flush();
        }
    }
    public static void main(String[] args) throws Exception {
        if (args.length != 0) { fixture(args[0]); return; }
        try (LineBridge b = LineBridge.start(child("echo"), 2, 128, 128)) {
            String a = "{\"ordinal\":\"9007199254740993\",\"name\":\"é\"}";
            check(b.trySubmit("a", a), "first");
            check(b.trySubmit("b", "{}"), "second");
            check(!b.trySubmit("c", "{}"), "capacity covers unpolled responses");
            var one = take(b);
            check(one.id().equals("a") && one.disposition() == LineBridge.Disposition.RESPONSE && one.line().equals(a), "exact first response");
            check(b.trySubmit("c", "{}"), "capacity reclaimed");
            check(take(b).id().equals("b") && take(b).id().equals("c"), "FIFO responses");
            try { b.trySubmit("bad", "{}\n{}"); throw new AssertionError("newline accepted"); }
            catch (IllegalArgumentException expected) {}
        }
        try (LineBridge b = LineBridge.start(child("exit"), 2, 128, 128)) {
            check(b.trySubmit("a", "{}") && b.trySubmit("b", "{}"), "queued crash requests");
            var a = take(b); var c = take(b);
            check(a.id().equals("a") && a.disposition() == LineBridge.Disposition.UNCERTAIN, "in-flight ambiguity");
            check(c.id().equals("b") && c.disposition() == LineBridge.Disposition.NOT_SENT, "undispatched request");
            check(b.status().state() == LineBridge.State.FAILED && !b.trySubmit("c", "{}"), "fail closed");
        }
        try (LineBridge b = LineBridge.start(child("oversize"), 1, 128, 128)) {
            check(b.trySubmit("a", "{}"), "oversize request admitted");
            check(take(b).disposition() == LineBridge.Disposition.UNCERTAIN, "oversized response fail closed");
        }
        try (LineBridge b = LineBridge.start(child("stall"), 2, 128, 128)) {
            check(b.trySubmit("a", "{}"), "stall");
            long deadline = System.nanoTime() + 2_000_000_000L;
            while (b.status().inFlight() == null && System.nanoTime() < deadline) Thread.sleep(2);
            check(b.status().inFlight() != null, "in-flight");
            check(b.trySubmit("b", "{}"), "queued");
            b.close();
            check(take(b).disposition() == LineBridge.Disposition.UNCERTAIN, "abort in-flight");
            check(take(b).disposition() == LineBridge.Disposition.NOT_SENT, "abort queued");
        }
        System.out.println("Historical host line bridge PASS");
    }
}
