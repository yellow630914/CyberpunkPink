import os

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
ENGINE_ENEMIES = os.path.join(ROOT, 'engine', 'data', 'world', 'enemies.json')
ROSTER = os.path.join(ROOT, 'docs', 'content', 'ENEMY_ROSTER.md')
