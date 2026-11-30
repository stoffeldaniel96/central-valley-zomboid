import cvterrain.m2geometry.Registry;
import cvterrain.m2geometry.Traversal;
/** Source-only M2 seam regression; uses original compiled registry, not a game engine. */
public final class SeamContract {
    static int checks;
    static void check(boolean b, String message) {
        if (!b) throw new AssertionError(message);
        checks++;
    }
    public static void main(String[] args) {
        for (int y=10912; y<10920; y++) {
            var flat=Registry.get(13137,y);
            var ramp=Registry.get(13138,y);
            check(flat.z()==-1 && ramp.z()==-1, "same native anchor");
            check(Traversal.adjacent(flat,ramp) && Traversal.adjacent(ramp,flat), "bidirectional continuous edge");
            for(int n=0;n<=1024;n++) {
                float wy=y+n/1024f;
                check(Traversal.h(flat,13138,wy)==-1f, "flat endpoint");
                check(Traversal.h(ramp,13138,wy)==-1f, "ramp endpoint");
                float left=Math.nextDown(13138f), right=Math.nextUp(13138f);
                check(Traversal.h(flat,left,wy)==-1f, "flat adjacent float");
                check(Math.abs(Traversal.h(ramp,right,wy)-(-1f+0.1f*(right-13138)))<1e-6f, "ramp adjacent float");
            }
        }
        var ramp=Registry.get(13138,10912);
        // Characterization only: a mismatched pose could fail the R5B height guard.
        // Not a reproduction of the rejected live snapshot.
        check(!Traversal.close(-1f,Traversal.h(ramp,13138.3f,10912f)), "stale-height example fails old guard");
        check(Traversal.close(-1f,Traversal.h(ramp,13138f,10912f)), "coherent exact seam passes old guard");
        System.out.println("SeamContract PASS checks="+checks);
    }
}
