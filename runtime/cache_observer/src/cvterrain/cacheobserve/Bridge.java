package cvterrain.cacheobserve;

import java.lang.reflect.*;
import java.util.*;

/** Read-only adapter; never writes engine fields, calls a lazy getter, or authorizes a cache reuse. */
public final class Bridge {
    private static final Ledger ledger=new Ledger(8192);
    private static final ClassValue<Map<String,Field>> FIELDS=new ClassValue<>() {
        protected Map<String,Field> computeValue(Class<?> c){Map<String,Field> m=new HashMap<>();for(Field f:c.getDeclaredFields()){f.setAccessible(true);m.put(f.getName(),f);}return m;}
    };
    private static Field field(Object o,String n)throws ReflectiveOperationException {Field f=FIELDS.get(o.getClass()).get(n);if(f==null)throw new NoSuchFieldException(n);return f;}
    private static Object obj(Object o,String n)throws ReflectiveOperationException{return field(o,n).get(o);}
    private static int i(Object o,String n)throws ReflectiveOperationException{return field(o,n).getInt(o);}
    private static boolean b(Object o,String n)throws ReflectiveOperationException{return field(o,n).getBoolean(o);}
    private static Object group(Object levels,int z)throws ReflectiveOperationException {Object[] a=(Object[])obj(levels,"fbos");int base=Math.floorDiv(z,2)*2;int ix=(base+32)/2;if(base< -32||ix>=a.length)throw new IllegalStateException("group range");Object g=a[ix];if(i(g,"minLevel")!=base)throw new IllegalStateException("group mismatch");return g;}
    private static Object slot(Object g,int scale)throws ReflectiveOperationException {return ((Object[])obj(g,"zoomInfo"))[scale-1];}
    private static int scale(Object r)throws ReflectiveOperationException{return b(r,"highRes")?2:1;}
    private static void fail(Throwable e){ledger.fail();System.err.println("[CV_C1B] shadow disabled: "+e);}
    public static synchronized void lookup(Object levels,int z,Object r){if(!ledger.healthy()||r==null)return;try{
        Object g=group(levels,z),s=slot(g,scale(r)),chunk=obj(levels,"chunk");
        if(obj(s,"renderChunk")!=r||obj(r,"renderLevels")!=levels||obj(r,"chunk")!=chunk||Math.floorDiv(i(r,"minLevel"),2)*2!=i(g,"minLevel"))throw new IllegalStateException("native slot ownership mismatch");
        ledger.attach(r,g,new Ledger.Key(i(levels,"playerIndex"),i(chunk,"wx"),i(chunk,"wy"),i(g,"minLevel"),scale(r)),b(s,"dirty"),field(s,"dirtyFlags").getLong(s));
    }catch(Exception|LinkageError e){fail(e);}}
    private static final ThreadLocal<Integer> GLOBAL=ThreadLocal.withInitial(()->0);
    private static long globalCalls,globalDirty;
    public static void globalEnter(){GLOBAL.set(GLOBAL.get()+1);synchronized(Bridge.class){globalCalls++;}}
    public static void globalExit(){int n=GLOBAL.get();if(n<=1)GLOBAL.remove();else GLOBAL.set(n-1);}
    public static synchronized void dirty(Object g,long reasons){if(GLOBAL.get()>0)globalDirty++;ledger.dirty(g,reasons);}
    public static synchronized void invalidate(Object g){ledger.sideClear(g,false);} // conservative: may not actually clear lists
    public static synchronized void clearSquares(Object levels,int z){if(!ledger.healthy())return;try{ledger.sideClear(group(levels,z),true);}catch(Exception|LinkageError e){fail(e);}}
    public static synchronized void start(Object r,boolean clear){if(clear)ledger.start(r);}
    public static synchronized void end(Object r){if(!ledger.healthy())return;try{Object g=group(obj(r,"renderLevels"),i(r,"minLevel")),s=slot(g,scale(r));if(obj(s,"renderChunk")!=r)throw new IllegalStateException("end owner mismatch");ledger.end(r,b(s,"dirty"));}catch(Exception|LinkageError e){fail(e);}}
    private static final StackWalker WALKER=StackWalker.getInstance();
    private static final Map<String,Long> releaseCauses=new TreeMap<>();
    public static synchronized void release(Object r){if(ledger.state(r)!=null){String cause=WALKER.walk(s->s.filter(f->f.getClassName().startsWith("zombie.iso.fboRenderChunk.")).map(StackWalker.StackFrame::getMethodName).filter(n->n.equals("checkNewlyOnScreenChunks")||n.equals("renderOneLevel")||n.equals("freeChunk")||n.equals("getOrCreateFBOForLevel")).findFirst().orElse("other"));releaseCauses.merge(cause,1L,Long::sum);}ledger.release(r);}
    public static synchronized void reset(){ledger.reset();}
    private static int frames;
    public static synchronized void frame(){if(++frames%300==0)System.out.println("[CV_C1B] "+summary());}
    public static synchronized String summary(){return ledger.summary()+" globalCalls="+globalCalls+" globalDirty="+globalDirty+" releaseCauses="+releaseCauses;}
    public static synchronized Ledger.State state(Object r){return ledger.state(r);}
}
