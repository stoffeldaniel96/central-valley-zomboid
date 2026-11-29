package cvterrain.occupancy;

import cvterrain.geometry.Probe;
import cvterrain.geometry.Registry;
import cvterrain.geometry.Surface;
import java.lang.reflect.Method;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.concurrent.atomic.AtomicBoolean;

/** Never writes the actor. Only a direct LightingJNI.updatePlayer -> getZ read can differ. */
public final class LightingProbe {
    private static final String LIGHT_HASH="4c9103b4d2979520b2ee5ea013f5f62870d2789d777d3a205b4b04f91830b245";
    private static final StackWalker WALK=StackWalker.getInstance(StackWalker.Option.RETAIN_CLASS_REFERENCE);
    private static final AtomicBoolean ANNOUNCED=new AtomicBoolean(), WARNED=new AtomicBoolean();
    private static final ClassValue<Boolean> VERIFIED=new ClassValue<>() {
        protected Boolean computeValue(Class<?> c) {
            try(var in=c.getResourceAsStream("LightingJNI.class")) {
                boolean ok=in!=null && LIGHT_HASH.equals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes())));
                System.out.println("[CV_LIGHT_F3] LightingJNI class guard "+(ok?"passed":"REFUSED"));return ok;
            }catch(Exception e){warn(e);return false;}
        }
    };
    private static void warn(Exception e){if(WARNED.compareAndSet(false,true))System.out.println("[CV_LIGHT_F3] guard failed: "+e);}
    private static Object call(Object o,String method)throws ReflectiveOperationException{return o.getClass().getMethod(method).invoke(o);}
    public static float correct(Object actor,float physical) {
        if(actor==null||!actor.getClass().getName().equals("zombie.characters.IsoPlayer")||!Float.isFinite(physical)||physical>=0||physical<-.032f)return physical;
        // Byte Buddy advice is inlined in getZ. Refuse any other immediate caller.
        Class<?> caller=WALK.walk(frames->{
            var f=frames.skip(1).limit(2).toList();
            if(f.size()!=2||!f.get(0).getClassName().equals("zombie.iso.IsoMovingObject")||!f.get(0).getMethodName().equals("getZ")||!f.get(1).getClassName().equals("zombie.iso.LightingJNI")||!f.get(1).getMethodName().equals("updatePlayer"))return null;
            return f.get(1).getDeclaringClass();
        });
        if(caller==null||!VERIFIED.get(caller)||!Occupancy.VERIFIED.get(actor.getClass()))return physical;
        try {
            float x=(Float)call(actor,"getX"),y=(Float)call(actor,"getY");
            if(!Float.isFinite(x)||!Float.isFinite(y))return physical;
            int ix=(int)Math.floor(x),iy=(int)Math.floor(y);
            if(!Registry.contains(ix,iy)||!(Boolean)call(actor,"isLocalPlayer")||(Boolean)call(actor,"isDead")||(Boolean)call(actor,"isClimbing")||(Boolean)call(actor,"isRagdollSimulationActive")||(Boolean)call(actor,"isFalling")||(Boolean)call(actor,"isKnockedDown")||call(actor,"getVehicle")!=null)return physical;
            Object q=call(actor,"getCurrentSquare"),cell=call(actor,"getCell");if(q==null||cell==null)return physical;
            Method lookup=cell.getClass().getMethod("getGridSquare",int.class,int.class,int.class);
            if(lookup.invoke(cell,ix,iy,-1)!=null||lookup.invoke(cell,ix,iy,0)!=q)return physical;
            Surface s=Probe.boundSurface(q);if(s==null||!(Boolean)call(q,"TreatAsSolidFloor"))return physical;
            float surface=s.height(x-ix,y-iy);
            if(surface>=0||Math.abs(physical-surface)>.002f)return physical;
            if(ANNOUNCED.compareAndSet(false,true))System.out.println("[CV_LIGHT_F3] native lighting sample corrected at "+ix+","+iy+" physicalZ="+physical+" lightingZ=0");
            return 0f;
        }catch(Exception e){warn(e);return physical;}
    }
}
