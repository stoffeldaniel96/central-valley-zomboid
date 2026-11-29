package zombie.iso;
public class IsoCell {
    public IsoGridSquare upper,lower,extraUpper;
    public IsoGridSquare getGridSquare(int x,int y,int z){
        IsoGridSquare q=z==0?upper:z==-1?lower:null;
        if(q!=null&&q.x==x&&q.y==y)return q;
        return z==0&&extraUpper!=null&&extraUpper.x==x&&extraUpper.y==y?extraUpper:null;
    }
}
