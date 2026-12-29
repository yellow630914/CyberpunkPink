"""合成總包之後的檢查（工單 fix-long T2）：欄位表與引用檢查都過、玩起來卻不對的兩種資料。

- item_blueprint：`item` 效果的 id 是設計圖。背包沒有「設計圖」這種東西，領了會是一件用不了的東西；要給成品寫 `gear_give`（T1）。
- npc_start_place：找人開頭的任務（start.kind npc）寫了地點，那個人的出沒表（npc.haunts）沒有一個時段在那裡，任務就永遠開不了。
  start.where 沒寫 facility 時整個街區都算（引擎 features/quest/nodes.ts 的 hereMatches）。
"""
from __future__ import annotations

__all__ = ['problems', 'item_blueprint', 'npc_start_place', 'enemy_defeat']


def _walk(o, path=''):
    if isinstance(o, dict):
        yield path, o
        for k, v in o.items():
            yield from _walk(v, f'{path}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from _walk(v, f'{path}[{i}]')


def item_blueprint(content: dict) -> list[str]:
    bps = {b['id'] for b in content.get('blueprint', [])}
    out = []
    for kind, rows in content.items():
        for e in rows:
            for path, o in _walk(e):
                if o.get('kind') == 'item' and isinstance(o.get('id'), str) and o['id'] in bps:
                    out.append(f'{kind} {e.get("id")}{path}：item 的 id「{o["id"]}」是設計圖，給成品要寫 gear_give')
    return out


def _at(h: dict, where: dict) -> bool:
    return all(where.get(k) is None or h.get(k) == where[k] for k in ('block', 'facility'))


def npc_start_place(content: dict) -> list[str]:
    haunts = {n['id']: n.get('haunts', []) for n in content.get('npc', [])}
    out = []
    for q in content.get('quest', []):
        st = q.get('start') or {}
        w = st.get('where') or {}
        if st.get('kind') != 'npc' or not w.get('block'):
            continue
        if not any(_at(h, w) for h in haunts.get(st.get('npc'), [])):
            out.append(f'quest {q["id"]}：開頭要在 {w["block"]}{" " + w["facility"] if w.get("facility") else ""} 找 {st.get("npc")}，出沒表（NPCS 14.2）沒有一個時段在那裡')
    return out


def enemy_defeat(content: dict) -> list[str]:
    """敵人的 defeat 寫戰敗事件（df_…）的，那一筆要在包裡。戰敗事件比敵人晚轉，轉敵人的時候查不到，所以在總包查。"""
    ids = {e['id'] for e in content.get('defeat_event', [])}
    return [f'敵人 {e["id"]} 的戰敗事件 {e["defeat"]} 不在包裡' for e in content.get('enemy', [])
            if str(e.get('defeat', '')).startswith('df_') and e['defeat'] not in ids]


def problems(content: dict) -> list[str]:
    return item_blueprint(content) + npc_start_place(content) + enemy_defeat(content)
