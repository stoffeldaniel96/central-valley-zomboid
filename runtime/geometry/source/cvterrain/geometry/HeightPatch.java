package cvterrain.geometry;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoGridSquare", methodName="getSlopedSurfaceHeight", strictMatch=true)
public final class HeightPatch {
    @Patch.OnExit
    public static void exit(@Patch.This Object square,
                            @Patch.Argument(0) float u,
                            @Patch.Argument(1) float v,
                            @Patch.Return(readOnly=false) float height) {
        if (height==0f) height=Probe.correct(square,u,v,height);
    }
}
