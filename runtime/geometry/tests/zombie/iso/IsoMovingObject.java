package zombie.iso;
public class IsoMovingObject {
    public IsoGridSquare current; public IsoCell cell=new IsoCell();
    public float x=13175.5f,y=10835.5f,z=-.01f;
    public IsoGridSquare getCurrentSquare(){return current;}
    public void setCurrentSquare(IsoGridSquare q){current=q;}
    public IsoCell getCell(){return cell;}
    public float getX(){return x;} public float getY(){return y;} public float getZ(){return z;}
}
