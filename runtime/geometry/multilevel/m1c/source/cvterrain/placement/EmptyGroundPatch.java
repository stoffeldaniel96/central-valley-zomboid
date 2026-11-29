package cvterrain.placement;
import me.zed_0xff.zombie_buddy.Patch;
@Patch(className="zombie.iso.IsoChunk",methodName="hasEmptySquaresOnLevelZero",strictMatch=true)
public final class EmptyGroundPatch {
 @Patch.OnExit public static void exit(@Patch.This Object chunk,@Patch.Return(readOnly=false) boolean empty){
  if(empty && AuthoredColumns.complete(chunk))empty=false;
 }
}
