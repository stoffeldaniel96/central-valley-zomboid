"""B01-M1: native integer-level placement/exposure controls; no runtime patches."""
import argparse, hashlib, io, json, zipfile
from pathlib import Path
import numpy as np
import build_b01_asset_mod as b

MOD='CV_B01_M1_Placement'
PACKET_SHA='2c15fdcc7826c57e4e61e19819c9462add5a29ac9fb55150c1da29226e7d4e56'
ASSET_SHA='689caf6e00329ae694a0a663cfa2e0c4d1fed80046b7c1985e8876468a2048c6'
FLOOR='floors_exterior_tilesandstone_01_3'
ROOF='blends_street_01_80'


def build(packet,out):
    assert b.sha(packet.read_bytes())==PACKET_SHA
    assert b.sha(Path(b.__file__).read_bytes())==ASSET_SHA
    with zipfile.ZipFile(packet) as f:
        meta=json.loads(f.read('report.json')); raw=f.read('shared_ground.npz')
        poster=f.read('CV_B01_Flat_Control/42/poster.png')
        thumb=f.read('CV_B01_Flat_Control/common/media/maps/CV_B01_Flat_Control/thumb.png')
        attribution=f.read('CV_B01_Flat_Control/ATTRIBUTION.txt')
    assert b.sha(raw)==meta['shared_ground_sha256']
    with np.load(io.BytesIO(raw),allow_pickle=False) as f: center=f['material_center']
    cx,cy=meta['world_cell']; ox,oy=cx*256,cy*256
    assert (cx,cy)==(51,42)
    levels={z:np.full((256,256),'',dtype='<U80') for z in range(-3,5)}
    levels[0][:]=np.array([meta['palette'][str(int(k))] for k in center.ravel()],dtype='<U80').reshape(256,256)
    rows=[]; occupied=set()
    for z in range(-3,4):
        for covered in (False,True):
            x=13100+16*(z+3); y=10910+20*int(covered)
            x0,y0=x-6,y-6; x1,y1=x+6,y+6
            assert ox<=x0<x1<=ox+256 and oy<=y0<y1<=oy+256
            pts={(i,j) for j in range(y0,y1) for i in range(x0,x1)}
            assert not occupied.intersection(pts); occupied.update(pts)
            sl=np.s_[y0-oy:y1-oy,x0-ox:x1-ox]
            levels[0][sl]=''; levels[z][sl]=FLOOR
            if covered: levels[z+1][sl]=ROOF
            rows.append(dict(id=f'{"covered" if covered else "open"}_{z:+d}',x=x,y=y,z=z,covered=covered,bounds=[x0,y0,x1,y1],floor=FLOOR,roof=ROOF if covered else None))
    for r in rows:
        x0,y0,x1,y1=r['bounds']; sl=np.s_[y0-oy:y1-oy,x0-ox:x1-ox]
        for z,a in levels.items():
            expected=FLOOR if z==r['z'] else ROOF if r['covered'] and z==r['z']+1 else ''
            assert np.all(a[sl]==expected)
    common=out/MOD/'common/media'; version=out/MOD/'42'; version.mkdir(parents=True,exist_ok=False)
    folder=common/'maps'/MOD; stats=b.write_cell(folder,(cx,cy),levels)
    assert stats['tiles']==65536+7*144 and stats['levels']==[-3,4]
    sx,sy=13148,10910
    (folder/'map.info').write_text(f'title=B01 M1 Native Placement\ndescription=Static signed-level controls only. Disposable save.\nfixed2x=true\nzoomX={sx}\nzoomY={sy}\nzoomS=14\n')
    (folder/'spawnpoints.lua').write_text(f'function SpawnPoints()\n return {{ unemployed = {{ {{ posX = {sx}, posY = {sy}, posZ = 0 }} }} }}\nend\n')
    (folder/'objects.lua').write_text('objects = {}\n')
    (version/'mod.info').write_text(f'name=B01 M1 Native Placement\nid={MOD}\ndescription=Native integer elevation diagnostic. No Java or custom tiles.\nversionMin=42.22\nposter=poster.png\n')
    (version/'poster.png').write_bytes(poster); (folder/'thumb.png').write_bytes(thumb); (out/MOD/'ATTRIBUTION.txt').write_bytes(attribution)
    lua=common/'lua/client'; lua.mkdir(parents=True)
    (lua/'CV_B01_M1.lua').write_text(Path(__file__).with_name('CV_B01_M1.lua').read_text())
    report=dict(status='offline_compiled_not_game_validated',world_cell=[cx,cy],map=stats,pads=rows,spawn=[sx,sy,0],floor_tiles=14*144,roof_tiles=7*144,java_changes=False,limitations=['Roof-only controls, no native room metadata or walls. Not genuine basements.','Static platforms intentionally discontinuous; do not walk off their edges.','Negative columns omit Z0 except where Z0 is an intended roof. Native auto-fill and native lighting not tested.','Off-screen chunk metadata remains the existing empty diagnostic format. No pathfinding, vehicles or continuous movement acceptance.'])
    (out/'placement_report.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps({k:v for k,v in report.items() if k!='pads'},indent=2))

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--packet',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();build(a.packet,a.out)
