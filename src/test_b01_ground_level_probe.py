"""Local integration checks: python test_b01_ground_level_probe.py STUDY OUTPUT."""
import json, math, struct, sys, unittest
from pathlib import Path
from b01_ground_level_probe import MOD, SHEET, sample, plan, checked, STUDY_SHA

class GroundLevelTests(unittest.TestCase):
    def test_geometry(self):
        study=json.loads(checked(STUDY,STUDY_SHA)); ir=plan(study)
        self.assertEqual((len(ir['placements']),ir['internal_edges'],ir['perimeter_edges']),(240,449,62))
        tiles={tuple(t['world_xy']):t['experimental_local_corner_percent'] for t in ir['placements']}
        for t in ir['placements']:
            x,y=t['world_xy']; h=tiles[x,y]; self.assertEqual(t['experimental_logical_z'],0)
            self.assertEqual(h,t['absolute_corner_percent'])
            for i,(u,v) in enumerate(((0,0),(1,0),(0,1),(1,1))): self.assertAlmostEqual(sample(h,u,v),t['vertices_m'][i][2]/ir['storey_m'])
            for q in (0,.25,.5,.75,1):
                if (x+1,y) in tiles: self.assertAlmostEqual(sample(h,1,q),sample(tiles[x+1,y],0,q))
                if (x,y+1) in tiles: self.assertAlmostEqual(sample(h,q,1),sample(tiles[x,y+1],q,0))
        for xy in ir['blockers']:
            h=tiles[tuple(xy)]; self.assertLess(sample(h,.25,.75),0); self.assertGreater(sample(h,.75,.25),0)
        self.assertAlmostEqual(sample([0,0,6,0],.25,.75),.03)
        with self.assertRaises(ValueError): sample([0]*4,1.1,0)

    def test_output(self):
        report=json.loads((OUT/'report.json').read_text()); media=OUT/MOD/'common/media'; folder=media/'maps'/MOD
        raw=(folder/'51_42.lotheader').read_bytes(); magic,version,n=struct.unpack_from('<4sii',raw); self.assertEqual((magic,version),(b'LOTH',1)); p=12; names=[]
        for _ in range(n):
            end=raw.index(b'\n',p); names.append(raw[p:end].decode()); p=end+1
        self.assertEqual(struct.unpack_from('<6i',raw,p),(8,8,0,0,0,0))
        raw=(folder/'world_51_42.lotpack').read_bytes(); self.assertEqual(struct.unpack_from('<4sii',raw),(b'LOTP',1,1024)); records={}
        for bi in range(1024):
            p,zero=struct.unpack_from('<II',raw,12+bi*8); self.assertEqual(zero,0)
            for k in range(64):
                size,room,idx=struct.unpack_from('<iii',raw,p);p+=12;self.assertEqual((size,room),(2,-1));bx,by=divmod(bi,32);dx,dy=divmod(k,8);records[13056+bx*8+dx,10752+by*8+dy]=names[idx]
            self.assertEqual(p,struct.unpack_from('<I',raw,20+bi*8)[0] if bi<1023 else len(raw))
        self.assertEqual(len(records),65536);self.assertEqual(sum(n.startswith(SHEET+'_') for n in records.values()),5)
        for t in report['route']:
            x,y,z=t['world']; self.assertEqual(z,0);self.assertEqual(records[x,y],t['sprite'])
            if any(t['corners']):
                model=media/'viewpoint/resourcepacks/cv.b01.groundlevel/models'/(t['sprite']+'.obj')
                verts=[list(map(float,l.split()[1:])) for l in model.read_text().splitlines() if l.startswith('v ')]
                self.assertEqual(len(verts),4)
                for v,h in zip(verts,t['corners']): self.assertAlmostEqual(v[2],h*math.sqrt(6)/100,places=7)
        raw=(media/f'{SHEET}.tiles').read_bytes(); self.assertEqual(raw[:4],b'tdef'); p=12
        for _ in range(2): p=raw.index(b'\n',p)+1
        width,height,_,count=struct.unpack_from('<4i',raw,p);p+=16;self.assertEqual(count,width*height)
        for i in range(count):
            n,=struct.unpack_from('<i',raw,p);p+=4; props={}
            for _ in range(n):
                end=raw.index(b'\n',p);key=raw[p:end].decode();p=end+1;end=raw.index(b'\n',p);props[key]=raw[p:end].decode();p=end+1
            if i<len(report['custom_assets']): self.assertEqual(props,report['custom_assets'][i]['props']);self.assertLess(int(props['SlopedSurfaceHeightMin']),0)
        self.assertEqual(p,len(raw));self.assertFalse((media/'tileGeometry.txt').exists())

if __name__=='__main__':
    STUDY,OUT=map(Path,sys.argv[1:3]);unittest.main(argv=[sys.argv[0]],verbosity=2)
