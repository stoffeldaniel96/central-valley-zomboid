import cvterrain.cachediff.*;
import cvterrain.cachediff.entry.Main;
import zombie.iso.*;
import zombie.iso.fboRenderChunk.*;
import java.nio.file.*;
public class Run {
 static int checks;static void ok(boolean b){checks++;if(!b)throw new AssertionError("check "+checks+" "+Audit.summary());}
 static long count(String key){var m=java.util.regex.Pattern.compile("(?:^| )"+key+"=(\\d+)").matcher(Audit.summary());if(!m.find())throw new AssertionError(key);return Long.parseLong(m.group(1));}
 static final FBORenderChunkManager mgr=new FBORenderChunkManager();
 static void build(FBORenderChunk f,FBORenderLevels.NLevels g,long reason,Runnable inside){g.setDirty(reason);f.beginMainThread(true);inside.run();g.zoomInfo[f.highRes?1:0].dirty=false;g.zoomInfo[f.highRes?1:0].dirtyFlags=0;f.endMainThread();mgr.endFrame();}
 public static void main(String[] a)throws Exception{
  var loader=Class.forName("me.zed_0xff.zombie_buddy.Loader");var inst=loader.getDeclaredField("g_instrumentation");inst.setAccessible(true);inst.set(null,FixtureAgent.inst);var jar=Path.of(a[1]);FixtureAgent.inst.appendToSystemClassLoaderSearch(new java.util.jar.JarFile(jar.toFile()));var known=loader.getDeclaredField("g_known_jars");known.setAccessible(true);((java.util.Set<Path>)known.get(null)).add(jar);
  var cl=Run.class.getClassLoader();ok(!Main.verify(cl));Main.main(new String[0]);try(var exact=new java.net.URLClassLoader(new java.net.URL[]{Path.of(a[0]).toUri().toURL()},null)){ok(Main.verify(exact));}ok(Main.register(cl));
  var c=new IsoChunk();var l=new FBORenderLevels(c);var g=l.fbos[16];var f=new FBORenderChunk(l,c);g.zoomInfo[0].renderChunk=f;var q=c.squares[0][0];var d=c.cutawayData.levelData.data[32];Runnable noop=()->{};
  // x=0 y=7 group min=0 scale=1 -> 120, in deterministic sample.
  build(f,g,512,noop);ok(count("sampled")==1&&count("compared")==0);
  for(int n=0;n<1000;n++){build(f,g,2048,noop);ok(count("matched")==n+1);ok(count("presentationCandidates")==n+1);}
  d.squareFlags[0][0]=1;build(f,g,2048,noop);ok(count("matched")==1000);
  d.occludingSquares[0]=1;build(f,g,2048,noop);ok(count("matched")==1000);
  q.playerCutawayFlags[0]=1;build(f,g,2048,noop);ok(count("matched")==1000);
  q.lighting[0].cacheVertLight[4]=99;build(f,g,32,noop);ok(count("matched")==1000);
  q.lightInfo[0].r=.5f;build(f,g,32,noop);ok(count("matched")==1000);
  g.itemSquares.add(q);build(f,g,4,noop);ok(count("matched")==1000);
  build(f,g,4,()->g.itemSquares.clear());ok(count("matched")==1000);
  build(f,g,4,noop);ok(count("matched")==1001&&count("presentationCandidates")==1000);
  build(f,g,2048,()->g.setDirty(32));ok(count("unstable")==1);
  build(f,g,2048,noop);ok(count("matched")==1001);build(f,g,2048,()->q.lighting[0].vis=0);ok(count("unstable")==2);
  build(f,g,2048,noop);long compared=count("compared");l.freeFBO(f);g.zoomInfo[0].renderChunk=f;build(f,g,2048,noop);ok(count("compared")==compared);
  mgr.clearCache();ok(count("tracked")==0);build(f,g,2048,noop);ok(count("tracked")==1);
  c.cutawayData.levelData.data[32]=null;build(f,g,2048,noop);ok(count("unknown")==1&&count("tracked")==0);
  c.cutawayData.levelData.data[32]=d;int starts=f.starts;for(int n=0;n<9;n++){g.setDirty(2048);f.beginMainThread(true);g.zoomInfo[0].dirty=false;f.endMainThread();}ok(count("budgetSkipped")==1);ok(f.starts==starts+9&&f.ends==f.starts);mgr.endFrame();
  // Isolated attribution checks: actual global call through native-shaped fixture.
  mgr.clearCache();build(f,g,512,noop);var cell=new FBORenderCell();cell.group=g;
  cell.perPlayerData[0].lastZ=0;IsoCamera.frameState.camCharacterZ=-.2f;cell.renderTilesInternal(0);
  f.beginMainThread(true);g.zoomInfo[0].dirty=false;g.zoomInfo[0].dirtyFlags=0;f.endMainThread();mgr.endFrame();
  ok(count("datumCalls")==1&&count("datumGroups")==1);ok(count("datumOnlyCompared")==1&&count("datumOnlyMatched")==1);ok(Audit.summary().contains("datumSide=[0, 1] datumSideMatched=[0, 1]"));
  IsoCamera.frameState.camCharacterZ=0;cell.weather=true;cell.renderTilesInternal(0);cell.weather=false;
  f.beginMainThread(true);g.zoomInfo[0].dirty=false;g.zoomInfo[0].dirtyFlags=0;f.endMainThread();mgr.endFrame();
  ok(count("datumCalls")==2&&count("otherGlobalCalls")==1);ok(count("mixedDatumCompared")==1&&count("datumOnlyMatched")==1);
  cell.checkPuddlesQualityOption();cell.unknown();ok(count("otherGlobalCalls")==2&&count("unknownGlobalCalls")==1);
  cell.perPlayerData[0].lastZ=Integer.MAX_VALUE;IsoCamera.frameState.camCharacterZ=-1;cell.renderTilesInternal(0);ok(count("unknownGlobalCalls")==2);
  cell.throwGlobal=true;try{cell.unknown();throw new AssertionError();}catch(IllegalStateException expected){ok(true);}cell.throwGlobal=false;
  long local=count("localGroups");g.setDirty(32);ok(count("localGroups")==local+1);
  System.out.println("C1D2 fixture PASS checks="+checks+" "+Audit.summary());
 }
}
