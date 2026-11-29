import cvterrain.cacheobserve.*;
import cvterrain.cacheobserve.entry.Main;
import zombie.iso.*;
import zombie.iso.fboRenderChunk.*;
import java.nio.file.*;

public class Run {
 static int checks;
 static void ok(boolean x){if(!x)throw new AssertionError("check "+(checks+1));checks++;}
 static void build(FBORenderLevels l,int z,float zoom,FBORenderChunk f){f.beginMainThread(true);l.clearCachedSquares(z);l.clearDirty(z,zoom);f.endMainThread();}
 public static void main(String[] a)throws Exception{
  var loader=Class.forName("me.zed_0xff.zombie_buddy.Loader");var inst=loader.getDeclaredField("g_instrumentation");inst.setAccessible(true);inst.set(null,FixtureAgent.inst);
  var jar=Path.of(a[1]);FixtureAgent.inst.appendToSystemClassLoaderSearch(new java.util.jar.JarFile(jar.toFile()));var known=loader.getDeclaredField("g_known_jars");known.setAccessible(true);((java.util.Set<Path>)known.get(null)).add(jar);
  var cl=Run.class.getClassLoader();ok(!Main.verify(cl));Main.main(new String[0]);
  try(var exact=new java.net.URLClassLoader(new java.net.URL[]{Path.of(a[0]).toUri().toURL()},null)){ok(Main.verify(exact));}
  ok(Main.register(cl));
  var chunk=new IsoChunk();var l=new FBORenderLevels(chunk);var f=l.getOrCreateFBOForLevel(-1,1f);var s=Bridge.state(f);ok(s!=null&&s.key().group()==-2&&s.key().scale()==1&&!s.submissionMatches());long owner=s.owner();
  build(l,-1,1f,f);ok(f.starts==1&&f.ends==1&&!l.dirty(-1,1f));ok(Bridge.state(f).submissionMatches());
  for(int n=0;n<1000;n++){ok(l.getOrCreateFBOForLevel(-1,1f)==f);ok(Bridge.state(f).owner()==owner&&Bridge.state(f).submissionMatches());}
  var hi=l.getOrCreateFBOForLevel(-1,.5f);ok(Bridge.state(hi).key().scale()==2);build(l,-1,1f,f);ok(Bridge.state(f).submissionMatches());build(l,-1,.5f,hi);ok(Bridge.state(hi).submissionMatches());ok(!Bridge.state(f).submissionMatches());
  long rev=Bridge.state(hi).revision();var cell=new FBORenderCell(l);cell.cross();ok(Bridge.state(hi).revision()==rev+1);ok(!Bridge.state(hi).submissionMatches());ok((Bridge.state(hi).reasons()&2048)!=0);
  f.beginMainThread(true);l.clearCachedSquares(-1);l.invalidateLevel(-1,32);l.clearDirty(-1,1f);f.endMainThread();ok(!Bridge.state(f).submissionMatches());ok(!l.dirty(-1,1f)); // native clear did not erase shadow pending revision
  build(l,-1,1f,f);ok(Bridge.state(f).submissionMatches());cell.checkNewlyOnScreenChunks(f);ok(Bridge.state(f)==null);l.recycle(-1,1f,f);ok(l.getOrCreateFBOForLevel(-1,1f)==f);ok(Bridge.state(f).owner()!=owner&&!Bridge.state(f).submissionMatches());
  var manager=new FBORenderChunkManager();manager.endFrame();manager.clearCache();ok(manager.resets==1&&manager.frames==1);ok(Bridge.state(f)==null&&Bridge.state(hi)==null);ok(Bridge.summary().contains("healthy=true"));System.out.println(Bridge.summary());ok(Bridge.summary().contains("globalCalls=1 globalDirty=32"));ok(Bridge.summary().contains("checkNewlyOnScreenChunks=1"));
  var led=new Ledger(1);Object g=new Object(),r=new Object();var key=new Ledger.Key(0,0,0,0,1);ok(led.attach(r,g,key,true,0)>0);ok(led.attach(new Object(),g,new Ledger.Key(0,0,0,0,2),true,0)==0&&!led.healthy());
  System.out.println("C1B fixture PASS checks="+checks+" "+Bridge.summary());
 }
}
