package testpatch; import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="fixture.Target",methodName="value",strictMatch=true) public class TargetPatch {@Patch.OnExit public static void exit(@Patch.Return(readOnly=false) int result){result=2;}}
