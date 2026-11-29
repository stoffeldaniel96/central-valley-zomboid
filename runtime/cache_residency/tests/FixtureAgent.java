import java.lang.instrument.Instrumentation;
public class FixtureAgent {public static Instrumentation inst; public static void premain(String s,Instrumentation i){inst=i;}}
