package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.LightingJNI$JNILighting",methodName="updateFBORenderChunk",strictMatch=true)
public final class LightSample {
 @Patch.OnEnter public static void enter(@Patch.This Object self){Trace.lightEnter(self);}
 @Patch.OnExit public static void exit(@Patch.This Object self){Trace.lightExit(self);}
}
