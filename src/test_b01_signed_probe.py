import json, math, struct, sys, unittest
from pathlib import Path
import b01_signed_probe as probe

class SignedProbeTests(unittest.TestCase):
    def test_ir(self):
        r=json.loads(probe.checked(STUDY,probe.STUDY_SHA)); ir=probe.compile_ir(r)
        self.assertEqual(len(ir['placements']),240)
        self.assertEqual(ir['internal_edges'],449)
        self.assertEqual(ir['perimeter_edges'],62)
        self.assertEqual(ir['blockers'],[[13181,10836],[13182,10837]])
        self.assertEqual(sum(t['base_storey']==-1 for t in ir['placements']),68)
        for t in ir['placements']:
            for v,p in zip(t['vertices_m'],t['absolute_corner_percent']):
                self.assertAlmostEqual(v[2],p*math.sqrt(6)/100)
        r['placements'][0]['absolute_corner_percent'][0]=3
        with self.assertRaises(ValueError): probe.compile_ir(r)

    def test_disk(self):
        report=json.loads((OUT/'report.json').read_text()); folder=OUT/probe.MOD/'common/media/maps'/probe.MOD
        header=(folder/'51_42.lotheader').read_bytes(); self.assertEqual(header[:4],b'LOTH'); version,n=struct.unpack_from('<ii',header,4); self.assertEqual(version,1)
        names=[]; pos=12
        for _ in range(n):
            end=header.index(b'\n',pos); names.append(header[pos:end].decode()); pos=end+1
        self.assertEqual(struct.unpack_from('<6i',header,pos),(8,8,-1,0,0,0))
        raw=(folder/'world_51_42.lotpack').read_bytes(); self.assertEqual(struct.unpack_from('<4sii',raw),(b'LOTP',1,1024)); records={}
        for bi in range(1024):
            p,_=struct.unpack_from('<II',raw,12+bi*8); end=struct.unpack_from('<I',raw,20+bi*8)[0] if bi<1023 else len(raw); k=0
            while p<end:
                size,=struct.unpack_from('<i',raw,p);p+=4
                if size==-1:
                    skip,=struct.unpack_from('<i',raw,p);p+=4;k+=skip;continue
                self.assertEqual(size,2); room,idx=struct.unpack_from('<ii',raw,p);p+=8;self.assertEqual(room,-1)
                bx,by=divmod(bi,32);dx,dy=divmod(k%64,8); records[13056+bx*8+dx,10752+by*8+dy,-1+k//64]=names[idx];k+=1
            self.assertEqual((p,k),(end,128))
        self.assertEqual(len(records),65536);self.assertEqual(sum(k[2]==-1 for k in records),5)
        for t in report['route']:
            x,y,z=t['world'];self.assertEqual(records[x,y,z],t['sprite']);self.assertNotIn((x,y,-1 if z==0 else 0),records)
        self.assertFalse((folder.parent.parent/'tileGeometry.txt').exists())
        models=folder.parent.parent/'viewpoint/resourcepacks/cv.b01.signed/models'
        for t in report['route']:
            if t['world'][2]!=-1: continue
            verts=[list(map(float,line.split()[1:])) for line in (models/(t['sprite']+'.obj')).read_text().splitlines() if line.startswith('v ')]
            self.assertEqual(len(verts),4)
            for v,h in zip(verts,t['corners']): self.assertAlmostEqual(v[2]/math.sqrt(6)-1,h/100,places=7)

if __name__=='__main__':
    STUDY,OUT=map(Path,sys.argv[1:3]);unittest.main(argv=[sys.argv[0]],verbosity=2)
