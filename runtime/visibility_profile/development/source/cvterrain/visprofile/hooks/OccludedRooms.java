package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCutaways",methodName="checkOccludedRooms",strictMatch=true)
public final class OccludedRooms {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.Argument(0) int p,@Patch.Return(readOnly=true) boolean ok){Trace.player(t,Trace.OCCLUDED_ROOMS,p,ok?1:0);}
}
