from pathlib import Path
import argparse, hashlib, os, shutil, subprocess, sys, tempfile
R=Path(__file__).resolve().parent
p=argparse.ArgumentParser();p.add_argument('engine_classes',type=Path);p.add_argument('zombiebuddy_jar',type=Path);p.add_argument('--out',type=Path,default=R/'delivery');a=p.parse_args();engine=a.engine_classes.resolve();zb=a.zombiebuddy_jar.resolve();out=a.out.resolve()
assert hashlib.sha256(zb.read_bytes()).hexdigest()=='eb79b9876332010733a8e0d7ce4fe0377846059a9e28859029e2a0fb449f6cf2','Wrong ZombieBuddy JAR'
def run(*cmd):subprocess.run([str(x) for x in cmd],check=True)
def cp(*paths):return os.pathsep.join(map(str,paths))
with tempfile.TemporaryDirectory() as d:
    t=Path(d);prod=t/'prod';mock=t/'mock';prod.mkdir();mock.mkdir();result=t/'results';result.mkdir()
    run('javac','--release','17','-cp',zb,'-d',prod,*sorted((R/'source').rglob('*.java')))
    run(sys.executable,R/'tests/make_fixtures.py')
    run('javac','--release','17','-d',mock,*sorted((R/'tests/fixture').rglob('*.java')),R/'tests/FixtureAgent.java',R/'tests/Bootstrap.java')
    manifest=t/'manifest';manifest.write_text('Premain-Class: FixtureAgent\nCan-Retransform-Classes: true\nCan-Redefine-Classes: true\n')
    agent=t/'agent.jar';run('jar','cfm',agent,manifest,'-C',mock,'FixtureAgent.class')
    run('javac','--release','17','-cp',cp(zb,prod,mock),'-d',mock,R/'tests/Run.java',*sorted((R/'tests/legacy').rglob('*.java')))
    prodjar=t/'profile.jar';run('jar','cf',prodjar,'-C',prod,'cvterrain/visprofile')
    for order in ['legacy-first','profile-first']:
        run('java','-Xmx512m',f'-javaagent:{agent}','-cp',cp(mock,zb),'Bootstrap',engine,result,order,prodjar)
    run(sys.executable,R/'tests/test_analyzer.py')
    target=out/'CV_VisibilityProfile/42';j=target/'media/java/client/cv-visibility-profile.jar';j.parent.mkdir(parents=True,exist_ok=True)
    run('jar','cf',j,'-C',prod,'cvterrain/visprofile');(target/'mod.info').write_text('name=Central Valley Native Visibility Profile\nid=CV_VisibilityProfile\nversionMin=42.22.2\nversionMax=42.22.2\njavaJarFile=media/java/client/cv-visibility-profile.jar\njavaPkgName=cvterrain.visprofile.entry\nzbVersionMin=2.3.4\nzbVersionMax=2.3.4\n')
    print('JAR SHA256',hashlib.sha256(j.read_bytes()).hexdigest())
