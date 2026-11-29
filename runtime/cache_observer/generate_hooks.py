from pathlib import Path
root=Path(__file__).resolve().parent/'src/cvterrain/cacheobserve/hooks'
root.mkdir(parents=True,exist_ok=True)
p='zombie.iso.fboRenderChunk.'
# No writable returns, arguments or skip semantics. Unique target methods except clearCache: use manager reset path.
hooks=[
 ('Lookup',p+'FBORenderLevels','getOrCreateFBOForLevel','@Patch.This Object self,@Patch.Argument(0) int z,@Patch.Return(readOnly=true) Object r','Bridge.lookup(self,z,r);'),
 ('Dirty',p+'FBORenderLevels$NLevels','setDirty','@Patch.This Object self,@Patch.Argument(0) long reason','Bridge.dirty(self,reason);'),
 ('Invalidate',p+'FBORenderLevels$NLevels','invalidate','@Patch.This Object self,@Patch.Argument(0) long reason','Bridge.invalidate(self);'),
 ('ClearSquares',p+'FBORenderLevels','clearCachedSquares','@Patch.This Object self,@Patch.Argument(0) int z','Bridge.clearSquares(self,z);'),
 ('Start',p+'FBORenderChunk','beginMainThread','@Patch.This Object self,@Patch.Argument(0) boolean clear','Bridge.start(self,clear);'),
 ('End',p+'FBORenderChunk','endMainThread','@Patch.This Object self','Bridge.end(self);'),
 ('Release',p+'FBORenderLevels','freeFBO','@Patch.Argument(0) Object r','Bridge.release(r);'),
 ('Reset',p+'FBORenderChunkManager','clearCache','','Bridge.reset();'),
 ('Frame',p+'FBORenderChunkManager','endFrame','','Bridge.frame();'),
]
for name,cls,method,args,body in hooks:
    (root/(name+'.java')).write_text(f'''package cvterrain.cacheobserve.hooks;
import cvterrain.cacheobserve.Bridge;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="{cls}",methodName="{method}",strictMatch=true)
public final class {name} {{
 @Patch.OnExit(suppress=Throwable.class) public static void exit({args}){{{body}}}
}}
''')
(root/'Global.java').write_text(f'''package cvterrain.cacheobserve.hooks;
import cvterrain.cacheobserve.Bridge;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="{p}FBORenderCell",methodName="invalidateAll",strictMatch=true)
public final class Global {{
 @Patch.OnEnter public static void enter(@Patch.Argument(0) int player){{Bridge.globalEnter();}}
 @Patch.OnExit(onThrowable=Throwable.class,suppress=Throwable.class) public static void exit(){{Bridge.globalExit();}}
}}
''')
