package cvterrain.geometry;

import java.util.concurrent.atomic.AtomicBoolean;

/** Only relax the native slope-specific gate between verified continuous probe surfaces. */
public final class EdgeProbe {
    private static final AtomicBoolean WARNED=new AtomicBoolean(), ANNOUNCED=new AtomicBoolean();
    private static Object call(Object o,String name)throws ReflectiveOperationException {
        return o.getClass().getMethod(name).invoke(o);
    }
    public static boolean blocked(Object square,Object direction,boolean original) {
        if(!original || square==null || !(direction instanceof Enum<?> d))return original;
        int dx,dy;
        switch(d.name()) {
            case "N": dx=0;dy=-1;break;
            case "S": dx=0;dy=1;break;
            case "E": dx=1;dy=0;break;
            case "W": dx=-1;dy=0;break;
            default: return original;
        }
        try {
            Surface a=Probe.boundSurface(square);if(a==null)return original;
            Object neighbor=square.getClass().getMethod("getAdjacentSquare",d.getDeclaringClass()).invoke(square,d);
            Surface b=Probe.boundSurface(neighbor);if(b==null)return original;
            int x=(Integer)call(square,"getX"),y=(Integer)call(square,"getY");
            if((Integer)call(neighbor,"getX")!=x+dx||(Integer)call(neighbor,"getY")!=y+dy)return original;
            if(!(Boolean)call(square,"TreatAsSolidFloor")||!(Boolean)call(neighbor,"TreatAsSolidFloor"))return original;
            if(!a.matches(b,d.name()))return original;
            if(ANNOUNCED.compareAndSet(false,true))System.out.println("[CV_EDGE] continuous internal edge permitted at "+x+","+y+",0 "+d.name());
            return false;
        }catch(Exception e){if(WARNED.compareAndSet(false,true))System.out.println("[CV_EDGE] guard failed; preserving native result: "+e);return original;}
    }
}
