package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Audit;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderLevels",methodName="freeFBO",strictMatch=true)
public final class Release {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(@Patch.Argument(0) Object r){Audit.release(r);}
}
