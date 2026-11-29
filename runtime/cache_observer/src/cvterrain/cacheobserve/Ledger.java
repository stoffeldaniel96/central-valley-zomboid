package cvterrain.cacheobserve;

import java.util.*;

/** Shadow state only: a matching CPU submission is not proof of GPU completion or equivalent content. */
public final class Ledger {
    public record Key(int player,int x,int y,int group,int scale) {}
    public record State(long owner,Key key,long revision,long submittedRevision,long reasons,boolean building,boolean nativeClean,boolean submissionMatches) {}
    private static final class Group { final Entry[] slots=new Entry[2]; }
    private static final class Entry {
        final Object resource,group; final Key key; final long owner;
        long revision=1, submittedRevision=0, startRevision=0, reasons;
        boolean building,nativeClean;
        Entry(Object r,Object g,Key k,long o){resource=r;group=g;key=k;owner=o;}
    }
    private final IdentityHashMap<Object,Group> groups=new IdentityHashMap<>();
    private final IdentityHashMap<Object,Entry> resources=new IdentityHashMap<>();
    private final int limit;
    private long serial,attach,release,dirty,side,starts,ends,matched,stale,reuse,misses;
    private boolean failed;
    public Ledger(int limit){if(limit<1)throw new IllegalArgumentException();this.limit=limit;}
    public boolean healthy(){return !failed;}
    public void fail(){failed=true;groups.clear();resources.clear();}
    public State state(Object r){Entry e=resources.get(r);return e==null?null:new State(e.owner,e.key,e.revision,e.submittedRevision,e.reasons,e.building,e.nativeClean,!e.building&&e.nativeClean&&e.submittedRevision==e.revision);}
    public long attach(Object r,Object g,Key k,boolean nativeDirty,long flags){
        if(failed)return 0;if(r==null||g==null||k.scale()<1||k.scale()>2){fail();return 0;}
        Entry e=resources.get(r);Group group=groups.get(g);int slot=k.scale()-1;
        if(e!=null){if(e.group!=g||!e.key.equals(k)||group==null||group.slots[slot]!=e){fail();return 0;}
            e.nativeClean=!nativeDirty; // A native clean flag alone never advances the observed submission revision.
            if(nativeDirty){e.reasons|=flags;if(e.submittedRevision==e.revision)e.revision++;}
            else if(!e.building&&e.submittedRevision==e.revision)reuse++;
            return e.owner;}
        if(resources.size()>=limit||(group!=null&&group.slots[slot]!=null)){fail();return 0;}
        if(group==null){group=new Group();groups.put(g,group);}e=new Entry(r,g,k,++serial);e.nativeClean=!nativeDirty;e.reasons=flags;group.slots[slot]=e;resources.put(r,e);attach++;return e.owner;
    }
    public void dirty(Object g,long reasons){if(failed)return;dirty++;Group group=groups.get(g);if(group!=null)for(Entry e:group.slots)if(e!=null){e.revision++;e.reasons|=reasons;e.nativeClean=false;}}
    /** Explicit build-time clear is expected for the active slot only; the other slot shares those lists. */
    public void sideClear(Object g,boolean buildClear){if(failed)return;side++;Group group=groups.get(g);if(group!=null)for(Entry e:group.slots)if(e!=null&&(!buildClear||!e.building))e.revision++;}
    public void start(Object r){if(failed)return;Entry e=resources.get(r);if(e==null){misses++;return;}if(e.building){fail();return;}starts++;e.building=true;e.startRevision=e.revision;}
    public void end(Object r,boolean nativeDirty){if(failed)return;Entry e=resources.get(r);if(e==null||!e.building){misses++;return;}ends++;e.building=false;e.nativeClean=!nativeDirty;if(e.startRevision==e.revision&&!nativeDirty){e.submittedRevision=e.revision;e.reasons=0;matched++;}else stale++;}
    public void release(Object r){if(failed)return;Entry e=resources.remove(r);if(e==null)return;release++;Group g=groups.get(e.group);g.slots[e.key.scale()-1]=null;if(g.slots[0]==null&&g.slots[1]==null)groups.remove(e.group);}
    public void reset(){groups.clear();resources.clear();}
    public String summary(){return "healthy="+!failed+" slots="+resources.size()+" attach="+attach+" release="+release+" dirty="+dirty+" side="+side+" starts="+starts+" ends="+ends+" matched="+matched+" stale="+stale+" cleanLookups="+reuse+" misses="+misses;}
}
