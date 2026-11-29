package cvterrain.occupancy;
import cvterrain.geometry.Probe;
import cvterrain.geometry.Surface;
import cvterrain.geometry.Registry;

import java.lang.reflect.Method;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.concurrent.atomic.AtomicBoolean;

/** Stage B diagnostic: actor-local missing-square fallback, not a global grid remap. */
public final class Occupancy {
    private static final String MOVING_HASH="70c0249c3bdb7b4c4fc335e644c74bc98c37aa0e4bfdc0665a75521460ea0900";
    private static final String CELL_HASH="6c261778f1fac0c660ba8b6167b9bf5d318e8bd126378e3c1b3667c9469910ab";
    private static final String PLAYER_HASH="643585044a88ad1b29e8d5173774f66085c685c363ed10a89c0b79018de2874e";
    private static final AtomicBoolean WARNED=new AtomicBoolean(), RESTORED=new AtomicBoolean(), NULL_SEEN=new AtomicBoolean();
    private static Object call(Object o,String m)throws ReflectiveOperationException {return o.getClass().getMethod(m).invoke(o);}
    private static boolean hash(Class<?> c,String name,String expected)throws Exception {
        try(var in=c.getResourceAsStream(name+".class")) {
            return in!=null && expected.equals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes())));
        }
    }
    private static final ClassValue<Boolean> VERIFIED=new ClassValue<>() {
        protected Boolean computeValue(Class<?> c) {
            if(!c.getName().equals("zombie.characters.IsoPlayer"))return false;
            try {
                ClassLoader loader=c.getClassLoader();
                boolean ok=hash(c,"IsoPlayer",PLAYER_HASH)
                    && hash(Class.forName("zombie.iso.IsoMovingObject",false,loader),"IsoMovingObject",MOVING_HASH)
                    && hash(Class.forName("zombie.iso.IsoCell",false,loader),"IsoCell",CELL_HASH);
                System.out.println("[CV_OCCUPANCY] engine class guard "+(ok?"passed":"REFUSED"));
                return ok;
            }catch(Exception e){warn(e);return false;}
        }
    };
    private static void warn(Exception e){if(WARNED.compareAndSet(false,true))System.out.println("[CV_OCCUPANCY] guard failed: "+e);}
    private static final AtomicBoolean EXIT_LOOKUP=new AtomicBoolean(), EXIT_LAND=new AtomicBoolean();
    private static boolean route(int x,int y){return Registry.contains(x,y);}
    /** Source proof for transitions outside the destination's local elevation range. */
    private static boolean connected(Object actor,Object cell,Method lookup,Object candidate,Surface target,int x,int y,float z)throws ReflectiveOperationException {
        if((Boolean)call(actor,"isFalling")||(Boolean)call(actor,"isKnockedDown"))return false;
        float ax=(Float)call(actor,"getX"),ay=(Float)call(actor,"getY");
        if(sourceMatches(cell,lookup,candidate,target,x,y,z,ax,ay,null))return true;
        Object last=call(actor,"getLastSquare");
        return last!=null&&sourceMatches(cell,lookup,candidate,target,x,y,z,(Float)call(actor,"getLastX"),(Float)call(actor,"getLastY"),last);
    }
    private static boolean sourceMatches(Object cell,Method lookup,Object candidate,Surface target,int x,int y,float z,float ax,float ay,Object required)throws ReflectiveOperationException {
        if(!Float.isFinite(ax)||!Float.isFinite(ay))return false;
        int sx=(int)Math.floor(ax),sy=(int)Math.floor(ay);
        String direction=Registry.direction(sx,sy,x,y);
        if(direction.isEmpty()&&(sx!=x||sy!=y))return false;
        if(lookup.invoke(cell,sx,sy,-1)!=null)return false;
        Object source=lookup.invoke(cell,sx,sy,0);
        if(source==null||(required!=null&&source!=required))return false;
        Surface surface=Probe.boundSurface(source);
        if(surface==null||!(Boolean)call(source,"TreatAsSolidFloor"))return false;
        if(direction.isEmpty()) { if(source!=candidate||surface.flatZero())return false; }
        else if(!surface.matches(target,direction))return false;
        return Math.abs(z-surface.height(ax-sx,ay-sy))<=.002f;
    }
    public static void restore(Object actor,float x,float y,float z) {
        if(actor==null||!Float.isFinite(x)||!Float.isFinite(y)||!Float.isFinite(z)||z>=0||z<-.032f)return;
        int ix=(int)Math.floor(x),iy=(int)Math.floor(y);
        if(!route(ix,iy)||!VERIFIED.get(actor.getClass()))return;
        try {
            if(call(actor,"getCurrentSquare")!=null||!(Boolean)call(actor,"isLocalPlayer")
                ||(Boolean)call(actor,"isDead")||(Boolean)call(actor,"isClimbing")
                ||(Boolean)call(actor,"isRagdollSimulationActive")||call(actor,"getVehicle")!=null)return;
            Object cell=call(actor,"getCell");if(cell==null)return;
            Method lookup=cell.getClass().getMethod("getGridSquare",int.class,int.class,int.class);
            // Never override any real lower square, even an empty one.
            if(lookup.invoke(cell,ix,iy,-1)!=null)return;
            Object candidate=lookup.invoke(cell,ix,iy,0);if(candidate==null)return;
            Surface bound=Probe.boundSurface(candidate);
            if(bound==null||!(Boolean)call(candidate,"TreatAsSolidFloor"))return;
            float surface=bound.height(x-ix,y-iy);
            if((surface>=0||z<surface-.002f)&&!connected(actor,cell,lookup,candidate,bound,ix,iy,z))return;
            actor.getClass().getMethod("setCurrentSquare",candidate.getClass()).invoke(actor,candidate);
            if(bound.flatZero()&&EXIT_LOOKUP.compareAndSet(false,true))System.out.println("[CV_EXIT] restored flat destination at "+ix+","+iy+" physicalZ="+z);
            if(RESTORED.compareAndSet(false,true))System.out.println("[CV_OCCUPANCY] restored Z0 square at "+ix+","+iy+" physicalZ="+z+" surface="+surface);
        }catch(Exception e){warn(e);}
    }
    /** Stage E: extend the native surface-following phase on the verified shallow route. */
    public static void followSurface(Object actor) {
        if(actor==null || !actor.getClass().getName().equals("zombie.characters.IsoPlayer"))return;
        try {
            float x=(Float)call(actor,"getX"),y=(Float)call(actor,"getY"),z=(Float)call(actor,"getZ");
            if(!Float.isFinite(x)||!Float.isFinite(y)||!Float.isFinite(z)||z<-.032f||z>.032f)return;
            int ix=(int)Math.floor(x),iy=(int)Math.floor(y);
            if(!route(ix,iy)||!VERIFIED.get(actor.getClass()))return;
            if(!(Boolean)call(actor,"isLocalPlayer")||(Boolean)call(actor,"isDead")||(Boolean)call(actor,"isClimbing")
                ||(Boolean)call(actor,"isRagdollSimulationActive")||(Boolean)call(actor,"isFalling")
                ||(Boolean)call(actor,"isKnockedDown")||call(actor,"getVehicle")!=null)return;
            Object q=call(actor,"getCurrentSquare"),cell=call(actor,"getCell");if(q==null||cell==null)return;
            Method lookup=cell.getClass().getMethod("getGridSquare",int.class,int.class,int.class);
            if(lookup.invoke(cell,ix,iy,-1)!=null||lookup.invoke(cell,ix,iy,0)!=q)return;
            Surface surface=Probe.boundSurface(q);if(surface==null||!(Boolean)call(q,"TreatAsSolidFloor"))return;
            float target=surface.height(x-ix,y-iy);
            if(Math.abs(target-z)>.032f||Math.abs(target-z)<1e-7f)return;
            if((surface.flatZero()||z<surface.min()-.002f||z>surface.max()+.002f)&&!connected(actor,cell,lookup,q,surface,ix,iy,z))return;
            actor.getClass().getMethod("setZ",float.class).invoke(actor,target);
            if(surface.flatZero()&&EXIT_LAND.compareAndSet(false,true))System.out.println("[CV_EXIT] landed on flat control at "+ix+","+iy);
            if(FOLLOWED.compareAndSet(false,true))System.out.println("[CV_FOLLOW] native slope phase corrected at "+ix+","+iy+" physicalZ="+z+" target="+target);
        }catch(Exception e){warn(e);}
    }
    private static final AtomicBoolean FOLLOWED=new AtomicBoolean();
    public static void traceNull(Object actor) {
        if(actor==null||!actor.getClass().getName().equals("zombie.characters.IsoPlayer"))return;
        try {
            float z=(Float)call(actor,"getZ");
            if(z>=0||z<-.032f||!route((int)Math.floor((Float)call(actor,"getX")),(int)Math.floor((Float)call(actor,"getY"))))return;
            if(!VERIFIED.get(actor.getClass())||call(actor,"getCurrentSquare")!=null)return;
            if(NULL_SEEN.compareAndSet(false,true)){
                System.out.println("[CV_OCCUPANCY] native null square at physicalZ="+z);
                StackWalker.getInstance().walk(frames->{frames.limit(12).forEach(f->System.out.println("[CV_OCCUPANCY] caller "+f));return null;});
            }
        }catch(Exception e){warn(e);}
    }
}
