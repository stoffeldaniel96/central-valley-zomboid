package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCutaways",methodName="squareChanged",strictMatch=true)
public final class CouldChange {
 @Patch.OnEnter public static void enter(@Patch.Argument(0) Object sq){Trace.could(sq);}
 
}
