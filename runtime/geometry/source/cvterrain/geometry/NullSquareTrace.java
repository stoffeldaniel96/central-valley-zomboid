package cvterrain.geometry;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoMovingObject", methodName="setCurrent", strictMatch=true)
public final class NullSquareTrace {
    @Patch.OnExit
    public static void exit(@Patch.This Object actor) {
        Occupancy.traceNull(actor);
    }
}
