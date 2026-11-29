package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="updateChunkLevelLighting",strictMatch=true)
public final class LightingLevel {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.Argument(0) int p,@Patch.Argument(1) Object c,@Patch.Argument(2) int z,@Patch.Return(readOnly=true) boolean ok){Trace.chunk(t,Trace.LIGHT_LEVEL,c,z,p,ok?1:0);}
}
