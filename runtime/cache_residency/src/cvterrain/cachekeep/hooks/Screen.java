package cvterrain.cachekeep.hooks;
import me.zed_0xff.zombie_buddy.Patch;
import cvterrain.cachekeep.Keep;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="checkNewlyOnScreenChunks",strictMatch=true)
public final class Screen {
 @Patch.OnEnter public static void enter(@Patch.Argument(0) int p){Keep.begin(p);}
 @Patch.OnExit(onThrowable=Throwable.class,suppress=Throwable.class) public static void exit(){Keep.end();}
}
