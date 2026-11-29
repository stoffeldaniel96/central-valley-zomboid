package cvterrain.geometry;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoMovingObject", methodName="setCurrent", strictMatch=true)
public final class NullSquareTrace {
    @Patch.OnExit
    public static void exit(@Patch.This Object actor, @Patch.Argument(0) Object square) {
        Occupancy.traceNull(actor);
    }
}
