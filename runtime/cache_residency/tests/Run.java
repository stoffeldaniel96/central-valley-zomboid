import cvterrain.cachekeep.*;
import cvterrain.cachekeep.entry.Main;
import zombie.iso.*;
import zombie.iso.fboRenderChunk.*;
import java.nio.file.*;
public class Run {
 static int checks; static void ok(boolean b){if(!b)throw new AssertionError("check "+(checks+1)+" "+Keep.summary());checks++;}
 static final FBORenderChunkManager M=FBORenderChunkManager.instance;
 static void pose(float x,float y,float z,int p){var c=IsoCamera.frameState;c.camCharacterX=x;c.camCharacterY=y;c.camCharacterZ=z;c.playerIndex=p;}
 public static void main(String[] a)throws Exception{
  var loader=Class.forName("me.zed_0xff.zombie_buddy.Loader");var inst=loader.getDeclaredField("g_instrumentation");inst.setAccessible(true);inst.set(null,FixtureAgent.inst);
  var jar=Path.of(a[1]);FixtureAgent.inst.appendToSystemClassLoaderSearch(new java.util.jar.JarFile(jar.toFile()));var known=loader.getDeclaredField("g_known_jars");known.setAccessible(true);((java.util.Set<Path>)known.get(null)).add(jar);
  var cl=Run.class.getClassLoader();ok(!Main.verify(cl));Main.main(new String[0]);try(var exact=new java.net.URLClassLoader(new java.net.URL[]{Path.of(a[0]).toUri().toURL()},null)){ok(Main.verify(exact));}ok(Main.register(cl));
  var l=new FBORenderLevels(new IsoChunk(),0);var f=l.attach(-1,0,1);var f2=l.attach(-1,1,2);var c=new FBORenderCell(l,-2);l.invalidateLevel(-1,32);M.toRenderThisFrame.add(f);M.toRenderThisFrame.add(f2);f.submitted=true;
  ok(c.tick(0));ok(l.frees==0&&l.groupFrees==0&&Keep.count()==2);ok(!l.g(-1).onScreen&&M.toRenderThisFrame.isEmpty());ok(M.chunks.get(1)==f&&M.chunks.get(2)==f2&&f.submitted);ok(l.g(-1).zoomInfo[0].dirtyFlags==32&&l.g(-1).zoomInfo[1].dirtyFlags==32);ok(M.toRecycle.isEmpty());
  c.offscreen();ok(l.frees==0&&Keep.count()==2);c.show=true;ok(c.tick(0));ok(l.g(-1).onScreen&&Keep.count()==0);ok(l.g(-1).zoomInfo[0].dirtyFlags==(32|1024)&&l.g(-1).zoomInfo[0].renderChunk==f);
  // 1,000 repeated reversals: resource remains native-owned; native reentry invalidation still happens.
  for(int n=0;n<1000;n++){pose(40,56,-1,0);c.show=false;ok(c.tick(0)&&Keep.count()==2&&l.frees==0);pose(40,56,0,0);c.show=true;ok(c.tick(0)&&Keep.count()==0&&l.g(-1).zoomInfo[0].renderChunk==f);}
  c.show=false;c.tick(0);ok(Keep.count()==2);l.freeChunk();ok(l.frees==2&&Keep.count()==0&&M.chunks.isEmpty());
  var g=l.attach(0,0,3);c.z=0;c.show=false;c.tick(0);ok(Keep.count()==1);c.zeroCount();ok(Keep.count()==0&&l.frees==3&&M.toRecycle.contains(g));
  // Unknown caller must perform native release even when offscreen and inside anchor.
  g=l.attach(0,0,4);l.setOnScreen(0,false);l.freeFBOsForLevel(0);ok(l.frees==4&&Keep.count()==0);
  g=l.attach(0,0,5);c.tick(0);ok(Keep.count()==1);c.levels=null;pose(400,56,0,0);c.tick(0);ok(l.frees==5&&Keep.count()==0);c.levels=l;pose(40,56,0,0);
  // Uninitialized, active caching, nonlocal player, and overbudget all fall through.
  g=l.attach(0,0,6);g.isInit=false;c.tick(0);ok(l.frees==6&&Keep.count()==0);
  g=l.attach(0,0,7);M.caching=true;c.tick(0);M.caching=false;ok(l.frees==7&&Keep.count()==0);
  var other=new FBORenderLevels(new IsoChunk(),1);other.attach(0,0,8);c.levels=other;pose(40,56,0,1);c.tick(1);ok(other.frees==1&&Keep.count()==0);
  pose(40,56,0,0);c.levels=l;g=l.attach(0,0,9);g.w=g.h=4096;c.tick(0);ok(l.frees==8&&Keep.count()==0);
  // Manager ownership, active target and missing texture: native path, no retained record.
  g=l.attach(0,0,10);M.chunks.remove(10);c.tick(0);ok(l.frees==9&&Keep.count()==0);
  g=l.attach(0,0,11);M.renderChunk=g;c.tick(0);M.renderChunk=null;ok(l.frees==10&&Keep.count()==0);
  g=l.attach(0,0,12);g.depth=null;c.tick(0);ok(l.frees==11&&Keep.count()==0);
  // Total byte cap: 4 MiB per fixture texture, only 32 of 40 may be retained.
  for(int n=0;n<40;n++){var q=new FBORenderLevels(new IsoChunk(5+n%5,7+n/5),0);q.attach(0,0,100+n);c.levels=q;c.tick(0);}
  ok(Keep.count()==32);ok(Keep.summary().contains("estimatedBytes=134217728"));ok(Keep.summary().contains("budgetRefused="));M.clearCache();ok(Keep.count()==0&&M.resets==1);
  // New datum branch: native zero-count path, prior dirty reasons survive clear.
  pose(40,56,0,0);var qc=new IsoChunk();qc.squares[0][0]=new IsoGridSquare();var ql=new FBORenderLevels(qc,0);var qr=ql.attach(0,0,999);var qr2=ql.attach(0,1,1000);var cc=new FBORenderCell(ql,0);cc.show=true;cc.tick(0);ql.invalidateLevel(0,2048|32);ql.g(0).zoomInfo[1].dirtyFlags|=64;M.toRenderThisFrame.add(qr);M.toRenderThisFrame.add(qr2);pose(40,56,-.2f,0);cc.datumZero();ok(Keep.count()==2&&ql.frees==0);ok(!ql.g(0).onScreen&&M.toRenderThisFrame.isEmpty());ok(ql.g(0).zoomInfo[0].dirtyFlags==(2048|32|1024)&&ql.g(0).zoomInfo[1].dirtyFlags==(2048|32|64|1024));ok(ql.g(0).zoomInfo[0].dirty&&ql.g(0).zoomInfo[1].dirty);
  pose(40,56,0,0);cc.tick(0);ok(Keep.count()==0&&ql.g(0).zoomInfo[0].renderChunk==qr&&ql.g(0).zoomInfo[0].dirty);
  for(int n=0;n<1000;n++){pose(40,56,-.2f,0);cc.datumZero();ok(Keep.count()==2&&ql.frees==0);pose(40,56,0,0);cc.tick(0);ok(Keep.count()==0&&ql.g(0).zoomInfo[0].dirty);}
  pose(40,56,-.2f,0);qc.squares[0][0].associatedBuilding=new Object();cc.datumZero();ok(ql.frees==2&&Keep.count()==0);qc.squares[0][0].associatedBuilding=null;
  qr=ql.attach(0,0,1001);qc.cutawayData.levelData.data.squareFlags[0][0]=1;cc.datumZero();ok(ql.frees==3&&Keep.count()==0);qc.cutawayData.levelData.data.squareFlags[0][0]=0;
  qr=ql.attach(0,0,1002);ql.g(0).itemSquares.add(qc.squares[0][0]);cc.datumZero();ok(ql.frees==4&&Keep.count()==0);ql.g(0).itemSquares.clear();
  qr=ql.attach(0,0,1003);ql.g(0).renderedSquareCount=1;cc.datumZero();ok(ql.frees==5&&Keep.count()==0);ql.g(0).renderedSquareCount=0;
  qr=ql.attach(0,0,1004);pose(40,56,0,0);cc.datumZero();ok(ql.frees==6&&Keep.count()==0);
  System.out.println("C2A fixture PASS checks="+checks+" "+Keep.summary());
 }
}
