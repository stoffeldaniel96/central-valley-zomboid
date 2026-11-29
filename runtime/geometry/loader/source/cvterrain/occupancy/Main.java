package cvterrain.occupancy;

/** Resolve the target before ZombieBuddy scans this package; do not initialize it. */
public final class Main {
    public static void main(String[] args) {
        try {
            Class<?> target = Class.forName("zombie.iso.IsoMovingObject", false, Main.class.getClassLoader());
            System.out.println("[CV_LOADER] resolved " + target.getName() + " before patch registration");
        } catch (ClassNotFoundException | LinkageError e) {
            System.err.println("[CV_LOADER] target resolution failed: " + e);
        }
    }
}
