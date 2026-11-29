package cvterrain.geometry;

/** NW, NE, SW, SE in signed percent-storey; NW-SE triangle split. */
public record Surface(int nw, int ne, int sw, int se) {
    private static float clamp(float t) { return Math.max(0f, Math.min(1f,t)); }
    public float height(float u,float v) {
        if (!Float.isFinite(u)||!Float.isFinite(v)) throw new IllegalArgumentException("nonfinite coordinate");
        u=clamp(u); v=clamp(v);
        return (u>=v ? nw*(1-u)+ne*(u-v)+se*v : nw*(1-v)+sw*(v-u)+se*u)/100f;
    }
    public float min(){return Math.min(Math.min(nw,ne),Math.min(sw,se))/100f;}
    public float max(){return Math.max(Math.max(nw,ne),Math.max(sw,se))/100f;}
    public boolean flatZero(){return min()==0f&&max()==0f;}
    public boolean matches(Surface b,String direction) {
        return switch(direction) {
            case "N" -> nw==b.sw && ne==b.se;
            case "S" -> sw==b.nw && se==b.ne;
            case "W" -> nw==b.ne && sw==b.se;
            case "E" -> ne==b.nw && se==b.sw;
            default -> false;
        };
    }
}
