package cvterrain.occupancy;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoMovingObject",methodName="handleSlopedSurface",strictMatch=true)
public final class SurfaceFollowPatch {
    @Patch.OnExit
    public static void exit(@Patch.This Object actor) {
        Occupancy.followSurface(actor);
    }
}
