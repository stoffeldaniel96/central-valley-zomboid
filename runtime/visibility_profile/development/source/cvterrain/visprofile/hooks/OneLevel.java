package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="renderOneLevel",strictMatch=true)
public final class OneLevel {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.Argument(3) int p,@Patch.Argument(0) Object c,@Patch.Argument(1) int z){Trace.chunk(t,Trace.ONE_LEVEL,c,z,p,0);}
}
