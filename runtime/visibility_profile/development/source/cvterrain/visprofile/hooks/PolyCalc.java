package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.vispoly.VisibilityPolygon2$Drawer",methodName="calculateVisibilityPolygon",strictMatch=true)
public final class PolyCalc {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.Argument(0) int p){Trace.player(t,Trace.POLY_CALC,p,0);}
}
