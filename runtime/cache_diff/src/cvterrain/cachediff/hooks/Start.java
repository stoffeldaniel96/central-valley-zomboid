package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Audit;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunk",methodName="beginMainThread",strictMatch=true)
public final class Start {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(@Patch.This Object self,@Patch.Argument(0) boolean clear){Audit.start(self,clear);}
}
