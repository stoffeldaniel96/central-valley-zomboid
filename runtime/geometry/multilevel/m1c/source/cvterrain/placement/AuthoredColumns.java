package cvterrain.placement;
import java.lang.reflect.Method;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.atomic.AtomicBoolean;
/** M1C diagnostic: preserve only known complete M1B chunks with verified raised floors. */
public final class AuthoredColumns {
 private static final String CHUNK="b069a07b79dc86d2a1133dff187fdcde904e1fe9a9d2f066b877b9ea0ea31af8";
 private static final String WORLDGEN="c58b5974aedf6de354ffc33e0677b0c04268d8e3453e94090ab778fa725d5a73";
 private static final String MAP="decaf182bbd1ba3d5f8e78f8a097e596c60912e6ba465f6873a202653c6b25ae";
 private static final String FLOOR="floors_exterior_tilesandstone_01_3";
 private static final StackWalker WALK=StackWalker.getInstance(StackWalker.Option.RETAIN_CLASS_REFERENCE);
 private static final AtomicBoolean WARNED=new AtomicBoolean();
 private static final ClassValue<Boolean> VERIFIED=new ClassValue<>(){
  protected Boolean computeValue(Class<?> c){
   String expected=switch(c.getName()){case "zombie.iso.IsoChunk"->CHUNK;case "zombie.iso.worldgen.WorldGenChunk"->WORLDGEN;default->null;};
   if(expected==null)return false;
   try(var in=c.getResourceAsStream(c.getSimpleName()+".class")){return in!=null&&expected.equals(hash(in.readAllBytes()));}catch(Exception e){warn(e);return false;}
  }
 };
 private static String hash(byte[] b)throws Exception{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(b));}
 private static void warn(Exception e){if(WARNED.compareAndSet(false,true))System.out.println("[CV_M1C] guard failure: "+e);}
 private static Object call(Object o,String n)throws ReflectiveOperationException{return o.getClass().getMethod(n).invoke(o);}
 private static int target(int x,int y){if(y<10894||y>=10902)return 0;for(int z=1;z<=3;z++){int cx=13148+12*(z-2);if(x>=cx-4&&x<cx+4)return z;}return 0;}
 private static List<?> objects(Object q)throws ReflectiveOperationException{return q==null?List.of():(List<?>)call(q,"getObjects");}
 private static boolean matches(Object q,int x,int y,int z)throws ReflectiveOperationException{
  if(q==null||(Integer)call(q,"getX")!=x||(Integer)call(q,"getY")!=y||(Integer)call(q,"getZ")!=z)return false;
  List<?> o=objects(q);if(o.size()!=1)return false;
  Object sprite=call(o.get(0),"getSprite");return sprite!=null&&FLOOR.equals(call(sprite,"getName"));
 }
 private static boolean mapVerified(Class<?> c)throws Exception{
  Object m=Class.forName("zombie.iso.IsoLot",false,c.getClassLoader()).getField("InfoFileNames").get(null);
  if(!(m instanceof Map<?,?> map)||!(map.get("world_51_42.lotpack") instanceof String path))return false;
  String normalized=path.replace('\\','/');if(!normalized.endsWith("/CV_B01_M1B_Placement/world_51_42.lotpack"))return false;
  return MAP.equals(hash(Files.readAllBytes(Path.of(path))));
 }
 public static boolean complete(Object chunk){
  if(chunk==null)return false;
  Class<?> c=chunk.getClass();if(!c.getName().equals("zombie.iso.IsoChunk"))return false;
  try{
   int wx=c.getField("wx").getInt(chunk),wy=c.getField("wy").getInt(chunk);
   // Only 8x8 chunks intersecting the original isolated pads.
   if(wx<1641||wx>1645||wy<1361||wy>1362)return false;
   Class<?> caller=WALK.walk(s->{var f=s.skip(1).limit(2).toList();return f.size()==2&&f.get(0).getClassName().equals("zombie.iso.IsoChunk")&&f.get(0).getMethodName().equals("hasEmptySquaresOnLevelZero")&&f.get(1).getClassName().equals("zombie.iso.worldgen.WorldGenChunk")&&f.get(1).getMethodName().equals("generateChunks")?f.get(1).getDeclaringClass():null;});
   if(caller==null||!VERIFIED.get(c)||!VERIFIED.get(caller)||!mapVerified(c))return false;
   Method get=c.getMethod("getGridSquare",int.class,int.class,int.class);int raised=0;
   for(int y=0;y<8;y++)for(int x=0;x<8;x++){
    int gx=wx*8+x,gy=wy*8+y,z=target(gx,gy);Object ground=get.invoke(chunk,x,y,0);
    if(z==0){if(objects(ground).isEmpty())return false;continue;}
    if(!objects(ground).isEmpty()||!matches(get.invoke(chunk,x,y,z),gx,gy,z))return false;
    raised++;
   }
   if(raised==0)return false;
   System.out.println("[CV_M1C] preserved authored chunk "+wx+","+wy+" raisedColumns="+raised);
   return true;
  }catch(Exception e){warn(e);return false;}
 }
}
