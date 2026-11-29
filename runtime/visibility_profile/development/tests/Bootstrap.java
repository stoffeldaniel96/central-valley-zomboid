import java.nio.file.Path;
public class Bootstrap {
 public static void main(String[] args) throws Exception {
  Class<?> l=Class.forName("me.zed_0xff.zombie_buddy.Loader");
  var f=l.getDeclaredField("g_instrumentation");f.setAccessible(true);f.set(null,FixtureAgent.inst);
  // Reproduce the two discovery-relevant steps of Loader.addJarToClasspath.
  Path jar=Path.of(args[3]); FixtureAgent.inst.appendToSystemClassLoaderSearch(new java.util.jar.JarFile(jar.toFile()));
  var known=l.getDeclaredField("g_known_jars");known.setAccessible(true);
  ((java.util.Set<Path>)known.get(null)).add(jar);
  var pe=Class.forName("me.zed_0xff.zombie_buddy.PatchEngine");var scan=pe.getMethod("collectPatches",String.class,ClassLoader.class);
  int old=((java.util.List<?>)scan.invoke(null,"cvterrain.visprofile.hooks",ClassLoader.getSystemClassLoader())).size();
  int corrected=((java.util.List<?>)scan.invoke(null,"cvterrain.visprofile.hooks",null)).size();
  System.out.println("DYNAMIC JAR SCAN old="+old+" corrected="+corrected);
  if(old!=0||corrected!=34)throw new AssertionError("dynamic discovery regression");
  Class.forName("cvterrain.visprofile.Run").getMethod("main",String[].class).invoke(null,(Object)args);
 }
}
