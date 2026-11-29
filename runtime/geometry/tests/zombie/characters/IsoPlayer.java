package zombie.characters;
import zombie.iso.*;
public class IsoPlayer extends IsoMovingObject {
    public boolean local=true,dead,climbing,ragdoll,falling,knocked; public Object vehicle;
    public boolean isLocalPlayer(){return local;}
    public boolean isDead(){return dead;}
    public boolean isClimbing(){return climbing;}
    public boolean isRagdollSimulationActive(){return ragdoll;}
    public boolean isFalling(){return falling;} public boolean isKnockedDown(){return knocked;}
    public Object getVehicle(){return vehicle;}
}
