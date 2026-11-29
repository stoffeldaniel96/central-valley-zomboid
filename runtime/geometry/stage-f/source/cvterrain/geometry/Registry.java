package cvterrain.geometry;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;
/** Immutable compiler-owned binding index. Native square identity is validated on every use. */
public final class Registry {
    public record Entry(int x,int y,String sprite,String direction,Surface surface) {}
    private static long key(int x,int y){return ((long)x<<32)|(y&0xffffffffL);}
    private static final Map<Long,Entry> DATA;
    static {
        Map<Long,Entry> m=new HashMap<>();
        for(Entry e:RegistryData.ENTRIES)if(m.put(key(e.x(),e.y()),e)!=null)throw new IllegalStateException("duplicate terrain binding");
        DATA=Map.copyOf(m);
        System.out.println("[CV_REGISTRY] compiled binding count="+DATA.size());
    }
    public static Entry get(int x,int y){return DATA.get(key(x,y));}
    public static int size(){return DATA.size();}
    public static boolean contains(int x,int y){return get(x,y)!=null;}
    public static String direction(int sx,int sy,int dx,int dy){
        if(sx==dx&&sy==dy-1)return "S";
        if(sx==dx&&sy==dy+1)return "N";
        if(sy==dy&&sx==dx-1)return "E";
        if(sy==dy&&sx==dx+1)return "W";
        return "";
    }
}
