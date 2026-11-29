import cvterrain.occupancy.Occupancy;
import zombie.iso.IsoGridSquare;
import zombie.iso.IsoGridSquare.Direction;
import zombie.characters.IsoPlayer;
public class TestExit {
 static int checks;
 static void ok(boolean b){checks++;if(!b)throw new AssertionError("check "+checks);}
 static IsoPlayer actor(boolean west){
  var p=new IsoPlayer();p.x=west?13174.125f:13177.5f;p.y=west?10835.5f:10834.125f;p.z=-.00375f;
  p.cell.upper=new IsoGridSquare(west?13174:13177,west?10835:10834,0,west?"cv_b01_groundlevel_0":"cv_b01_groundlevel_2",west?Direction.W:Direction.N);
  p.cell.extraUpper=new IsoGridSquare(west?13173:13177,west?10835:10833,0,west?"blends_natural_01_64":"blends_street_01_80",Direction.E);
  p.last=p.cell.upper;p.lastX=p.x;p.lastY=p.y;return p;
 }
 static void lookup(IsoPlayer p){Occupancy.restore(p,p.cell.extraUpper.x+.9f,p.cell.extraUpper.y+.9f,p.z);}
 static void arrived(IsoPlayer p){p.x=p.cell.extraUpper.x+.9f;p.y=p.cell.extraUpper.y+.9f;p.current=p.cell.extraUpper;}
 public static void main(String[] args){
  for(boolean west:new boolean[]{true,false}){
   var p=actor(west);lookup(p);if(args.length>0){ok(p.current==null);continue;}
   ok(p.current==p.cell.extraUpper);ok(p.z==-.00375f);Occupancy.followSurface(p);ok(p.z<0); // not yet actually across edge
   arrived(p);Occupancy.followSurface(p);ok(p.z==0);
   p=actor(west);p.cell.lower=new IsoGridSquare(p.cell.extraUpper.x,p.cell.extraUpper.y,-1,"lower",Direction.E);lookup(p);ok(p.current==null);
   p=actor(west);p.cell.lower=new IsoGridSquare(p.cell.upper.x,p.cell.upper.y,-1,"lower",Direction.E);lookup(p);ok(p.current==null);
   p=actor(west);p.cell.extraUpper.extra=true;lookup(p);ok(p.current==null);
   p=actor(west);p.cell.extraUpper.floor=new IsoGridSquare.Floor(new IsoGridSquare.Sprite("replacement"));lookup(p);ok(p.current==null);
   p=actor(west);p.falling=true;lookup(p);ok(p.current==null);
   p=actor(west);p.z=-.03f;lookup(p);ok(p.current==null);
   p=actor(west);p.x=13180;p.last=null;lookup(p);ok(p.current==null);
   p=actor(west);arrived(p);p.last=null;Occupancy.followSurface(p);ok(p.z<0);
   p=actor(west);p.current=p.cell.upper;lookup(p);ok(p.current==p.cell.upper);
  }
  System.out.println(checks+" exit checks passed");
 }
}
