package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.core.opengl.RenderThread",methodName="lockStepRenderStep",strictMatch=true)
public final class RenderStep {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.Return(readOnly=true) boolean ok){Trace.flag(t,Trace.RENDER_STEP,ok);}
}
