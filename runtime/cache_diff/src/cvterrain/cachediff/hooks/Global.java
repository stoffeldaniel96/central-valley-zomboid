package cvterrain.cachediff.hooks;
import cvterrain.cachediff.Cause;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="invalidateAll",strictMatch=true)
public final class Global {
 @Patch.OnEnter public static void enter(@Patch.This Object self,@Patch.Argument(0) int p){Cause.enter(self,p);}
 @Patch.OnExit(onThrowable=Throwable.class,suppress=Throwable.class) public static void exit(){Cause.exit();}
}
