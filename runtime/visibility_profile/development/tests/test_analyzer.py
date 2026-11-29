import csv,gzip,struct,tempfile,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from analyze_capture import analyze

def bits(f):return struct.unpack('!i',struct.pack('!f',f))[0]
with tempfile.TemporaryDirectory() as d:
    p=Path(d)/'test.csv.gz';rows=[]
    for i in range(20):
        t=4_000_000_000+i*16_000_000;z=-.69 if i<10 else -.65
        rows.extend([[1,t,3_000_000,'frame',0,0,0,0,0,0],[1,t,0,'pose',bits(1),bits(2),bits(z),0,i,0],[1,t,0,'actor_pose',bits(1+i*.02),bits(2),bits(z),0,i,-1],[1,t,0,'facing',bits(1),bits(0),bits(1),0,i,0],[1,t,0,'light_state',0,0,0,0,i,0],[1,t+1000,1000,'invalidate',5,6,0,0,2048,1],[1,t+2000,1000,'invalidate',5,6,0,0,2048,1],[1,t+3000,2000,'cache_start',5,6,0,0,17,1]])
    with gzip.open(p,'wt',newline='') as f:
        w=csv.writer(f);w.writerow('thread_id,time_ns,duration_ns,event,x,y,z,player,arg,extra'.split(','));w.writerows(rows)
    s=analyze(p,'m2',Path(d)/'out');assert len(s['transition_s'])==1;assert s['phase_stats']['transition']['dirty_groups']['max']==1;assert s['phase_stats']['transition']['rebuilt_groups']['max']==1;assert s['phase_stats']['transition']['r5b_dirty_groups']['max']==1;assert s['events']['invalidate']==40
    for row in rows:
        if row[3]=='actor_pose' and row[1]>=4_160_000_000:row[9]=0
    with gzip.open(p,'wt',newline='') as f:
        w=csv.writer(f);w.writerow('thread_id,time_ns,duration_ns,event,x,y,z,player,arg,extra'.split(','));w.writerows(rows)
    s=analyze(p,'native',Path(d)/'native');assert len(s['native_level_transition_s'])==1;assert not s['native_room_transition_s'];assert len(s['transition_s'])==1
print('ANALYZER FIXTURE PASS')
