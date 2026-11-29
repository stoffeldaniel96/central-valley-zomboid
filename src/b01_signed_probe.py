"""B01 signed-level diagnostic and renderer-independent continuity IR. Not a playable terrain compiler."""
import argparse, hashlib, importlib.util, io, json, math, zipfile
from pathlib import Path
import numpy as np
from PIL import Image

PACKET_SHA = '2c15fdcc7826c57e4e61e19819c9462add5a29ac9fb55150c1da29226e7d4e56'
STUDY_SHA = '908ef1e93cb0bacdbd7068e38b8123465ad0fb5e7e1ebf048de7b7a8a9352b22'
ASSET_SHA = '689caf6e00329ae694a0a663cfa2e0c4d1fed80046b7c1985e8876468a2048c6'
ROUTE = [(13173,10835),(13174,10835),(13175,10835),(13176,10835),(13177,10835),(13177,10834),(13177,10833)]
EDGES = {(1,0):((1,3),(0,2)),(-1,0):((0,2),(1,3)),(0,1):((2,3),(0,1)),(0,-1):((0,1),(2,3))}
MOD = 'CV_B01_Signed_Probe'
SHEET = 'cv_b01_signed'

def checked(path, digest):
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() != digest:
        raise ValueError(f'Unexpected checkpoint input: {path}')
    return raw

def compile_ir(study):
    x,y,X,Y = study['bounds_world_half_open']
    nodes = study['corner_percent']
    tiles = {tuple(t['world_xy']):t for t in study['placements']}
    if len(tiles) != (X-x)*(Y-y) or len(study['placements']) != len(tiles):
        raise ValueError('Missing or duplicate tiles')
    result = []
    for j in range(y,Y):
        for i in range(x,X):
            t = tiles[i,j]; a,b = j-y,i-x
            h = [nodes[a][b],nodes[a][b+1],nodes[a+1][b],nodes[a+1][b+1]]
            base = min(h)//100
            fits = max(h)<=100*(base+1)
            local = [v-100*base for v in h] if fits else None
            if h!=t['absolute_corner_percent'] or (base if fits else None)!=t['base_storey'] or local!=t['local_corner_percent']:
                raise ValueError(f'Inconsistent geometry at {i,j}')
            result.append(dict(t, vertices_m=[[u,v,p*study['storey_m']/100] for (u,v),p in zip([(0,0),(1,0),(0,1),(1,1)],h)], triangles=[[0,1,3],[0,3,2]], native_interval_fits=fits))
    edges = 0
    for (i,j),t in tiles.items():
        for delta in [(1,0),(0,1)]:
            dx,dy=delta; other=tiles.get((i+dx,j+dy)); a,b=EDGES[delta]
            if other is None: continue
            if [t['absolute_corner_percent'][k] for k in a]!=[other['absolute_corner_percent'][k] for k in b]: raise ValueError('Broken shared edge')
            edges+=1
    perimeter=nodes[0]+nodes[-1]+[r[0] for r in nodes]+[r[-1] for r in nodes]
    if any(perimeter): raise ValueError('Nonzero perimeter')
    return dict(status='offline_geometry_only', bounds=study['bounds_world_half_open'], storey_m=study['storey_m'], internal_edges=edges, perimeter_edges=2*(X-x+Y-y), placements=result, blockers=[t['world_xy'] for t in result if not t['native_interval_fits']])

def build(packet, study_path, asset_source, out):
    checked(packet,PACKET_SHA); study=json.loads(checked(study_path,STUDY_SHA)); checked(asset_source,ASSET_SHA)
    ir=compile_ir(study); lookup={tuple(t['world_xy']):t for t in ir['placements']}
    spec=importlib.util.spec_from_file_location('b01_legacy_assets',asset_source); b=importlib.util.module_from_spec(spec); spec.loader.exec_module(b); b.SHEET=SHEET
    with zipfile.ZipFile(packet) as z:
        meta=json.loads(z.read('report.json')); raw=z.read('shared_ground.npz')
    if hashlib.sha256(raw).hexdigest()!=study['shared_ground_sha256']: raise ValueError('Ground hash mismatch')
    with np.load(io.BytesIO(raw),allow_pickle=False) as f: center=f['material_center']
    cx,cy=meta['world_cell']; ox,oy=cx*256,cy*256
    levels={0:np.array([meta['palette'][str(int(k))] for k in center.ravel()],dtype='<U80').reshape(256,256),-1:np.full((256,256),'',dtype='<U80')}
    records=[]; ids={}; route=[]
    for x,y in ROUTE:
        t=lookup.get((x,y)); h=t['absolute_corner_percent'] if t else [0]*4
        z=t['base_storey'] if t else 0; k=int(center[y-oy,x-ox]); name=str(levels[0][y-oy,x-ox])
        if z==-1:
            local=t['local_corner_percent']; a,c,d,e=local; dx,dy=c-a,d-a
            if a+e!=c+d or (dx and dy): raise ValueError('Probe must be cardinal or flat')
            direction='E' if dx>0 else 'W' if dx<0 else 'S' if dy>0 else 'N' if dy<0 else 'E'
            key=(k,tuple(local))
            if key not in ids:
                name=f'{SHEET}_{len(records)}'; ids[key]=name; props=b.props(k,False); props.update(SlopedSurfaceDirection=direction,SlopedSurfaceHeightMin=str(min(local)),SlopedSurfaceHeightMax=str(max(local)))
                records.append(dict(name=name,mask=[k]*16,heights=[v/100 for v in local],props=props))
            name=ids[key]; levels[0][y-oy,x-ox]=''; levels[-1][y-oy,x-ox]=name
        route.append(dict(world=[x,y,z],corners=h,sprite=name,material=k))
    for s,t in zip(route,route[1:]):
        a,bidx=EDGES[(t['world'][0]-s['world'][0],t['world'][1]-s['world'][1])]
        if [s['corners'][k] for k in a]!=[t['corners'][k] for k in bidx]: raise ValueError('Route edge mismatch')
    out.mkdir(parents=True,exist_ok=False); common=out/MOD/'common/media'; version=out/MOD/'42'; version.mkdir(parents=True)
    for d in ['texturepacks','depthmaps','lua/client']: (common/d).mkdir(parents=True)
    images,depths=zip(*(b.raster(r['mask'],r['heights']) for r in records)); pack=b.pack(images); b.validate_pack(pack,images)
    (common/'texturepacks'/f'{SHEET}.floor.pack').write_bytes(pack); (common/'texturepacks'/f'{SHEET}.pack').write_bytes(b'PZPK'+b.i32(1,0)); (common/f'{SHEET}.tiles').write_bytes(b.tiledef(records))
    depth=Image.new('RGBA',(1024,256*math.ceil(len(records)/8)))
    for i,d in enumerate(depths): depth.paste(d,(i%8*128,i//8*256))
    depth.save(common/'depthmaps'/f'DEPTH_{SHEET}.png')
    vp=common/'viewpoint/resourcepacks/cv.b01.signed'; models=vp/'models'; models.mkdir(parents=True); manifest=['format=2','id=cv.b01.signed','name=B01 Signed Probe']
    for i,r in enumerate(records):
        b.write_obj(models,r,r['mask'],r['heights']); manifest += [f'model.s{i}={r["name"]}.obj',f'bind.{r["name"]}=s{i},0,0,0,0,1']
    (models/'manifest.txt').write_text('\n'.join(manifest)+'\n'); (vp/'pack.properties').write_text('format=1\nid=cv.b01.signed\nname=B01 Signed Probe\nversion=0.1.0\nauthor=Central Valley Zomboid\ngame.min=42.22\nviewpoint.min=0.1.7\nmodels=models/manifest.txt\n')
    folder=common/'maps'/MOD; stats=b.write_cell(folder,(cx,cy),levels)
    wx,wy,wz=route[0]['world']; (folder/'map.info').write_text(f'title=B01 Signed Probe\ndescription=Diagnostic only\nfixed2x=true\nzoomX={wx}\nzoomY={wy}\nzoomS=14\n'); (folder/'spawnpoints.lua').write_text(f'function SpawnPoints()\n return {{ unemployed = {{ {{ posX = {wx}, posY = {wy}, posZ = {wz} }} }} }}\nend\n'); (folder/'objects.lua').write_text('objects = {}\n')
    (version/'mod.info').write_text(f'name=B01 Signed Probe\nid={MOD}\ndescription=Diagnostic only\nversionMin=42.22\npack={SHEET}\npack={SHEET}.floor\ntiledef={SHEET} 7282\nposter=poster.png\n')
    with zipfile.ZipFile(packet) as f:
        (version/'poster.png').write_bytes(f.read('CV_B01_Flat_Control/42/poster.png')); (folder/'thumb.png').write_bytes(f.read('CV_B01_Flat_Control/common/media/maps/CV_B01_Flat_Control/thumb.png')); (out/MOD/'ATTRIBUTION.txt').write_bytes(f.read('CV_B01_Flat_Control/ATTRIBUTION.txt'))
    (common/'lua/client/CV_B01_SignedTrace.lua').write_text(trace(route))
    (out/'continuity_ir.json').write_text(json.dumps(ir,indent=2)+'\n'); (out/'report.json').write_text(json.dumps(dict(status='offline_only',route=route,map=stats,custom_assets=len(records),continuous_route_edges=6,limitations=['Only five depressed squares compiled; rest is flat control, off-route discontinuities intentional.','Center materials only; no custom Bullet meshes, no tileGeometry override, no Java patches.','Full IR is not an installable 240-square terrain. Negative-level traversal, visibility, Viewpoint origin, slope edge and actor rounding unknown.']),indent=2)+'\n')

def trace(route):
    rows=',\n'.join(' {'+','.join(map(str,s['world']+s['corners']))+'}' for s in route)
    return '''local samples={\n'''+rows+'''\n}
local seen,ticks={},0
local function safe(fn) local ok,v=pcall(fn); return ok and tostring(v) or 'ERR:'..tostring(v) end
local function log(s) print('[CV_SIGNED] '..s) end
local function floorName(q)
 if not q then return 'NO_SQUARE' end
 local floor=q:getFloor()
 if not floor then return 'NO_FLOOR' end
 local sprite=floor:getSprite()
 if not sprite then return 'NO_SPRITE' end
 return tostring(sprite:getName())
end
local function currentZ(p)
 local q=p:getCurrentSquare()
 if not q then return 'NO_SQUARE' end
 return tostring(q:getZ())
end
local function height(s,u,v) return (s[4]*(1-u)*(1-v)+s[5]*u*(1-v)+s[6]*(1-u)*v+s[7]*u*v)/100 end
local function query(s,q,u,v)
 return string.format(' expectedAbs=%.5f expectedLocal=%.5f',height(s,u,v),height(s,u,v)-s[3])..' slope='..safe(function() return q:getSlopedSurfaceHeight(u,v) end)..' apparent='..safe(function() return q:getApparentZ(u,v) end)
end
Events.OnPlayerUpdate.Add(function(p)
 ticks=ticks+1; if ticks%20~=0 then return end
 local x,y,z=p:getX(),p:getY(),p:getZ(); local cell=getCell()
 for _,s in ipairs(samples) do
  if math.abs(x-s[1])<6 and math.abs(y-s[2])<6 then
   local key=s[1]..','..s[2]..','..s[3]; local q=cell:getGridSquare(s[1],s[2],s[3]); local other=cell:getGridSquare(s[1],s[2],s[3]==0 and -1 or 0)
   local floor,otherFloor=floorName(q),floorName(other)
   local hasFloor=q and q:getFloor()~=nil
   local state=floor..'/'..otherFloor
   if seen[key]~=state then
    seen[key]=state; log('SQUARE '..key..' floor='..floor..' otherFloor='..otherFloor)
    if hasFloor then
     log('PROPERTIES '..key..' min='..safe(function() return q:getSlopedSurfaceHeightMin() end)..' max='..safe(function() return q:getSlopedSurfaceHeightMax() end))
     for _,v in ipairs({.05,.5,.95}) do for _,u in ipairs({.05,.5,.95}) do log('GRID '..key..' u='..u..' v='..v..query(s,q,u,v)) end end
     for _,d in ipairs({'N','E','S','W'}) do log('EDGE '..key..' '..d..' blocked='..safe(function() return q:isSlopedSurfaceEdgeBlocked(IsoDirections[d]) end)) end
    end
   end
   if math.floor(x)==s[1] and math.floor(y)==s[2] then
    log('PLAYER '..key..' xyz='..x..','..y..','..z..' currentSquareZ='..currentZ(p)..(hasFloor and query(s,q,x-s[1],y-s[2]) or ' MISSING_TARGET_FLOOR'))
   end
  end
 end
end)
log('installed v2; null-safe signed absolute and local height trace')
'''

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ['packet','study','asset-source','out']: p.add_argument('--'+arg,type=Path,required=True)
    a=p.parse_args(); build(a.packet,a.study,a.asset_source,a.out)
