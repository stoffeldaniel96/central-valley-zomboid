package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Audit;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunkManager",methodName="clearCache",strictMatch=true)
public final class Reset {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(){Audit.reset();}
}
