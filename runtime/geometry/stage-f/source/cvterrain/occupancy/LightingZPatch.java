package cvterrain.occupancy;
import me.zed_0xff.zombie_buddy.Patch;

/** Stage F3: diagnostic adapter for one verified native lighting input. */
@Patch(className="zombie.iso.IsoMovingObject",methodName="getZ",strictMatch=true)
public final class LightingZPatch {
    @Patch.OnExit
    public static void exit(@Patch.This Object actor,@Patch.Return(readOnly=false) float z) {
        if(z<0f && z>=-.032f) z=LightingProbe.correct(actor,z);
    }
}
