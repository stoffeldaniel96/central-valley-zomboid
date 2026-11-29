package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Audit;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderLevels$NLevels",methodName="setDirty",strictMatch=true)
public final class Dirty {
 @Patch.OnExit(suppress=Throwable.class) public static void exit(@Patch.This Object self,@Patch.Argument(0) long reason){Audit.dirty(self,reason);}
}
