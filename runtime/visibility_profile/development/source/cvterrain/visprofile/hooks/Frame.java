package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="renderInternal",strictMatch=true)
public final class Frame {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();Trace.frameStart(t);}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t){Trace.span(t,Trace.FRAME);}
}
