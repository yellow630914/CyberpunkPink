"""事件整批轉換（IMP-25；import-plan 第 8 節第 8 步）：LURE_EVENTS → ADULT_EVENTS → EVENTS_CITY → event。

出處：docs/content/{LURE_EVENTS,ADULT_EVENTS,EVENTS_CITY}.md 每一件事件的標題；欄位照 DATA 第 5 節與 EVENTS 2.1～2.4。
原則（README 的「轉換器的規矩」）：照規格原樣轉寫，不改值、不補沒寫的；看不懂的記進 unresolved，不猜。
- 一件事件有任何一個「讀不懂就會讓行為變樣」的地方（地點、條件、檢定、效果）：整件不進包，寫進 `event.partial.json`，原因在 unresolved（hold: true）。
- 純敘述的小句（沒有數字、沒有效果詞）不寫效果，只在報告裡計數。
輸出：out/event.json、event.src.json、event.unresolved.json、event.partial.json、slice-events.pack.json。
"""
from __future__ import annotations

import argparse
import collections
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import ev_roles, md, pack, schema  # noqa: E402
from lib.ev_clauses import build_rules, directive_problems, parse_clause, parse_scene  # noqa: E402
from lib.ev_cast import merge_versions, merge_versions_over, parse_cast, parse_cast_structured, parse_cast_text, split_versions  # noqa: E402
from lib.ev_cond import CondError, parse_cond  # noqa: E402
from lib.ev_lang import LangError, norm, split_top, to_int  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_parse import LEVELS, Item, items_of, raw_events, split_levels, split_option  # noqa: E402
from lib.ev_where import need_of, parse_type, parse_where  # noqa: E402

TOOL = 'tools/import/events.py'
DOCS = [  # 順序：LURE → ADULT → CITY（import-plan 第 8 節）
    ('LURE', 'docs/content/LURE_EVENTS.md'),
    ('ADULT', 'docs/content/ADULT_EVENTS.md'),
    ('CITY', 'docs/content/EVENTS_CITY.md'),
]
COMMISSION_REPEAT_DAYS = 3


def legacy_ids() -> set:
    """IMP-19 已轉的委託副本內四件（commission_events.py；dict/commission_events.json 的 events[].id）。BN11：events.py 不再轉同 id，保留 IMP-19 的版本。"""
    d = json.load(open(os.path.join(HERE, 'dict', 'commission_events.json'), encoding='utf-8'))
    return {x['id'] for x in d['events']}


def legacy_diff(shadow: dict, legacy: dict) -> dict:
    """同 id 兩個轉法（IMP-19 手寫字典、IMP-26A 通用）的文字差異：開場與每個選項的字。"""
    out: dict = {}
    if shadow.get('text') != legacy.get('text'):
        out['text'] = {'IMP-19': legacy.get('text'), 'IMP-26A': shadow.get('text')}
    a = [o.get('text') for o in shadow.get('options', [])]
    b = [o.get('text') for o in legacy.get('options', [])]
    if a != b:
        out['options'] = {'IMP-19': b, 'IMP-26A': a}
    ja = [json.dumps({k: v for k, v in o.items() if k not in ('id', 'text')}, ensure_ascii=False, sort_keys=True) for o in shadow.get('options', [])]
    jb = [json.dumps({k: v for k, v in o.items() if k not in ('id', 'text')}, ensure_ascii=False, sort_keys=True) for o in legacy.get('options', [])]
    if ja != jb:
        out['option_effects'] = {'IMP-19': [json.loads(x) for x in jb], 'IMP-26A': [json.loads(x) for x in ja]}
    for k in ('triggers', 'where', 'category', 'weight', 'requires'):
        if shadow.get(k) != legacy.get(k):
            out.setdefault('fields', {})[k] = {'IMP-19': legacy.get(k), 'IMP-26A': shadow.get(k)}
    return out



def _prob(un: list, ev_id: str, line: int, p: dict) -> None:
    un.append({'kind': 'event', 'id': ev_id, 'class': p['class'], 'hold': bool(p.get('hold')), 'line': line, 'text': p['text'][:160], 'reason': p['reason']})


def _check_of(label: str, names: Names):
    """括號裡的 (skill DC)、付現金 N、`need: 條件`、`show_locked`；回 (標籤, check, cost, problems, needs, show_locked)。
    IMP-26A（BO5、BM1）：`need:` 在檢定後面、用逗號隔開；條件照 lib/ev_cond.py 讀，讀不懂就 hold，不吞掉。"""
    paren = re.findall(r'（([^（）]*)）', label)
    base = re.sub(r'（[^（）]*）', '', label).strip()
    check, cost, probs, needs, show_locked = None, 0, [], [], None
    for p in paren:
        for piece in split_top(norm(p), '，,、；;'):
            piece = piece.strip()
            m = re.match(r'^付現金(?:晶片)?\s*C?\$?\s*(\d[\d,]*)', piece)
            if m:
                cost = to_int(m.group(1))
                continue
            m = re.match(r'^`?\s*need\s*[:：]\s*(.+?)\s*`?$', piece, re.S)
            if m:
                try:
                    needs.append(parse_cond(m.group(1), names))
                except CondError as ex:
                    probs.append({'class': 'dict-miss', 'text': piece[:100], 'reason': f'need 讀不懂：{ex}', 'hold': True})
                continue
            if re.match(r'^(?:使用者|總指揮)\s*\d{4}-\d{2}-\d{2}', piece) or re.match(r'^AUDIT-[a-z]+\s*[A-Z]+\d+', piece):
                continue   # BL11：括號裡的審定紀錄（誰哪一天改的、AUDIT 編號）不是條件
            m = re.match(r'^`?\s*show_locked\s*[:：]\s*(true|false)\s*`?$', piece)
            if m:
                show_locked = m.group(1) == 'true'
                continue
            m = re.match(r'^`?\s*chain_only(?:\s*[:：]\s*\w+)?\s*`?$', piece)
            if m:
                probs.append({'class': 'not-expressible', 'text': piece, 'reason': 'chain_only 是事件的屬性（寫在「在哪、條件」或「類型」那一行），選項沒有這一格', 'hold': True})
                continue
            m = re.match(r'^([一-鿿]{2,6}?)\s*(?:DC\s*)?(\d{1,2})(?!\d)', piece)
            if m:
                sk = names.skill(m.group(1))
                if sk:
                    check = [sk, int(m.group(2))]
                    continue
                probs.append({'class': 'dict-miss', 'text': piece, 'reason': f'基本功「{m.group(1)}」不在 skills 表', 'hold': True})
                continue
            if piece.startswith('需要') or piece.startswith('要有'):
                nd = need_of(piece, names)
                if nd is not None:
                    needs.append(nd)
                    continue
            if piece.startswith('需要') or piece.startswith('要有') or 'need' in piece or re.search(r'\d', piece):
                probs.append({'class': 'dict-miss', 'text': piece, 'reason': '選項的條件／括號讀不懂', 'hold': True})
    return base, check, cost, probs, needs, show_locked


def _fame_keys(v) -> list:
    """事件裡每一個 `fame { key }` 的區 id。"""
    if isinstance(v, dict):
        own = [v['key']] if v.get('kind') == 'fame' and 'key' in v else []
        return own + [k for x in v.values() for k in _fame_keys(x)]
    if isinstance(v, list):
        return [k for x in v for k in _fame_keys(x)]
    return []


def _district_ids() -> set:
    """out/district.json 的區 id（切片 C 轉出；沒有這個檔就是空集合：帶區 id 的豔名整件放著）。"""
    path = os.path.join(HERE, 'out', 'district.json')
    if not os.path.exists(path):
        return set()
    with open(path, encoding='utf-8') as f:
        return {d['id'] for d in json.load(f)}


def _dedupe(effs: list, notes: list) -> list:
    """同一組結果裡，白話（狀態「X」）與反引號（`condition { id, until }`）說的是同一件事時只留寫得更完整的那一筆（前者是後者的子集就丟）。"""
    out = []
    for i, e in enumerate(effs):
        sub = isinstance(e, dict) and any(j != i and isinstance(f, dict) and f != e and e.get('kind') == f.get('kind') == 'condition'
                                          and all(f.get(k) == v for k, v in e.items()) for j, f in enumerate(effs))
        if sub:
            notes.append(f'同一組結果裡「{e.get("id")}」寫了兩次（白話與反引號），只留帶 until 的那一筆')
            continue
        out.append(e)
    return out


# ---- 0ly：「同上／同失敗／同一件／照…」抄別的結果 ----

_SAME_LEVEL = re.compile(r'^同(上|大成功|成功|大失敗|失敗)$')
_SAME_ITEM = '同一件'
_AS_OPTION = re.compile(r'^照\s*(?!常|樣|舊|原|抄)(?:`(?P<ev>[a-z0-9_]+)`\s*的\s*)?「?(?P<label>[^「」（）`]+?)」?(?:的(?P<lv>大成功|成功|大失敗|失敗))?(?:結算)?$')
_WIN_HEAD = re.compile(r'[；;]\s*(?:打)?贏(?:才給|之後|後)?\s*[：:]\s*')
_LOSE_HEAD = re.compile(r'[；;]\s*輸\s*[：:]\s*')
_RAW_OPTIONS: dict = {}   # 事件 id → 選項的原文（「照 `id` 的「…」」查用；convert 開頭填）


def _label_of(item: Item) -> str:
    return re.sub(r'（[^（）]*）', '', split_option(item.text)[0]).strip().rstrip('：。')


def _find_option(label: str, items: list, self_item: Item):
    """照名字找選項：完全相同 → 開頭相同 → 含有 → 照順序出現（「照補帳的失敗」→「補好帳」）；那一層剛好一個才算。"""
    others = [i for i in items if i is not self_item]

    def in_order(x: str, y: str) -> bool:
        it = iter(y)
        return all(ch in it for ch in x)
    for test in (lambda n: n == label, lambda n: n.startswith(label), lambda n: label in n, lambda n: in_order(label, n)):
        hit = [i for i in others if test(_label_of(i))]
        if hit:
            return hit[0] if len(hit) == 1 else None
    return None


def _level_of(groups: dict, level: str):
    for k in (level, {'critical': 'success', 'fumble': 'fail'}.get(level), 'any'):
        if k in groups:
            return groups[k]
    return None


_WE_FIRST = re.compile(r'(?:你們|你|我方)先手')


def _groups(item: Item, segs: list, names: Names, rules, ctx, probs: list, siblings: list, depth: int = 0):
    """split_levels 的結果 → ({ 層級: 效果 }, 敘述小句數)。"""
    groups: dict = {}
    narrative = 0
    prev = None
    for lvs, seg in segs:
        effs: list = []
        tail = None
        wm = _WIN_HEAD.search(seg)
        if wm and seg[:wm.start()].count('`') % 2 == 0:   # 0ly：「戰鬥（…）；贏：A、B；輸：…」→ 打贏才給的全部掛在戰鬥上
            seg, tail = seg[:wm.start()], seg[wm.end():]
        copied: list = []
        same = False
        for cl in split_top(seg, '、，,'):
            c = cl.strip().rstrip('。')
            ms, ma = _SAME_LEVEL.match(c), _AS_OPTION.match(norm(c))
            if ms or c == _SAME_ITEM:
                want = prev if (c == _SAME_ITEM or ms.group(1) == '上') else LEVELS[ms.group(1)]
                src = _level_of(groups, want) if want else None
                if src is None:
                    probs.append({'class': 'unread', 'text': c, 'reason': f'「{c}」找不到可以抄的那一個結果', 'hold': False})
                    continue
                got = [e for e in src if c != _SAME_ITEM or e.get('kind') == 'item']
                got = json.loads(json.dumps(got))
                effs.extend(got)
                copied.extend(got)
                same = True
                continue
            if same and c.startswith('沒有'):
                if re.fullmatch(r'沒有(?:謝禮|禮物)', c):
                    effs = [e for e in effs if e.get('kind') != 'item']
                else:
                    probs.append({'class': 'unread', 'text': c, 'reason': '抄來的結果要拿掉什麼讀不出來', 'hold': False})
                continue
            if ma:
                pool = siblings if not ma.group('ev') else _RAW_OPTIONS.get(ma.group('ev'), [])
                other = _find_option(ma.group('label'), pool, item)
                src = None
                if other is not None and depth < 3:
                    _l, body, _s = split_option(re.sub(r'(?:失敗的\s*)?`adult_scene`\s*[：:].*$', '', other.text, flags=re.S).rstrip())
                    theirs, _n = _groups(other, split_levels(body), names, rules, ctx, [], pool, depth + 1) if body else ({}, 0)
                    if ma.group('lv') or 'any' in theirs:   # 那一個選項要擲骰、又沒寫抄哪一個結果（「照劇本走」）：不猜
                        src = _level_of(theirs, LEVELS[ma.group('lv')] if ma.group('lv') else 'any')
                if not src:
                    probs.append({'class': 'unread', 'text': c, 'reason': f'「{c}」找不到可以抄的選項或那個結果沒有效果', 'hold': False})
                else:
                    effs.extend(json.loads(json.dumps(src)))
                continue
            if _WE_FIRST.fullmatch(c) and effs and effs[-1].get('kind') == 'fight':   # v0.1.9 H8：「戰鬥（…），你們先手」＝引擎戰鬥指示的 ambush
                effs[-1]['ambush'] = 'ally'
                continue
            r = parse_clause(cl, names, ctx, rules)
            for e in r.effects:
                if e in copied and '另外' not in seg:   # 「同上，豔名 +3」是把抄來的那一筆再寫一次
                    continue
                effs.append(e)
            narrative += len(r.narrative)
            for p in r.problems:
                p['hold'] = True
                probs.append(p)
            probs.extend(r.reports)
        if tail is not None:
            lose = _LOSE_HEAD.split(tail)
            fights = [e for e in effs if e.get('kind') == 'fight' and 'on_win' not in e]
            won: list = []
            for cl in split_top(lose[0], '、，,'):
                r = parse_clause(cl, names, ctx, rules)
                won.extend(r.effects)
                for p in r.problems:
                    p['hold'] = True
                    probs.append(p)
            if not fights:
                probs.append({'class': 'field-mismatch', 'text': tail[:80], 'reason': '「贏：」前面沒有戰鬥（on_win 只能掛在 fight 上）', 'hold': True})
            elif won:
                fights[-1]['on_win'] = won
            if len(lose) > 1 and not lose[1].startswith('照一般的戰敗'):
                probs.append({'class': 'unread', 'text': lose[1][:80], 'reason': '「輸：」後面的結果沒有轉', 'hold': False})
        for x in re.findall(r'<[^<>]+>', json.dumps([e for e in effs if e.get('kind') == 'flag'], ensure_ascii=False)):
            probs.append({'class': 'placeholder', 'text': x, 'reason': '旗標鍵裡有佔位字，要寫固定的字', 'hold': False})
        for l in lvs:
            if l == 'fumble' and 'fail' in groups and lvs == ['fail', 'fumble']:
                continue
            mine = effs
            if l == 'fumble' and '（' not in seg:   # 「大失敗：戰鬥，對方先手」和失敗是同一批人
                base = next((e['faction'] for e in groups.get('fail', []) if e.get('kind') == 'fight' and 'faction' in e), None)
                if base:
                    mine = [dict(e, faction=base) if e.get('kind') == 'fight' and 'faction' not in e else e for e in effs]
                    if mine != effs:
                        probs[:] = [p for p in probs if not (p['class'] == 'fight-no-faction' and p['text'] in seg)]
            groups[l] = mine if l not in groups else groups[l] + mine
        prev = lvs[0]
    return groups, narrative


def _opt(item: Item, names: Names, rules, ctx, idx: int, siblings: list | None = None):
    text = item.text
    scene = None
    sm = re.search(r'(?:失敗的\s*)?`adult_scene`\s*[：:].*$', text, re.S)
    scene_probs = []
    if sm:
        try:
            scene = parse_scene(sm.group(0))
        except LangError as ex:
            scene_probs.append({'class': 'field-mismatch', 'text': sm.group(0)[:80], 'reason': f'adult_scene 讀不懂：{ex}', 'hold': True})
        text = text[:sm.start()].rstrip()
    for ch in item.children:
        if 'adult_scene' in ch.text:
            try:
                scene = parse_scene(ch.text)
            except LangError as ex:
                scene_probs.append({'class': 'field-mismatch', 'text': ch.text[:80], 'reason': f'adult_scene 讀不懂：{ex}', 'hold': True})
    label, body, sep = split_option(text)
    base, check, cost, probs, needs, show_locked = _check_of(label, names)
    probs = probs + scene_probs
    if sep == '。' and not body:   # IM8：整行只有「選項。」時，句尾的「。」是選項文字的一部分（split_option 把它當分隔拿掉了），補回來
        base += '。'
    opt: dict = {'id': f'o{idx}', 'text': base.rstrip('：') or label}   # IM8：句尾的「。」照設計書原文保留（26A 去掉、IMP-19 保留，IMP-26B 統一保留）
    narrative = 0
    groups: dict = {}
    if body:
        lv = split_levels(body)
        if check is None and not (len(lv) == 1 and lv[0][0] == ['any']):
            probs.append({'class': 'field-mismatch', 'text': label, 'reason': '有成敗層級，但選項沒寫檢定（括號裡讀不到「基本功 數字」）', 'hold': True})
            return opt, probs, 0
        if check is not None and any(l == ['any'] for l, _ in lv):
            probs.append({'class': 'field-mismatch', 'text': label, 'reason': '有檢定，但結果沒寫成敗層級', 'hold': True})
            return opt, probs, 0
        groups, narrative = _groups(item, lv, names, rules, ctx, probs, siblings or [])
    else:
        groups = {'any': []} if check is None else {}
    if cost:
        for g in groups.values():
            g.insert(0, {'kind': 'cash', 'amount': -cost})
        if not groups:
            groups['any'] = [{'kind': 'cash', 'amount': -cost}]
    if check:
        opt['check'] = check
    if scene:
        opt['adult_scene'] = scene
    if needs:
        opt['need'] = needs if len(needs) > 1 else needs[0]
    if show_locked is not None:
        opt['show_locked'] = show_locked
    if groups:
        opt['outcomes'] = {k: _dedupe(v, []) for k, v in groups.items()}
    for r in directive_problems(opt):   # 引擎載入時會擋下整個包的寫法：整件先扣著，不讓它拖垮載入
        probs.append({'class': 'engine-limit', 'text': label[:80], 'reason': r, 'hold': True})
    return opt, probs, narrative



# ---- BQ19：蠱惑的兩段結構與中間人委託的收尾效果（IMP-26B；LURE_EVENTS 開頭「兩段結構」、DOC-EV5 BQ19）----

_LURE_FIRST_SINK = re.compile(r'順著牠\s*`(sink\s*[+＋−-]\s*\d+)`')
_LURE_SERVICE_SCENE = re.compile(r'`adult_scene`\s*(?P<s>[a-z]+／[a-z]+／[a-z]+／[a-z]+／[a-z]+／\[\[[^\]]*\]\])')


def _line_item(f: dict, prefix: str):
    """「**沒有標籤時**（…）：…」「**沉溺 65 以上（…）**：…」這種標籤裡有括號與冒號的條列（ev_parse 的標籤切法會切歪）：取整行的字。"""
    for k, it in f.items():
        if k.startswith(prefix):
            return it
    return None


def _lure_ai(e: dict):
    """requires 裡（含 any／all 裡面）第一個 lure_open 的 ai。"""
    def walk(x):
        if isinstance(x, dict):
            if x.get('kind') == 'lure_open' and x.get('ai'):
                return x['ai']
            for v in x.values():
                r = walk(v)
                if r:
                    return r
        elif isinstance(x, list):
            for v in x:
                r = walk(v)
                if r:
                    return r
        return None
    return walk(e.get('requires'))


_LURE_OPTION_TEXT = re.compile(r'選項寫「([^」]+)」')


def lure_stages(e: dict, options: list, f: dict, names: Names, rules, ctx: dict, probs: list, stat) -> list | None:
    """蠱惑事件的兩段結構。回 stages 或 None（這件沒有「沒有標籤時／沉溺 65 以上」兩行：不是兩段結構的事件）。
    第一段：原本的選項；順著牠不寫檢定與結果、不結束（進第二段），其餘 `ends: true`。
    第二段：`first`（沒有標籤；沉溺 +N、`lure` follow，沒有 adult_scene）、`gated`（原本的結果與 adult_scene）、`service`（adult_scene always／fixed／mutual／guest／please）；
    各帶 `need: lure_mode { ai, mode }`、`show_locked: false`；三種都加 `lure { ai, choice: follow }`。"""
    first_it, svc_it = _line_item(f, '沒有標籤時'), _line_item(f, '沉溺 65')
    if first_it is None and svc_it is None:
        return None
    if first_it is None or svc_it is None:
        probs.append({'class': 'field-mismatch', 'text': (first_it or svc_it).text[:80], 'reason': '兩段結構要「沒有標籤時」與「沉溺 65 以上」兩行都有，這件只有一行', 'hold': True})
        return None
    ai = _lure_ai(e)
    if not ai:
        probs.append({'class': 'dict-miss', 'text': first_it.text[:60], 'reason': '兩段結構的 lure_mode 要指名流竄 AI（requires 的 lure_open.ai 找不到）', 'hold': True})
        return None
    m1 = _LURE_FIRST_SINK.search(first_it.text)
    ms = _LURE_SERVICE_SCENE.search(svc_it.text)
    if not m1:
        probs.append({'class': 'field-mismatch', 'text': first_it.text[:80], 'reason': '「沒有標籤時」沒有讀到「順著牠 `sink ±N`」', 'hold': True})
    if not ms:
        probs.append({'class': 'field-mismatch', 'text': svc_it.text[:80], 'reason': '「沉溺 65 以上」沒有讀到 `adult_scene` always／fixed／mutual／guest／please／[[…]]', 'hold': True})
    follows = [i for i, o in enumerate(options) if o['text'].startswith('順著牠')]
    if not follows:
        probs.append({'class': 'field-mismatch', 'text': first_it.text[:60], 'reason': '兩段結構的第一段要有「順著牠」選項，這件的選項裡沒有', 'hold': True})
    if not (m1 and ms and follows):
        return None
    sink = parse_clause('`' + m1.group(1).replace('＋', '+') + '`', names, ctx, rules)
    service = parse_scene(ms.group('s'))
    lure = {'kind': 'lure', 'ai': ai, 'choice': 'follow'}

    def said(it, default: str) -> str:
        """那一行寫了「選項寫「…」」的，第二段那個選項用它（第一次是軟色情，不能沿用「順著牠」原句）。"""
        m = _LURE_OPTION_TEXT.search(it.text)
        return m.group(1) if m else default

    def mode_opt(src: dict, mode: str, outcomes: list, scene: dict | None, text: str | None = None) -> dict:
        o: dict = {'text': text or src['text'], 'need': {'kind': 'lure_mode', 'ai': ai, 'mode': mode}, 'show_locked': False}
        if scene:
            o['adult_scene'] = json.loads(json.dumps(scene))
        o['outcomes'] = {'any': json.loads(json.dumps(outcomes)) + [dict(lure)]}
        return o

    s1 = []
    for i, o in enumerate(options):
        o = json.loads(json.dumps(o))
        if i in follows:
            for k in ('outcomes', 'adult_scene', 'check'):
                o.pop(k, None)
        else:
            o['ends'] = True
        s1.append(o)
    s2 = [mode_opt(options[follows[0]], 'first', sink.effects, None, said(first_it, options[follows[0]]['text']))]
    for i in follows:
        o = options[i]
        s2.append(mode_opt(o, 'gated', (o.get('outcomes') or {}).get('any', []), o.get('adult_scene')))
    s2.append(mode_opt(options[follows[0]], 'service', (options[follows[0]].get('outcomes') or {}).get('any', []), service, said(svc_it, options[follows[0]]['text'])))
    if len(s2) > 4:
        probs.append({'class': 'engine-limit', 'text': f'第二段 {len(s2)} 個選項', 'reason': '第二段的選項最多 4 個', 'hold': True})
    for stage in (s1, s2):
        for i, o in enumerate(stage, 1):
            o['id'] = f'o{i}'
            o_ordered = {'id': o.pop('id')}
            o_ordered.update(o)
            o.clear()
            o.update(o_ordered)
    stat['lure_two_stage'] += 1
    if not _LURE_OPTION_TEXT.search(first_it.text):
        stat['lure_first_text_reused'] += 1
    return [{'options': s1}, {'options': s2}]


_ON_DONE_CTX = re.compile(r'完成時|收尾|之後')


def commission_on_done(it, names: Names, rules, ctx: dict, probs: list) -> list:
    """「**委託**：…」那一欄裡，委託完成時另給的效果（反引號寫的）：`flag queen_wall_1`、`hostility suppress −10`…。
    反引號裡不是效果的（勢力 id、`footage` 這類名字）不收；句子寫了收尾／完成時但讀不出效果的（`roster_add` 沒寫是誰）記 hold: false。"""
    out: list = []
    for seg in split_top(norm(it.body), '；;。，,'):
        for t in re.findall(r'`([^`]+)`', seg):
            r = parse_clause('`' + t + '`', names, ctx, rules)
            if r.effects and not r.problems:
                out.extend(r.effects)
            elif r.problems and _ON_DONE_CTX.search(seg):
                for p in r.problems:
                    probs.append({'class': 'on-done', 'text': t[:60], 'reason': f'委託完成時另給的效果讀不出：{p["reason"]}', 'hold': False})
    return out


def _engine_has_on_done() -> bool:
    """引擎的 start_commission 參數表有沒有 `on_done`（有才寫；沒有就只記進 unresolved，不讓 check-pack 多錯）。"""
    path = os.path.join(ROOT, 'engine', 'data', 'schemas', 'params', 'effect', 'start_commission.json')
    try:
        with open(path, encoding='utf-8') as fh:
            return 'on_done' in json.load(fh).get('properties', {})
    except OSError:
        return False


_AI_MAP: dict = {}


def ai_id(selfname: str):
    """流竄 AI 的自稱 → rogue_ai 的 id：DATA 1.1 節流竄 AI 的 NPC 表（`npc_hearthside`｜媽咪…`npc_endless`｜夜后；DATA：id 用牠原本的產品名）；
    rogue_ai 的 id 照 schema 的例子寫成 `ai_<產品名>`（`ai_hearthside`；rogue_ai 還沒有資料可對，列問題）。"""
    if not _AI_MAP:
        with open(os.path.join(ROOT, 'docs', 'systems', 'DATA.md'), encoding='utf-8') as fh:
            rows = fh.read().split('\n')
        on = False
        for l in rows:
            m = re.match(r'^\|\s*`npc_([a-z0-9_]+)`\s*\|\s*([^|]+?)\s*\|', l)
            if not m:
                continue
            if m.group(1) == 'hearthside':
                on = True
            if on:
                _AI_MAP[m.group(2)] = 'ai_' + m.group(1)
            if m.group(1) == 'endless':
                break
    return _AI_MAP.get(selfname)


def _fill_ai(req: list, filt: str, probs: list) -> list:
    """requires 裡的 lure_open 佔位（'$ai'）換成這件事件的 `ai:<自稱>`。"""
    out = []
    for c in req:
        if isinstance(c, dict) and c.get('kind') == 'lure_open' and c.get('ai') == '$ai':
            m = re.search(r'`ai:([^`]+)`', filt or '')
            aid = ai_id(m.group(1)) if m else None
            if not aid:
                probs.append({'class': 'dict-miss', 'text': (filt or '')[:60], 'reason': 'lure_open 要指名哪個流竄 AI：事件的篩選一行沒有 `ai:<自稱>`，或自稱查不到 id', 'hold': True})
                continue
            c = {'kind': 'lure_open', 'ai': aid}
        out.append(c)
    return out


_VER_WORD = {'百合（yuri）': 'yuri', '百合(yuri)': 'yuri', 'yuri': 'yuri', '男性主角（masc）': 'masc', '男性主角(masc)': 'masc', 'masc': 'masc'}
_GENDER_HEAD = re.compile(r'^((?:女性|男性|男娘|偽娘|TS|扶他)(?:或(?:女性|男性|男娘|偽娘|TS|扶他))*)')


def _after_all(options: list, re_ev, names: Names, rules, ctx, probs: list) -> None:
    """0ly：選項條列外面的「任何選項之後：…」→ 每一個選項的每一個結果都加上。"""
    for it in re_ev.others:
        m = re.match(r'^任何選項之後\s*[：:]\s*(.+)$', it.text, re.S)
        if not m:
            continue
        effs: list = []
        for cl in split_top(m.group(1).strip().rstrip('。'), '、，,'):
            r = parse_clause(cl, names, ctx, rules)
            effs.extend(r.effects)
            for p in r.problems:
                p['hold'] = True
                probs.append(p)
        if not effs:
            probs.append({'class': 'unread', 'text': it.text[:80], 'reason': '「任何選項之後」沒有讀出效果', 'hold': False})
            continue
        for o in options:
            groups = o.setdefault('outcomes', {'any': []} if 'check' not in o else {'success': [], 'fail': []})
            for g in groups.values():
                g.extend(json.loads(json.dumps(effs)))


def _fix_flag_keys(x) -> None:
    """0ly：旗標鍵只有結尾的 `_$a` 會換成人（核心 fillPlaceholders）。`鍵=$b` 拆成鍵與值；`$b:名` 改成 `名_$b`。"""
    if isinstance(x, list):
        for v in x:
            _fix_flag_keys(v)
    elif isinstance(x, dict):
        if x.get('kind') == 'flag' and isinstance(x.get('key'), str):
            m, n = re.fullmatch(r'(.+)=(\$[a-d])', x['key']), re.fullmatch(r'(\$[a-d]):(.+)', x['key'])
            if m:
                x['key'], x['value'] = m.group(1), m.group(2)
            elif n:
                x['key'] = f'{n.group(2)}_{n.group(1)}'
        for v in x.values():
            _fix_flag_keys(v)


# ---- 0ly：蠱惑的選擇、登場與篩選標籤（LURE_EVENTS 開頭「流竄 AI 的接觸」共用寫法）----

def _filter_body(f: dict) -> str:
    return norm(f['篩選'].body).strip() if '篩選' in f else ''


def _event_ais(f: dict) -> list:
    return list(dict.fromkeys(re.findall(r'`ai:([^`]+)`', _filter_body(f))))


def _lure_choices(e: dict, options: list, its: list, f: dict, probs: list) -> None:
    """「問牠是誰：…揭開…」→ lure ask（引擎只有它會揭開一格）；「順著牠」之外另一個進成人場景的主動選項 → lure follow。"""
    ais = _event_ais(f)
    ai = _lure_ai(e) or (ai_id(ais[0]) if len(ais) == 1 else None)
    for i, (o, it) in enumerate(zip(options, its)):
        body = split_option(it.text)[1]
        choices = []
        if re.search(r'(?:^|[；;、，,])\s*揭開', body) or (o['text'].startswith('問牠是誰') and '揭開' in body):
            choices.append('ask')
        if i and options[0]['text'].startswith('順著牠') and 'adult_scene' in o:   # 另一個進場景的選項也是順著牠（主動的那一邊）
            choices.append('follow')
        for c in choices:
            if not ai:
                probs.append({'class': 'unread', 'text': o['text'][:40], 'reason': f'lure {c} 要指名一個流竄 AI，這件讀不出是哪一位', 'hold': False})
                continue
            for g in o.setdefault('outcomes', {'any': []}).values():
                g.append({'kind': 'lure', 'ai': ai, 'choice': c})


def _lure_cast(cast: list, auto: set, f: dict, probs: list) -> list:
    """$a 是流竄 AI 本人（LURE 共用寫法）：沒寫登場、或寫「$a: { gen: {} }（$a 是<自稱>…）」→ cast 指到牠的 npc_<產品>。
    兩位 AI 的事件照選項裡的「（`$a` 姐姐大人）」。"""
    ais = _event_ais(f)
    named: dict = {}
    body = f['選項'].children
    for it in body:
        for role, who in re.findall(r'（`\$([a-d])`\s*([^（）`]+?)）', norm(it.text)):
            if who in ais:
                named[role] = who
    sheet = norm((f.get('cast') or f.get('登場')).body) if (f.get('cast') or f.get('登場')) else ''
    for c in cast:
        role = c['role']
        who = named.get(role)
        if who is None and role == 'a' and len(ais) == 1:
            if role in auto or any(re.search(r'\$a 是' + re.escape(x), sheet) for x in ais):
                who = ais[0]
        if who is None or c.get('gen') != {}:
            continue
        aid = ai_id(who)
        if aid:
            c.pop('gen')
            c['npc'] = 'npc_' + aid[3:]
    return cast


def _lure_tags(e: dict, f: dict) -> None:
    """「**篩選**」第一句列的 ai:、tendency: 與內容標籤 → tags（任一個關掉整件不抽）；蠱惑事件（requires 有 lure_open）另帶 resist_lure（檢定標籤）。
    第一個「；」後面是「某某關掉時改成…」的說明，不是整件的標籤。"""
    head = re.split(r'[；;。]', _filter_body(f))[0]
    tags = [t for t in re.findall(r'`([^`]+)`', head) if t.startswith(('ai:', 'tendency:')) or re.fullmatch(r'[a-z]+(?:_[a-z]+)*', t) and t not in ('adult_scene',)]
    if _lure_ai(e):
        tags.append('resist_lure')
    if tags:
        e['tags'] = list(dict.fromkeys((e.get('tags') or []) + tags))


def _known_affinity(e: dict, cast: list, probs: list) -> None:
    """0ly：requires 的 `affinity { key: $b }` 在挑事件時 $b 還沒綁，整件不會出現 → 移到 cast 的 known.stage（剛好是親密度分段的下限才寫得出）。"""
    req = e.get('requires')
    if req is None:
        return
    keep = []
    for c in (req if isinstance(req, list) else [req]):
        role = c.get('key', '')[1:] if c.get('kind') == 'affinity' and str(c.get('key', '')).startswith('$') and set(c) == {'kind', 'key', 'min'} else None
        item = next((x for x in cast if x['role'] == role and 'known' in x), None) if role else None
        if item is None:
            keep.append(c)
            continue
        stage = _STAGE_AT.get(c['min'])
        if stage is None:
            probs.append({'class': 'engine-gap', 'text': f'affinity ${role} {c["min"]}', 'reason': '這個門檻不是親密度分段的下限，known.stage 寫不出；留在 requires（挑事件時 $角色還沒綁，這件不會出現）', 'hold': False})
            keep.append(c)
        else:
            item['known'] = dict(item['known'], stage=stage)
    if keep:
        e['requires'] = keep if len(keep) > 1 else keep[0]
    else:
        del e['requires']


_STAGE_AT = {20: 'familiar', 40: 'close', 60: 'dear', 80: 'bond'}   # engine/src/features/npcs/model.ts STAGES 的下限


def _read_versions(body: str, cast: list, names: Names, probs: list) -> None:
    """「版本」一行（BP10、GG-4）：事件分男性主角（masc）與百合（yuri）兩個版本。
    讀得懂的兩種：「照常」（同 default，不用寫）、「`$a` 改成<性別>」（純改性別 → 登場角色的 gen.gender 分版本 { default, masc, yuri }；引擎「版本先定，再照那一版生人」）。
    「選項 N：」的限定寫不出（gen.gender 對整件事件有效），照整件寫並記一筆；其餘（玩家選、看對方、三人版本、換成別人、inherit 之後的改寫）記進 unresolved，不猜、不擋整件。"""
    from lib.ev_gen import D as GD
    got: dict = {}
    for piece in split_top(norm(body).strip().rstrip('。'), '。；;'):
        pc = piece.strip()
        opt = re.match(r'^選項\s*(\d+)\s*[：:]\s*', pc)
        if opt:
            pc = pc[opt.end():]
        m = re.match(r'^((?:男性主角（masc）|百合（yuri）|masc|yuri)(?:\s*[、，,]\s*(?:男性主角（masc）|百合（yuri）|masc|yuri))*)\s*[：:]\s*(.+)$', pc, re.S)
        if not m:
            probs.append({'class': 'version', 'text': piece[:100], 'reason': '版本一行的這一句不是「男性主角（masc）／百合（yuri）：…」的寫法，沒有轉（事件只有 default 一版）', 'hold': False})
            continue
        vers = [_VER_WORD[w] for w in re.findall(r'男性主角（masc）|百合（yuri）|masc|yuri', m.group(1))]
        what = m.group(2).strip()
        if re.match(r'^(?:`inherit`\s*default[，,]\s*)?照常', what):
            continue
        g = re.match(r'^`?\$([a-d])`?\s*改成\s*(.+)$', what, re.S)
        hit = _GENDER_HEAD.match(g.group(2).strip()) if g else None
        if not (g and hit):
            probs.append({'class': 'version', 'text': piece[:100], 'reason': '版本的改寫不是純改性別（玩家選、看對方、三人版本、換成別人、體位改寫等），gen.gender 寫不出；這一版沒有轉，事件照 default 走', 'hold': False})
            continue
        gs = [GD['gender_exact'][x] for x in hit.group(1).split('或')]
        gv = gs[0] if len(gs) == 1 else gs
        for v in vers:
            got.setdefault(g.group(1), {})[v] = gv
        if opt:
            probs.append({'class': 'version', 'text': piece[:100], 'reason': f'「選項 {opt.group(1)}」的限定寫不出：gen.gender 分版本對整件事件有效（版本先定、再生人），照整件寫', 'hold': False})
    for role, per in got.items():
        item = next((c for c in cast if c['role'] == role), None)
        base = (item or {}).get('gen', {}).get('gender') if item else None
        if item is None or 'gen' not in item or base is None or isinstance(base, dict):
            probs.append({'class': 'version', 'text': f'${role} 改成…', 'reason': f'${role} 的登場沒有寫 default 的性別（或不是生成的人），版本的性別沒有 default 可對；沒有轉', 'hold': False})
            continue
        item['gen']['gender'] = dict({'default': base}, **{v: per[v] for v in ('masc', 'yuri') if v in per})


def street_triggers(where: dict) -> list:
    """街頭事件沒寫觸發點時照地點補（EVENTS 4.1「地點種類 → 觸發點」：看 where 的街區，不看地名）：只有橋接區（id 開頭 br_）補 enter_bridge、walk；
    街區與橋接區都有補 enter_block、enter_bridge、walk；其餘（街區、只寫到區）補 enter_block、walk。"""
    bl = where.get('block')
    bl = [bl] if isinstance(bl, str) else list(bl or [])
    if bl and all(b.startswith('br_') for b in bl):
        return ['enter_bridge', 'walk']
    if bl and any(b.startswith('br_') for b in bl):
        return ['enter_block', 'enter_bridge', 'walk']
    return ['enter_block', 'walk']


def _scope_line(body: str, current: str, probs: list):
    """「範圍」一行（BM2）：事件自己說屬於哪一個範圍；寫的字要查得到 event_scopes。"""
    from lib.ev_where import SCOPES, SCOPE_WORDS
    t = norm(body).strip().strip('`').rstrip('。').strip()
    t = re.sub(r'（[^）]*）', '', t).strip()
    if t in SCOPES:
        return t
    sc = SCOPE_WORDS.get(t)
    if sc in SCOPES:
        return sc
    by_name = [i for i, v in SCOPES.items() if v.get('name') == t]   # event_scopes 的名字（街頭事件、成人事件…）
    if len(by_name) == 1:
        return by_name[0]
    probs.append({'class': 'dict-miss', 'text': body[:60], 'reason': f'「範圍」一行寫的「{t}」查不到 event_scopes 的 id 或名稱', 'hold': True})
    return current


_NOCARRY = re.compile(r'（`\$([a-d])`\s*寫\s*`carry:\s*false`[^）]*）')
_CHAIN_NO_CAST = re.compile(r'^不重寫\s*cast\s*[：:]\s*沿用')
_CHAIN_SAME = re.compile(r'^((?:`?\$[a-d]`?\s*[、，,和與]?\s*)+)沿用')


def _read_cast(body: str, names: Names):
    """cast 一行 → (cast, problems, 事件要加的 requires, 沿用前一件的角色)。有版本（default／masc／yuri）的分版本讀再合併。
    ADR 0056 第三節（BP3）：chain 帶出來的下一件「不重寫 cast：沿用…」不寫 cast（列出的角色沿用前一件同名的人）；「`$a`、`$b` 沿用…；`$c` …（這一件新增的角色）」只寫新增的；
    「（`$a` 寫 `carry: false`：…）」那一位照自己的寫法重抽（cast 項帶 carry: false）。"""
    probs: list = []
    body = norm(body).strip()
    if _CHAIN_NO_CAST.match(body):
        return [], probs, [], sorted(set(re.findall(r'\$([a-d])', body)))
    carried: list = []
    m = _CHAIN_SAME.match(body)
    if m:
        carried = sorted(set(re.findall(r'\$([a-d])', m.group(1))))
        rest = body[m.end():]
        new_segs = [sg for sg in split_top(rest, '；;。') if '這一件新增的角色' in sg]
        txt = ';'.join(re.sub(r'（[^）]*）', '', re.sub(r'`', '', sg)) for sg in new_segs)
        r = parse_cast_text(txt, names)
        for p in r.problems:
            p['hold'] = p['class'] != 'dict-miss' and p.get('hold', True)
            probs.append(p)
        cast = r.cast
        for sg in new_segs:
            for role in re.findall(r'`\$([a-d])`', sg):
                if not any(c['role'] == role for c in cast):
                    cast.append({'role': role, 'gen': {}})
        return cast, probs, [], carried
    nocarry = set(_NOCARRY.findall(body))
    body = _NOCARRY.sub('', body).strip()
    vers = split_versions(body)
    texts = vers if vers else {'default': body}
    per: dict = {}
    reqs: list = []
    for v, t in texts.items():
        if re.match(r'^同\s*(default|masc|yuri)', t):
            per[v] = None
            continue
        r = parse_cast(t, names)
        for p in r.problems:
            p['hold'] = p['class'] != 'dict-miss' and p.get('hold', True)   # 字典沒有的說法：整件仍收，那一位照「沒寫的照當下的區生成」（hold 的是結構讀不懂）
            probs.append(p)
        per[v] = r.cast
        for c in r.requires:
            if c not in reqs:
                reqs.append(c)
    for v, c in list(per.items()):
        if c is None:
            per[v] = per.get(re.match(r'^同\s*(default|masc|yuri)', texts[v]).group(1)) or []
    if len(per) == 1:
        cast = next(iter(per.values()))
    else:
        cast, bad = merge_versions(per)
        for r in bad:
            probs.append({'class': 'cast-swap', 'text': body[:100], 'reason': f'角色 ${r} 各版本不是同一個人、也不只是性別不同；事件的 cast 不分版本（要分版本得把事件寫成 versions）', 'hold': True})
            c0 = next((c for c in (per.get('default') or []) if c['role'] == r), None)
            if c0:
                cast.append(c0)
    for c in cast:
        if c['role'] in nocarry:
            c['carry'] = False
    for r in sorted(nocarry):
        if not any(c['role'] == r for c in cast):
            cast.append({'role': r, 'gen': {}, 'carry': False})
    return cast, probs, reqs, carried


# ---- 版本 cast（ADR 0056 第一節；DOC-EV7）----

def _split_version_cast(body: str):
    """「版本」一行 → (「**版本 cast**」之前的原文, 之後的字，括號說明已去掉)；沒有這個標記回 None。"""
    i = body.find('**版本 cast**')
    if i < 0:
        return None
    j = i + len('**版本 cast**')
    if body[j:j + 1] == '（':
        depth = 0
        for k in range(j, len(body)):
            if body[k] == '（':
                depth += 1
            elif body[k] == '）':
                depth -= 1
                if depth == 0:
                    j = k + 1
                    break
    return body[:i], body[j:].lstrip('：: ').strip()


_VC_ITEM_OBJ = re.compile(r'^(覆蓋|新增)\s*`\$([a-d])\s*[:：]\s*(\{.*\})`\s*(?:（.*）)?$', re.S)
_VC_ITEM_TXT = re.compile(r'^(覆蓋|新增)\s*`\$([a-d])`\s*[:：]\s*(.+?)\s*(?:（[^（）]*(?:（[^（）]*）[^（）]*)*）)?$', re.S)
_VC_SWAP = re.compile(r'選項\s*([\d、～]+)\s*在有新增這個\s*role\s*的版本讀\s*`\$([a-d])`[：:]\s*選項[^裡]*裡的\s*`\$([a-d])`')


def _opt_numbers(t: str) -> list:
    out: list = []
    for part in t.split('、'):
        if '～' in part:
            a, b = part.split('～')
            out += list(range(int(a), int(b) + 1))
        elif part.strip():
            out.append(int(part))
    return out


def _swap_roles(x, a: str, b: str):
    """物件裡每個字串的 `$a` 換成 `$b`（代號後面不接字母數字）。"""
    if isinstance(x, str):
        return re.sub(r'\$' + a + r'(?![a-z0-9_])', '$' + b, x)
    if isinstance(x, list):
        return [_swap_roles(i, a, b) for i in x]
    if isinstance(x, dict):
        return {k: _swap_roles(v, a, b) for k, v in x.items()}
    return x


def _read_version_cast(rest: str, names: Names, probs: list):
    """版本 cast 的字 → ({ 版本: [覆蓋或新增的人] }, [(選項號, 新 role, 換掉的 role)])。讀不懂的一位記 hold（那一版不能默默照 default）。"""
    sents = split_top(rest, '。')
    items: dict = {}
    if not sents:
        return items, []
    for seg in split_top(sents[0], '；;'):
        m = re.match(r'^(masc|yuri)\s*[：:]\s*(.*)$', seg, re.S)
        if not m:
            probs.append({'class': 'version', 'text': seg[:100], 'reason': '版本 cast 的這一句不是「masc：／yuri：…」的寫法', 'hold': True})
            continue
        v = m.group(1)
        verb = '覆蓋'
        for it in split_top(m.group(2), '、'):
            it = it.strip()
            if not it or re.match(r'^`\$[a-d]`\s*照常', it):
                continue
            mv = re.match(r'^(覆蓋|新增)\s', it)
            if mv:
                verb = mv.group(1)
            elif it.startswith('`$'):
                it = verb + ' ' + it   # 「覆蓋 `$a: {…}`、`$b: {…}`」：後面的沿用前面的動詞
            mo = _VC_ITEM_OBJ.match(it)
            if mo:
                r = parse_cast_structured(f'`${mo.group(2)}: {mo.group(3)}`')
                for p in r.problems:
                    probs.append(p)
                items.setdefault(v, []).extend(r.cast)
                continue
            mt = _VC_ITEM_TXT.match(it)
            if mt:
                r = parse_cast_text(f'${mt.group(2)} {mt.group(3)}', names)
                for p in r.problems:
                    p['hold'] = False   # 生成人的說法字典沒有：同事件 cast 的舊做法（那一位照當下的區生成），不擋整件
                    probs.append(p)
                items.setdefault(v, []).extend(r.cast or [{'role': mt.group(2), 'gen': {}}])
                continue
            probs.append({'class': 'version', 'text': it[:100], 'reason': '版本 cast 的一位不是「覆蓋／新增 `$a: { … }`」的寫法', 'hold': True})
    swaps = []
    for sg in sents[1:]:
        for ms in _VC_SWAP.finditer(sg):
            for n in _opt_numbers(ms.group(1)):
                swaps.append((n, ms.group(2), ms.group(3)))
    return items, swaps


def _apply_version_cast(e: dict, cast: list, items: dict, swaps: list, probs: list) -> list:
    """版本 cast 套到事件上：回新的事件 cast；有版本物件要寫時改 e（text、options 搬進 versions.default）。"""
    per = {'default': cast}
    for v, its in items.items():
        lst = [dict(c) for c in cast]
        for it in its:
            i = next((k for k, c in enumerate(lst) if c['role'] == it['role']), None)
            if i is None:
                lst.append(it)
            else:
                if lst[i].get('carry') is False and 'carry' not in it:
                    it = dict(it, carry=False)   # 這一位事件 cast 寫了 carry: false（要重抽），版本換掉的那一位同樣重抽
                lst[i] = it
        per[v] = lst
    new_cast, over, bad = merge_versions_over(per)
    if not over:
        return new_cast
    versions: dict = {'default': {'text': e.pop('text'), 'options': e.pop('options')}}
    for v in ('masc', 'yuri'):
        if v not in over:
            continue
        ver: dict = {'cast': over[v]}
        added = [c['role'] for c in over[v] if c['role'] not in {x['role'] for x in new_cast}]
        opts = None
        for n, new_role, old_role in swaps:
            if new_role in added:
                base_opts = versions['default']['options']
                if not 1 <= n <= len(base_opts):
                    probs.append({'class': 'version', 'text': f'選項 {n}', 'reason': f'版本 cast 說選項 {n} 讀 ${new_role}，但事件只有 {len(base_opts)} 個選項', 'hold': True})
                    continue
                opts = opts or json.loads(json.dumps(base_opts))
                opts[n - 1] = _swap_roles(opts[n - 1], old_role, new_role)
        if opts:
            ver['options'] = opts
        versions[v] = ver
    e['versions'] = versions
    return new_cast


_OPENINGS: dict = {}   # 事件 id → 開場原文（「開場：同 `<id>`」查用；convert 開頭填）


def _open_text(t: str) -> str:
    m = re.fullmatch(r'同\s*`([a-z0-9_]+)`\s*[。.]?', t)
    return _OPENINGS.get(m.group(1), t) if m else t


def _scope_in_where(body: str, current: str) -> str:
    """IMP-42：觸發點那一行的括號說明寫了「範圍 <event_scopes 的 id>」（EVENTS_CITY 的 nt_colony_stall：`colony_stall`（渡口的攤子…；範圍 rogue_ai…））時，
    這件事屬於那個範圍（所在大節「子網與內海」的範圍沒有 colony_stall 這個觸發點）。沒寫或查不到就用大節的範圍。"""
    from lib.ev_where import SCOPES
    for m in re.finditer(r'（[^）]*?範圍\s*([a-z_]+)', norm(body)):
        if m.group(1) in SCOPES:
            return m.group(1)
    return current


_CARRIED: dict = {}   # 事件 id → 登場一行寫「沿用前一件的人」的角色（0dx）


def convert_one(re_ev, doc, h2_scope, names, rules, d, doc_key: str, rel: str, un: list, stat: dict):
    eid = re_ev.id
    title = re_ev.title
    title = re.sub(r'（`[^`]+`）\s*$', '', title).strip()
    probs: list[dict] = []
    f = re_ev.fields
    for need in ('在哪、條件', '類型', '開場', '選項'):
        if need not in f:
            probs.append({'class': 'missing', 'text': need, 'reason': f'設計書這件沒有「**{need}**：」', 'hold': True})
    if probs:
        for p in probs:
            _prob(un, eid, re_ev.line, p)
        return None
    if '範圍' in f:
        h2_scope = _scope_line(f['範圍'].body, h2_scope, probs)
    h2_scope = _scope_in_where(f['在哪、條件'].body, h2_scope)   # IMP-42：「在哪、條件」括號說明裡的「範圍 rogue_ai」（nt_colony_stall）
    w = parse_where(f['在哪、條件'].body, h2_scope, names, d)
    tp = parse_type(f['類型'].body, d, names)
    probs += w.problems + tp['problems']
    w.requires = _fill_ai(w.requires, f['篩選'].body if '篩選' in f else '', probs)
    e: dict = {'id': eid, 'name': title, 'scope': h2_scope}
    trig = list(w.triggers)
    if not trig:
        if h2_scope in ('commission', 'work'):
            trig = {'commission': ['stage'], 'work': ['work']}[h2_scope]
            w.derived.append(f'觸發點沒寫，照範圍的唯一觸發點補 {trig}')
        elif h2_scope == 'street' and ('block' in w.where or 'district' in w.where):
            trig = street_triggers(w.where)
            w.derived.append(f'街頭事件沒寫觸發點，照地點補 {"、".join(trig)}（EVENTS 4.1 地點種類 → 觸發點；EVENTS_CITY 街頭節開頭）')
    if not trig:
        probs.append({'class': 'missing', 'text': f['在哪、條件'].body[:60], 'reason': '設計書沒有寫觸發點，而且不能從地點推出來', 'hold': True})
    e['triggers'] = trig
    if w.where:
        e['where'] = w.where
    # 0ff：設計書沒有寫「從哪一邊進來」的地方，照 dict/events.json 的 where_extra 補 where 的鍵（觸發點帶的 from 是上一塊街區；world 的 arrive 發）
    extra = d.get('where_extra', {}).get(eid)
    if extra:
        e['where'] = {**e.get('where', {}), **extra}
        w.derived.append(f'where 補 {json.dumps(extra, ensure_ascii=False)}（0ff；dict/events.json 的 where_extra：閘門只查從外面進冠冕區的人）')
    if w.when:
        e['when'] = w.when
    if w.requires:
        e['requires'] = w.requires if len(w.requires) > 1 else w.requires[0]
    if 'weight' in tp:
        e['weight'] = tp['weight']
    wm: list = list(tp.get('weight_mods', []))
    for raw in tp.get('weight_mods_raw', []):
        for piece in split_top(raw, '，、,'):
            m = re.match(r'^(週[一二三四五六日])\s*[×x]\s*(\d+(?:\.\d+)?)(?:（[^）]*）)?$', norm(piece))
            if m:   # EVENTS 3.3：星期改權重；條件 time 的 weekday（0 是週一）
                wm.append({'if': {'kind': 'time', 'weekday': [d['weekday_words'][m.group(1)]]}, 'mult': float(m.group(2)) if '.' in m.group(2) else int(m.group(2))})
            else:
                probs.append({'class': 'dict-miss', 'text': piece, 'reason': '權重加成的寫法沒有對應的條件，這一條 weight_mods 不寫', 'hold': False})
    if wm:
        e['weight_mods'] = wm
    if w.chain_only or tp.get('chain_only'):
        e['chain_only'] = True   # BM6
    if tp.get('guarantee_once'):
        e['guarantee_once'] = True   # 0it：條件第一次成立時保底送一次（類型一行的 `guarantee_once: true`）
    if 'category' in tp:
        e['category'] = tp['category']
    if 'repeat_days' in tp:
        e['repeat_days'] = tp['repeat_days']
    elif tp.get('no_repeat') and e.get('scope') == 'commission':
        # 0ih：「同一件委託不重複」只擋同一件委託裡再抽到；兩件委託連著抽到同一件事件（cm_target_moved）要靠冷卻（使用者 2026-12-11 同意；天數同 cm_net_trace 的三天）
        e['repeat_days'] = COMMISSION_REPEAT_DAYS
    e['text'] = _open_text(f['開場'].body.strip())   # IMP-42：「同 `<id>`」照被指的那件的開場
    opts_item = f['選項']
    its = opts_item.children
    if not its and opts_item.body:
        probs.append({'class': 'missing', 'text': opts_item.body[:60], 'reason': '選項沒有條列', 'hold': True})
    ctx = {'pronoun_cast': '$a'}
    options, nar = [], 0
    for i, it in enumerate(its, 1):
        o, ps, n = _opt(it, names, rules, ctx, i, its)
        probs += ps
        nar += n
        options.append(o)
    _after_all(options, re_ev, names, rules, ctx, probs)
    _fix_flag_keys(options)
    if h2_scope == 'rogue_ai':
        _lure_choices(e, options, its, f, probs)
    stat['narrative'] += nar
    if len(options) > 4:
        probs.append({'class': 'engine-limit', 'text': f'{len(options)} 個選項', 'reason': '選項最多 4 個（event.json options.maxItems）', 'hold': True})
    e['options'] = options
    if h2_scope == 'rogue_ai':
        st = lure_stages(e, options, f, names, rules, ctx, probs, stat)   # BQ19：蠱惑的兩段結構
        if st:
            del e['options']
            e['stages'] = st
        od_it = f.get('委託')
        if od_it is not None:
            od = commission_on_done(od_it, names, rules, ctx, probs)
            if od:
                sc = [x for o in options for g in (o.get('outcomes') or {}).values() for x in g if x.get('kind') == 'start_commission']
                if sc and _engine_has_on_done():
                    for x in sc:
                        x['on_done'] = json.loads(json.dumps(od))
                else:
                    probs.append({'class': 'engine-gap', 'text': od_it.body[-80:], 'reason': 'start_commission 沒有 on_done 欄位（引擎參數表）：委託完成時另給的效果沒寫進包：' + json.dumps(od, ensure_ascii=False), 'hold': False})
    # 「**標籤**」一行的反引號（0mq）：內容開關關掉其中一個，整件不抽；別的字照寫（區與街區的事件權重可以讀）
    if h2_scope != 'rogue_ai' and '標籤' in f:
        tags = re.findall(r'`([a-z]+(?:_[a-z]+)*)`', re.split(r'[（(]', f['標籤'].body)[0])
        if tags:
            e['tags'] = list(dict.fromkeys((e.get('tags') or []) + tags))
    # 登場（BM8、GG-4、NPC_SYSTEM 4.9）：`**cast**` 或 `**登場**` 一行；沒寫的 $a… 照當下的區生成（EVENTS_CITY：沒寫的照當下的區生成）
    used = sorted(set(re.findall(r'\$([a-d])\b', json.dumps(e.get('stages') or options, ensure_ascii=False))))
    text_only = sorted(set(re.findall(r'\$([a-d])\b', json.dumps(e.get('text') or '', ensure_ascii=False))) - set(used))   # 0ef：只在開場正文裡的 $角色
    used = sorted(set(used) | set(text_only))
    cast: list = []
    carried: list = []
    cf = f.get('cast') or f.get('登場')
    if cf:
        cast, cprobs, creqs, carried = _read_cast(cf.body, names)
        probs += cprobs
        if creqs:
            ex = e.get('requires')
            allr = ([ex] if isinstance(ex, dict) else list(ex or [])) + creqs
            e['requires'] = allr if len(allr) > 1 else allr[0]
    have = {c['role'] for c in cast}
    cast += [{'role': r, 'gen': {}} for r in used if r not in have and r not in carried]
    for r in text_only:   # 0ef：EVENTS_CITY 開頭「沒寫的照當下的區生成」；開場正文用了 $角色又沒有登場一行，不補會直接顯示「$a」
        if r not in have and r not in carried:
            w.derived.append(f'開場正文用了 ${r}、登場一行沒寫：補 cast {{ role: {r}, gen: {{}} }}（0ef；EVENTS_CITY 開頭：沒寫的照當下的區生成）')
    _CARRIED[eid] = set(carried)   # 0dx：登場一行寫「沿用前一件」的角色，convert() 事後替前一件補 cast（lib/ev_roles.carry_back）
    if '版本' in f:
        vprobs: list = []
        vc = _split_version_cast(f['版本'].body)
        if vc is not None:   # 有「版本 cast」：以它為準（前面的原文是改寫前的說明），不再從原文推性別
            items, swaps = _read_version_cast(vc[1], names, vprobs)
            cast = _apply_version_cast(e, cast, items, swaps, vprobs)
        else:
            _read_versions(f['版本'].body, cast, names, vprobs)
        probs += vprobs
    if h2_scope == 'rogue_ai':
        cast = _lure_cast(cast, {r for r in used if r not in have}, f, probs)
        _lure_tags(e, f)
    _known_affinity(e, cast, probs)
    if cast:
        e['cast'] = cast
    # 引擎載入時 fame 的 key 要查得到 district 種類的區 id（M7 引擎檢查）；district 種類還沒轉進包，先整件放著（BL4）
    # BQ11：切片 C 的 out/district.json 有的區 id 就放得進來；查不到的才整件放著
    missing = sorted({k for k in _fame_keys(e) if k != 'any' and k not in _district_ids()})   # key: any 是引擎的「任一區」（core/rules/meters.ts ANY_KEY）
    if missing:
        probs.append({'class': 'ref-pending', 'text': 'fame key', 'reason': f'豔名帶的區 id 在 district 種類裡查不到（{"、".join(map(str, missing))}）：引擎載入時要查得到（check-pack 報「查不到 …」）；district 沒有這個區時整件放著', 'hold': True})
    sch = schema.check_entry(schema.load_schema('event'), e)
    for p in sch:
        probs.append({'class': 'schema', 'text': p['path'], 'reason': p['msg'], 'hold': True})
    for p in probs:
        _prob(un, eid, re_ev.line, p)
    if any(p.get('hold') for p in probs):
        return {'held': e, 'derived': w.derived}
    return {'entry': e, 'derived': w.derived, 'section': f'{re_ev.section} / {re_ev.title}'}


def convert(root: str = ROOT) -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'events.json'), encoding='utf-8'))['_meta']
    names = Names()
    rules = build_rules(names)
    entries, src, held, un = [], {}, [], []
    derived = {}
    skip = legacy_ids()
    skipped: dict = {}
    import commission_events
    legacy = {e['id']: e for e in commission_events.convert()['entries']}
    stat = collections.Counter()
    for key, rel in DOCS:
        doc = md.load(os.path.join(root, rel))
        _OPENINGS.update({x.id: x.fields['開場'].body.strip() for x in raw_events(doc, 3) if '開場' in x.fields})
        _RAW_OPTIONS.update({x.id: x.fields['選項'].children for x in raw_events(doc, 3) if '選項' in x.fields})
    for key, rel in DOCS:
        doc = md.load(os.path.join(root, rel))
        for ev in raw_events(doc, 3):
            scope = d['scope_by_h2'].get(ev.section) or d['scope_by_h2'].get(re.sub(r'^[一二三四五六七八九十]+、', '', ev.section))
            if key == 'ADULT':
                scope = 'adult'
            if key == 'LURE':
                scope = 'rogue_ai'
            stat['seen_' + key] += 1
            if scope is None:
                un.append({'kind': 'event', 'id': ev.id, 'class': 'dict-miss', 'hold': True, 'line': ev.line, 'text': ev.section, 'reason': f'大節「{ev.section}」不在範圍字典'})
                held.append({'id': ev.id, 'doc': rel, 'line': ev.line})
                continue
            if ev.id in skip:   # BN11：IMP-19 已轉；跑一次影子轉換只為了列文字差異，不進包、不進 unresolved
                sh_un: list = []
                r = convert_one(ev, doc, scope, names, rules, d, key, rel, sh_un, stat)
                sh = (r or {}).get('entry') or (r or {}).get('held')
                skipped[ev.id] = {'reason': 'IMP-19 已轉（event_cm，commission_events.py）；BN11 保留 IMP-19 的版本，這裡不重複轉'}
                if sh and ev.id in legacy:
                    skipped[ev.id]['diff'] = legacy_diff(sh, legacy[ev.id])
                stat['skipped_' + key] += 1
                continue
            r = convert_one(ev, doc, scope, names, rules, d, key, rel, un, stat)
            if r is None:
                held.append({'id': ev.id, 'doc': rel, 'line': ev.line})
            elif 'entry' in r:
                entries.append(r['entry'])
                src[ev.id] = {'doc': rel, 'section': r['section'], 'line': ev.line}
                if r['derived']:
                    derived[ev.id] = r['derived']
                stat['in_' + key] += 1
            else:
                held.append({'id': ev.id, 'doc': rel, 'line': ev.line, 'entry': r['held']})
    for p, r, c in ev_roles.carry_back(entries, _CARRIED):   # 0dx：前一件的登場一行有 `$角色`、下一件沿用它，前一件選項沒用到就沒有 cast → 補上
        derived.setdefault(p, []).append(f'登場一行的 ${r} 是 {c} 沿用的人：補 cast {{ role: {r}, gen: {{}} }}（0dx；{c} 的選項要用到 ${r}）')
        sch = schema.check_entry(schema.load_schema('event'), next(x for x in entries if x['id'] == p))
        for x in sch:
            un.append({'kind': 'event', 'id': p, 'class': 'schema', 'hold': True, 'line': 0, 'text': x['path'], 'reason': '0dx 補 cast 之後：' + x['msg']})
    if stat['lure_first_text_reused']:
        un.append({'kind': 'event', 'id': '*', 'class': 'text-reused', 'hold': False, 'line': 0, 'text': f'{stat["lure_first_text_reused"]} 件蠱惑的第二段',
                   'reason': '「沒有標籤時」（first）那一行沒寫「選項寫「…」」：轉換器照原本「順著牠，…」那一句寫在第二段的版本上（不改寫、不補）。first 那一句原文寫到性行為，要文件補曖昧程度的字'})
    return {'entries': entries, 'src': src, 'held': held, 'unresolved': un, 'derived': derived, 'stat': dict(stat), 'skipped': skipped, 'legacy': list(legacy.values())}


def doc_ids(root: str = ROOT) -> dict:
    """對帳用（lib/coverage.py）：三份事件文件裡每一件的 id（標題的「（`id`）」）。"""
    out: dict = {}
    for _k, rel in DOCS:
        for ev in raw_events(md.load(os.path.join(root, rel)), 3):
            out.setdefault(ev.id, {'line': ev.line, 'title': ev.title})
    return out


def rejected_of(r: dict) -> dict:
    """沒進包的每一件 → { kind, problems: [{msg}] }（coverage 的 `rejected` 格式；理由取 hold 的那幾條，最多 3 條）。"""
    out: dict = {}
    for h in r['held']:
        ps = [x for x in r['unresolved'] if x['id'] == h['id'] and x['hold']]
        out[h['id']] = {'kind': 'event', 'problems': [{'msg': f"{x['class']}：{x['reason'][:80]}（{x['text'][:40]}）"} for x in ps[:3]]}
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='LURE／ADULT／CITY 事件 → event（IMP-25）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'dict': 'tools/import/dict/events.json', 'source': [x[1] for x in DOCS], 'ticket': 'IMP-25', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'event', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'event.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved'], 'rejected': rejected_of(r), 'skipped': r['skipped'], 'derived': r['derived'], 'stat': r['stat']}, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(a.out, 'event.partial.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'held': r['held']}, ensure_ascii=False, indent=2) + '\n')
    p = pack.new_pack('base', '基本世界（事件：流竄 AI、成人、城市）', 1, 'base', {'event': r['entries']}, adult=True)
    pack.write_pack(os.path.join(a.out, 'event.pack.json'), p)
    # 疊在切片 A＋世界書＋切片 B 上的合併包（同 build_slice_b 的做法：一個 id 是 base 的包）
    # 切片 C 轉過（out/slice-abc-lore.pack.json 在）就疊在那一個上：事件裡帶區 id、街區 id、NPC id 的引用才查得到（IMP-30 BQ11）
    base_path = os.path.join(a.out, 'slice-abc-lore.pack.json')
    with_c = os.path.exists(base_path)
    if not with_c:
        base_path = os.path.join(a.out, 'slice-ab-lore.pack.json')
    if os.path.exists(base_path):
        b = pack.read_pack(base_path)
        content = dict(b['content'])
        if os.path.exists(os.path.join(a.out, 'malware.json')):   # DATA-2：事件裡的 malware { id }（發情蠕蟲、妖精的吻、竊聽花）要查得到；out/malware.json 由 malware.py 產生
            content['malware'] = pack.read_kind(a.out, 'malware')[0]
        content['event'] = r['entries'] + [e for e in r['legacy'] if e['id'] not in {x['id'] for x in r['entries']}]   # BN11：IMP-19 的四件並進來
        q = pack.new_pack('base', '基本世界（切片 A＋世界書＋切片 B' + ('＋切片 C' if with_c else '') + '＋事件）', 1, 'base', content, adult=True)
        pack.write_pack(os.path.join(a.out, 'slice-events.pack.json'), q)
    print(f'event：{len(r["entries"])} 件進包；暫不進包 {len(r["held"])} 件；unresolved {len(r["unresolved"])} 條 → {a.out}')
    print(r['stat'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
