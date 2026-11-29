import me.zed_0xff.zombie_buddy.PatchEngine;
public class Run {public static void main(String[] a)throws Exception {
 Class<?> l=Class.forName("me.zed_0xff.zombie_buddy.Loader");var f=l.getDeclaredField("g_instrumentation");f.setAccessible(true);f.set(null,FixtureAgent.inst);
 Class.forName("fixture.Moving",false,Run.class.getClassLoader());
 if(a.length>0) Class.forName("fixture.Target",false,Run.class.getClassLoader());
 PatchEngine.applyPatches("testpatch",Run.class.getClassLoader());
 PatchEngine.applyPatches("testpatch2",Run.class.getClassLoader());
 int x=new fixture.Target().value(),y=new fixture.Moving().move();System.out.println("RESULT "+x+" "+y);if(x!=2||y!=4)System.exit(1);
}}
