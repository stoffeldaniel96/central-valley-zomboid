package zombie.iso;
import java.util.List;
public class IsoGridSquare {
    public enum Direction {W,E,N,S}
    public record Sprite(String name){public String getName(){return name;}}
    public record Floor(Sprite sprite){public Sprite getSprite(){return sprite;}}
    public int x,y,z; public Floor floor; public Direction direction; public boolean stairs,room,extra;
    public IsoGridSquare(int x,int y,int z,String sprite,Direction d){this.x=x;this.y=y;this.z=z;floor=new Floor(new Sprite(sprite));direction=d;}
    public int getX(){return x;}public int getY(){return y;}public int getZ(){return z;}
    public Floor getFloor(){return floor;}public Direction getSlopedSurfaceDirection(){return direction;}
    public boolean TreatAsSolidFloor(){return floor!=null;}public boolean HasStairs(){return stairs;}public Object getRoom(){return room?this:null;}
    public List<?> getObjects(){return floor==null?List.of():extra?List.of(floor,this):List.of(floor);}
}
