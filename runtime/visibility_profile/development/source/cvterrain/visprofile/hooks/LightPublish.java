package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.LightingJNI",methodName="update",strictMatch=true)
public final class LightPublish {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t){Trace.span(t,Trace.LIGHT_PUBLISH);}
}
