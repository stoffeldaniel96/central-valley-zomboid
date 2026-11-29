package cvterrain.visprofile;

import java.io.*;
import java.lang.reflect.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.zip.GZIPOutputStream;

/** Opt-in bounded CPU trace. No engine writes, lazy lighting getters, GL calls or per-event I/O. */
public final class Trace {
    public static final int FRAME=1, TILES=2, PREPARE=3, PREPARE_GROUP=4, LIGHT=5, LIGHT_LEVEL=6,
        INVALIDATE=7, CACHE_START=8, CACHE_END=9, RENDER_START=10, RENDER_END=11,
        COMPOSE=12, COMPOSE_CHUNK=13, LIGHT_CYCLE=14, LIGHT_PUBLISH=15, ROOMS=16,
        BLACKOUT=17, CUTAWAY=18, OCCLUSION=19, POLY_QUEUE=20, POLY_CALC=21,
        POLY_DIRTY=22, POLY_RECREATE=23, POLY_RENDER=24, POST_RENDER=25, RENDER_STEP=26,
        COULD_CHANGE=27, ACTOR_LOS=28, ONE_LEVEL=29, FREE_FBO=30, LIGHT_SAMPLE=31,
        POSE=32, FACING=33, LIGHT_STATE=34, PLAYER_ROOM=35, OCCLUDED_ROOMS=36,
        CACHE_ATTEMPT=37, ACTOR_POSE=38;
    public static final String[] NAMES={"unused","frame","tiles","prepare","prepare_group","lighting","lighting_level",
        "invalidate","cache_start","cache_end","render_start","render_end","compose","compose_chunk","lighting_cycle",
        "lighting_publish","rooms","blackout","cutaway","occlusion","polygon_queue","polygon_calc","polygon_dirty",
        "polygon_recreate","polygon_render","post_render","render_step","could_change","actor_los","one_level","free_fbo",
        "light_sample","pose","facing","light_state","player_room","occluded_rooms","cache_attempt","actor_pose"};
    static final int LIMIT=6, MAIN_CAP=1_048_576, OTHER_CAP=131_072;
    static final StackWalker WALKER=StackWalker.getInstance();
    static volatile Capture active;
    static volatile boolean started;
    static final ThreadLocal<Buffer> LOCAL=new ThreadLocal<>();
    static final ThreadLocal<Capture> REFUSED=new ThreadLocal<>();
    static final ThreadLocal<Sample> SAMPLE=ThreadLocal.withInitial(Sample::new);
    static final int NA=Integer.MIN_VALUE; public static final int NA_PUBLIC=NA;
    static ClassLoader loader;
    static Path root;
    static final ClassValue<Map<String,Field>> FIELDS=new ClassValue<>() {
        protected Map<String,Field> computeValue(Class<?> c) {Map<String,Field> m=new HashMap<>();
            for(Class<?> k=c;k!=null;k=k.getSuperclass()) for(Field f:k.getDeclaredFields()) {
                try{f.setAccessible(true);m.putIfAbsent(f.getName(),f);}catch(RuntimeException ignored){}
            }return m;}
    };
    static Field field(Class<?> c,String n)throws ReflectiveOperationException {Field f=FIELDS.get(c).get(n);if(f==null)throw new NoSuchFieldException(c.getName()+"."+n);return f;}
    static Object obj(Object o,String n)throws ReflectiveOperationException{return field(o.getClass(),n).get(o);}
    static int i(Object o,String n)throws ReflectiveOperationException{return field(o.getClass(),n).getInt(o);}
    static float f(Object o,String n)throws ReflectiveOperationException{return field(o.getClass(),n).getFloat(o);}
    static Object staticField(String c,String n)throws ReflectiveOperationException{return field(Class.forName(c,false,loader),n).get(null);}
    static int bits(float x){return Float.floatToRawIntBits(x);}
    // Native calculateMinLevel(int): negative level pairs (-2,-1), (-4,-3), etc.
    public static int group(int z){return Math.floorDiv(z,2)*2;}
    static final class Buffer {
        final Capture owner; final long tid; final String name; final int cap;
        final long[] time,duration,arg; final int[] kind,x,y,z,p,extra;
        volatile int published; volatile long dropped; volatile long errors;
        Buffer(Capture c,int cap){owner=c;this.cap=cap;Thread t=Thread.currentThread();tid=t.getId();name=t.getName();
            time=new long[cap];duration=new long[cap];arg=new long[cap];kind=new int[cap];x=new int[cap];y=new int[cap];z=new int[cap];p=new int[cap];extra=new int[cap];}
        void add(long t,long d,int k,int xx,int yy,int zz,int pp,long a,int e){int n=published;if(n>=cap){dropped++;return;}time[n]=t;duration[n]=d;kind[n]=k;x[n]=xx;y[n]=yy;z[n]=zz;p[n]=pp;arg[n]=a;extra[n]=e;published=n+1;}
    }
    static final class Capture {
        final long start,end; final String label; final boolean deep,callers; final List<Buffer> buffers=new ArrayList<>();
        final Map<String,String> options=new LinkedHashMap<>(); volatile long refusedThreads; volatile boolean optionsDone; boolean largeAssigned;
        Capture(String label,long start,long duration,boolean deep,boolean callers){this.label=label;this.start=start;end=start+duration;this.deep=deep;this.callers=callers;}
        synchronized Buffer register(){if(buffers.size()>=LIMIT){refusedThreads++;return null;}String n=Thread.currentThread().getName().toLowerCase(Locale.ROOT);
            boolean large=!largeAssigned&&!n.contains("lighting")&&!n.contains("render");if(large)largeAssigned=true;Buffer b=new Buffer(this,large?MAIN_CAP:OTHER_CAP);buffers.add(b);return b;}
        synchronized List<Buffer> snapshot(){return List.copyOf(buffers);}
    }
    // Marks are method-local ByteBuddy advice locals; zero denotes inactive.
    public static long mark(){Capture c=active;if(c==null)return 0L;long n=System.nanoTime();return n>=c.start&&n<c.end?n:0L;}
    static Buffer buffer(Capture c){if(REFUSED.get()==c)return null;Buffer b=LOCAL.get();if(b==null||b.owner!=c){b=c.register();if(b!=null)LOCAL.set(b);else REFUSED.set(c);}return b;}
    static void record(long t,int k,int x,int y,int z,int p,long a,int e){if(t==0)return;Capture c=active;if(c==null||t<c.start||t>=c.end)return;long end=System.nanoTime();if(end>c.end)return;
        Buffer b=buffer(c);if(b!=null)b.add(t-c.start,end-t,k,x,y,z,p,a,e);}
    static void point(long t,int k,int x,int y,int z,int p,long a,int e){if(t==0)return;Capture c=active;if(c==null||t<c.start||t>=c.end)return;Buffer b=buffer(c);if(b!=null)b.add(t-c.start,0,k,x,y,z,p,a,e);}
    static void error(long t){Capture c=active;if(t!=0&&c!=null){Buffer b=buffer(c);if(b!=null)b.errors++;}}
    public static void span(long t,int k){record(t,k,NA,NA,NA,NA,0,0);}
    public static void player(long t,int k,int player,int flag){record(t,k,NA,NA,NA,player,0,flag);}
    public static void flag(long t,int k,boolean value){record(t,k,NA,NA,NA,NA,0,value?1:0);}
    public static void chunk(long t,int k,Object chunk,int z,int player,int flag){if(t==0)return;try{record(t,k,i(chunk,"wx"),i(chunk,"wy"),z,player,0,flag);}catch(Exception|LinkageError e){error(t);}}
    public static void dirty(Object levels,int z,long reason){long t=mark();if(t==0)return;try{Object c=obj(levels,"chunk");int p=i(levels,"playerIndex");
        // Reason 2048 is shared. Optional bounded stack attribution, with its probe cost recorded.
        Capture cap=active;int source=0;
        if(cap!=null&&cap.callers&&(reason&2048L)!=0)source=WALKER.walk(st->st.limit(24).anyMatch(fr->fr.getClassName().equals("cvterrain.m2view.VisibilityRefresh")&&fr.getMethodName().equals("dirty")))?1:2;
        record(t,INVALIDATE,i(c,"wx"),i(c,"wy"),group(z),p,reason,source);
    }catch(Exception|LinkageError e){error(t);}}
    public static void cache(long t,int k,Object fbo,boolean clear){if(t==0)return;try{Object c=obj(fbo,"chunk"),levels=obj(fbo,"renderLevels");
        record(t,k,c==null?NA:i(c,"wx"),c==null?NA:i(c,"wy"),i(fbo,"minLevel"),levels==null?NA:i(levels,"playerIndex"),i(fbo,"index"),clear?1:0);
    }catch(Exception|LinkageError e){error(t);}}
    public static void could(Object sq){long t=mark();if(t==0)return;try{point(t,COULD_CHANGE,i(sq,"x"),i(sq,"y"),i(sq,"z"),NA,0,obj(sq,"room")==null?0:1);}catch(Exception|LinkageError e){error(t);}}
    public static void frameStart(long t){if(t==0)return;Capture c=active;if(c==null)return;try{
        if(!c.optionsDone){readOptions(c);c.optionsDone=true;}
        Object s=staticField("zombie.iso.IsoCamera","frameState");int p=i(s,"playerIndex"), frame=i(s,"frameCount");
        point(t,POSE,bits(f(s,"camCharacterX")),bits(f(s,"camCharacterY")),bits(f(s,"camCharacterZ")),p,frame,obj(s,"camCharacterRoom")==null?0:1);
        Object a=obj(s,"camCharacter"),square=obj(s,"camCharacterSquare");
        if(a!=null)point(t,ACTOR_POSE,bits(f(a,"x")),bits(f(a,"y")),bits(f(a,"z")),p,frame,square==null?NA:i(square,"z"));
        Object dir=a==null?null:obj(a,"forwardDirection");
        point(t,FACING,dir==null?NA:bits(f(dir,"x")),dir==null?NA:bits(f(dir,"y")),bits(f(s,"zoom")),p,frame,field(s.getClass(),"paused").getBoolean(s)?1:0);
        int[] counts=(int[])staticField("zombie.iso.LightingJNI","updateCounter");Object[] rooms=(Object[])staticField("zombie.iso.LightingJNI","visibleRooms");
        point(t,LIGHT_STATE,NA,NA,NA,p,counts[p],((List<?>)rooms[p]).size());
    }catch(Exception|LinkageError e){error(t);}}
    static void readOptions(Capture c){try{Object opts=staticField("zombie.debug.DebugOptions","instance"),fbo=obj(opts,"fboRenderChunk");
        for(String n:new String[]{"renderVisionPolygon","combinedFbo","depthTestAll","updateSquareLightInfo","nolighting","lightingSplitUpdate","renderChunkTextures","highResChunkTextures"})option(c,fbo,n);
        option(c,opts,"useNewVisibility");
        c.options.put("lightingFps",String.valueOf(staticField("zombie.core.PerformanceSettings","lightingFps")));
        c.options.put("runtime",System.getProperty("java.version"));
    }catch(Exception|LinkageError e){c.options.put("option_error",e.toString());}}
    static void option(Capture c,Object o,String n){try{Object v=obj(o,n);c.options.put(n,String.valueOf(v.getClass().getMethod("getValue").invoke(v)));}catch(Exception|LinkageError e){c.options.put(n,"unavailable:"+e.getClass().getSimpleName());}}
    // Optional sparse observations of existing native visibility state; no getter calls that trigger updates.
    static final class Sample {long seq,t;byte before;Object self;}
    public static void lightEnter(Object self){Capture c=active;if(c==null||!c.deep)return;Sample s=SAMPLE.get();s.t=0;long seq=++s.seq;
        if((seq*0x9E3779B97F4A7C15L>>>58)!=0)return;long t=mark();if(t==0)return;try{s.before=field(self.getClass(),"vis").getByte(self);s.self=self;s.t=t;}catch(Exception|LinkageError e){error(t);}}
    public static void lightExit(Object self){Capture c=active;if(c==null||!c.deep)return;Sample s=SAMPLE.get();long t=s.t;s.t=0;if(t==0||s.self!=self)return;try{byte after=field(self.getClass(),"vis").getByte(self);Object q=obj(self,"square");
        point(t,LIGHT_SAMPLE,i(q,"x"),i(q,"y"),i(q,"z"),i(self,"playerIndex"),(s.before&255L)|((after&255L)<<8),obj(q,"room")==null?0:1);
    }catch(Exception|LinkageError e){error(t);}finally{s.self=null;}}
    public static synchronized void start(ClassLoader cl){if(started)return;started=true;loader=cl;root=Path.of(System.getProperty("user.home"),"Zomboid","CV_visibility_profile");Thread t=new Thread(Trace::control,"CV-visibility-profile-control");t.setDaemon(true);t.start();}
    static void control(){try{Files.createDirectories(root);System.out.println("[CV_VIS_PROFILE] ready; request: "+root.resolve("capture.request"));
        for(;;){Path request=root.resolve("capture.request");if(!Files.exists(request)){Thread.sleep(250);continue;}String req=Files.readString(request).trim();Files.delete(request);
            String[] a=req.split("\\s+");if(a.length<1||!a[0].matches("[A-Za-z0-9_-]{1,40}")){System.out.println("[CV_VIS_PROFILE] refused invalid label");continue;}
            boolean deep=Arrays.asList(a).contains("deep"),callers=Arrays.asList(a).contains("callers");System.out.println("[CV_VIS_PROFILE] armed "+a[0]+"; 5 seconds to focus game");Thread.sleep(5000);
            long start=System.nanoTime();Capture c=new Capture(a[0],start,35_000_000_000L,deep,callers);active=c;System.out.println("[CV_VIS_PROFILE] start "+c.label);
            Thread.sleep(35000);active=null;Thread.sleep(500);write(c);}
    }catch(Exception e){active=null;System.err.println("[CV_VIS_PROFILE] controller stopped: "+e);}}
    static void write(Capture c)throws IOException {String name=c.label+"_"+System.currentTimeMillis();Path data=root.resolve(name+".csv.gz"),meta=root.resolve(name+".txt");
        try(BufferedWriter w=new BufferedWriter(new OutputStreamWriter(new GZIPOutputStream(Files.newOutputStream(data)),StandardCharsets.UTF_8),65536)){
            w.write("thread_id,time_ns,duration_ns,event,x,y,z,player,arg,extra\n");
            for(Buffer b:c.snapshot()){int count=b.published;for(int n=0;n<count;n++){w.write(b.tid+","+b.time[n]+","+b.duration[n]+","+NAMES[b.kind[n]]+","+b.x[n]+","+b.y[n]+","+b.z[n]+","+b.p[n]+","+b.arg[n]+","+b.extra[n]+"\n");}}}
        try(BufferedWriter w=Files.newBufferedWriter(meta)){w.write("format=1\nlabel="+c.label+"\nduration_ns="+(c.end-c.start)+"\ndeep="+c.deep+"\ncallers="+c.callers+"\nrefused_threads="+c.refusedThreads+"\n");
            for(var e:c.options.entrySet())w.write(e.getKey()+"="+e.getValue()+"\n");
            for(Buffer b:c.snapshot())w.write("thread="+b.tid+" name="+b.name+" events="+b.published+" dropped="+b.dropped+" errors="+b.errors+"\n");}
        long frames=0; for(Buffer b:c.snapshot()) for(int n=0;n<b.published;n++) if(b.kind[n]==FRAME) frames++;
        if(frames<2) System.err.println("[CV_VIS_PROFILE] INVALID capture: fewer than two frame events; do not use "+data+"; "+meta);
        else System.out.println("[CV_VIS_PROFILE] complete frames="+frames+" "+data+"; "+meta);
    }
}
