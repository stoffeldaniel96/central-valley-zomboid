"""Compile the pinned B01 continuous terrain and generated Java binding data. Native flat proxy; signed model geometry."""
import argparse, hashlib, io, json, math, shutil, zipfile
from pathlib import Path
import numpy as np
from PIL import Image
import build_b01_asset_mod as b
from b01_signed_probe import checked, compile_ir, trace, PACKET_SHA, STUDY_SHA, ASSET_SHA, EDGES
MOD='CV_B01_Continuous_Probe'; SHEET='cv_b01_continuous'

def direction(h): return 'E' if any(h) else ''
def generate_java(rows,path):
    coords=set(); lines=[]
    for r in rows:
        x,y,z=r['world']; h=r['corners']; sprite=r['sprite']; d=r['direction']
        if z!=0 or (x,y) in coords or len(h)!=4 or any(type(v)!=int or abs(v)>3 for v in h): raise ValueError('unsupported registry record')
        if not sprite or not all(c.isalnum() or c=='_' for c in sprite) or d not in ('','N','E','S','W'): raise ValueError('invalid identity')
        coords.add((x,y)); lines.append(f'        new Registry.Entry({x},{y},"{sprite}","{d}",new Surface({",".join(map(str,h))}))')
    path.write_text('package cvterrain.geometry;\n/** Generated from compiler report; do not edit. */\nfinal class RegistryData {\n static final Registry.Entry[] ENTRIES={\n'+',\n'.join(lines)+'\n };\n}\n')

def build(packet,study_path,out):
    checked(packet,PACKET_SHA);study=json.loads(checked(study_path,STUDY_SHA));checked(Path(b.__file__),ASSET_SHA)
    ir=compile_ir(study); b.SHEET=SHEET
    with zipfile.ZipFile(packet) as z:
        meta=json.loads(z.read('report.json'));raw=z.read('shared_ground.npz');poster=z.read('CV_B01_Flat_Control/42/poster.png');thumb=z.read('CV_B01_Flat_Control/common/media/maps/CV_B01_Flat_Control/thumb.png');attribution=z.read('CV_B01_Flat_Control/ATTRIBUTION.txt')
    assert b.sha(raw)==study['shared_ground_sha256']
    with np.load(io.BytesIO(raw),allow_pickle=False) as f: center=f['material_center']
    cx,cy=meta['world_cell']; ox,oy=cx*256,cy*256
    ground=np.array([meta['palette'][str(int(k))] for k in center.ravel()],dtype='<U80').reshape(256,256)
    x,y,X,Y=ir['bounds']; tiles={tuple(t['world_xy']):t for t in ir['placements']}; records=[]; ids={}; rows=[]
    # Flat collar keeps the continuous boundary inside the registry, without changing geometry.
    for j in range(y-1,Y+1):
        for i in range(x-1,X+1):
            t=tiles.get((i,j)); h=t['absolute_corner_percent'] if t else [0]*4
            k=int(center[j-oy,i-ox]); assert t is None or k==t['material']
            key=(k,tuple(h)); d=direction(h)
            if key not in ids:
                name=f'{SHEET}_{len(records)}';ids[key]=name;p=b.props(k,not any(h))
                if d:p.update(SlopedSurfaceDirection=d,SlopedSurfaceHeightMin='0',SlopedSurfaceHeightMax='0')
                records.append(dict(name=name,mask=[k]*16,heights=[v/100 for v in h],props=p))
            name=ids[key]; ground[j-oy,i-ox]=name;rows.append(dict(world=[i,j,0],corners=h,sprite=name,direction=d,material=k,collar=t is None))
    lookup={tuple(r['world'][:2]):r for r in rows}; edge_count=0
    for (i,j),r in lookup.items():
        for delta in [(1,0),(0,1)]:
            other=lookup.get((i+delta[0],j+delta[1]));a,c=EDGES[delta]
            if other:
                assert [r['corners'][k] for k in a]==[other['corners'][k] for k in c];edge_count+=1
    assert len(rows)==306 and edge_count==577
    common=out/MOD/'common/media';version=out/MOD/'42';version.mkdir(parents=True,exist_ok=False)
    for d in ['texturepacks','depthmaps','lua/client']:(common/d).mkdir(parents=True)
    images,depths=zip(*(b.raster(r['mask'],[0]*4) for r in records));pack=b.pack(images);b.validate_pack(pack,images)
    (common/'texturepacks'/f'{SHEET}.floor.pack').write_bytes(pack);(common/'texturepacks'/f'{SHEET}.pack').write_bytes(b'PZPK'+b.i32(1,0));(common/f'{SHEET}.tiles').write_bytes(b.tiledef(records))
    depth=Image.new('RGBA',(1024,256*math.ceil(len(records)/8)))
    for idx,d in enumerate(depths): depth.paste(d,(idx%8*128,idx//8*256))
    depth.save(common/'depthmaps'/f'DEPTH_{SHEET}.png')
    vp=common/'viewpoint/resourcepacks/cv.b01.continuous';models=vp/'models';models.mkdir(parents=True)
    manifest=['format=2','id=cv.b01.continuous','name=B01 Continuous Probe']
    for idx,r in enumerate(records):
        b.write_obj(models,r,r['mask'],r['heights']);manifest += [f'model.s{idx}={r["name"]}.obj',f'bind.{r["name"]}=s{idx},0,0,0,0,1']
        verts=[list(map(float,l.split()[1:])) for l in (models/(r['name']+'.obj')).read_text().splitlines() if l.startswith('v ')]
        assert all(abs(v[2]-h*ir['storey_m'])<1e-7 for v,h in zip(verts,r['heights']))
    (models/'manifest.txt').write_text('\n'.join(manifest)+'\n');(vp/'pack.properties').write_text('format=1\nid=cv.b01.continuous\nname=B01 Continuous Probe\nversion=0.1.0\ngame.min=42.22\nviewpoint.min=0.1.7\nmodels=models/manifest.txt\n')
    folder=common/'maps'/MOD;stats=b.write_cell(folder,(cx,cy),{0:ground});wx,wy=x-1,y+7
    (folder/'map.info').write_text(f'title=B01 Continuous Probe\ndescription=Experimental 240 square signed geometry; flat native diagnostic art.\nfixed2x=true\nzoomX={wx}\nzoomY={wy}\nzoomS=14\n');(folder/'spawnpoints.lua').write_text(f'function SpawnPoints()\n return {{ unemployed = {{ {{ posX = {wx}, posY = {wy}, posZ = 0 }} }} }}\nend\n');(folder/'objects.lua').write_text('objects = {}\n')
    (version/'mod.info').write_text(f'name=B01 Continuous Probe\nid={MOD}\ndescription=Experimental 240 square terrain; flat native diagnostic artwork.\nversionMin=42.22\npack={SHEET}\npack={SHEET}.floor\ntiledef={SHEET} 7284\nposter=poster.png\n');(version/'poster.png').write_bytes(poster);(folder/'thumb.png').write_bytes(thumb);(out/MOD/'ATTRIBUTION.txt').write_bytes(attribution)
    lua=trace(rows).replace('CV_SIGNED','CV_CONTINUOUS').replace('return (s[4]*(1-u)*(1-v)+s[5]*u*(1-v)+s[6]*(1-u)*v+s[7]*u*v)/100','if u>=v then return (s[4]*(1-u)+s[5]*(u-v)+s[7]*v)/100 end return (s[4]*(1-v)+s[6]*(v-u)+s[7]*u)/100')
    (common/'lua/client/CV_B01_ContinuousTrace.lua').write_text(lua)
    (out/'continuous_report.json').write_text(json.dumps(dict(status='compiled_offline_not_game_validated',bounds=ir['bounds'],map=stats,interior=240,collar=66,internal_edges=449,perimeter_edges=62,registered_edges=edge_count,mixed_sign=ir['blockers'],records=records,bindings=rows,limitations=['Native flat art intentionally isolates mechanics; exact signed Viewpoint models not runtime tested.','No Bullet mesh or navigation change; local player only.','C1 camera diagnostic retained. Step traversal not enabled.']),indent=2)+'\n')
    generate_java(rows,out/'source/cvterrain/geometry/RegistryData.java')
    print('Compiled',len(rows),'bindings',len(records),'assets',edge_count,'edges',stats)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--packet',type=Path,required=True);p.add_argument('--study',type=Path,required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();build(a.packet,a.study,a.out)
