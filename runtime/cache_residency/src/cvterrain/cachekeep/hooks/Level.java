package cvterrain.cachekeep.hooks;
import me.zed_0xff.zombie_buddy.Patch;
import cvterrain.cachekeep.Keep;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderCell",methodName="renderOneLevel",strictMatch=true)
public final class Level {
 @Patch.OnEnter public static void enter(@Patch.Argument(0) Object chunk,@Patch.Argument(1) int z,@Patch.Argument(3) int player){Keep.beforeLevel(chunk,z,player);}
 @Patch.OnExit(onThrowable=Throwable.class,suppress=Throwable.class) public static void exit(){Keep.afterLevel();}
}
