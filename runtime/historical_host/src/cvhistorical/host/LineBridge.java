package cvhistorical.host;

import java.io.*;
import java.nio.ByteBuffer;
import java.nio.CharBuffer;
import java.nio.charset.*;
import java.util.*;

/**
 * Bounded, single-request-in-flight JSON-lines transport. No PZ dependency.
 * Starts only from a non-frame initialization path. The caller owns wire
 * encoding, response correlation/validation, durable input intents and
 * all native effects. Queue acceptance is NOT an HE acknowledgment.
 */
public final class LineBridge implements AutoCloseable {
    public enum State { RUNNING, CLOSING, CLOSED, FAILED }
    public enum Disposition { RESPONSE, UNCERTAIN, NOT_SENT }
    public record Completion(String id, Disposition disposition, String line, String error) {}
    public record Status(State state, int outstanding, int queued, String inFlight, String error) {}
    private record Request(String id, byte[] bytes) {}
    private final Process process;
    private final int capacity, maxRequestBytes, maxResponseBytes;
    private final ArrayDeque<Request> queued = new ArrayDeque<>();
    private final ArrayDeque<Completion> completed = new ArrayDeque<>();
    private final HashSet<String> outstanding = new HashSet<>();
    private final Thread worker;
    private State state = State.RUNNING;
    private Request inFlight;
    private String error;

    private LineBridge(Process p, int capacity, int maxRequestBytes, int maxResponseBytes) {
        this.process = p;
        this.capacity = capacity;
        this.maxRequestBytes = maxRequestBytes;
        this.maxResponseBytes = maxResponseBytes;
        worker = new Thread(this::run, "cvhistorical-line-bridge");
        worker.setDaemon(true);
        worker.start();
    }

    public static LineBridge start(List<String> command, int capacity, int maxRequestBytes, int maxResponseBytes) throws IOException {
        if (command == null || command.isEmpty() || capacity < 1 || capacity > 1024 ||
                maxRequestBytes < 1 || maxRequestBytes > 8 * 1024 * 1024 ||
                maxResponseBytes < 1 || maxResponseBytes > 8 * 1024 * 1024 ||
                (long) capacity * (maxRequestBytes + maxResponseBytes) > 128L * 1024 * 1024)
            throw new IllegalArgumentException("Invalid bridge configuration");
        // stderr is not part of the protocol. Discard it in this reference
        // transport; production diagnostics require a separate bounded sink.
        Process p = new ProcessBuilder(List.copyOf(command))
                .redirectError(ProcessBuilder.Redirect.DISCARD).start();
        return new LineBridge(p, capacity, maxRequestBytes, maxResponseBytes);
    }

    private static byte[] encode(String line, int limit) {
        if (line == null || line.isEmpty() || line.length() > limit ||
                line.indexOf('\n') >= 0 || line.indexOf('\r') >= 0)
            throw new IllegalArgumentException("Invalid request line");
        try {
            ByteBuffer b = StandardCharsets.UTF_8.newEncoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .encode(CharBuffer.wrap(line));
            if (b.remaining() > limit) throw new IllegalArgumentException("Request exceeds byte limit");
            byte[] bytes = new byte[b.remaining()];
            b.get(bytes);
            return bytes;
        } catch (CharacterCodingException e) {
            throw new IllegalArgumentException("Malformed UTF-8 request", e);
        }
    }

    /** Never performs process I/O. False means not admitted, not lost. */
    public boolean trySubmit(String id, String line) {
        if (id == null || id.isBlank() || id.length() > 256) throw new IllegalArgumentException("Invalid request id");
        synchronized (this) {
            if (state != State.RUNNING || outstanding.size() >= capacity) return false;
            if (outstanding.contains(id)) throw new IllegalArgumentException("Duplicate outstanding id");
        }
        byte[] bytes = encode(line, maxRequestBytes);
        synchronized (this) {
            if (state != State.RUNNING || outstanding.size() >= capacity) return false;
            if (!outstanding.add(id)) throw new IllegalArgumentException("Duplicate outstanding id");
            queued.addLast(new Request(id, bytes));
            notifyAll();
            return true;
        }
    }

    /** Nonblocking in the I/O sense; only short in-memory monitor sections. */
    public synchronized Completion poll() {
        Completion result = completed.pollFirst();
        if (result != null) outstanding.remove(result.id());
        return result;
    }

    public synchronized Status status() {
        return new Status(state, outstanding.size(), queued.size(), inFlight == null ? null : inFlight.id(), error);
    }

    private static String readLine(InputStream in, int limit) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream(Math.min(limit, 4096));
        for (;;) {
            int b = in.read();
            if (b == -1) throw new EOFException("Engine response ended before newline");
            if (b == '\n') break;
            if (buffer.size() >= limit) throw new IOException("Engine response exceeds byte limit");
            buffer.write(b);
        }
        byte[] bytes = buffer.toByteArray();
        int n = bytes.length;
        if (n > 0 && bytes[n - 1] == '\r') n--;
        if (n == 0) throw new IOException("Empty engine response");
        try {
            return StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes, 0, n)).toString();
        } catch (CharacterCodingException e) {
            throw new IOException("Malformed engine response", e);
        }
    }

    private void run() {
        String failure = null;
        try (OutputStream out = new BufferedOutputStream(process.getOutputStream());
             InputStream in = new BufferedInputStream(process.getInputStream())) {
            for (;;) {
                Request request;
                synchronized (this) {
                    while (state == State.RUNNING && queued.isEmpty()) {
                        // Idle child exit detection without touching game thread.
                        if (!process.isAlive()) throw new EOFException("Engine process exited");
                        wait(100);
                    }
                    if (state != State.RUNNING) break;
                    request = queued.removeFirst();
                    inFlight = request;
                }
                out.write(request.bytes());
                out.write('\n');
                out.flush();
                String response = readLine(in, maxResponseBytes);
                synchronized (this) {
                    completed.addLast(new Completion(request.id(), Disposition.RESPONSE, response, null));
                    inFlight = null;
                }
            }
        } catch (IOException | InterruptedException | RuntimeException ex) {
            failure = ex.toString();
        } finally {
            synchronized (this) {
                error = failure;
                if (inFlight != null) {
                    completed.addLast(new Completion(inFlight.id(), Disposition.UNCERTAIN, null,
                            failure == null ? "Bridge closed" : failure));
                    inFlight = null;
                }
                while (!queued.isEmpty()) {
                    Request r = queued.removeFirst();
                    completed.addLast(new Completion(r.id(), Disposition.NOT_SENT, null, "Bridge stopped"));
                }
                state = failure == null || state == State.CLOSING ? State.CLOSED : State.FAILED;
                notifyAll();
            }
            if (process.isAlive()) process.destroyForcibly();
        }
    }

    /** Abort outstanding I/O; no automatic resend. Do not call every frame. */
    @Override public void close() {
        synchronized (this) {
            if (state != State.RUNNING) return;
            state = State.CLOSING;
            notifyAll();
        }
        // Deliberately outside the queue lock. Only explicit shutdown path.
        process.destroyForcibly();
        worker.interrupt();
    }
}
