package cvterrain.cache;

import static cvterrain.cache.DemandCache.*;

public final class TestDemandCache {
    static int checks;
    static void ok(boolean b){checks++;if(!b)throw new AssertionError("check "+checks);}
    static Key key(int x,int z){return new Key(0,x,0,z,1);}
    static final Anchor ORIGIN=new Anchor(0,0,0);
    static Ticket one(DemandCache c,long budget){var p=c.plan(ORIGIN,budget);ok(p.work().size()==1);return p.work().get(0).ticket();}
    static void warm(DemandCache c,Key k,long o){c.demand(k,o,Demand.REQUIRED,0,0);ok(c.complete(one(c,0),100,100));ok(c.canPresent(k,o));}
    public static void main(String[] args){
        var c=new DemandCache(1000,10,3,3);var a=key(0,0);var b=key(0,-2);long oa=c.attach(a),ob=c.attach(b);
        warm(c,a,oa);c.demand(a,oa,Demand.HIDDEN,0,0);warm(c,b,ob);
        Anchor anchor=ORIGIN;for(int i=1;i<=1000;i++){c.advance(i);anchor=anchor.follow(0,0,i%2==0?0:-1,1,1);ok(anchor.equals(ORIGIN));
            c.demand(a,oa,i%2==0?Demand.REQUIRED:Demand.HIDDEN,i,0);c.demand(b,ob,i%2==1?Demand.REQUIRED:Demand.HIDDEN,i,0);
            c.request(a,oa,2048,Change.EQUIVALENT);c.request(b,ob,2048,Change.EQUIVALENT);ok(c.plan(anchor,0).work().isEmpty());ok(c.canPresent(a,oa)&&c.canPresent(b,ob));}
        c.demand(a,oa,Demand.HIDDEN,0,0);for(int i=0;i<1000;i++)c.request(a,oa,4,Change.GEOMETRY);
        ok(c.plan(ORIGIN,1000).work().isEmpty());ok(!c.canPresent(a,oa));ok(c.state(a,oa).reasons()==4);c.request(a,oa,2048,Change.EQUIVALENT);ok(!c.canPresent(a,oa));
        c.demand(a,oa,Demand.REQUIRED,1001,99);var p=c.plan(ORIGIN,0);ok(p.work().size()==1&&p.work().get(0).mandatory());ok(p.blocked().contains(a));var t=p.work().get(0).ticket();
        c.request(a,oa,32,Change.LIGHTING);ok(!c.complete(t,100,80));ok(!c.canPresent(a,oa));ok(c.state(a,oa).reasons()==36);ok(c.complete(one(c,0),100,80));
        c.request(a,oa,32,Change.EQUIVALENT);ok(c.plan(ORIGIN,0).work().isEmpty());c.request(a,oa,32,Change.LIGHTING);ok(c.complete(one(c,0),100,80));
        c.request(a,oa,2048,Change.UNKNOWN);ok(!c.canPresent(a,oa));ok(c.complete(one(c,0),100,80));
        c.demand(a,oa,Demand.HIDDEN,0,0);c.request(a,oa,0,Change.FORCE);ok(c.complete(one(c,0),100,80));
        c.request(a,oa,1,Change.CONFIGURATION);t=one(c,0);ok(c.detach(a,oa));long na=c.attach(a);ok(!c.complete(t,100,100));ok(!c.canPresent(a,na));ok(!c.detach(a,oa));
        c.demand(a,na,Demand.PREDICTED,10,0);c.estimate(a,na,100);ok(c.plan(ORIGIN,99).work().isEmpty());t=one(c,100);ok(c.cancel(t));ok(!c.complete(t,100,100));ok(c.complete(one(c,100),100,100));
        var d=new DemandCache(150,3,3,3);var k1=key(1,0);var k2=key(2,0);long o1=d.attach(k1),o2=d.attach(k2);warm(d,k1,o1);d.demand(k1,o1,Demand.HIDDEN,0,0);warm(d,k2,o2);d.demand(k2,o2,Demand.HIDDEN,0,0);var release=d.plan(ORIGIN,0);ok(release.evict().size()==1);ok(release.evict().get(0).owner()==o1);ok(d.size()==1);ok(!release.overBudget());
        var e=new DemandCache(1000,10,3,3);long e1=e.attach(k1),e2=e.attach(k2);e.demand(k1,e1,Demand.PREDICTED,20,0);e.demand(k2,e2,Demand.PREDICTED,10,99);ok(one(e,100).key().equals(k2));e.demand(k1,e1,Demand.REQUIRED,99,99);ok(one(e,0).key().equals(k1));
        var f=new DemandCache(10,1,3,3);long fo=f.attach(a);warm(f,a,fo);ok(f.plan(ORIGIN,0).overBudget());try{f.attach(a);throw new AssertionError("duplicate attach");}catch(IllegalStateException expected){ok(true);}
        ok(ORIGIN.follow(2,0,2,1,1).equals(new Anchor(2,0,2)));System.out.println("C1 policy PASS checks="+checks);
    }
}
