package cvterrain.placement;
public final class Main {
 public static void main(String[] args) {
  try {Class.forName("zombie.iso.IsoChunk",false,Main.class.getClassLoader());System.out.println("[CV_M1C] IsoChunk resolved before registration");}
  catch(ClassNotFoundException|LinkageError e){System.err.println("[CV_M1C] target resolution failed: "+e);}
 }
}
