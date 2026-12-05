"""事件與任務轉換要照的寫法（IMP-19：M7-engine-A、M7-engine-C、M7-engine-D 第 8 節的「轉換器要接的」）。

事件與任務的整批轉換還沒開；這裡先把各工單審定的「怎麼寫」做成小函式，轉換器之後直接呼叫，測試（tests/test_event_rules.py）證明寫出來的東西過欄位表。
每個函式的出處寫在它的說明；不認得的詞或值丟 ValueError（轉換器接住，記進 unresolved），不猜。
只用標準庫。
"""
from __future__ import annotations

import json
import os
from typing import Any, Optional

__all__ = ['content_on_pair', 'link_by_kind', 'link_by_opinion', 'stage_where', 'defeat_helper_cast', 'gender_by_version', 'part_reward',
           'OPINION_RANGES', 'LINK_WORDS', 'DEEP_MIRROR_FOE']

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))

# M7-engine-A：基本世界包的倒影（依深度挑；和 grade_by_depth 的 [4, 4, 5] 對齊）
DEEP_MIRROR_FOE = ['en_deep_reflection', 'en_deep_reflection', 'en_deep_reflection_v']

# M7-engine-C 第 5 節：事件效果 commission_link 的種類（EVENTS 2.4；「代勞、減壓、開路」是連動的三種種類）
LINK_WORDS = {'代勞': 'skip', '減壓': 'ease', '開路': 'open', 'skip': 'skip', 'ease': 'ease', 'open': 'open'}

# M7-engine-C 第 2 節：「輿論開場的一列」的十個鍵與範圍（DATA 9.1）
OPINION_RANGES: dict[str, Any] = {
    'voice': (-10, 10), 'wind': (-5, 5), 'opponent_pr_first_round': (-6, 6), 'strength': (-2, 2),
    'opponent_pr_per_round': (-3, 3), 'opponent_voice': (-10, 10),
    'cells': 'cells', 'opponent_cells': 'cells', 'add_card': 'str', 'opponent_cost': 'cost',
}
CELLS = ('doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale', 'wall', 'whisper', 'relay', 'murmur')


def _action_ids() -> set[str]:
    with open(os.path.join(ROOT, 'engine', 'data', 'rules', 'pr_actions.json'), encoding='utf-8') as f:
        return {a['id'] for a in json.load(f)}


def content_on_pair(opt_on: dict, opt_off: dict, tag: str) -> list[dict]:
    """M7-engine-A 第 4 節：「（關掉 NTR 時）改成…」→ 兩個選項。原本的寫 `need: content_on`、`show_locked: false`（關掉時看不到）；
    替代的寫 `need: not(content_on)`、`show_locked: false`。兩個選項的 id 不能一樣。"""
    if not tag or not isinstance(tag, str):
        raise ValueError('content_on 要有篩選標籤')
    if opt_on.get('id') and opt_on.get('id') == opt_off.get('id'):
        raise ValueError('兩個選項的 id 不能一樣')
    on = dict(opt_on, need={'kind': 'content_on', 'tag': tag}, show_locked=False)
    off = dict(opt_off, need={'kind': 'not', 'of': {'kind': 'content_on', 'tag': tag}}, show_locked=False)
    return [on, off]


def link_by_kind(word: str, last: bool = False, name: Optional[str] = None) -> dict:
    """M7-engine-C 第 5 節：AUD-E13 的連動改寫成「種類」：`{ kind: commission_link, link: skip|ease|open }`，「最後一個階段」的加 `stage: last`。
    事件是通用的，不知道那件委託的連動 id，所以不寫 id。"""
    if word not in LINK_WORDS:
        raise ValueError(f'連動的種類只有代勞、減壓、開路（skip、ease、open），不認得「{word}」')
    e: dict = {'kind': 'commission_link', 'link': LINK_WORDS[word]}
    if last:
        e['stage'] = 'last'
    if name:
        e['name'] = name
    return e


def link_by_opinion(row: dict, last: bool = False, name: Optional[str] = None) -> dict:
    """M7-engine-C 第 2、5 節：輿論面的「開場風向、聲量、對手公關點」→ `{ kind: commission_link, opinion: { 一列 } }`；一列至少一個鍵，鍵與範圍照 OPINION_RANGES。"""
    if not isinstance(row, dict) or not row:
        raise ValueError('輿論開場的一列至少要有一個鍵')
    acts = _action_ids()
    for k, v in row.items():
        rule = OPINION_RANGES.get(k)
        if rule is None:
            raise ValueError(f'輿論開場的一列不認得鍵「{k}」（十個鍵：{"、".join(OPINION_RANGES)}）')
        if isinstance(rule, tuple):
            if not isinstance(v, int) or isinstance(v, bool) or not rule[0] <= v <= rule[1]:
                raise ValueError(f'{k} 要是 {rule[0]}～{rule[1]} 的整數')
        elif rule == 'cells':
            if not isinstance(v, list) or not v or any(c not in CELLS for c in v):
                raise ValueError(f'{k} 要是格子 id 的陣列')
        elif rule == 'str':
            if not isinstance(v, str) or not v.strip():
                raise ValueError(f'{k} 要是牌的 id')
        elif rule == 'cost':
            if not isinstance(v, dict) or not v or any(a not in acts or not isinstance(n, int) or not 0 <= n <= 10 for a, n in v.items()):
                raise ValueError(f'{k} 要是 {{ 行動 id: 0～10 }}')
    e: dict = {'kind': 'commission_link', 'opinion': row}
    if last:
        e['stage'] = 'last'
    if name:
        e['name'] = name
    return e


STAGE_PHRASES = {
    '第二階段以後': {'stage': [2, 3, 4]},
    '第三階段以後': {'stage': [3, 4]},
    '第一或第二階段': {'stage': [1, 2]},
    '最後一個階段': {'last': True},
}


def stage_where(phrase: str) -> dict:
    """M7-engine-C 第 1 節（AUD-E9）：「第二階段以後」「最後一個階段」「第一或第二階段」→ `where` 的 `stage` 陣列與 `last: true`。不認得的詞不猜。"""
    if phrase not in STAGE_PHRASES:
        raise ValueError(f'階段的說法不認得：「{phrase}」（認得：{"、".join(STAGE_PHRASES)}）')
    return json.loads(json.dumps(STAGE_PHRASES[phrase]))


def defeat_helper_cast() -> dict:
    """M7-engine-A 第 1 節（AH11）：戰敗事件裡「來救你的人」`$d` 是 `cast` 的一位 `{ role: d, known: { stage: familiar } }`。"""
    return {'role': 'd', 'known': {'stage': 'familiar'}}


def gender_by_version(default: str, masc: Optional[str] = None, yuri: Optional[str] = None) -> Any:
    """M7-engine-A 第 4 節：DEFEAT 那 5 件「masc 版換成女性」寫 `gen.gender: { default, masc }`，不另寫一份 cast。只給 default 時就是那個字串。"""
    if not masc and not yuri:
        return default
    g: dict = {'default': default}
    if masc:
        g['masc'] = masc
    if yuri:
        g['yuri'] = yuri
    return g


def part_reward(item_id: str, qty: int = 1) -> list:
    """M7-engine-D 第 8 節：報酬是獨特零件、外皮、晶片、槍靈的寫 `["item", "<id>"]`（qty 是 1 時不寫）；**不要寫 `part`**（效果參數表已拿掉，寫了在 ready 被擋）。"""
    if not item_id or not isinstance(item_id, str):
        raise ValueError('報酬要有物品 id')
    if not isinstance(qty, int) or qty < 1:
        raise ValueError('qty 要是 1 以上的整數')
    return ['item', item_id] if qty == 1 else ['item', {'id': item_id, 'qty': qty}]
