package cvterrain.view;

import cvterrain.geometry.Probe;
import java.lang.reflect.Method;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.concurrent.atomic.AtomicBoolean;

/** Diagnostic only: change the camera snapshot, never the physical actor or lighting input. */
public final class ViewProbe {
    private static final String FRAME_HASH="4845ead6d63905475e396c88511ace8e0c83c591961df20a457cbecee6edbcd3";
    private static final AtomicBoolean WARNED=new AtomicBoolean(), ANNOUNCED=new AtomicBoolean();
    private static final ClassValue<Boolean> VERIFIED=new ClassValue<>() {
        protected Boolean computeValue(Class<?> c) {
            if(!c.getName().equals("zombie.iso.IsoCamera$FrameState"))return false;
            try(var in=c.getResourceAsStream("IsoCamera$FrameState.class")) {
                boolean ok=in!=null && FRAME_HASH.equals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes())));
                System.out.println("[CV_VIEW] frame class guard "+(ok?"passed":"REFUSED"));return ok;
            }catch(Exception e){warn(e);return false;}
        }
    };
    private static void warn(Exception e){if(WARNED.compareAndSet(false,true))System.out.println("[CV_VIEW] guard failed: "+e);}
    private static Object call(Object o,String m)throws ReflectiveOperationException{return o.getClass().getMethod(m).invoke(o);}
    public static float correct(Object frame,Object actor,float nativeZ) {
        if(frame==null||actor==null||!Float.isFinite(nativeZ)||nativeZ>=0f||nativeZ<-.032f||!actor.getClass().getName().equals("zombie.characters.IsoPlayer"))return nativeZ;
        if(!VERIFIED.get(frame.getClass()))return nativeZ;
        try {
            float x=(Float)call(actor,"getX"),y=(Float)call(actor,"getY"),z=(Float)call(actor,"getZ");
            if(!Float.isFinite(x)||!Float.isFinite(y)||z!=nativeZ)return nativeZ;
            int ix=(int)Math.floor(x),iy=(int)Math.floor(y);
            if(!((iy==10835&&ix>=13174&&ix<=13177)||(ix==13177&&iy==10834)))return nativeZ;
            if(!(Boolean)call(actor,"isLocalPlayer")||(Boolean)call(actor,"isDead")||(Boolean)call(actor,"isClimbing")||(Boolean)call(actor,"isRagdollSimulationActive")||call(actor,"getVehicle")!=null)return nativeZ;
            Object q=call(actor,"getCurrentSquare"),cell=call(actor,"getCell");
            if(q==null||cell==null)return nativeZ;
            Method lookup=cell.getClass().getMethod("getGridSquare",int.class,int.class,int.class);
            if(lookup.invoke(cell,ix,iy,-1)!=null||lookup.invoke(cell,ix,iy,0)!=q)return nativeZ;
            float surface=Probe.correct(q,x-ix,y-iy,0f);
            if(surface>=0f||z<surface-.002f||!(Boolean)call(q,"TreatAsSolidFloor"))return nativeZ;
            if(ANNOUNCED.compareAndSet(false,true))System.out.println("[CV_VIEW] camera snapshot diagnostic active: physicalZ="+z+" surface="+surface+" cameraZ=0");
            return 0f;
        }catch(Exception e){warn(e);return nativeZ;}
    }
}
