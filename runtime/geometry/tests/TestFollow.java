import cvterrain.occupancy.Occupancy;
import zombie.iso.IsoGridSquare;
import zombie.characters.IsoPlayer;
public class TestFollow {
 static int checks;
 static void eq(float a,float b){checks++;if(Math.abs(a-b)>1e-7f)throw new AssertionError(a+" != "+b);}
 static IsoPlayer actor(){var p=new IsoPlayer();p.x=13174.5f;p.y=10835.5f;p.z=0;p.cell.upper=new IsoGridSquare(13174,10835,0,"cv_b01_groundlevel_0",IsoGridSquare.Direction.W);p.current=p.cell.upper;return p;}
 public static void main(String[] args){
  var p=actor();Occupancy.followSurface(p);if(args.length>0){eq(p.z,0);System.out.println("follow refusal passed");return;}eq(p.z,-.015f);
  p.z=-.03f;Occupancy.followSurface(p);eq(p.z,-.015f);
  p.x=13174f;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.z=.01f;Occupancy.followSurface(p);eq(p.z,.01f);
  p=actor();p.z=-.2f;Occupancy.followSurface(p);eq(p.z,-.2f);
  p=actor();p.falling=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.knocked=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.vehicle=new Object();Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.climbing=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.dead=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.local=false;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.ragdoll=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.current=null;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.cell.lower=new IsoGridSquare(13174,10835,-1,"lower",IsoGridSquare.Direction.E);Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.cell.upper.extra=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.x=13175.5f;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.cell.upper.stairs=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.cell.upper.room=true;Occupancy.followSurface(p);eq(p.z,0);
  p=actor();p.x=13177.5f;p.y=10834.5f;p.cell.upper=new IsoGridSquare(13177,10834,0,"cv_b01_groundlevel_2",IsoGridSquare.Direction.N);p.current=p.cell.upper;Occupancy.followSurface(p);eq(p.z,-.015f);
  System.out.println(checks+" follow checks passed");
 }
}
