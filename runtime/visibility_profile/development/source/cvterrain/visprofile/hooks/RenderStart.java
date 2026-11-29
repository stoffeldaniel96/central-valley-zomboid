package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunk",methodName="beginRenderThread",strictMatch=true)
public final class RenderStart {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.This Object self,@Patch.Argument(0) boolean clear){Trace.cache(t,Trace.RENDER_START,self,clear);}
}
