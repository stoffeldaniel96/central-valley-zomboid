package cvterrain.cachekeep.hooks;
import me.zed_0xff.zombie_buddy.Patch;
import cvterrain.cachekeep.Keep;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderLevels",methodName="freeFBOsForLevel",strictMatch=true)
public final class FreeGroup {
 @Patch.OnEnter(skipOn=true) public static boolean enter(@Patch.This Object self,@Patch.Argument(0) int z){return Keep.retain(self,z);}
}
