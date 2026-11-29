from pathlib import Path
import shutil,sys
# Input roots are the existing, separately tested C2A1 and C1D2 source trees.
keep,diff,out=map(Path,sys.argv[1:4]);out.mkdir(parents=True,exist_ok=True)
def replace(s,a,b):
 if s.count(a)!=1: raise ValueError('Expected one occurrence: '+a)
 return s.replace(a,b)
for src in (keep,diff):
 shutil.copytree(src/'src',out/'src',dirs_exist_ok=True)
def edit(p,fn):
 f=out/'src'/p;f.write_text(fn(f.read_text()))
def keepedit(s):
 s=replace(s,'if(add.isEmpty())repeated++;','if(conceal){if(r0!=null)cvterrain.cachediff.Audit.concealed(r0);if(r1!=null)cvterrain.cachediff.Audit.concealed(r1);}if(add.isEmpty())repeated++;')
 return s.replace('[CV_C2A]','[CV_C2A2]')
edit('cvterrain/cachekeep/Keep.java',keepedit)
def audit(s):
 s=replace(s,'long flags;int causes;','long flags;int causes;boolean concealed;')
 s=replace(s,'private static long datumOnlyCompared','private static long concealNoted,concealWithoutBaseline,revealCompared,revealMatch,revealMixed,revealCandidate,revealRejected;\n    private static final long[] revealDelta=new long[16];\n    public static synchronized void concealed(Object r){Baseline b=bases.get(r);if(b==null){concealWithoutBaseline++;return;}if(!b.concealed){b.concealed=true;b.flags|=1024L;concealNoted++;}}\n    private static long datumOnlyCompared')
 s=replace(s,'Snapshot s=snapshot(a);if(byGroup.containsKey(a.group))','Snapshot s=snapshot(a);\n        if(prior!=null&&prior.concealed){\n            if(!prior.owner.same(a)){revealRejected++;}\n            else {int d=prior.snapshot.delta(s);revealCompared++;revealDelta[d]++;long nativeFlags=f(a.slot,"dirtyFlags").getLong(a.slot);\n                // 1024 can also indicate delayed loading; this is a candidate, never a reuse authorization.\n                if(d==0)revealMatch++;\n                boolean mixed=(prior.causes&~(Cause.DATUM|Cause.SCREEN))!=0||(nativeFlags&~(1024L|2048L))!=0||prior.flags!=nativeFlags||(prior.causes&Cause.DATUM)==0;\n                if(mixed)revealMixed++;else if(d==0)revealCandidate++;\n            }\n        }\n        if(byGroup.containsKey(a.group))')
 s=replace(s,'+Cause.summary();','+" concealNoted="+concealNoted+" concealWithoutBaseline="+concealWithoutBaseline+" revealCompared="+revealCompared+" revealMatch="+revealMatch+" revealMixed="+revealMixed+" revealCandidate="+revealCandidate+" revealRejected="+revealRejected+" revealDelta="+Arrays.toString(revealDelta)+Cause.summary();')
 return s.replace('[CV_C1D]','[CV_C2A2_AUDIT]')
edit('cvterrain/cachediff/Audit.java',audit)
def cause(s):
 s=replace(s,'LOCAL=4, UNKNOWN=8;','LOCAL=4, UNKNOWN=8, SCREEN=16;\n    private static final ThreadLocal<Boolean> screen=new ThreadLocal<>();\n    public static void screenEnter(int p){if(p==0)screen.set(true);else screen.remove();}\n    public static void screenExit(){screen.remove();}')
 s=replace(s,'localGroups,unknownGroups;','localGroups,unknownGroups,screenGroups;')
 s=replace(s,'q==null||q.isEmpty()?LOCAL:','q==null||q.isEmpty()?(reason==1024L&&Boolean.TRUE.equals(screen.get())?SCREEN:LOCAL):')
 s=replace(s,'else if(c==LOCAL)localGroups++;else unknownGroups++;','else if(c==LOCAL)localGroups++;else if(c==SCREEN)screenGroups++;else unknownGroups++;')
 return replace(s,'+unknownGroups;}','+unknownGroups+" screenGroups="+screenGroups;}')
edit('cvterrain/cachediff/Cause.java',cause)
edit('cvterrain/cachekeep/hooks/Screen.java',lambda s:replace(replace(s,'Keep.begin(p);','cvterrain.cachediff.Cause.screenEnter(p);Keep.begin(p);'),'Keep.end();','try{Keep.end();}finally{cvterrain.cachediff.Cause.screenExit();}'))
# Merge advice for shared targets so neither reset nor release can omit the other callback.
for name,method in [('Release','FreeResource'),('Reset','Reset')]:
 p=out/'src/cvterrain/cachekeep/hooks'/f'{method}.java';s=p.read_text();call='Keep.release(r);' if name=='Release' else 'Keep.reset();';add='cvterrain.cachediff.Audit.release(r);' if name=='Release' else 'cvterrain.cachediff.Audit.reset();';p.write_text(replace(s,call,call+add));(out/'src/cvterrain/cachediff/hooks'/f'{name}.java').unlink()
# One entrypoint, union of resource hashes, one registration request for all advice.
p=out/'src/cvterrain/cachekeep/entry/Main.java';s=p.read_text();other=(out/'src/cvterrain/cachediff/entry/Main.java').read_text();import re
hashes=dict(re.findall(r'Map.entry\("([^"]+)","([a-f0-9]{64})"\)',s));h2=dict(re.findall(r'Map.entry\("([^"]+)","([a-f0-9]{64})"\)',other));assert all(hashes.get(k,v)==v for k,v in h2.items());hashes.update(h2)
s=re.sub(r'Map.ofEntries\(.*?\);','Map.ofEntries(\n'+',\n'.join('        Map.entry("'+k+'","'+v+'")' for k,v in hashes.items())+');',s,flags=re.S)
s=replace(s,'if(PatchEngine.collectPatches(pkg,null).size()!=5)return false;Keep.init(l);PatchEngine.applyPatches(pkg,null);return true;','String audit="cvterrain.cachediff.hooks";if(PatchEngine.collectPatches(pkg,null).size()!=5||PatchEngine.collectPatches(audit,null).size()!=5)return false;Keep.init(l);cvterrain.cachediff.Cause.init(l);PatchEngine.applyPatches(pkg,null);PatchEngine.applyPatches(audit,null);return true;')
s=s.replace('[CV_C2A]','[CV_C2A2]').replace('five retention hooks requested; zero-count exterior pilot, native reentry redraw retained','ten retention/audit hooks requested; native reentry redraw retained');p.write_text(s);(out/'src/cvterrain/cachediff/entry/Main.java').unlink()
print('assembled',len(hashes),'class guards')
