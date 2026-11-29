package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Audit;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunkManager",methodName="endFrame",strictMatch=true)
public final class Frame {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(){Audit.frame();}
}
