package cvterrain.cachekeep;

import java.lang.reflect.*;
import java.util.*;

/** C1C: bounded retention of temporarily offscreen resources, without changing native validity or presentation. */
public final class Keep {
    private static final String P="zombie.iso.fboRenderChunk.";
    private static final long LIMIT_BYTES=128L*1024*1024;
    private static final int LIMIT_SLOTS=48, XY_RADIUS=8, Z_RADIUS=3;
    private static final IdentityHashMap<Object,Held> held=new IdentityHashMap<>();
    private record Held(Object levels,Object group,Object slot,Object resource,Object chunk,int x,int y,int z,int index,long bytes){}
    private static final StackWalker WALK=StackWalker.getInstance();
    private static final ClassValue<Map<String,Field>> FIELDS=new ClassValue<>() {
        protected Map<String,Field> computeValue(Class<?> c){var m=new HashMap<String,Field>();for(var f:c.getDeclaredFields()){f.setAccessible(true);m.put(f.getName(),f);}return m;}
    };
    private static Field f(Class<?> c,String n)throws ReflectiveOperationException{var f=FIELDS.get(c).get(n);if(f==null)throw new NoSuchFieldException(c.getName()+"."+n);return f;}
    private static Object o(Object a,String n)throws ReflectiveOperationException{return f(a.getClass(),n).get(a);}
    private static int i(Object a,String n)throws ReflectiveOperationException{return f(a.getClass(),n).getInt(a);}
    private static boolean b(Object a,String n)throws ReflectiveOperationException{return f(a.getClass(),n).getBoolean(a);}
    private static float fl(Object a,String n)throws ReflectiveOperationException{return f(a.getClass(),n).getFloat(a);}
    private static Object group(Object l,int z)throws ReflectiveOperationException{int base=Math.floorDiv(z,2)*2;if(base< -32||base>30)throw new IllegalArgumentException("level");Object g=((Object[])o(l,"fbos"))[(base+32)/2];if(i(g,"minLevel")!=base)throw new IllegalStateException("group");return g;}
    private static Field camera,managerField;
    private static final String[] SIDE={"animatedAttachments","corpseSquares","cutawayWindowFrames","fliesSquares","itemSquares","puddleSquares","translucentFloor","translucentNonFloor","waterSquares","waterShoreSquares","waterAttachSquares"};
    private record Zero(Object levels,Object group,Object chunk,long flags0,long flags1){}
    private static Zero zero;
    private static long zeroKept,zeroRejected;
    // Capture reasons before the native zero-count branch clears the selected slot.
    public static synchronized void beforeLevel(Object chunk,int z,int player){
        zero=null;
        if(!enabled||!anchored||player!=0||z!=0||chunk==null||Thread.currentThread().getId()!=renderThread)return;
        try{Object c=camera.get(null);if(i(c,"playerIndex")!=0||!(fl(c,"camCharacterZ")<0)||i(chunk,"maxLevel")!=0)return;
            Object l=((Object[])o(chunk,"renderLevels"))[0];if(l==null)return;Object g=group(l,z);if(!b(g,"onScreen")||b(g,"delayedLoading"))return;
            Object[] slots=(Object[])o(g,"zoomInfo");if(o(slots[0],"renderChunk")==null&&o(slots[1],"renderChunk")==null)return;
            zero=new Zero(l,g,chunk,f(slots[0].getClass(),"dirtyFlags").getLong(slots[0]),f(slots[1].getClass(),"dirtyFlags").getLong(slots[1]));
        }catch(Exception|LinkageError e){fail(e);}
    }
    public static synchronized void afterLevel(){zero=null;}
    private static boolean zeroEligible(Object l,Object g,Object chunk,int z)throws ReflectiveOperationException{
        if(zero==null||zero.levels!=l||zero.group!=g||zero.chunk!=chunk||z!=0||i(g,"renderedSquareCount")!=0||b(g,"delayedLoading"))return false;
        if(!(fl(camera.get(null),"camCharacterZ")<0)||i(chunk,"maxLevel")!=0||!((List<?>)o(l,"treeSquares")).isEmpty())return false;
        for(String name:SIDE)if(!((List<?>)o(g,name)).isEmpty())return false;
        Object[][] squares=(Object[][])o(chunk,"squares");int min=i(chunk,"minLevel");if(min>0||-min>=squares.length)return false;
        Object[] row=squares[-min];if(row.length!=64)return false;
        Object map=o(o(chunk,"cutawayData"),"levelData");Object data=map.getClass().getMethod("get",int.class).invoke(map,32);if(data==null)return false;
        byte[] flags=((byte[][])o(data,"squareFlags"))[0];if(flags.length!=64)return false;
        boolean present=false;for(int n=0;n<64;n++){if((flags[n]&1)!=0)return false;Object q=row[n];if(q==null)continue;present=true;if(i(q,"z")!=0||o(q,"associatedBuilding")!=null||o(q,"room")!=null)return false;}
        return present;
    }
    private static Method free;
    private static long renderThread=-1,bytes,frames,kept,repeated,reentered,evicted,nativeReleased,refused,highBytes;
    private static int ax,ay,az; private static boolean anchored,scope,enabled=true;
    private static void fail(Throwable e){if(enabled)System.err.println("[CV_C2A] retention disabled: "+e);enabled=false;}
    public static synchronized void init(ClassLoader l)throws ReflectiveOperationException{
        camera=Class.forName("zombie.iso.IsoCamera",false,l).getField("frameState");
        managerField=Class.forName(P+"FBORenderChunkManager",false,l).getField("instance");
        free=Class.forName(P+"FBORenderLevels",false,l).getMethod("freeFBO",Class.forName(P+"FBORenderChunk",false,l));
    }
    private static Object mgr()throws ReflectiveOperationException{return managerField.get(null);}
    private static boolean inside(int x,int y,int z){return Math.abs((long)x-ax)<=XY_RADIUS&&Math.abs((long)y-ay)<=XY_RADIUS&&Math.abs((long)z-az)<=Z_RADIUS;}
    private static long pow2(int n){if(n<1||n>16384)throw new IllegalArgumentException("texture size");long p=1;while(p<n)p*=2;return p;}
    // Conservative estimate, NOT actual GPU allocation. Includes padding and allowance for depth/mips.
    private static long estimate(Object r)throws ReflectiveOperationException{return 16L*pow2(i(r,"w"))*pow2(i(r,"h"));}
    private static boolean owner(Held h,Object m)throws ReflectiveOperationException{
        return o(h.slot,"renderChunk")==h.resource&&o(h.resource,"renderLevels")==h.levels&&o(h.resource,"chunk")==h.chunk&&o(h.levels,"chunk")==h.chunk&&i(h.chunk,"wx")==h.x&&i(h.chunk,"wy")==h.y&&i(h.resource,"index")==h.index&&((Map<?,?>)o(m,"chunks")).get(h.index)==h.resource;
    }
    private static void forget(Object r){Held h=held.remove(r);if(h!=null)bytes-=h.bytes;}
    public static synchronized void begin(int p){scope=false;if(p!=0||camera==null)return;try{
        Object c=camera.get(null);if(i(c,"playerIndex")!=0||o(c,"camCharacter")==null)return;
        long t=Thread.currentThread().getId();if(renderThread!=-1&&renderThread!=t){fail(new IllegalStateException("render owner thread changed"));return;}renderThread=t;
        float x=fl(c,"camCharacterX"),y=fl(c,"camCharacterY"),z=fl(c,"camCharacterZ");if(!Float.isFinite(x)||!Float.isFinite(y)||!Float.isFinite(z))return;
        int cx=(int)Math.floor(x/8.0),cy=(int)Math.floor(y/8.0),cz=(int)Math.floor(z);
        if(!anchored||Math.abs((long)cx-ax)>1)ax=cx;if(!anchored||Math.abs((long)cy-ay)>1)ay=cy;if(!anchored||Math.abs((long)cz-az)>1)az=cz;
        anchored=true;scope=true;frames++;
    }catch(Exception|LinkageError e){fail(e);}}
    /** Only exact direct callers in the inspected cell are eligible, and group must already be offscreen. */
    private static boolean caller(){return WALK.walk(s->s.filter(f->f.getClassName().startsWith(P)).skip(1).findFirst().map(f->f.getClassName().equals(P+"FBORenderCell")&&(f.getMethodName().equals("checkNewlyOnScreenChunks")&&scope||f.getMethodName().equals("renderOneLevel"))).orElse(false));}
    public static synchronized boolean retain(Object l,int z){if(!enabled||!anchored||Thread.currentThread().getId()!=renderThread)return false;try{
        if(i(l,"playerIndex")!=0||i(camera.get(null),"playerIndex")!=0)return false;
        Object g=group(l,z);Object chunk=o(l,"chunk");boolean conceal=b(g,"onScreen");if(conceal){if(!zeroEligible(l,g,chunk,z)){zeroRejected++;return false;}}int x=i(chunk,"wx"),y=i(chunk,"wy"),base=i(g,"minLevel");
        if(!inside(x,y,base))return false;Object[] slots=(Object[])o(g,"zoomInfo");if(slots.length!=2)return false;
        Object r0=o(slots[0],"renderChunk"),r1=o(slots[1],"renderChunk");if(r0==null&&r1==null)return false;
        if(!caller())return false;Object m=mgr();if(b(m,"caching"))return false;
        ArrayList<Held> add=new ArrayList<>(2);long extra=0;
        for(Object slot:slots){Object r=o(slot,"renderChunk");if(r==null)continue;
            if(o(r,"tex")==null||o(r,"depth")==null||!b(r,"isInit")||o(m,"renderChunk")==r)return false;
            int index=i(r,"index");Held h=new Held(l,g,slot,r,chunk,x,y,base,index,estimate(r));if(!owner(h,m))return false;
            Held old=held.get(r);if(old!=null){if(old.slot!=slot||old.levels!=l||old.index!=index||old.x!=x||old.y!=y||old.bytes!=h.bytes){fail(new IllegalStateException("retained owner mismatch"));return false;}}
            else {add.add(h);extra+=h.bytes;}
        }
        if(held.size()+add.size()>LIMIT_SLOTS||extra>LIMIT_BYTES-bytes){refused++;return false;}
        // Native freeFBO removes this resource from the current draw list. Preserve that exact presentation side effect.
        // Restore pending reasons lost by native clearDirty, then force ordinary reentry redraw.
        // No texture content is ever certified valid here.
        if(conceal){for(int j=0;j<2;j++){Object slot=slots[j];Field flags=f(slot.getClass(),"dirtyFlags");flags.setLong(slot,flags.getLong(slot)|(j==0?zero.flags0:zero.flags1)|1024L);f(slot.getClass(),"dirty").setBoolean(slot,true);}f(g.getClass(),"onScreen").setBoolean(g,false);zeroKept++;}
        List<?> list=(List<?>)o(m,"toRenderThisFrame");if(r0!=null)list.remove(r0);if(r1!=null)list.remove(r1);
        for(Held h:add){held.put(h.resource,h);bytes+=h.bytes;kept++;}if(add.isEmpty())repeated++;highBytes=Math.max(highBytes,bytes);
        return true;
    }catch(Exception|LinkageError e){fail(e);return false;}}
    /** Sweep on native render thread after screen checks; native free handles submitted resources and recycling. */
    public static synchronized void end(){if(!scope)return;scope=false;try{Object m=mgr();for(Held h:new ArrayList<>(held.values())){
        if(!owner(h,m)){forget(h.resource);continue;}
        if(b(h.group,"onScreen")){forget(h.resource);reentered++;continue;}
        if(!enabled||!inside(h.x,h.y,h.z)){if(b(m,"caching")||o(m,"renderChunk")==h.resource)continue;free.invoke(h.levels,h.resource);forget(h.resource);evicted++;}
    }if(frames%300==0)System.out.println("[CV_C2A] "+summary());}catch(Exception|LinkageError e){fail(e);}}
    public static synchronized void release(Object r){if(held.containsKey(r)){forget(r);nativeReleased++;}}
    public static synchronized void reset(){held.clear();zero=null;bytes=0;scope=false;anchored=false;renderThread=-1;}
    public static synchronized String summary(){return "enabled="+enabled+" frames="+frames+" retained="+held.size()+" estimatedBytes="+bytes+" highBytes="+highBytes+" kept="+kept+" repeated="+repeated+" reentered="+reentered+" evicted="+evicted+" nativeReleased="+nativeReleased+" budgetRefused="+refused+" zeroKept="+zeroKept+" zeroRejected="+zeroRejected;}
    public static synchronized int count(){return held.size();}
}
