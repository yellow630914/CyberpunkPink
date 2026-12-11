"""守衛的視線（Python 那一份；0ew-4）。照核心 `engine/src/core/grid/sight.ts` 的算法寫，驗收用 `engine/tests/features/0ew-4-data.pack.test.ts`（用的是引擎的算法，不一樣以測試為準）。

出處：docs/world/SITES.md 12.5 節「守衛」「被看到」、docs/content/COMMISSION_MAPS.md 1.1 節（哪些格子擋視線）與 1.5 節（入口不在守衛的視線裡）、
docs/systems/DATA.md 9.5 節（explore_rule：站崗 3、巡邏 2）。

  - 同一個區塊（zones 的小寫字母）才看得到；Chebyshev 距離 ≤ 距離；
  - 兩格之間畫 Bresenham 直線（不含兩端），中間每一格都不擋視線才算通；從兩頭各畫一次，任何一條通就算看得到；
  - 擋視線的格子：牆 `#`、門 `+`（開著的也擋）、上鎖的門 `%`、通風口 `^`、掩體 `O`、人群 `*`、圖例沒有的字元（引擎當牆）；半掩體 `o`、窗 `=`、水 `~` 不擋。
"""
from __future__ import annotations

from typing import Optional

# 站崗 3、巡邏 2（explore_rule/default；engine/data/rules/explore_rules.json）
SIGHT_POST = 3
SIGHT_PATROL = 2

# 預設圖例（engine/src/core/grid/model.ts 的 DEFAULT_LEGEND）：字元 → 格子的種類
_LEGEND = {
    '#': 'wall', '.': 'floor', ',': 'ground', '~': 'water', '+': 'door', '%': 'door_locked', '=': 'window', '^': 'vent',
    '<': 'stair_up', '>': 'stair_down', 'H': 'lift', 'O': 'cover', 'o': 'half_cover', '*': 'crowd', '$': 'safe', '&': 'hostage',
    'E': 'entry', 'T': 'target', 'D': 'data_port', 'C': 'control', 'G': 'guard', 'S': 'camera', 'K': 'credential', 'X': 'extract', 'F': 'facility',
    'M': 'lurk', 'P': 'snare', 'L': 'cache', 'R': 'rest_spot', 'N': 'post',
}
_LEGEND.update({str(i): 'spot' for i in range(1, 10)})
_NO_SEE = {'wall', 'door', 'door_locked', 'vent', 'cover', 'crowd'}
_NO_WALK = {'wall', 'water', 'door_locked', 'window', 'cover', 'half_cover', 'post'}


def kind_at(sheet: dict, x: int, y: int) -> str:
    lay = sheet.get('layout') or []
    if y < 0 or y >= len(lay) or x < 0 or x >= len(lay[y]):
        return 'wall'
    legend = {**_LEGEND, **(sheet.get('legend') or {})}
    return legend.get(lay[y][x], 'wall')


def can_see_through(sheet: dict, x: int, y: int) -> bool:
    return kind_at(sheet, x, y) not in _NO_SEE


def walkable(sheet: dict, x: int, y: int) -> bool:
    return kind_at(sheet, x, y) not in _NO_WALK and kind_at(sheet, x, y) != 'wall'


def locked(sheet: dict, x: int, y: int) -> bool:
    return kind_at(sheet, x, y) == 'door_locked'


def zone_at(sheet: dict, x: int, y: int) -> Optional[str]:
    z = sheet.get('zones') or []
    if 0 <= y < len(z) and 0 <= x < len(z[y]):
        ch = z[y][x]
        if 'a' <= ch <= 'z':
            return ch
    return None


def line_between(a: tuple, b: tuple) -> list:
    """兩格之間的 Bresenham 直線經過的格子，不含兩端（和 sight.ts 的 lineBetween 一樣：先動 x 再動 y 的判斷順序也一樣）。"""
    out = []
    x, y = a
    dx = abs(b[0] - x)
    dy = abs(b[1] - y)
    sx = 1 if x < b[0] else -1
    sy = 1 if y < b[1] else -1
    err = dx - dy
    while True:
        if x == b[0] and y == b[1]:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy
            x += sx
        if e2 < dx:
            err += dx
            y += sy
        if x == b[0] and y == b[1]:
            break
        out.append((x, y))
    return out


def _clear(sheet: dict, a: tuple, b: tuple) -> bool:
    return all(can_see_through(sheet, x, y) for x, y in line_between(a, b))


def sees(sheet: dict, a: tuple, b: tuple, rng: Optional[int] = None) -> bool:
    if rng is not None and max(abs(a[0] - b[0]), abs(a[1] - b[1])) > rng:
        return False
    za = zone_at(sheet, a[0], a[1])
    if za is None or za != zone_at(sheet, b[0], b[1]):
        return False
    return _clear(sheet, a, b) or _clear(sheet, b, a)


def patrolling(sheet: dict, gid: str) -> bool:
    return any(p.get('guard') == gid for p in (sheet.get('patrols') or []))


def guards_of(sheet: dict, n_encounter: int, post: Optional[str] = None) -> list:
    """這一段的守衛站在哪（照 0ew-3 的分站：崗位一人；遭遇有兩個以上的人、而且另有帶巡邏路線的 G，第二個人去那裡）。
    回 [(G 的 id, (x, y), 看多遠)]；沒有遭遇回 []。一律照白天（不黑暗）。"""
    if n_encounter <= 0:
        return []
    gs = [c for c in (sheet.get('cells') or []) if c.get('mark') == 'G']
    pg = next((c for c in gs if c['id'] == post), None) if post is not None else (gs[0] if gs else None)
    if pg is None:
        return []
    out = [(pg['id'], tuple(pg['at']), SIGHT_POST)]
    if n_encounter >= 2:
        walker = next((c for c in gs if c['id'] != pg['id'] and patrolling(sheet, c['id'])), None)
        if walker is not None:
            out.append((walker['id'], tuple(walker['at']), SIGHT_PATROL))
    return out


def seen_by(sheet: dict, entry_cell: dict, guards: list) -> list:
    """入口那一格被哪些守衛看到（回 G 的 id 列表）。"""
    at = tuple(entry_cell['at'])
    return [g for g, gat, rng in guards if sees(sheet, gat, at, rng)]
