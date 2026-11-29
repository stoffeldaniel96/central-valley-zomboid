package cvterrain.cachediff;

import java.lang.reflect.*;
import java.util.*;

/** Bounded, read-only comparison of observed render inputs. Never authorizes cache reuse. */
public final class Audit {
    private static final int CAP=256, PER_FRAME=8, STRIDE=16;
    private static final String[] LISTS={"animatedAttachments","corpseSquares","cutawayWindowFrames","fliesSquares","itemSquares","puddleSquares","translucentFloor","translucentNonFloor","waterSquares","waterShoreSquares","waterAttachSquares"};
    private static final ClassValue<Map<String,Field>> FIELDS=new ClassValue<>() {
        protected Map<String,Field> computeValue(Class<?> c){var m=new HashMap<String,Field>();for(var f:c.getDeclaredFields()){if(f.trySetAccessible())m.put(f.getName(),f);}return m;}
    };
    private static final ClassValue<Method> MAP_GET=new ClassValue<>() {protected Method computeValue(Class<?> c){try{return c.getMethod("get",int.class);}catch(Exception e){throw new IllegalStateException(e);}}};
    static Field f(Object a,String n)throws ReflectiveOperationException{Field f=FIELDS.get(a.getClass()).get(n);if(f==null)throw new NoSuchFieldException(n);return f;}
    static Object o(Object a,String n)throws ReflectiveOperationException{return f(a,n).get(a);}
    static int i(Object a,String n)throws ReflectiveOperationException{return f(a,n).getInt(a);}
    static boolean b(Object a,String n)throws ReflectiveOperationException{return f(a,n).getBoolean(a);}
    static int fl(Object a,String n)throws ReflectiveOperationException{return Float.floatToRawIntBits(f(a,n).getFloat(a));}
    static int by(Object a,String n)throws ReflectiveOperationException{return f(a,n).getByte(a)&255;}
    record Owner(Object resource,Object levels,Object chunk,Object group,Object slot,int x,int y,int lo,int hi,int index,int w,int h,int scale) {
        boolean same(Owner a){return a!=null&&resource==a.resource&&levels==a.levels&&chunk==a.chunk&&group==a.group&&slot==a.slot&&x==a.x&&y==a.y&&lo==a.lo&&hi==a.hi&&index==a.index&&w==a.w&&h==a.h&&scale==a.scale;}
    }
    record Snapshot(byte[] flags,long[] occlusion,Object[] squares,int[] cut,int[] light,Object[][] side) {
        static boolean refs(Object[] a,Object[] b){if(a.length!=b.length)return false;for(int j=0;j<a.length;j++)if(a[j]!=b[j])return false;return true;}
        int delta(Snapshot s){int d=0;if(!Arrays.equals(flags,s.flags)||!refs(squares,s.squares))d|=1;if(!Arrays.equals(occlusion,s.occlusion)||!Arrays.equals(cut,s.cut))d|=2;if(!Arrays.equals(light,s.light))d|=4;for(int j=0;j<side.length;j++)if(!refs(side[j],s.side[j])){d|=8;break;}return d;}
    }
    static final class Baseline {
        final Owner owner;final Snapshot snapshot;long flags;int causes;
        Baseline(Owner owner,Snapshot snapshot){this.owner=owner;this.snapshot=snapshot;}
    }
    private static final IdentityHashMap<Object,Baseline[]> pending=new IdentityHashMap<>();
    private static Baseline removeBase(Object r){Baseline old=bases.remove(r);if(old!=null){Baseline[] slots=pending.get(old.owner.group);if(slots!=null){slots[old.owner.scale-1]=null;if(slots[0]==null&&slots[1]==null)pending.remove(old.owner.group);}}return old;}
    private static void putBase(Baseline v){bases.put(v.owner.resource,v);pending.computeIfAbsent(v.owner.group,g->new Baseline[2])[v.owner.scale-1]=v;}
    private static void clearBases(){bases.clear();pending.clear();}
    private static long datumOnlyCompared,datumOnlyMatched,mixedDatumCompared,unattributedCompared;
    private static final long[] datumSide=new long[2],datumSideMatched=new long[2],datumDelta=new long[16];
    static final class Flight {final Owner owner;final Snapshot before;final long reasons;final Baseline old;boolean dirtied;Flight(Owner o,Snapshot s,long r,Baseline old){owner=o;before=s;reasons=r;this.old=old;}}
    private static final IdentityHashMap<Object,Baseline> bases=new IdentityHashMap<>();
    private static final IdentityHashMap<Object,Flight> flights=new IdentityHashMap<>();
    private static final IdentityHashMap<Object,Flight> byGroup=new IdentityHashMap<>();
    private static final long[] deltas=new long[16];
    private static long frames,starts,sampled,compared,unstable,unknown,scopeSkipped,budgetSkipped,matched,presentationCandidates,nanos;
    private static int frameSamples;
    private static long ownerThread=-1;
    private static boolean enabled=true;
    static Owner owner(Object r)throws ReflectiveOperationException{
        Object l=o(r,"renderLevels"),c=o(r,"chunk");if(l==null||c==null||o(l,"chunk")!=c||i(l,"playerIndex")!=0)return null;
        int lo=i(r,"minLevel"),base=Math.floorDiv(lo,2)*2,hi=Math.min(base+1,i(c,"maxLevel"));if(base< -32||base>30||lo!=Math.max(base,i(c,"minLevel"))||hi<lo)return null;
        Object g=((Object[])o(l,"fbos"))[(base+32)/2];int scale=b(r,"highRes")?2:1;Object s=((Object[])o(g,"zoomInfo"))[scale-1];
        if(i(g,"minLevel")!=base||o(s,"renderChunk")!=r||!b(g,"onScreen"))return null;
        return new Owner(r,l,c,g,s,i(c,"wx"),i(c,"wy"),lo,hi,i(r,"index"),i(r,"w"),i(r,"h"),scale);
    }
    static Snapshot snapshot(Owner a)throws ReflectiveOperationException{
        int count=(a.hi-a.lo+1)*64;byte[] flags=new byte[count];long[] occ=new long[a.hi-a.lo+1];Object[] sqs=new Object[count];int[] cut=new int[count*2],light=new int[count*STRIDE];
        Object[][] nativeSquares=(Object[][])o(a.chunk,"squares");int min=i(a.chunk,"minLevel");Object data=o(o(a.chunk,"cutawayData"),"levelData");
        for(int z=a.lo;z<=a.hi;z++){
            int level=z-a.lo;Object d=MAP_GET.get(data.getClass()).invoke(data,z+32);if(d==null)throw new IllegalStateException("missing existing cutaway data");
            byte[] fs=((byte[][])o(d,"squareFlags"))[0];if(fs.length!=64)throw new IllegalStateException("flags length");System.arraycopy(fs,0,flags,level*64,64);occ[level]=((long[])o(d,"occludingSquares"))[0];
            Object[] row=nativeSquares[z-min];if(row.length!=64)throw new IllegalStateException("square count");
            for(int j=0;j<64;j++){
                int n=level*64+j;Object q=row[j];sqs[n]=q;if(q==null)continue;
                cut[n*2]=((byte[])o(q,"playerCutawayFlags"))[0]&255;cut[n*2+1]=((byte[])o(q,"targetPlayerCutawayFlags"))[0]&255;
                Object l=((Object[])o(q,"lighting"))[0],color=((Object[])o(q,"lightInfo"))[0];int k=n*STRIDE;
                if(l==null||color==null){light[k]=-1;continue;}
                if(!l.getClass().getName().equals("zombie.iso.LightingJNI$JNILighting")||o(l,"lightInfo")!=color)throw new IllegalStateException("unsupported lighting representation");
                light[k]=by(l,"vis");light[k+1]=fl(l,"cacheDarkMulti");light[k+2]=fl(l,"cacheTargetDarkMulti");light[k+3]=i(l,"lightLevel");
                light[k+4]=fl(color,"r");light[k+5]=fl(color,"g");light[k+6]=fl(color,"b");light[k+7]=fl(color,"a");int[] v=(int[])o(l,"cacheVertLight");if(v.length!=8)throw new IllegalStateException("vertex count");System.arraycopy(v,0,light,k+8,8);
            }
        }
        Object[][] side=new Object[LISTS.length][];for(int j=0;j<side.length;j++){List<?> list=(List<?>)o(a.group,LISTS[j]);if(list.size()>128)throw new IllegalStateException("side list bound");side[j]=list.toArray();}
        return new Snapshot(flags,occ,sqs,cut,light,side);
    }
    public static synchronized void start(Object r,boolean clear){if(!enabled||!clear)return;long t=System.nanoTime();starts++;Baseline prior=removeBase(r);try{
        long thread=Thread.currentThread().getId();if(ownerThread==-1)ownerThread=thread;if(ownerThread!=thread){enabled=false;reset();return;}
        Owner a=owner(r);if(a==null){unknown++;return;} // stable coordinate sample, not a census
        if(Math.floorMod(a.x*31+a.y*17+a.lo*13+a.scale,8)!=0){scopeSkipped++;return;}
        if(frameSamples>=PER_FRAME||flights.size()>=PER_FRAME){budgetSkipped++;return;}frameSamples++;
        Snapshot s=snapshot(a);if(byGroup.containsKey(a.group)){unknown++;return;}Flight flight=new Flight(a,s,f(a.slot,"dirtyFlags").getLong(a.slot),prior);flights.put(r,flight);byGroup.put(a.group,flight);sampled++;
    }catch(Exception|LinkageError e){unknown++;}finally{nanos+=System.nanoTime()-t;}}
    public static synchronized void dirty(Object g,long reason){int c=Cause.dirty(reason);Flight f=byGroup.get(g);if(f!=null)f.dirtied=true;
        Baseline[] slots=pending.get(g);if(slots!=null)for(Baseline b:slots)if(b!=null){b.flags|=reason;b.causes|=c;}}
    public static synchronized void end(Object r){Flight f=flights.remove(r);if(f==null)return;byGroup.remove(f.owner.group);long t=System.nanoTime();try{
        Owner a=owner(r);if(!f.owner.same(a)||b(a.slot,"dirty")||f.dirtied){unstable++;return;}
        Snapshot after=snapshot(a);int changedDuring=f.before.delta(after); // side data is rebuilt by design; all other observed input must stay stable
        if((changedDuring&7)!=0){unstable++;return;}
        if(f.old!=null&&f.old.owner.same(a)){int diff=f.old.snapshot.delta(f.before)|f.old.snapshot.delta(after);compared++;deltas[diff]++;
            boolean datumOnly=f.old.causes==Cause.DATUM&&f.old.flags==2048L&&f.reasons==2048L;
            if(datumOnly){int side=a.lo<0?0:1;datumOnlyCompared++;datumSide[side]++;datumDelta[diff]++;if(diff==0){datumOnlyMatched++;datumSideMatched[side]++;}}
            else if((f.old.causes&Cause.DATUM)!=0)mixedDatumCompared++;
            else if(f.old.causes==0||f.old.flags!=f.reasons)unattributedCompared++;
            if(diff==0){matched++;if(f.reasons!=0&&(f.reasons&~(1024L|2048L))==0)presentationCandidates++;}}
        if(bases.size()>=CAP)clearBases();putBase(new Baseline(a,after));
    }catch(Exception|LinkageError e){unknown++;}finally{nanos+=System.nanoTime()-t;}}
    public static synchronized void release(Object r){removeBase(r);Flight f=flights.remove(r);if(f!=null)byGroup.remove(f.owner.group);}
    public static synchronized void reset(){clearBases();flights.clear();byGroup.clear();frameSamples=0;ownerThread=-1;}
    public static synchronized void frame(){frameSamples=0;if(++frames%300==0)System.out.println("[CV_C1D] "+summary());}
    public static synchronized String summary(){return "enabled="+enabled+" starts="+starts+" sampled="+sampled+" compared="+compared+" matched="+matched+" presentationCandidates="+presentationCandidates+" unstable="+unstable+" unknown="+unknown+" scopeSkipped="+scopeSkipped+" budgetSkipped="+budgetSkipped+" tracked="+bases.size()+" probeNs="+nanos+" delta="+Arrays.toString(deltas)+" datumOnlyCompared="+datumOnlyCompared+" datumOnlyMatched="+datumOnlyMatched+" mixedDatumCompared="+mixedDatumCompared+" unattributedCompared="+unattributedCompared+" datumSide="+Arrays.toString(datumSide)+" datumSideMatched="+Arrays.toString(datumSideMatched)+" datumDelta="+Arrays.toString(datumDelta)+Cause.summary();}
}
