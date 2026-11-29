package cvterrain.geometry;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoMovingObject", methodName="setCurrentSquareFromPosition", strictMatch=true)
public final class OccupancyPatch {
    @Patch.OnExit
    public static void exit(@Patch.This Object actor,@Patch.Argument(0) float x,
                            @Patch.Argument(1) float y,@Patch.Argument(2) float z) {
        Occupancy.restore(actor,x,y,z);
    }
}
