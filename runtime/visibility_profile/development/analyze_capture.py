#!/usr/bin/env python3
"""Analyze CV visibility CPU traces. Wall-clock association, not exact GPU frame IDs."""
from __future__ import annotations
import argparse, bisect, csv, gzip, json, math, statistics, struct
from collections import Counter, defaultdict
from pathlib import Path
NA = -2147483648
EYE = 1.65 / 2.45


def events(path):
    with gzip.open(path, 'rt', newline='') as f:
        for row in csv.DictReader(f):
            yield row['event'], *(int(row[k]) for k in ('thread_id','time_ns','duration_ns','x','y','z','player','arg','extra'))


def flt(n):
    return struct.unpack('!f', struct.pack('!i', n))[0] if n != NA else None


def stats(values):
    if not values:
        return dict(n=0)
    v = sorted(values)
    return dict(n=len(v), median=statistics.median(v), p95=v[math.ceil(.95*len(v))-1],
                p99=v[math.ceil(.99*len(v))-1], max=v[-1], mean=statistics.fmean(v))


def analyze(path, mode, output):
    frames = []
    poses, actor, facing, light = {}, {}, {}, {}
    render_starts = defaultdict(list)
    total = Counter()
    for kind, thread, t, dur, x, y, z, p, a, e in events(path):
        total[kind] += 1
        if kind == 'frame': frames.append((t, thread, dur))
        elif kind == 'pose': poses[(thread,t)] = (flt(x),flt(y),flt(z),p,a,e)
        elif kind == 'actor_pose': actor[(thread,t)] = (flt(x),flt(y),flt(z),e)
        elif kind == 'facing': facing[(thread,t)] = (flt(x),flt(y),flt(z),e)
        elif kind == 'light_state': light[(thread,t)] = (a,e)
        elif kind == 'post_render': render_starts[thread].append(t)
    frames.sort()
    if len(frames)<2: raise ValueError('Fewer than two completed world frame hooks; no usable frame timing')
    if len({f[1] for f in frames})!=1: raise ValueError('Multiple main frame threads; unsupported')
    times=[f[0] for f in frames]
    if len(set(times)) != len(times): raise ValueError('Duplicate main frame times')
    rows=[]; transitions=[]; native_level=[]; native_room=[]; previous=None
    for idx,(t,thread,dur) in enumerate(frames[:-1]):
        pose=poses.get((thread,t),(None,None,None,None,None,None)); ap=actor.get((thread,t),(None,None,None,None)); fw=facing.get((thread,t),(None,None,None,None)); ls=light.get((thread,t),(None,None))
        if pose[3]!=0: raise ValueError('Expected local player 0; no split-screen captures')
        row={'t_s':t/1e9,'frame_interval_ms':(times[idx+1]-t)/1e6,'world_cpu_ms':dur/1e6,
             'engine_frame':pose[4],'x':ap[0],'y':ap[1],'z':ap[2],'camera_z':pose[2],'anchor':ap[3],
             'indoor':pose[5],'forward_x':fw[0],'forward_y':fw[1],'zoom':fw[2],'paused':fw[3],
             'lighting_counter':ls[0],'visible_room_count':ls[1]}
        motion=False
        if previous and all(row[k] is not None and previous[k] is not None for k in ('x','y','z','forward_x','forward_y')):
            motion=math.dist((row['x'],row['y'],row['z']),(previous['x'],previous['y'],previous['z']))>.002 or math.dist((row['forward_x'],row['forward_y']),(previous['forward_x'],previous['forward_y']))>.002
            if mode=='m2' and ((row['z']+EYE>=0)!=(previous['z']+EYE>=0)): transitions.append(t)
            if mode=='native':
                level = row['anchor'] not in (None, NA) and previous['anchor'] not in (None, NA) and row['anchor']!=previous['anchor']
                room = row['indoor']!=previous['indoor']
                if level: native_level.append(t)
                if room: native_room.append(t)
                if level or room: transitions.append(t)
        row['motion']=int(motion);rows.append(row);previous=row
    count=[Counter() for _ in rows]; nanos=[Counter() for _ in rows]; dirty=[set() for _ in rows]; dirty32=[set() for _ in rows]; dirty2048=[set() for _ in rows]; r5b=[set() for _ in rows]; rebuilt=[set() for _ in rows]; textures=[set() for _ in rows]
    for kind,thread,t,dur,x,y,z,p,a,e in events(path):
        n=bisect.bisect_right(times,t)-1
        if n<0 or n>=len(rows):continue
        c=count[n]; ns=nanos[n];c[kind]+=1;ns[kind]+=dur
        if kind=='invalidate':
            key=(p,x,y,z);dirty[n].add(key)
            if a&32: dirty32[n].add(key)
            if a&2048:dirty2048[n].add(key)
            if e==1:r5b[n].add(key);c['r5b_invalidate']+=1
            elif e==2:c['2048_stack_no_r5b']+=1
        elif kind=='cache_start' and e==1:
            rebuilt[n].add((p,x,y,z//2*2));textures[n].add((p,a));c['fresh_cache_start']+=1
        elif kind=='lighting_level' and e==1:c['lighting_level_success']+=1
        elif kind=='cache_attempt' and e==1:c['cache_attempt_true']+=1
        elif kind=='polygon_dirty' and e==1:c['polygon_dirty_true']+=1
        elif kind=='could_change' and e==0:c['exterior_could_change']+=1
        elif kind=='light_sample':
            before,after=a&255,(a>>8)&255
            if e==0:
                c['sample_exterior']+=1
                for name,bit in [('seen',1),('can',2),('could',4)]:
                    if (before^after)&bit:c[f'exterior_{name}_changed']+=1
    all_counts=sorted(set().union(*count)); all_times=sorted(set().union(*nanos))
    for n,row in enumerate(rows):
        row.update({k+'_count':count[n][k] for k in all_counts});row.update({k+'_ms':nanos[n][k]/1e6 for k in all_times if k!='frame'})
        row.update(dirty_groups=len(dirty[n]),dirty_32_groups=len(dirty32[n]),dirty_2048_groups=len(dirty2048[n]),r5b_dirty_groups=len(r5b[n]),rebuilt_groups=len(rebuilt[n]),rebuilt_textures=len(textures[n]))
        t=times[n]; near=bisect.bisect_left(transitions,t)
        crossing=any(abs(t-transitions[i])<=150_000_000 for i in (near-1,near) if 0<=i<len(transitions))
        row['phase']='excluded' if t<3e9 or t>34e9 or row['paused']!=0 else 'transition' if crossing else 'moving' if row['motion'] else 'stationary'
    metrics=['frame_interval_ms','world_cpu_ms','dirty_groups','dirty_32_groups','dirty_2048_groups','r5b_dirty_groups','rebuilt_groups','rebuilt_textures','prepare_ms','prepare_group_ms','lighting_ms','lighting_level_success_count','one_level_ms','compose_ms','post_render_ms','polygon_calc_ms','polygon_render_ms','polygon_dirty_true_count','exterior_could_change_count','invalidate_ms']
    phases={p:[r for r in rows if r['phase']==p] for p in ('stationary','moving','transition')}
    summary={'mode':mode,'events':dict(total),'transition_s':[t/1e9 for t in transitions], 'native_level_transition_s':[t/1e9 for t in native_level], 'native_room_transition_s':[t/1e9 for t in native_room],
             'phase_stats':{p:{k:stats([r[k] for r in rr if k in r]) for k in metrics} for p,rr in phases.items()},
             'render_thread_post_render_intervals_ms':{str(tid):stats([(b-a)/1e6 for a,b in zip(sorted(ts),sorted(ts)[1:]) if a>=3e9 and b<=34e9]) for tid,ts in render_starts.items()},
             'limitations':'Inclusive CPU spans overlap; do not sum them. Cross-thread events are grouped by wall-clock start, not actual submitted frame IDs. Post-render intervals are render-thread proxy, not GPU completion. Native room and anchor changes are separate sampled transition markers; exterior reveal can also occur during lateral/turn motion.'}
    meta=path.with_name(path.name.removesuffix('.csv.gz')+'.txt');summary['metadata']=meta.read_text().splitlines() if meta.exists() else ['missing metadata']
    output.mkdir(parents=True,exist_ok=True)
    with (output/'frames.csv').open('w',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
    (output/'summary.json').write_text(json.dumps(summary,indent=2))
    return summary


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('trace',type=Path);p.add_argument('--mode',choices=['native','m2'],required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args();s=analyze(a.trace,a.mode,a.out);print(json.dumps(s,indent=2))
