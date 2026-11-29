from pathlib import Path
import sys,shutil
keep,diff,out=map(Path,sys.argv[1:4]);(out/'tests').mkdir(exist_ok=True)
for p in ('FixtureAgent.java','Run.java','build_fixture.py'):shutil.copyfile(keep/'tests'/p,out/'tests'/p)
p=out/'tests/build_fixture.py';s=p.read_text();other=(diff/'tests/build_fixture.py').read_text();a=other.index("'zombie.core.textures.ColorInfo'");b=other.index("'zombie.iso.IsoGridSquare'");s=s.replace('classes={','classes={\n'+other[a:b]);s=s.replace("'public int z;public Object associatedBuilding,room;'", "'''public int z;public Object associatedBuilding,room;public final byte[] playerCutawayFlags=new byte[4],targetPlayerCutawayFlags=new byte[4];public final LightingJNI.JNILighting[] lighting={new LightingJNI.JNILighting()};public final zombie.core.textures.ColorInfo[] lightInfo={lighting[0].lightInfo};'''")
s=s.replace('public byte[][] squareFlags={new byte[64]};','public byte[][] squareFlags={new byte[64]};public long[] occludingSquares={0};').replace('public boolean highRes,isInit','public int starts,ends;public void beginMainThread(boolean clear){if(clear)starts++;}public void endMainThread(){ends++;}public boolean highRes,isInit').replace('public int resets;public void clearCache','public int resets,frames;public void endFrame(){frames++;}public void clearCache').replace('NLevels(int z){minLevel=z;}','NLevels(int z){minLevel=z;}public void setDirty(long r){for(var s:zoomInfo){s.dirty=true;s.dirtyFlags|=r;}}').replace('public void invalidateLevel(int z,long r){for(var s:g(z).zoomInfo){s.dirty=true;s.dirtyFlags|=r;}}','public void invalidateLevel(int z,long r){g(z).setDirty(r);}')
s=s.replace('public FBORenderLevels levels;public int z;', 'public static class PerPlayerData {public int lastZ=0;}public final PerPlayerData[] perPlayerData={new PerPlayerData()};private void invalidateAll(int p){levels.g(z).setDirty(2048);}public void renderTilesInternal(int p){int now=(int)Math.floor(zombie.iso.IsoCamera.frameState.camCharacterZ);if((now<0)!=(perPlayerData[0].lastZ<0))invalidateAll(p);perPlayerData[0].lastZ=now;}public FBORenderLevels levels;public int z;')
p.write_text(s)
p=out/'tests/Run.java';s=p.read_text();s=s.replace('import cvterrain.cachekeep.*;','import cvterrain.cachekeep.*;\nimport cvterrain.cachediff.Audit;').replace(' static final FBORenderChunkManager M=', ''' static long count(String key){var m=java.util.regex.Pattern.compile("(?:^| )"+key+"=(\\\\d+)").matcher(Audit.summary());if(!m.find())throw new AssertionError(key);return Long.parseLong(m.group(1));}
 static void build(FBORenderChunk r,FBORenderLevels.NLevels g){r.beginMainThread(true);g.zoomInfo[0].dirty=false;g.zoomInfo[0].dirtyFlags=0;r.endMainThread();M.endFrame();}
 static final FBORenderChunkManager M=''')
s=s.replace('System.out.println("C2A fixture PASS', '''// Correlate actual C2A retention with pre-build input comparison.
  M.clearCache();pose(0,56,0,0);var rc=new IsoChunk(0,7);rc.squares[0][0]=new IsoGridSquare();var rl=new FBORenderLevels(rc,0);var rr=rl.attach(0,0,2000);var bc=new FBORenderCell(rl,0);bc.show=true;bc.tick(0);var rg=rl.g(0);rc.cutawayData.levelData.data.squareFlags[0][0]=1;build(rr,rg);ok(count("tracked")==1);
  for(int n=0;n<1000;n++){
    pose(0,56,-.2f,0);bc.renderTilesInternal(0);rc.cutawayData.levelData.data.squareFlags[0][0]=0;bc.datumZero();ok(Keep.count()==1&&rl.frees==0);
    pose(0,56,0,0);bc.renderTilesInternal(0);bc.tick(0);rc.cutawayData.levelData.data.squareFlags[0][0]=1;build(rr,rg);ok(count("revealMatch")==n+1&&count("revealCandidate")==n+1);ok(rr.starts==n+2&&rr.ends==rr.starts);
  }
  ok(count("revealCompared")==1000&&count("concealNoted")==1000);
  pose(0,56,-.2f,0);bc.renderTilesInternal(0);rc.cutawayData.levelData.data.squareFlags[0][0]=0;bc.datumZero();rg.setDirty(64);rc.squares[0][0].lighting[0].cacheVertLight[0]=99;
  pose(0,56,0,0);bc.renderTilesInternal(0);bc.tick(0);rc.cutawayData.levelData.data.squareFlags[0][0]=1;build(rr,rg);ok(count("revealCompared")==1001&&count("revealMatch")==1000);ok(count("revealMixed")==1&&count("revealCandidate")==1000);
  pose(0,56,-.2f,0);bc.renderTilesInternal(0);rc.cutawayData.levelData.data.squareFlags[0][0]=0;bc.datumZero();rl.freeChunk();ok(Keep.count()==0&&count("tracked")==0);
  pose(0,56,0,0);rr=rl.attach(0,0,2000);rc.cutawayData.levelData.data.squareFlags[0][0]=1;build(rr,rg);ok(count("revealCompared")==1001);M.clearCache();ok(count("tracked")==0);
  System.out.println(Audit.summary());
  System.out.println("C2A2 fixture PASS''')
p.write_text(s)
