package testpatch2; import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="fixture.Moving",methodName="move",strictMatch=true) public class MovingPatch {@Patch.OnExit public static void exit(@Patch.Return(readOnly=false) int result){result=4;}}
