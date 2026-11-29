"""Generate a synthetic multi-storey B01 extension; offline geometry only."""
import argparse
import csv
import json
import math
from pathlib import Path

X0,Y0=13064,10864
W,H=192,100
R=46
PLATEAU=3
STOREY_M=2.45
CENTERS=((48,50,-1),(144,50,1))


def height(x,y):
    value=0.0
    for cx,cy,sign in CENTERS:
        r=math.hypot(x-cx,y-cy)
        if r<R:
            value+=sign*150*(1+math.cos(math.pi*max(0,r-PLATEAU)/(R-PLATEAU)))
    return round(value)


def generate(out):
    out.mkdir(parents=True,exist_ok=True)
    vertices={(x,y):height(x,y) for y in range(H+1) for x in range(W+1)}
    rows={}
    for y in range(H):
        for x in range(W):
            rows[x,y]=tuple(vertices[p] for p in ((x,y),(x+1,y),(x,y+1),(x+1,y+1)))
    edges=transitions=0
    grade=0.0
    anchor_hist={}
    max_local=0
    for (x,y),h in rows.items():
        nw,ne,sw,se=h
        grade=max(grade,math.hypot(ne-nw,se-ne)*STOREY_M/100,math.hypot(se-sw,sw-nw)*STOREY_M/100)
        anchor=min(h)//100 # candidate only, not a runtime decision
        anchor_hist[anchor]=anchor_hist.get(anchor,0)+1
        max_local=max(max_local,max(h)-anchor*100)
        for delta,ai,bi in [((1,0),(1,3),(0,2)),((0,1),(2,3),(0,1))]:
            b=rows.get((x+delta[0],y+delta[1]))
            if b is None: continue
            assert tuple(h[i] for i in ai)==tuple(b[i] for i in bi)
            edges+=1
            transitions+=anchor!=min(b)//100
    assert min(vertices.values())==-300 and max(vertices.values())==300
    assert all(rows[cx,cy]==(sign*300,)*4 for cx,cy,sign in CENTERS)
    assert all(h==0 for (x,y),h in vertices.items() if x in (0,W) or y in (0,H))
    assert grade<.32
    with (out/'multilevel_registry.csv').open('w',newline='') as f:
        writer=csv.writer(f);writer.writerow(['x','y','nw','ne','sw','se','candidate_anchor_z'])
        for (x,y),h in rows.items():writer.writerow([X0+x,Y0+y,*h,min(h)//100])
    with (out/'centerline.csv').open('w',newline='') as f:
        writer=csv.writer(f);writer.writerow(['world_x','world_y','physical_z','relative_m'])
        for x in range(W+1):writer.writerow([X0+x,Y0+50,vertices[x,50]/100,vertices[x,50]*STOREY_M/100])
    report=dict(status='offline_only_not_installable',units='signed integer percent-storey',storey_m=STOREY_M,datum='synthetic relative zero; production datum undecided',bounds=[X0,Y0,X0+W,Y0+H],shape=[W,H],surface_count=len(rows),vertex_count=len(vertices),matched_shared_edges=edges,min_z=-3,max_z=3,maximum_triangle_grade=grade,plateau_radius_m=PLATEAU,outer_radius_m=R,anchor_candidate='floor(min(corner_z)); analysis only',candidate_anchor_counts=anchor_hist,candidate_cross_anchor_edges=transitions,candidate_max_local_percent=max_local,centers=[{'x':X0+cx,'y':Y0+cy,'z':sign*3} for cx,cy,sign in CENTERS],source='synthetic cosine swells, not geographic source terrain',runtime_changes=False)
    (out/'report.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--out',type=Path,required=True);generate(p.parse_args().out)
