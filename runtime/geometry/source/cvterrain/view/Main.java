package cvterrain.view;

public final class Main {
    public static void main(String[] args) {
        try {
            Class<?> target=Class.forName("zombie.iso.IsoCamera$FrameState",false,Main.class.getClassLoader());
            System.out.println("[CV_LOADER] resolved "+target.getName()+" before patch registration");
        } catch (ClassNotFoundException | LinkageError e) {
            System.err.println("[CV_VIEW] target resolution failed: "+e);
        }
    }
}
