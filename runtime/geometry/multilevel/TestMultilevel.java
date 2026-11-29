import cvterrain.geometry.Surface;
import java.nio.file.*;
import java.util.*;

/** Test existing Surface math over the expanded fixture, not native engine behavior. */
public class TestMultilevel {
    record Tile(int x,int y,int anchor,Surface s) {}
    static long key(int x,int y){return ((long)x<<32)|(y&0xffffffffL);}
    static int checks;
    static void ok(boolean b){checks++;if(!b)throw new AssertionError("check "+checks);}
    static void near(float a,float b){ok(Math.abs(a-b)<1e-6f);}
    public static void main(String[] args)throws Exception {
        Map<Long,Tile> rows=new HashMap<>();
        var lines=Files.readAllLines(Path.of(args[0]));
        for(String line:lines.subList(1,lines.size())){
            int[] v=Arrays.stream(line.split(",")).mapToInt(Integer::parseInt).toArray();
            var t=new Tile(v[0],v[1],v[6],new Surface(v[2],v[3],v[4],v[5]));
            ok(rows.put(key(t.x,t.y),t)==null);
        }
        ok(rows.size()==19200);
        int samples=0,edges=0,cross=0;
        float lo=0,hi=0;
        for(var t:rows.values()){
            var s=t.s;int a=t.anchor*100;
            var local=new Surface(s.nw()-a,s.ne()-a,s.sw()-a,s.se()-a);
            for(float u:new float[]{0,.25f,.5f,.75f,1})for(float v:new float[]{0,.25f,.5f,.75f,1}){
                float z=s.height(u,v);near(z,t.anchor+local.height(u,v));
                ok(z>=-3.000001f&&z<=3.000001f);lo=Math.min(lo,z);hi=Math.max(hi,z);samples++;
            }
            for(int d=0;d<2;d++){
                var b=rows.get(key(t.x+(d==0?1:0),t.y+(d==1?1:0)));if(b==null)continue;
                ok(s.matches(b.s,d==0?"E":"S"));ok(b.s.matches(s,d==0?"W":"N"));edges++;
                if(t.anchor!=b.anchor)cross++;
                for(float u:new float[]{0,.25f,.5f,.75f,1})near(d==0?s.height(1,u):s.height(u,1),d==0?b.s.height(0,u):b.s.height(u,0));
            }
        }
        near(lo,-3);near(hi,3);
        System.out.printf("PASS tiles=%d samples=%d edges=%d candidateCrossAnchor=%d checks=%d range=[%.2f,%.2f]%n",rows.size(),samples,edges,cross,checks,lo,hi);
    }
}
