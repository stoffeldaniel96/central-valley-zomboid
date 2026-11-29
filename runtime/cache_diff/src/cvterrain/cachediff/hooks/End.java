package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Audit;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunk",methodName="endMainThread",strictMatch=true)
public final class End {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(@Patch.This Object self){Audit.end(self);}
}
