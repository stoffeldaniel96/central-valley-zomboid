import cvterrain.geometry.*;
import zombie.iso.*;
import zombie.characters.IsoPlayer;
public class TestOccupancy {
    static int checks;
    static void ok(boolean b){checks++;if(!b)throw new AssertionError("check "+checks);}
    static IsoPlayer actor(){
        var p=new IsoPlayer();
        p.cell.upper=new IsoGridSquare(13175,10835,0,"cv_b01_groundlevel_1",IsoGridSquare.Direction.E);
        return p;
    }
    static void run(IsoPlayer p){Occupancy.restore(p,p.x,p.y,p.z);}
    public static void main(String[] args){
        var p=actor();run(p);
        if(args.length>0){ok(p.current==null);System.out.println("production engine hash refusal passed");return;}
        ok(p.current==p.cell.upper);ok(p.z==-.01f);
        p=actor();p.z=-.03f;run(p);ok(p.current==p.cell.upper);
        p=actor();p.current=new IsoGridSquare(13175,10835,-1,"real_floor",IsoGridSquare.Direction.E);var old=p.current;run(p);ok(p.current==old);
        p=actor();p.cell.lower=new IsoGridSquare(13175,10835,-1,"real_floor",IsoGridSquare.Direction.E);run(p);ok(p.current==null);
        p=actor();p.cell.upper.extra=true;run(p);ok(p.current==null);
        p=actor();p.cell.upper.floor=new IsoGridSquare.Floor(new IsoGridSquare.Sprite("replacement"));run(p);ok(p.current==null);
        p=actor();p.local=false;run(p);ok(p.current==null);
        p=actor();p.dead=true;run(p);ok(p.current==null);
        p=actor();p.climbing=true;run(p);ok(p.current==null);
        p=actor();p.ragdoll=true;run(p);ok(p.current==null);
        p=actor();p.vehicle=new Object();run(p);ok(p.current==null);
        p=actor();p.z=-.2f;run(p);ok(p.current==null);
        p=actor();p.z=0;run(p);ok(p.current==null);
        p=actor();p.x=13178.5f;run(p);ok(p.current==null);
        p=actor();p.cell.upper=null;run(p);ok(p.current==null);
        p=actor();p.z=Float.NaN;run(p);ok(p.current==null);
        p=actor();p.x=13174.25f;p.cell.upper=new IsoGridSquare(13174,10835,0,"cv_b01_groundlevel_0",IsoGridSquare.Direction.W);p.z=-.03f;run(p);ok(p.current==null);
        p.z=-.005f;run(p);ok(p.current==p.cell.upper);
        System.out.println(checks+" occupancy checks passed");
    }
}
