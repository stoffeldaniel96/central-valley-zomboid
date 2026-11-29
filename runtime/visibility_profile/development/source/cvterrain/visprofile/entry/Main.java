package cvterrain.visprofile.entry;
import cvterrain.visprofile.Trace;
import java.io.*;
import java.security.*;
import java.util.*;
import me.zed_0xff.zombie_buddy.PatchEngine;
public final class Main {
    static final Map<String,String> HASHES=Map.ofEntries(
        Map.entry("zombie.characters.IsoGameCharacter","1ccabc492ba130f51486bf38a8400334545852253bbac9c46fff71242ab672f6"),
        Map.entry("zombie.characters.IsoPlayer","643585044a88ad1b29e8d5173774f66085c685c363ed10a89c0b79018de2874e"),
        Map.entry("zombie.core.SpriteRenderer","12735b2809ddab37c96b9614e54d2d38639baa8f342546baedeb8562c617f9be"),
        Map.entry("zombie.core.opengl.RenderThread","69c794b6b8d4d4108d73ff618e7a8787b4395b99dcd737c254d83526835b1fca"),
        Map.entry("zombie.iso.IsoCamera","4027a555fd32d2b3f67f7b534217ad16a6bfc57ea65932ef79da3207380f4c4c"),
        Map.entry("zombie.iso.IsoCamera$FrameState","4845ead6d63905475e396c88511ace8e0c83c591961df20a457cbecee6edbcd3"),
        Map.entry("zombie.iso.IsoChunk","b069a07b79dc86d2a1133dff187fdcde904e1fe9a9d2f066b877b9ea0ea31af8"),
        Map.entry("zombie.iso.IsoMovingObject","70c0249c3bdb7b4c4fc335e644c74bc98c37aa0e4bfdc0665a75521460ea0900"),
        Map.entry("zombie.iso.IsoGridSquare","b8cef32a10bb76433bad174397b51f1a046be1eef47997dc1e79dd8547d726c5"),
        Map.entry("zombie.iso.LightingJNI","4c9103b4d2979520b2ee5ea013f5f62870d2789d777d3a205b4b04f91830b245"),
        Map.entry("zombie.iso.LightingJNI$JNILighting","c0d4cab4a935947655e524bed30679e9a05c84b6076673ab794da31f1000771d"),
        Map.entry("zombie.iso.LightingThread","5889c6fb057e2a83591d30309a3d9d7acabfa46d3775e2cd9584ad9231730c3d"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderCell","d12b00c73914dd6fb96c4bf18b961cc4f811c896691e823e55e79cda3e6b0244"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderChunk","23fecbbb1cfe554805feeccd73feefe1fd51a2aa7c9501dced46322357663c6e"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderChunkManager","5f07694ad4f9bc7d6f0d4bc0ad2bd51f17de9bada70c8a7d1db778acc1c2c162"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderCutaways","7c12b90b77313cb1a224ec5fa0ee6723e81dfc7173b641b59400a2c42ae00fe4"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderLevels","f6f5eb0d2f865be40792a0af0487e2b5fc9ee895462a3d9a35e28c647bb5a0b1"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderOcclusion","34d38d05bea65414f8ced82de2b65bb3ff68dfe788122364dbb7402cb2af4cc9"),
        Map.entry("zombie.vispoly.VisibilityPolygon2","24cdb0501475a91653adf92b9aa7f880f974a7c36ea2c89cd92663d6ac375107"),
        Map.entry("zombie.vispoly.VisibilityPolygon2$ChunkLevelData","78dcf3894ea3d85e7d804e4cc87f76232b9bb1262fe656ceffebeaf4e6ee3f8f"),
        Map.entry("zombie.vispoly.VisibilityPolygon2$Drawer","f0fa33c19d280de4beb04dfb736327223b440b1e8997f78cc0fd84a2cf83f63a"));
    public static boolean verify(ClassLoader l){boolean ok=true;for(var e:HASHES.entrySet()){
        String name=e.getKey(),path=name.replace('.','/')+".class";try(InputStream in=l.getResourceAsStream(path)){
            String actual=in==null?"missing":HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes()));
            if(!e.getValue().equals(actual)){ok=false;System.err.println("[CV_VIS_PROFILE] hash refusal "+name+" actual="+actual);}
        }catch(Exception ex){ok=false;System.err.println("[CV_VIS_PROFILE] hash refusal "+name+" "+ex);}
    }return ok;}
    public static void resolve(ClassLoader l)throws ClassNotFoundException {for(String n:HASHES.keySet())Class.forName(n,false,l);}
    public static boolean registerHooks(ClassLoader l) throws ClassNotFoundException {
        resolve(l);
        // ZombieBuddy appends approved jars to system search; its null-loader scanner
        // explicitly enumerates known JARs rather than the original classpath.
        String pkg="cvterrain.visprofile.hooks";
        int discovered=PatchEngine.collectPatches(pkg,null).size();
        if(discovered!=34){System.err.println("[CV_VIS_PROFILE] registration refused: expected 34 hooks, found "+discovered);return false;}
        PatchEngine.applyPatches(pkg,null);
        System.out.println("[CV_VIS_PROFILE] discovered 34 hooks; registration requested (P1A)");
        return true;
    }
    public static void main(String[] args){ClassLoader l=Main.class.getClassLoader();if(!verify(l)){System.err.println("[CV_VIS_PROFILE] refused all hooks; baseline unchanged");return;}
        // Loader auto-scans entry only. Register sibling hooks only after exact-class verification.
        try{if(registerHooks(l))Trace.start(l);}catch(Throwable e){System.err.println("[CV_VIS_PROFILE] registration failed: "+e);}
    }
}
