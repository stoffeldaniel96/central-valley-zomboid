"""Collect private native inspection inputs from a local Project Zomboid install.
Standard library only; reads the install, writes a ZIP outside it. Do not redistribute.
"""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
from zipfile import ZipFile, ZIP_DEFLATED, BadZipFile

# Exact classes plus nested classes. Include supporting state and shader lifecycle.
ROOTS = (
    'zombie/core/opengl/ShaderUniformSetter',
    'zombie/core/sprite/SpriteRenderState',
    'zombie/core/skinnedmodel/model/VertexBufferObject',
    'zombie/core/opengl/GLStateRenderThread',
    'zombie/core/DefaultShader',
    'zombie/core/ShaderHelper',
    'zombie/core/textures/TextureDraw',
    'zombie/core/textures/TextureFBO',
    'zombie/core/textures/TextureID',
    'zombie/core/opengl/Shader',
    'zombie/core/opengl/ShaderProgram',
    'zombie/core/SceneShaderStore',
    'zombie/core/SpriteRenderer',
    'zombie/core/sprite/GenericSpriteRenderState',
    'zombie/core/sprite/SpriteRendererStates',
    'zombie/iso/fboRenderChunk/FBORenderChunk',
    'zombie/iso/fboRenderChunk/FBORenderChunkManager',
    'zombie/iso/sprite/IsoSprite',
    'zombie/tileDepth/TileDepthShader',
    'zombie/tileDepth/TileSeamShader',
    'zombie/tileDepth/CutawayAttachedShader',
    'zombie/tileDepth/TileDepthTexture',
    'zombie/IndieGL',
)
REQUIRED = ROOTS[:4]


def class_key(name):
    name = name.replace('\\', '/')
    if not name.endswith('.class'):
        return None
    # Support both root-of-JAR and classes under a packaged directory.
    i = name.find('zombie/')
    if i < 0:
        return None
    name = name[i:]
    stem = name[:-6]
    if any(stem == r or stem.startswith(r + '$') for r in ROOTS) or stem.startswith('zombie/core/Styles/'):
        if '..' not in PurePosixPath(name).parts:
            return name
    return None


def collect(game, output):
    game, output = Path(game).resolve(), Path(output).resolve()
    if not game.is_dir():
        raise ValueError(f'Game directory does not exist: {game}')
    if output == game or game in output.parents:
        raise ValueError('Place output ZIP outside the game directory')
    entries = {}
    def add(key, data, source):
        if key in entries:
            if entries[key][0] != data:
                raise ValueError(f'Conflicting native bytes for {key}: {entries[key][1]} vs {source}')
            entries[key][1].append(source)
        else:
            entries[key] = (data, [source])
    for p in sorted(game.rglob('*.jar')):
        try:
            with ZipFile(p) as jar:
                for info in jar.infolist():
                    key = class_key(info.filename)
                    if key:
                        add(key, jar.read(info), str(p.relative_to(game)) + '!' + info.filename)
        except BadZipFile as e:
            raise ValueError(f'Cannot read JAR {p}: {e}') from e
    for p in sorted(game.rglob('*.class')):
        key = class_key(p.relative_to(game).as_posix())
        if key:
            add(key, p.read_bytes(), p.relative_to(game).as_posix())
    shader_dir = game / 'media' / 'shaders'
    if shader_dir.is_dir():
        for p in sorted(shader_dir.rglob('*')):
            if p.is_file():
                add(p.relative_to(game).as_posix(), p.read_bytes(), p.relative_to(game).as_posix())
    missing = [r + '.class' for r in REQUIRED if r + '.class' not in entries]
    manifest = {'private_native_resources': True, 'missing_required': missing,
                'shader_files': sum(k.startswith('media/shaders/') for k in entries),
                'files': {k: {'sha256': hashlib.sha256(v[0]).hexdigest(), 'sources': v[1]}
                          for k,v in sorted(entries.items())}}
    if missing:
        raise ValueError('Missing required native classes: ' + ', '.join(missing))
    if not manifest['shader_files']:
        print('WARNING: no media/shaders files found; shader source inspection will remain incomplete')
    output.parent.mkdir(parents=True, exist_ok=True)
    with ZipFile(output, 'w', ZIP_DEFLATED) as z:
        for key, (data, _) in sorted(entries.items()):
            z.writestr(key, data)
        z.writestr('manifest.json', json.dumps(manifest, indent=2) + '\n')
    with ZipFile(output) as z:
        if z.testzip() is not None:
            raise ValueError('Output archive CRC verification failed')
    print(f'Created {output}: {len(entries)} native files, {manifest["shader_files"]} shader files')
    return manifest


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('game_directory', type=Path)
    parser.add_argument('output_zip', type=Path)
    args = parser.parse_args()
    try:
        collect(args.game_directory, args.output_zip)
    except (OSError, ValueError) as error:
        parser.exit(1, f'ERROR: {error}\n')
