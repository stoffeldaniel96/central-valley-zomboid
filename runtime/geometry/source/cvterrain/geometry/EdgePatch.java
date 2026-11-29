package cvterrain.geometry;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoGridSquare",methodName="isSlopedSurfaceEdgeBlocked",strictMatch=true)
public final class EdgePatch {
    @Patch.OnExit
    public static void exit(@Patch.This Object square,@Patch.Argument(0) Object direction,
                            @Patch.Return(readOnly=false) boolean blocked) {
        if(blocked) blocked=EdgeProbe.blocked(square,direction,blocked);
    }
}
