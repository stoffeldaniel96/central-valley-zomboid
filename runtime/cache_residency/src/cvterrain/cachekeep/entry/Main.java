package cvterrain.cachekeep.entry;
import java.io.*;
import java.security.*;
import java.util.*;
import me.zed_0xff.zombie_buddy.PatchEngine;
import cvterrain.cachekeep.Keep;
public final class Main {
    static final Map<String,String> HASHES=Map.of(
        "zombie.iso.fboRenderChunk.FBORenderLevels","f6f5eb0d2f865be40792a0af0487e2b5fc9ee895462a3d9a35e28c647bb5a0b1",
        "zombie.iso.fboRenderChunk.FBORenderLevels$NLevels","ff812dbf1730894211e5f24deed52ba1ef854d190b8155eb2f1cc4fa4289f62b",
        "zombie.iso.fboRenderChunk.FBORenderLevels$ZoomInfo","2d8c055bbf52a3fdb3fb1c5f3e4774e8d3bad7976afd38c6ac4fe24fe850bb60",
        "zombie.iso.fboRenderChunk.FBORenderChunk","23fecbbb1cfe554805feeccd73feefe1fd51a2aa7c9501dced46322357663c6e",
        "zombie.iso.fboRenderChunk.FBORenderChunkManager","5f07694ad4f9bc7d6f0d4bc0ad2bd51f17de9bada70c8a7d1db778acc1c2c162",
        "zombie.iso.fboRenderChunk.FBORenderCell","d12b00c73914dd6fb96c4bf18b961cc4f811c896691e823e55e79cda3e6b0244",
        "zombie.iso.IsoChunk","b069a07b79dc86d2a1133dff187fdcde904e1fe9a9d2f066b877b9ea0ea31af8",
        "zombie.iso.IsoCamera","4027a555fd32d2b3f67f7b534217ad16a6bfc57ea65932ef79da3207380f4c4c",
        "zombie.iso.IsoCamera$FrameState","4845ead6d63905475e396c88511ace8e0c83c591961df20a457cbecee6edbcd3");
    public static boolean verify(ClassLoader l){for(var e:HASHES.entrySet())try(InputStream in=l.getResourceAsStream(e.getKey().replace('.','/')+".class")){if(in==null||!e.getValue().equals(HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(in.readAllBytes()))))return false;}catch(Exception ex){return false;}return true;}
    public static boolean register(ClassLoader l)throws ReflectiveOperationException {for(String n:HASHES.keySet())Class.forName(n,false,l);String pkg="cvterrain.cachekeep.hooks";if(PatchEngine.collectPatches(pkg,null).size()!=4)return false;Keep.init(l);PatchEngine.applyPatches(pkg,null);return true;}
    public static void main(String[] args){try{ClassLoader l=Main.class.getClassLoader();if(!verify(l)||!register(l)){System.err.println("[CV_C1C] refused registration");return;}System.out.println("[CV_C1C] four retention hooks requested; native dirty/render behavior unchanged");}catch(Throwable e){System.err.println("[CV_C1C] registration failure: "+e);}}
}
