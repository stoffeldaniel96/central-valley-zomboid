package zombie.iso;
public class IsoMovingObject {
    public IsoGridSquare current,last; public float lastX,lastY; public IsoGridSquare getLastSquare(){return last;} public float getLastX(){return lastX;} public float getLastY(){return lastY;} public IsoCell cell=new IsoCell();
    public float x=13175.5f,y=10835.5f,z=-.01f;
    public void setCurrent(IsoGridSquare q){current=q;} public void setCurrentSquareFromPosition(float x,float y,float z){setCurrent(null);} public IsoGridSquare getCurrentSquare(){return current;}
    public void setCurrentSquare(IsoGridSquare q){current=q;}
    public IsoCell getCell(){return cell;}
    private void handleSlopedSurface(){} public void runSlopePhase(){handleSlopedSurface();} public float setZ(float v){z=v;return z;}
    public float getX(){return x;} public float getY(){return y;} public float getZ(){return z;}
}
