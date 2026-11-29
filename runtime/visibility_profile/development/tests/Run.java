package cvterrain.visprofile;
import java.nio.file.*;
import java.util.*;
import me.zed_0xff.zombie_buddy.PatchEngine;
import zombie.iso.*;
import zombie.iso.fboRenderChunk.*;
public final class Run {
    static int checks;static void ok(boolean b){if(!b)throw new AssertionError("check "+(checks+1));checks++;}
    public static void main(String[] args)throws Exception {
        var loader=Class.forName("me.zed_0xff.zombie_buddy.Loader");var f=loader.getDeclaredField("g_instrumentation");f.setAccessible(true);f.set(null,Class.forName("FixtureAgent").getField("inst").get(null));
        var cl=Run.class.getClassLoader();ok(!cvterrain.visprofile.entry.Main.verify(cl));cvterrain.visprofile.entry.Main.main(new String[0]);ok(!Trace.started);
        try(var exact=new java.net.URLClassLoader(new java.net.URL[]{Path.of(args[0]).toUri().toURL()},null)){ok(cvterrain.visprofile.entry.Main.verify(exact));}
        Trace.loader=cl;Trace.root=Path.of(args[1]);
        var cell=new FBORenderCell();cell.renderInternal();ok(cell.calls==1);ok(cell.levels.reasons==32L);
        // Exercise actual ZombieBuddy advice transformation on loaded and unloaded fixture classes.
        cvterrain.visprofile.entry.Main.resolve(cl);
        if(args[2].equals("legacy-first"))PatchEngine.applyPatches("cvterrain.legacy",cl);
        PatchEngine.applyPatches("cvterrain.visprofile.hooks",cl);
        if(args[2].equals("profile-first"))PatchEngine.applyPatches("cvterrain.legacy",cl);
        long start=System.nanoTime();var capture=new Trace.Capture("fixture",start,60_000_000_000L,true,true);Trace.active=capture;
        cell.renderInternal();ok(cell.calls==2);ok(cell.levels.reasons==(32L|2048L));
        var manager=new FBORenderChunkManager();ok(manager.beginRenderChunkLevel(cell.chunk,-1,1f,false,false));ok(!manager.beginRenderChunkLevel(cell.chunk,0,1f,false,false));ok(manager.fbo.calls==1);manager.fbo.endMainThread();manager.endFrame();manager.fbo.beginRenderThread(true);manager.fbo.endRenderThread();cell.levels.freeFBO(manager.fbo);
        var cut=new FBORenderCutaways();cut.doCutawayVisitSquares(0,new ArrayList<>());ok(cut.calls==2);cut.squareChanged(new IsoGridSquare());ok(cut.checkPlayerRoom(0));ok(!cut.checkOccludedRooms(0,new ArrayList<>()));new FBORenderOcclusion().invalidateOverlappedChunkLevels(0,cell.chunk,-1);
        new LightingThread().runOnce();LightingJNI.update();var lighting=new LightingJNI.JNILighting();for(int i=0;i<256;i++)lighting.tick();
        var poly=new zombie.vispoly.VisibilityPolygon2();poly.renderMain(0);poly.drawer.render();new zombie.vispoly.VisibilityPolygon2.ChunkLevelData().recreate();new zombie.core.SpriteRenderer().postRender();ok(!zombie.core.opengl.RenderThread.tick());new zombie.characters.IsoPlayer().updateLOS();
        Trace.active=null;var b=capture.snapshot().get(0);ok(b.errors==0);ok(b.dropped==0);ok(capture.optionsDone);ok(capture.options.get("lightingSplitUpdate").startsWith("unavailable"));
        int[] counts=new int[Trace.NAMES.length];for(int n=0;n<b.published;n++){counts[b.kind[n]]++;ok(b.duration[n]>=0);if(b.kind[n]==Trace.INVALIDATE){ok(b.x[n]==1642&&b.y[n]==1365&&b.p[n]==0);if(b.arg[n]==32L)ok(b.z[n]==-2&&b.extra[n]==0);else ok(b.arg[n]==2048L&&b.z[n]==0&&b.extra[n]==1);}if(b.kind[n]==Trace.CACHE_START)ok(b.extra[n]==1&&b.arg[n]==17);}
        for(int k=1;k<counts.length;k++){System.out.println(Trace.NAMES[k]+"="+counts[k]);ok(counts[k]>0);}ok(counts[Trace.INVALIDATE]==2);ok(counts[Trace.CACHE_START]==1);ok(counts[Trace.CACHE_ATTEMPT]==2);ok(counts[Trace.CUTAWAY]==1);ok(counts[Trace.POSE]==1);
        ok(Trace.group(-1)==-2&&Trace.group(-2)==-2&&Trace.group(-3)==-4&&Trace.group(1)==0);cell.renderInternal();ok(b.published>0);int before=b.published;cell.renderInternal();ok(b.published==before);Trace.write(capture);System.out.println("PROFILE FIXTURE PASS checks="+checks);
    }
}
