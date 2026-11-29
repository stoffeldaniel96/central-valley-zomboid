package cvterrain.visprofile.hooks;
import cvterrain.visprofile.Trace;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.fboRenderChunk.FBORenderChunkManager",methodName="beginRenderChunkLevel",strictMatch=true)
public final class CacheAttempt {
 @Patch.OnEnter public static void enter(@Patch.Local("cvstart") long t){t=Trace.mark();}
 @Patch.OnExit public static void exit(@Patch.Local("cvstart") long t,@Patch.Argument(0) Object c,@Patch.Argument(1) int z,@Patch.Return(readOnly=true) boolean ok){Trace.chunk(t,Trace.CACHE_ATTEMPT,c,z,Trace.NA_PUBLIC,ok?1:0);}
}
