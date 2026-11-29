package cvterrain.cachekeep.hooks;
import me.zed_0xff.zombie_buddy.Patch;
import cvterrain.cachekeep.Keep;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderLevels",methodName="freeFBO",strictMatch=true)
public final class FreeResource {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(@Patch.Argument(0) Object r){Keep.release(r);}
}
