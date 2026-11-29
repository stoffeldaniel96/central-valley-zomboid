package cvterrain.legacy;
import me.zed_0xff.zombie_buddy.Patch;
import zombie.iso.fboRenderChunk.FBORenderCell;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="prepareChunksForUpdating",strictMatch=true)
public final class Legacy {
 @Patch.OnEnter public static void enter(@Patch.This Object self,@Patch.Argument(0) int p){cvterrain.m2view.VisibilityRefresh.dirty(((FBORenderCell)self).levels);}
}
