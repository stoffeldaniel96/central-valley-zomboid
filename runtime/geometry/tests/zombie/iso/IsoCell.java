package zombie.iso;
public class IsoCell {
    public IsoGridSquare upper,lower;
    public IsoGridSquare getGridSquare(int x,int y,int z){
        IsoGridSquare q=z==0?upper:z==-1?lower:null;
        return q!=null&&q.x==x&&q.y==y?q:null;
    }
}
