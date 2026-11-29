package cvterrain.cachediff;

import java.lang.reflect.Field;
import java.util.ArrayDeque;

/** Attribution at the global call boundary, not a stack walk for each dirty group. */
public final class Cause {
    static final int DATUM=1, OTHER_GLOBAL=2, LOCAL=4, UNKNOWN=8;
    private static final String CELL="zombie.iso.fboRenderChunk.FBORenderCell";
    private static final StackWalker WALK=StackWalker.getInstance();
    private static final ThreadLocal<ArrayDeque<Integer>> scopes=new ThreadLocal<>();
    private static Field camera;
    private static long datum,other,unknown,datumGroups,otherGroups,localGroups,unknownGroups;
    public static void init(ClassLoader l)throws ReflectiveOperationException{camera=Class.forName("zombie.iso.IsoCamera",false,l).getField("frameState");}
    static int classify(Object cell,int p){try{
        if(camera==null||p!=0)return UNKNOWN;
        Object c=camera.get(null);if(Audit.i(c,"playerIndex")!=p)return UNKNOWN;
        String caller=WALK.walk(s->s.dropWhile(f->!f.getClassName().equals(CELL)||!f.getMethodName().equals("invalidateAll")).skip(1).findFirst().filter(f->f.getClassName().equals(CELL)).map(StackWalker.StackFrame::getMethodName).orElse(""));
        if(caller.equals("checkPuddlesQualityOption"))return OTHER_GLOBAL;
        if(!caller.equals("renderTilesInternal"))return UNKNOWN;
        Object pp=((Object[])Audit.o(cell,"perPlayerData"))[p];int last=Audit.i(pp,"lastZ");float z=Float.intBitsToFloat(Audit.fl(c,"camCharacterZ"));
        if(!Float.isFinite(z)||z< -32||z>=32||last==Integer.MAX_VALUE||last< -32||last>=32)return UNKNOWN;
        int now=(int)Math.floor(z);
        if((last<0)!=(now<0))return DATUM;
        return last==now?OTHER_GLOBAL:UNKNOWN;
    }catch(Exception|LinkageError e){return UNKNOWN;}}
    public static void enter(Object cell,int p){ArrayDeque<Integer> q=scopes.get();if(q==null){q=new ArrayDeque<>();scopes.set(q);}int cause=q.isEmpty()?classify(cell,p):UNKNOWN;q.push(cause);synchronized(Cause.class){if(cause==DATUM)datum++;else if(cause==OTHER_GLOBAL)other++;else unknown++;}}
    public static void exit(){var q=scopes.get();if(q!=null){if(!q.isEmpty())q.pop();if(q.isEmpty())scopes.remove();}}
    static synchronized int dirty(long reason){var q=scopes.get();int c=q==null||q.isEmpty()?LOCAL:reason==2048L?q.peek():UNKNOWN;
        if(c==DATUM)datumGroups++;else if(c==OTHER_GLOBAL)otherGroups++;else if(c==LOCAL)localGroups++;else unknownGroups++;return c;}
    static synchronized String summary(){return " datumCalls="+datum+" otherGlobalCalls="+other+" unknownGlobalCalls="+unknown+" datumGroups="+datumGroups+" otherGlobalGroups="+otherGroups+" localGroups="+localGroups+" unknownGroups="+unknownGroups;}
}
