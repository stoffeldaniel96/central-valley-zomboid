from pathlib import Path
import hashlib, os, subprocess, sys, tempfile
r=Path(__file__).resolve().parent; engine=Path(sys.argv[1]).resolve(); zb=Path(sys.argv[2]).resolve()
assert hashlib.sha256(zb.read_bytes()).hexdigest()=='eb79b9876332010733a8e0d7ce4fe0377846059a9e28859029e2a0fb449f6cf2'
def run(*a): subprocess.run(list(map(str,a)),check=True)
with tempfile.TemporaryDirectory() as d:
 t=Path(d);prod=t/'prod';mock=t/'mock';prod.mkdir();mock.mkdir();jar=t/'shadow.jar'
 run('javac','--release','17','-cp',zb,'-d',prod,*sorted((r/'src').rglob('*.java')))
 run('jar','cf',jar,'-C',prod,'.');run(sys.executable,r/'tests/build_fixture.py',t/'fixtures')
 run('javac','--release','17','-cp',os.pathsep.join(map(str,[prod,zb])),'-d',mock,*sorted((t/'fixtures').rglob('*.java')),r/'tests/Run.java',r/'tests/FixtureAgent.java')
 manifest=t/'manifest';manifest.write_text('Premain-Class: FixtureAgent\nCan-Retransform-Classes: true\nCan-Redefine-Classes: true\n');agent=t/'agent.jar';run('jar','cfm',agent,manifest,'-C',mock,'FixtureAgent.class')
 run('java','-Xmx512m',f'-javaagent:{agent}','-cp',os.pathsep.join(map(str,[mock,zb])),'Run',engine,jar)

 if len(sys.argv)>3:
  target=Path(sys.argv[3]).resolve()/'CV_CacheResidency'/ '42';dest=target/'media/java/client/cv-cache-residency.jar';dest.parent.mkdir(parents=True,exist_ok=True)
  import shutil
  shutil.copyfile(jar,dest)
  (target/'mod.info').write_text('name=Central Valley Cache Residency C2A\nid=CV_CacheResidency\nversionMin=42.22.2\nversionMax=42.22.2\njavaJarFile=media/java/client/cv-cache-residency.jar\njavaPkgName=cvterrain.cachekeep.entry\nzbVersionMin=2.3.4\nzbVersionMax=2.3.4\n')
  print('JAR SHA256',hashlib.sha256(dest.read_bytes()).hexdigest())
