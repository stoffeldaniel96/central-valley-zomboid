package cvterrain.cache;

import java.util.*;

/** Render-thread-owner policy; engine adapter must serialize observations and publish color/depth atomically. */
public final class DemandCache {
    public enum Change { EQUIVALENT, GEOMETRY, MATERIAL, LIGHTING, PRESENTATION, CONFIGURATION, UNKNOWN, FORCE }
    public enum Demand { HIDDEN, PREDICTED, REQUIRED }
    public record Key(int player, int x, int y, int group, int scale) {}
    public record Ticket(Key key, long owner, long revision, long serial) {}
    public record Anchor(int x, int y, int z) {
        public Anchor follow(int x, int y, int z, int xyDeadband, int zDeadband) {
            if (xyDeadband < 0 || zDeadband < 0) throw new IllegalArgumentException();
            return new Anchor(Math.abs((long)x-this.x)>xyDeadband?x:this.x,
                Math.abs((long)y-this.y)>xyDeadband?y:this.y,
                Math.abs((long)z-this.z)>zDeadband?z:this.z);
        }
    }
    public record Work(Ticket ticket, long reasons, long costUs, boolean mandatory) {}
    public record Release(Key key, long owner) {}
    public record Plan(List<Work> work, List<Release> evict, List<Key> blocked, long estimatedUs,
                       long residentBytes, boolean overBudget) {}
    public record State(boolean valid, boolean pending, boolean building, long reasons, long bytes, Demand demand) {}
    private static final class Entry {
        final Key key; final long owner;
        long revision=1, built=0, reasons, bytes, lastUse, pendingSince, costUs=100, deadline=Long.MAX_VALUE;
        boolean forced; Ticket flight; Demand demand=Demand.HIDDEN; double aim;
        Entry(Key key,long owner,long frame) {this.key=key;this.owner=owner;lastUse=pendingSince=frame;}
        boolean valid(){return built==revision&&bytes>0&&!forced;}
    }
    private final Map<Key,Entry> entries=new HashMap<>();
    private final long byteBudget; private final int entryBudget, xyRadius, zRadius;
    private long frame, nextOwner, nextSerial;
    public DemandCache(long byteBudget,int entryBudget,int xyRadius,int zRadius) {
        if(byteBudget<1||entryBudget<1||xyRadius<0||zRadius<0)throw new IllegalArgumentException();
        this.byteBudget=byteBudget;this.entryBudget=entryBudget;this.xyRadius=xyRadius;this.zRadius=zRadius;
    }
    public void advance(long frame){if(frame<this.frame)throw new IllegalArgumentException("nonmonotonic frame");this.frame=frame;}
    /** A new native owner is never assumed equivalent to the previous pooled resource. */
    public long attach(Key k){Objects.requireNonNull(k);if(entries.containsKey(k))throw new IllegalStateException("detach old owner first");Entry e=new Entry(k,++nextOwner,frame);entries.put(k,e);return e.owner;}
    public boolean detach(Key k,long owner){Entry e=entries.get(k);return e!=null&&e.owner==owner&&entries.remove(k,e);}
    private Entry get(Key k,long owner){Entry e=entries.get(k);if(e==null||e.owner!=owner)throw new IllegalStateException("owner mismatch");return e;}
    /** EQUIVALENT requires affirmative proof for every dependency, not just lack of a mutation event. */
    public void request(Key k,long owner,long reasons,Change change){Entry e=get(k,owner);Objects.requireNonNull(change);
        if(change==Change.EQUIVALENT)return; // Never clears an older unresolved change.
        if(e.valid())e.pendingSince=frame;
        e.revision=Math.incrementExact(e.revision);e.reasons|=reasons;
        if(change==Change.FORCE||change==Change.CONFIGURATION)e.forced=true;
    }
    /** Current presentation need includes occluders/remembered scenery; predictions never reveal actors. */
    public void demand(Key k,long owner,Demand demand,long deadline,double aim){Entry e=get(k,owner);e.demand=Objects.requireNonNull(demand);
        if(!Double.isFinite(aim))throw new IllegalArgumentException("aim");e.deadline=deadline;e.aim=aim;
        if(demand==Demand.REQUIRED)e.lastUse=frame;
    }
    public void estimate(Key k,long owner,long costUs){if(costUs<1)throw new IllegalArgumentException();get(k,owner).costUs=costUs;}
    public State state(Key k,long owner){Entry e=get(k,owner);return new State(e.valid(),!e.valid(),e.flight!=null,e.reasons,e.bytes,e.demand);}
    public boolean canPresent(Key k,long owner){Entry e=entries.get(k);return e!=null&&e.owner==owner&&e.valid()&&e.flight==null;}
    private boolean inside(Key k,Anchor a){return Math.abs((long)k.x-a.x)<=xyRadius&&Math.abs((long)k.y-a.y)<=xyRadius&&Math.abs((long)k.group-a.z)<=zRadius;}
    private static int priority(Entry e){return e.forced?0:e.demand==Demand.REQUIRED?1:e.demand==Demand.PREDICTED?2:3;}
    private static final Comparator<Entry> KEY=Comparator.comparingInt((Entry e)->e.key.player).thenComparingInt(e->e.key.x).thenComparingInt(e->e.key.y).thenComparingInt(e->e.key.group).thenComparingInt(e->e.key.scale);
    /** Budget applies to optional work, not mandatory correctness. The returned blocked set must not be presented.
     * Residency budget is a soft ceiling on retained content, not a GPU allocator. Required/in-flight work may exceed it.
     * The adapter must validate native owner and fence before releasing; this policy only drops its own record. */
    public Plan plan(Anchor anchor,long optionalUs){Objects.requireNonNull(anchor);if(optionalUs<0)throw new IllegalArgumentException();
        List<Release> evict=new ArrayList<>();List<Key> blocked=new ArrayList<>();List<Work> work=new ArrayList<>();long used=0,optional=0;
        List<Entry> cold=entries.values().stream().filter(e->e.demand==Demand.HIDDEN&&!e.forced&&e.flight==null)
            .sorted(Comparator.comparing((Entry e)->inside(e.key,anchor)).thenComparingLong(e->e.lastUse).thenComparing(KEY)).toList();
        long bytes=entries.values().stream().mapToLong(e->e.bytes).sum();
        for(Entry e:cold)if(!inside(e.key,anchor)||bytes>byteBudget||entries.size()>entryBudget){entries.remove(e.key);evict.add(new Release(e.key,e.owner));bytes-=e.bytes;}
        List<Entry> ready=entries.values().stream().filter(e->!e.valid()&&e.flight==null&&(e.forced||e.demand!=Demand.HIDDEN))
            .sorted(Comparator.comparingInt(DemandCache::priority).thenComparingLong(e->e.deadline).thenComparingLong(e->e.pendingSince).thenComparingDouble(e->e.aim).thenComparing(KEY)).toList();
        for(Entry e:ready){boolean mandatory=priority(e)<2;
            if(!mandatory&&e.costUs>optionalUs-optional)continue;
            if(!mandatory)optional+=e.costUs;
            Ticket t=new Ticket(e.key,e.owner,e.revision,++nextSerial);e.flight=t;
            work.add(new Work(t,e.reasons,e.costUs,mandatory));used=Math.addExact(used,e.costUs);
        }
        entries.values().stream().filter(e->e.demand==Demand.REQUIRED&&!e.valid()).sorted(KEY).forEach(e->blocked.add(e.key));
        return new Plan(List.copyOf(work),List.copyOf(evict),List.copyOf(blocked),used,bytes,bytes>byteBudget||entries.size()>entryBudget);
    }
    /** Call only after successful native build with matching color/depth and side data; reject stale completions. */
    public boolean complete(Ticket t,long bytes,long actualUs){Objects.requireNonNull(t);if(bytes<1||actualUs<1)throw new IllegalArgumentException();Entry e=entries.get(t.key);
        if(e==null||e.owner!=t.owner||!t.equals(e.flight))return false;
        e.flight=null;e.costUs=actualUs;
        if(e.revision!=t.revision)return false;
        e.built=t.revision;e.bytes=bytes;e.reasons=0;e.forced=false;e.lastUse=frame;return true;
    }
    public boolean cancel(Ticket t){Entry e=entries.get(t.key);if(e==null||!t.equals(e.flight))return false;e.flight=null;return true;}
    public int size(){return entries.size();}
}
