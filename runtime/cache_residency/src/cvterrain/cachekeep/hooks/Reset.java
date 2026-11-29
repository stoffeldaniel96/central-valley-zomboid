package cvterrain.cachekeep.hooks;
import me.zed_0xff.zombie_buddy.Patch;
import cvterrain.cachekeep.Keep;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunkManager",methodName="clearCache",strictMatch=true)
public final class Reset {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(){Keep.reset();}
}
