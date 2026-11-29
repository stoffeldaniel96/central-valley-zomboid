package zombie.iso;
import java.util.List;
public class IsoGridSquare {
    public enum Direction {W,E,N,S,NE}
    public record Sprite(String name){public String getName(){return name;}}
    public record Floor(Sprite sprite){public Sprite getSprite(){return sprite;}}
    public int x,y,z; public Floor floor; public Direction direction; public boolean stairs,room,extra;
    public IsoGridSquare(int x,int y,int z,String sprite,Direction d){this.x=x;this.y=y;this.z=z;floor=new Floor(new Sprite(sprite));direction=d;}
    public final java.util.Map<Direction,IsoGridSquare> neighbors=new java.util.EnumMap<>(Direction.class);
    public IsoGridSquare getAdjacentSquare(Direction d){return neighbors.get(d);}
    public boolean isSlopedSurfaceEdgeBlocked(Direction d){return true;}
    public float getSlopedSurfaceHeight(float u,float v){return 0;} public int getX(){return x;}public int getY(){return y;}public int getZ(){return z;}
    public Floor getFloor(){return floor;}public Direction getSlopedSurfaceDirection(){return direction;}
    public boolean TreatAsSolidFloor(){return floor!=null;}public boolean HasStairs(){return stairs;}public Object getRoom(){return room?this:null;}
    public List<?> getObjects(){return floor==null?List.of():extra?List.of(floor,this):List.of(floor);}
}
