package cvterrain.geometry;

import java.lang.reflect.Method;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

/** Experimental binding, not a general runtime world registry. */
public final class Probe {
    private static final String HASH="b8cef32a10bb76433bad174397b51f1a046be1eef47997dc1e79dd8547d726c5";
    private record Tile(int x,int y,String sprite,String direction,Surface surface,AtomicBoolean announced) {}
    private static Tile tile(int x,int y,int id,String d,Surface s) {
        return new Tile(x,y,"cv_b01_groundlevel_"+id,d,s,new AtomicBoolean());
    }
    private static final Tile[] TILES={
        tile(13174,10835,0,"W",new Surface(0,-3,0,-3)),
        tile(13175,10835,1,"E",new Surface(-3,-3,-3,-3)),
        tile(13176,10835,1,"E",new Surface(-3,-3,-3,-3)),
        tile(13177,10835,1,"E",new Surface(-3,-3,-3,-3)),
        tile(13177,10834,2,"N",new Surface(0,0,-3,-3))
    };
    private static final AtomicBoolean WARNED=new AtomicBoolean();
    private record Access(Method x,Method y,Method z,Method floor,Method direction,Method stairs,Method room,Method objects) {}
    private static final ClassValue<Access> ACCESS=new ClassValue<>() {
        protected Access computeValue(Class<?> c) {
            try {
                if(!c.getName().equals("zombie.iso.IsoGridSquare")) return null;
                try(var in=c.getResourceAsStream("IsoGridSquare.class")) {
                    if(in==null) throw new IllegalStateException("missing engine class resource");
                    String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes()));
                    if(!HASH.equals(hash)) {System.out.println("[CV_GEOMETRY] refused engine class SHA256 "+hash);return null;}
                }
                Access a=new Access(c.getMethod("getX"),c.getMethod("getY"),c.getMethod("getZ"),c.getMethod("getFloor"),c.getMethod("getSlopedSurfaceDirection"),c.getMethod("HasStairs"),c.getMethod("getRoom"),c.getMethod("getObjects"));
                System.out.println("[CV_GEOMETRY] exact engine class verified; signed sampler probe ready");return a;
            } catch(Exception e){warn(e);return null;}
        }
    };
    private static void warn(Exception e) {if(WARNED.compareAndSet(false,true)) System.out.println("[CV_GEOMETRY] guard failed; preserving native result: "+e);}
    private static Object call(Object o,String name)throws ReflectiveOperationException {return o.getClass().getMethod(name).invoke(o);}
    public static Surface boundSurface(Object square) {
        if(square==null)return null;
        try {
            Access a=ACCESS.get(square.getClass());if(a==null)return null;
            if((Integer)a.z.invoke(square)!=0)return null;
            int x=(Integer)a.x.invoke(square),y=(Integer)a.y.invoke(square);
            Tile t=null;for(Tile candidate:TILES)if(candidate.x==x&&candidate.y==y){t=candidate;break;}
            if(t==null || (Boolean)a.stairs.invoke(square) || a.room.invoke(square)!=null)return null;
            Object floor=a.floor.invoke(square);if(floor==null)return null;
            // Refuse altered/occupied test squares rather than applying terrain to a construction.
            Object objects=a.objects.invoke(square);if(!(objects instanceof List<?> l)||l.size()!=1||l.get(0)!=floor)return null;
            Object sprite=call(floor,"getSprite");if(sprite==null||!t.sprite.equals(call(sprite,"getName")))return null;
            Object dir=a.direction.invoke(square);if(!(dir instanceof Enum<?> e)||!t.direction.equals(e.name()))return null;
            if(t.announced.compareAndSet(false,true))System.out.println("[CV_GEOMETRY] bound "+t.sprite+" at "+x+","+y+",0");
            return t.surface;
        }catch(Exception e){warn(e);return null;}
    }
    public static float correct(Object square,float u,float v,float original) {
        if(original!=0f || !Float.isFinite(u)||!Float.isFinite(v)) return original;
        Surface surface=boundSurface(square);
        return surface==null?original:surface.height(u,v);
    }
}
