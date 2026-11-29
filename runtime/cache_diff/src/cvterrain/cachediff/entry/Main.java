package cvterrain.cachediff.entry;

import java.io.*;
import java.security.*;
import java.util.*;
import me.zed_0xff.zombie_buddy.PatchEngine;
import cvterrain.cachediff.Cause;

public final class Main {
    static final Map<String,String> HASHES=Map.ofEntries(
        Map.entry("zombie.iso.fboRenderChunk.FBORenderLevels","f6f5eb0d2f865be40792a0af0487e2b5fc9ee895462a3d9a35e28c647bb5a0b1"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderLevels$NLevels","ff812dbf1730894211e5f24deed52ba1ef854d190b8155eb2f1cc4fa4289f62b"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderLevels$ZoomInfo","2d8c055bbf52a3fdb3fb1c5f3e4774e8d3bad7976afd38c6ac4fe24fe850bb60"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderChunk","23fecbbb1cfe554805feeccd73feefe1fd51a2aa7c9501dced46322357663c6e"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderChunkManager","5f07694ad4f9bc7d6f0d4bc0ad2bd51f17de9bada70c8a7d1db778acc1c2c162"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderCell","d12b00c73914dd6fb96c4bf18b961cc4f811c896691e823e55e79cda3e6b0244"),
        Map.entry("zombie.iso.IsoChunk","b069a07b79dc86d2a1133dff187fdcde904e1fe9a9d2f066b877b9ea0ea31af8"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderCutaways$ChunkLevelData","493e9d6e81194d729f01ee738c537211ee18bea2778eb5400bca014eebb10be5"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderCutaways$ChunkLevelsData","13c4a89d1b842cb8ca8b175b8942d4e8da662cb5362a409c4f802139d8813623"),
        Map.entry("zombie.iso.IsoGridSquare","b8cef32a10bb76433bad174397b51f1a046be1eef47997dc1e79dd8547d726c5"),
        Map.entry("zombie.iso.IsoCamera","4027a555fd32d2b3f67f7b534217ad16a6bfc57ea65932ef79da3207380f4c4c"),
        Map.entry("zombie.iso.IsoCamera$FrameState","4845ead6d63905475e396c88511ace8e0c83c591961df20a457cbecee6edbcd3"),
        Map.entry("zombie.iso.fboRenderChunk.FBORenderCell$PerPlayerData","7310d998c93e684b42304d1601b4c53af609d4a4c350a0e92b702b1479db55f9"),
        Map.entry("zombie.iso.LightingJNI$JNILighting","c0d4cab4a935947655e524bed30679e9a05c84b6076673ab794da31f1000771d"));
    public static boolean verify(ClassLoader l){for(var e:HASHES.entrySet())try(InputStream in=l.getResourceAsStream(e.getKey().replace('.','/')+".class")){
        if(in==null||!e.getValue().equals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes()))))return false;
    }catch(Exception ex){return false;}return true;}
    public static boolean register(ClassLoader l)throws ReflectiveOperationException {for(String n:HASHES.keySet())Class.forName(n,false,l);String pkg="cvterrain.cachediff.hooks";if(PatchEngine.collectPatches(pkg,null).size()!=7)return false;Cause.init(l);PatchEngine.applyPatches(pkg,null);return true;}
    public static void main(String[] args){try{ClassLoader l=Main.class.getClassLoader();if(!verify(l)||!register(l)){System.err.println("[CV_C1D] refused registration");return;}System.out.println("[CV_C1D] seven cause/input-audit hooks requested; no rendering changes");}catch(Throwable e){System.err.println("[CV_C1D] registration failure: "+e);}}
}
