"""Experimental Z0 occupancy / signed local elevation probe; no Java hooks."""
import argparse, importlib.util, io, json, math, zipfile
from collections import Counter
from pathlib import Path
import numpy as np
from PIL import Image
from b01_signed_probe import checked, compile_ir, trace, PACKET_SHA, STUDY_SHA, ASSET_SHA, ROUTE, EDGES

MOD='CV_B01_Ground_Level_Probe'
SHEET='cv_b01_groundlevel'

def sample(corners,u,v):
    """Signed percent of a storey; same NW-SE triangles as the shared mesh."""
    if len(corners)!=4 or not (math.isfinite(u) and math.isfinite(v) and 0<=u<=1 and 0<=v<=1):
        raise ValueError('Invalid sample')
    a,b,c,d=corners
    return (a*(1-u)+b*(u-v)+d*v if u>=v else a*(1-v)+c*(v-u)+d*u)/100

def plan(study):
    ir=compile_ir(study)
    return dict(ir,status='experimental_Z0_occupancy_plan_not_runtime_validated',placements=[dict(t,experimental_logical_z=0,experimental_local_corner_percent=t['absolute_corner_percent']) for t in ir['placements']])

def build(packet,study_path,asset_source,out):
    checked(packet,PACKET_SHA); study=json.loads(checked(study_path,STUDY_SHA)); checked(asset_source,ASSET_SHA)
    ir=plan(study); lookup={tuple(t['world_xy']):t for t in ir['placements']}
    spec=importlib.util.spec_from_file_location('b01_legacy_assets',asset_source); b=importlib.util.module_from_spec(spec); spec.loader.exec_module(b); b.SHEET=SHEET
    with zipfile.ZipFile(packet) as z:
        meta=json.loads(z.read('report.json')); raw=z.read('shared_ground.npz')
        poster=z.read('CV_B01_Flat_Control/42/poster.png'); thumb=z.read('CV_B01_Flat_Control/common/media/maps/CV_B01_Flat_Control/thumb.png'); attribution=z.read('CV_B01_Flat_Control/ATTRIBUTION.txt')
    if b.sha(raw)!=study['shared_ground_sha256']: raise ValueError('Ground hash mismatch')
    with np.load(io.BytesIO(raw),allow_pickle=False) as f: center=f['material_center']
    cx,cy=meta['world_cell']; ox,oy=cx*256,cy*256
    ground=np.array([meta['palette'][str(int(k))] for k in center.ravel()],dtype='<U80').reshape(256,256)
    records=[]; ids={}; route=[]
    for x,y in ROUTE:
        h=lookup[(x,y)]['absolute_corner_percent'] if (x,y) in lookup else [0]*4
        k=int(center[y-oy,x-ox]); name=str(ground[y-oy,x-ox])
        if any(h):
            a,c,d,e=h; dx,dy=c-a,d-a
            if a+e!=c+d or (dx and dy): raise ValueError('Probe must be cardinal or flat')
            direction='E' if dx>0 else 'W' if dx<0 else 'S' if dy>0 else 'N' if dy<0 else 'E'
            key=(k,tuple(h))
            if key not in ids:
                name=f'{SHEET}_{len(records)}'; ids[key]=name; props=b.props(k,False)
                props.update(SlopedSurfaceDirection=direction,SlopedSurfaceHeightMin=str(min(h)),SlopedSurfaceHeightMax=str(max(h)))
                records.append(dict(name=name,mask=[k]*16,heights=[v/100 for v in h],props=props))
            name=ids[key]; ground[y-oy,x-ox]=name
        route.append(dict(world=[x,y,0],corners=h,sprite=name,material=k))
    for s,t in zip(route,route[1:]):
        a,bb=EDGES[(t['world'][0]-s['world'][0],t['world'][1]-s['world'][1])]
        if [s['corners'][k] for k in a]!=[t['corners'][k] for k in bb]: raise ValueError('Route edge mismatch')
    out.mkdir(parents=True,exist_ok=False); common=out/MOD/'common/media'; version=out/MOD/'42'; version.mkdir(parents=True)
    for d in ['texturepacks','depthmaps','lua/client']: (common/d).mkdir(parents=True)
    # Deliberately flat native proxy art: isolates logical occupancy without negative sprite-frame clipping.
    images,depths=zip(*(b.raster(r['mask'],[0]*4) for r in records)); pack=b.pack(images); b.validate_pack(pack,images)
    (common/'texturepacks'/f'{SHEET}.floor.pack').write_bytes(pack); (common/'texturepacks'/f'{SHEET}.pack').write_bytes(b'PZPK'+b.i32(1,0)); (common/f'{SHEET}.tiles').write_bytes(b.tiledef(records))
    depth=Image.new('RGBA',(1024,256*math.ceil(len(records)/8)))
    for i,d in enumerate(depths): depth.paste(d,(i%8*128,i//8*256))
    depth.save(common/'depthmaps'/f'DEPTH_{SHEET}.png')
    vp=common/'viewpoint/resourcepacks/cv.b01.groundlevel'; models=vp/'models'; models.mkdir(parents=True)
    manifest=['format=2','id=cv.b01.groundlevel','name=B01 Ground Level Probe']
    for i,r in enumerate(records):
        b.write_obj(models,r,r['mask'],r['heights']); manifest += [f'model.s{i}={r["name"]}.obj',f'bind.{r["name"]}=s{i},0,0,0,0,1']
    (models/'manifest.txt').write_text('\n'.join(manifest)+'\n'); (vp/'pack.properties').write_text('format=1\nid=cv.b01.groundlevel\nname=B01 Ground Level Probe\nversion=0.1.0\ngame.min=42.22\nviewpoint.min=0.1.7\nmodels=models/manifest.txt\n')
    folder=common/'maps'/MOD; stats=b.write_cell(folder,(cx,cy),{0:ground})
    wx,wy,wz=route[0]['world']; (folder/'map.info').write_text(f'title=B01 Ground Level Probe\ndescription=Experimental signed local heights; flat native art proxy.\nfixed2x=true\nzoomX={wx}\nzoomY={wy}\nzoomS=14\n'); (folder/'spawnpoints.lua').write_text(f'function SpawnPoints()\n return {{ unemployed = {{ {{ posX = {wx}, posY = {wy}, posZ = {wz} }} }} }}\nend\n'); (folder/'objects.lua').write_text('objects = {}\n')
    (version/'mod.info').write_text(f'name=B01 Ground Level Probe\nid={MOD}\ndescription=Experimental; native flat proxy art.\nversionMin=42.22\npack={SHEET}\npack={SHEET}.floor\ntiledef={SHEET} 7283\nposter=poster.png\n')
    (version/'poster.png').write_bytes(poster); (folder/'thumb.png').write_bytes(thumb); (out/MOD/'ATTRIBUTION.txt').write_bytes(attribution)
    (common/'lua/client/CV_B01_GroundLevelTrace.lua').write_text(trace(route).replace('CV_SIGNED','CV_GROUND_LEVEL'))
    (out/'continuity_z0_plan.json').write_text(json.dumps(ir,indent=2)+'\n')
    (out/'report.json').write_text(json.dumps(dict(status='offline_only',route=route,map=stats,custom_assets=records,asset_uses=dict(Counter(t['sprite'] for t in route if any(t['corners']))),continuous_route_edges=6,limitations=['Native flat proxy art is intentional; Viewpoint models contain exact signed geometry.','Negative slope property parsing, actor square selection and rendering unverified.','No Java, Bullet or tileGeometry override; only five route squares compiled; whole 240-square plan is offline only.']),indent=2)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ['packet','study','asset-source','out']: p.add_argument('--'+arg,type=Path,required=True)
    a=p.parse_args(); build(a.packet,a.study,a.asset_source,a.out)
