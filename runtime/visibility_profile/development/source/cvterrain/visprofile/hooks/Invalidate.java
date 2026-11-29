package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderLevels",methodName="invalidateLevel",strictMatch=true)
public final class Invalidate {
 @Patch.OnEnter public static void enter(@Patch.This Object self,@Patch.Argument(0) int z,@Patch.Argument(1) long reason){Trace.dirty(self,z,reason);}
 
}
