package cvterrain.view;
import me.zed_0xff.zombie_buddy.Patch;

@Patch(className="zombie.iso.IsoCamera$FrameState",methodName="calculateCameraZ",strictMatch=true)
public final class CameraPatch {
    @Patch.OnExit
    public static void exit(@Patch.This Object frame,@Patch.Argument(0) Object actor,
                            @Patch.Return(readOnly=false) float cameraZ) {
        if(cameraZ<0f) cameraZ=ViewProbe.correct(frame,actor,cameraZ);
    }
}
