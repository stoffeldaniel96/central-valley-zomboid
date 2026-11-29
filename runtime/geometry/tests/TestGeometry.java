import cvterrain.geometry.*;
import zombie.iso.IsoGridSquare;
import zombie.iso.IsoGridSquare.Direction;
public class TestGeometry {
    static int checks;
    static void eq(float a,float b){checks++;if(Math.abs(a-b)>1e-7)throw new AssertionError(a+" != "+b);}
    static void ok(boolean b){checks++;if(!b)throw new AssertionError();}
    public static void main(String[] args){
        var west=new Surface(0,-3,0,-3);var flat=new Surface(-3,-3,-3,-3);var north=new Surface(0,0,-3,-3);var zero=new Surface(0,0,0,0);
        var mixed=new Surface(0,3,-3,0);var nonplanar=new Surface(0,0,6,0);
        for(float u:new float[]{0,.05f,.5f,.95f,1})for(float v:new float[]{0,.05f,.5f,.95f,1}){
            eq(west.height(u,v),-.03f*u);eq(flat.height(u,v),-.03f);eq(north.height(u,v),-.03f*v);eq(mixed.height(u,v),.03f*(u-v));
        }
        eq(nonplanar.height(.25f,.75f),.03f);eq(nonplanar.height(.75f,.25f),0);eq(mixed.height(-1,2),-.03f);
        ok(zero.matches(west,"E"));ok(west.matches(flat,"E"));ok(flat.matches(flat,"E"));ok(flat.matches(north,"N"));ok(north.matches(zero,"N"));ok(!flat.matches(zero,"E"));ok(!flat.matches(north,"E"));
        var s=new IsoGridSquare(13174,10835,0,"cv_b01_groundlevel_0",Direction.W);
        if(args.length>0 && args[0].equals("refusal")){eq(Probe.correct(s,.5f,.5f,0),0);System.out.println("refusal passed");return;}
        eq(Probe.correct(s,.5f,.5f,0),-.015f);eq(Probe.correct(s,.5f,.5f,.2f),.2f);
        s.z=-1;eq(Probe.correct(s,.5f,.5f,0),0);s.z=0;s.x++;eq(Probe.correct(s,.5f,.5f,0),0);s.x--;
        s.stairs=true;eq(Probe.correct(s,.5f,.5f,0),0);s.stairs=false;s.room=true;eq(Probe.correct(s,.5f,.5f,0),0);s.room=false;s.extra=true;eq(Probe.correct(s,.5f,.5f,0),0);s.extra=false;
        var original=s.floor;s.floor=null;eq(Probe.correct(s,.5f,.5f,0),0);s.floor=original;s.direction=Direction.N;eq(Probe.correct(s,.5f,.5f,0),0);s.direction=Direction.W;
        eq(Probe.correct(s,Float.NaN,.5f,0),0);eq(Probe.correct(null,.5f,.5f,0),0);
        for(int x=13175;x<=13177;x++){var f=new IsoGridSquare(x,10835,0,"cv_b01_groundlevel_1",Direction.E);eq(Probe.correct(f,.5f,.5f,0),-.03f);}
        var n=new IsoGridSquare(13177,10834,0,"cv_b01_groundlevel_2",Direction.N);eq(Probe.correct(n,.5f,.5f,0),-.015f);
        System.out.println(checks+" checks passed");
    }
}
