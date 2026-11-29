import cvterrain.geometry.*;
import zombie.iso.IsoGridSquare;
import zombie.iso.IsoGridSquare.Direction;
public class TestEdge {
    static int checks;
    static void ok(boolean b){checks++;if(!b)throw new AssertionError("check "+checks);}
    public static void main(String[] args){
        var a=new IsoGridSquare(13177,10835,0,"cv_b01_groundlevel_1",Direction.E);
        var b=new IsoGridSquare(13177,10834,0,"cv_b01_groundlevel_2",Direction.N);
        a.neighbors.put(Direction.N,b);b.neighbors.put(Direction.S,a);
        ok(!EdgeProbe.blocked(a,Direction.N,true));ok(!EdgeProbe.blocked(b,Direction.S,true));
        ok(EdgeProbe.blocked(a,Direction.E,true));ok(EdgeProbe.blocked(a,Direction.NE,true));
        ok(!EdgeProbe.blocked(a,Direction.E,false));ok(EdgeProbe.blocked(null,Direction.N,true));
        b.extra=true;ok(EdgeProbe.blocked(a,Direction.N,true));b.extra=false;
        b.room=true;ok(EdgeProbe.blocked(a,Direction.N,true));b.room=false;
        b.stairs=true;ok(EdgeProbe.blocked(a,Direction.N,true));b.stairs=false;
        b.z=-1;ok(EdgeProbe.blocked(a,Direction.N,true));b.z=0;
        b.x=13176;ok(EdgeProbe.blocked(a,Direction.N,true));b.x=13177;
        var saved=b.floor;b.floor=null;ok(EdgeProbe.blocked(a,Direction.N,true));b.floor=saved;
        b.direction=Direction.E;ok(EdgeProbe.blocked(a,Direction.N,true));b.direction=Direction.N;
        var control=new IsoGridSquare(13178,10835,0,"ordinary_floor",Direction.E);a.neighbors.put(Direction.E,control);ok(EdgeProbe.blocked(a,Direction.E,true));
        System.out.println(checks+" edge checks passed");
    }
}
