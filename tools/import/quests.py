"""任務線轉換（IMP-38；import-plan 第 9 步）：QUESTS.md、BOND_QUESTS.md → quest。

出處：docs/content/QUESTS.md、docs/content/BOND_QUESTS.md 每一條線的「**系列 id**」標頭與「**任務點**」；欄位照 DATA 第 14 節。
改寫與轉換規則的依據：dev/work/AUDIT-quests.md（Q2、Q3、Q8、Q9、Q11 是轉換規則；Q4～Q25 文件已改寫）。
原則（README 的「轉換器的規矩」）：照規格原樣轉寫，不改值、不補沒寫的；看不懂的記進 unresolved，不猜；不掃詞、不改寫、不刪情節。
 - 一條線有任何一個「讀不懂就會讓行為變樣」的地方（hold: true）：整條不進包，寫進 `quest.partial.json`（盡力讀出來的樣子），原因在 unresolved。
 - 純敘述的小句不寫效果，放進任務點或結果的 `text`（不丟）。
 - 內嵌的 `commission`（「**委託副本「…」**」）、`opinion_setup`、`goal_*`：另外拆出來記在 `commission.partial.json`（標頭欄位讀得出來的部分），階段與面的本文要引擎補 / 文件寫成可讀的格式前不進包（engine-gap）。
輸出：out/quest.json、quest.src.json、quest.unresolved.json、quest.partial.json、commission.partial.json。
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
from lib import md, pack, schema  # noqa: E402
from lib.ev_clauses import build_rules, parse_scene  # noqa: E402
from lib.ev_lang import LangError, norm, split_top, to_int  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx, parse_check, parse_outcome, parse_requires, prob  # noqa: E402
from lib.q_parse import RawNode, Sec, sections, split_head  # noqa: E402

TOOL = 'tools/import/quests.py'
DOCS = [('QUESTS', 'docs/content/QUESTS.md'), ('BOND', 'docs/content/BOND_QUESTS.md')]

# 前綴 → 線的分組（DATA 14.2）
LINE_OF = {'org': 'origin', 'pth': 'path', 'fx': 'fixer', 'fd': 'fixer', 'cp': 'partner', 'rg': 'rogue', 'fc': 'faction', 'oth': 'other', 'ntr': 'other',
           'bq': 'bond', 'nb': 'bond', 'os': 'bond', 'ex': 'bond', 'vl': 'bond', 'end': 'legend'}
KINDS = {'story', 'check', 'choice', 'combat', 'netfight', 'opinion', 'commission'}
FLAG_RE = re.compile(r'^[a-z0-9]+(?:_[a-z0-9]+)*$')


class Held(Exception):
    pass


def _ids_in(s: str) -> list[str]:
    return re.findall(r'`([A-Za-z][A-Za-z0-9_]*)`', s)


# ---------- 開頭 ----------

def parse_start(text: str, cx: Cx, probs: list, notes: list) -> dict:
    """「**開頭**」欄。第一個 `kind` 字樣決定種類，其餘的段落讀成條件；讀不出來的（地點、時段文字）照規則記問題。"""
    s = norm(text)
    s = re.sub(r'`flags_?(any|none)?`\s*((?:`[a-z0-9_]+`[、，,及和\s]*)+)', lambda m: '`flags' + ('_' + m.group(1) if m.group(1) else '') + ': [' + ', '.join(re.findall(r'`([a-z0-9_]+)`', m.group(2))) + ']`', s)
    m = re.search(r'(?:`?start\.kind\s*[:：]\s*)?`?(auto|npc|block|event|board|rogue|bond)`?', s)
    if not m:
        probs.append(prob('field-mismatch', text, '開頭沒有寫種類（auto、npc、block、event、board、rogue）'))
        return {'kind': 'auto'}
    kind = m.group(1)
    rest = s[:m.start()] + ' ' + s[m.end():]
    rest = re.sub(r'^[\s（）()；;：:`]+', '', rest)
    start: dict = {'kind': kind}
    reqs: dict = {}
    segs = [x for x in split_top(rest, '；;', keep_empty=False)]
    where_blocks: list = []
    for seg in segs:
        seg2 = seg.strip().strip('。').strip()
        seg2 = re.sub(r'^(?:條件|並且|而且)\s*[：:]?\s*', '', seg2)
        if not seg2 or seg2 in ('（她身上的話題）', '她身上的話題'):
            continue
        # 地點（街區名）：有就收，沒有就記
        blocks, dists = cx.names.find_places(seg2)
        if blocks and not re.search(r'`|親密度|好感|信譽|沉溺', seg2):
            where_blocks.extend(blocks)
            continue
        sub, ps = parse_requires(seg2, cx)
        if ps and not sub:
            probs.extend({**p, 'text': 'start：' + p['text']} for p in ps)
            continue
        for k, v in sub.items():
            if isinstance(v, dict):
                reqs.setdefault(k, {}).update(v)
            elif isinstance(v, list):
                reqs.setdefault(k, [])
                reqs[k] += [x for x in v if x not in reqs[k]]
            else:
                reqs[k] = v
        probs.extend({**p, 'text': 'start：' + p['text']} for p in ps)
    if kind == 'npc':
        npc = cx.npc
        if npc is None:
            probs.append(prob('dict-miss', text, '開頭是 npc，但這條線的人物查不到（標題的名字不在 NPCS）'))
        else:
            start['npc'] = npc
        if where_blocks:
            start['where'] = {'where': 'block', 'block': where_blocks[0]}
    elif where_blocks:
        notes.append(f'開頭是 {kind}，文字裡的地點（{"、".join(where_blocks)}）不是 {kind} 開頭的欄位，沒有寫進資料（DATA 14.3）')
    if kind == 'rogue':
        mm = re.search(r'rogue_([a-z0-9]+)_', cx.prefix + '_')
        rid = cx.prefix.split('_', 1)[1] if '_' in cx.prefix else ''
        start['rogue'] = rid
    if reqs:
        start['requires'] = reqs
    return start


# ---------- 任務點本文 ----------

LABELS = ('檢定', '成功', '失敗', '結果', '戰鬥', '選項', '完成', '接著', '戰敗', '效果', '發生什麼', '在哪', '條件', '大成功', '大失敗', '期限')


class Item:
    def __init__(self, line: int, label: str | None, text: str, depth: int = 0) -> None:
        self.line, self.label, self.text, self.depth = line, label, text, depth
        self.children: list[Item] = []


def body_items(nd: RawNode) -> tuple[list[Item], list[str]]:
    """本文的行 → 頂層項目（有標籤的或散文），條列掛在前一個頂層項目底下。回 (items, prose)。"""
    items: list[Item] = []
    prose: list[str] = []
    for ln, ind, text in nd.body:
        if text.startswith('- ') or text.startswith('* '):
            body = text[2:].strip()
            lm = re.match(r'^(?:\*\*)?(' + '|'.join(LABELS) + r')(?:\*\*)?\s*[：:]\s*(.*)$', body)
            it = Item(ln, lm.group(1) if lm else None, lm.group(2) if lm else body, ind)
            (items[-1].children if items else items).append(it)
            if not items:
                items.append(it)
            continue
        lm = re.match(r'^(' + '|'.join(LABELS) + r')\s*[：:]\s*(.*)$', text)
        if lm:
            items.append(Item(ln, lm.group(1), lm.group(2), ind))
        else:
            if items and ind > 3 and items[-1].children is not None and not text.startswith('`'):
                items[-1].text += ' ' + text
            else:
                prose.append(text)
    return items, prose


def kind_of(phrase: str, probs: list, where: str) -> str | None:
    p = norm(phrase)
    p = re.sub(r'[`「」]', '', p)
    p = re.sub(r'（[^）]*）', '', p).strip().rstrip('。').strip()
    p = p.replace('委託副本', 'commission')
    if re.search(r'→|接|或|可能|，|、|＋|\+', p):
        probs.append(prob('q2-compound', where, f'kind「{phrase.strip()[:40]}」是兩個動作（AUDIT-quests Q2：story→X 併文字、X→Y 拆兩點、choice→check 掛在選項上），沒有照規則拆；要逐點寫'))
        return None
    m = re.match(r'^(story|check|choice|combat|netfight|opinion|commission)\b', p)
    if m:
        return m.group(1)
    probs.append(prob('field-mismatch', where, f'kind「{phrase.strip()[:40]}」不是 story、check、choice、combat、netfight、opinion、委託副本'))
    return None


def parse_at(text: str, cx: Cx, probs: list, notes: list, where: str) -> dict | None:
    s = norm(text)
    s = re.sub(r'^(?:at\s*[：:]?)\s*', '', s).strip()
    if s.startswith('不寫') or not s:
        return None
    m = re.match(r'^`(block|bridge|site|area|net|npc)`\s*[，,:：]?\s*(.*)$', s)
    if not m:
        probs.append(prob('dict-miss', where + '：at ' + s, '地點的寫法不是「`block|bridge|site|area|net|npc` 名字」', hold=True))
        return None
    kind, rest = m.group(1), m.group(2)
    if kind == 'npc':
        nm = re.split(r'[（(，,]', rest)[0].strip()
        nid = cx.names.npc(nm) if nm else None
        if nid is None:
            probs.append(prob('dict-miss', where + '：at ' + s, f'at npc「{nm}」查不到是哪一位'))
            return None
        return {'where': 'npc', 'npc': nid}
    if kind in ('block', 'bridge'):
        head = re.split(r'[（(]', rest)[0].strip().strip('，,')
        bid = cx.names.block(head)
        if bid is None:
            bl, _ = cx.names.find_places(head)
            bid = bl[0] if len(bl) == 1 else None
        if bid is None:
            probs.append(prob('dict-miss', where + '：at ' + s, f'街區「{head}」查不到 id（LAYOUTS 的街區標題）'))
            return None
        fac = re.search(r'[（(]([^（）()]+)[）)]', rest)
        if fac:
            notes.append(f'{where}：at 的設施「{fac.group(1)}」沒有設施 id，只寫到街區（DATA 14.4：facility 是街區 facilities 的鍵；「⚠ 待補設施 id」）')
        return {'where': 'bridge' if bid.startswith('br_') else 'block', ('bridge' if bid.startswith('br_') else 'block'): bid}
    probs.append(prob('dict-miss', where + '：at ' + s, f'地點種類 {kind} 的 id 要對 SITES／固定子網（還沒有字典）'))
    return None


def _label_and_paren(text: str) -> tuple[str, str, str]:
    """「選項名（括號）：結果」→ (名, 括號, 結果)。名字可以用「」包著。"""
    t = text.strip()
    t = re.sub(r'^\*\*|\*\*$', '', t)
    m = re.match(r'^(?P<l>「[^」]*」|[^：:（(]+?)\s*(?P<p>（[^）]*(?:（[^）]*）[^）]*)*）)?\s*[：:]\s*(?P<r>.*)$', t, re.S)
    if m:
        return m.group('l').strip().strip('「」').strip(), (m.group('p') or '').strip('（）'), m.group('r').strip()
    return t, '', ''


def convert_option(it: Item, cx: Cx, probs: list, notes: list, where: str, bond: bool) -> dict | None:
    label, paren, rest = _label_and_paren(it.text)
    if not label:
        probs.append(prob('field-mismatch', where, f'選項「{it.text[:40]}」讀不出名字'))
        return None
    opt: dict = {'label': label}
    # 括號：檢定、條件、帶標籤
    check = None
    need_text = []
    if paren:
        for piece in split_top(norm(paren), '，,；;', keep_empty=False):
            ck, cps = parse_check(piece, cx)
            if ck and check is None:
                check = ck
                probs.extend({**p, 'text': where + ' ' + p['text']} for p in cps)
            else:
                need_text.append(piece)
    if need_text:
        probs.append(prob('dict-miss', where + f' 選項「{label}」', f'選項括號裡的「{"，".join(need_text)[:60]}」沒有對應的規則（條件、人、標籤）'))
    scene = None
    sm = re.search(r'`adult_scene`\s*[：:].*?(?=。(?!\S)|$)', rest, re.S)
    if sm:
        try:
            scene = parse_scene(sm.group(0))
        except LangError as ex:
            probs.append(prob('field-mismatch', where + f' 選項「{label}」', f'adult_scene 讀不懂：{ex}'))
        rest = (rest[:sm.start()] + ' ' + rest[sm.end():]).strip()
    if scene:
        opt['adult_scene'] = scene
    if check:
        opt['check'] = check
    # 結果文字：「成功：…」「結果：…」或整段
    rest = re.sub(r'^成功\s*[：:，,]\s*', '', rest).strip()
    out, ps, _ = parse_outcome(rest, cx)
    probs.extend({**p, 'text': where + ' ' + p['text']} for p in ps)
    if out:
        opt['success'] = out
    return opt


def convert_node(nd: RawNode, cx: Cx, probs: list, notes: list, bond: bool, stat: collections.Counter) -> dict | None:
    where = f'{cx.line_id} 點 {nd.num}（行 {nd.line}）'
    h = split_head(nd)
    if 'colon_style' in h or nd.style == 'r':
        probs.append(prob('node-shape', where, '流竄 AI 線的「在哪／發生什麼／條件」子條列式與「：`net`，…；旗標；kind。」冒號式任務點還沒有讀法'))
        return None
    node: dict = {'id': nd.num.lower(), 'title': nd.title}
    if 'kind_raw' not in h:
        probs.append(prob('field-mismatch', where, '標頭沒有 kind'))
        return None
    kr = re.sub(r'^kind\s*[：:]?\s*', '', h['kind_raw'])
    phrase, _, prose_after = kr.partition('。')
    kind = kind_of(phrase, probs, where)
    if kind is None:
        return None
    prose = [prose_after.strip()] if prose_after.strip() else []
    if h.get('rest') and not h.get('kind_raw'):
        prose.append(h['rest'])
    if 'at' in h:
        at = parse_at(h['at'], cx, probs, notes, where)
        if at:
            node['at'] = at
    if 'cond' in h:
        req, ps = parse_requires(h['cond'], cx)
        probs.extend({**p, 'text': where + '：條件 ' + p['text']} for p in ps)
        if req:
            node['requires'] = req
    if h.get('key'):
        node['key'] = True
    if h['marks']:
        notes.append(f'{where}：標題後的記號 {"".join(h["marks"])}（可錯過／互斥）由尾段的「可錯過／互斥」讀')
    items, bprose = body_items(nd)
    prose += bprose
    node['kind'] = kind
    # 本文
    opts = [it for it in items if it.label == '選項'] and [c for it in items if it.label == '選項' for c in it.children]
    plain_bullets = [it for it in items if it.label is None]
    done_it = None
    if bond:
        for it in plain_bullets:
            if re.match(r'^完成\s*[：:]', it.text):
                done_it = it
        opts = [it for it in plain_bullets if it is not done_it]
        for lab in ('完成',):
            for it in items:
                if it.label == lab:
                    done_it = it
    if kind == 'choice' or (bond and kind == 'story' and len(opts) >= 2):
        if kind == 'story':
            node['kind'] = 'choice'
            stat['bond_story_with_options→choice'] += 1
        os_ = []
        for it in opts:
            o = convert_option(it, cx, probs, notes, where, bond)
            if o:
                os_.append(o)
        if not (2 <= len(os_) <= 4):
            probs.append(prob('engine-limit', where, f'選項 {len(os_)} 個（引擎收 2～4 個；AUDIT-quests Q3、Q12 的拆法要逐點寫）'))
        else:
            node['options'] = os_
            if bond:
                labs = [o['label'] for o in os_]
                if len(set(labs)) != len(labs):
                    probs.append(prob('engine-limit', where, '選項的 label 在線內不能重複'))
    elif kind == 'story' and bond and len(opts) == 1:
        o = convert_option(opts[0], cx, probs, notes, where, bond)
        probs.append(prob('node-shape', where, 'BOND 的 story 只有一個選項條列：沒有對應的寫法'))
    if kind == 'check':
        ck = None
        for it in items:
            if it.label == '檢定':
                ck, cps = parse_check(it.text, cx)
                probs.extend({**p, 'text': where + ' ' + p['text']} for p in cps)
                if ck is None:
                    probs.append(prob('dict-miss', where, f'檢定「{it.text[:50]}」讀不出基本功與 DC'))
                break
        if ck is None and not any(it.label == '檢定' for it in items):
            probs.append(prob('field-mismatch', where, 'kind 是 check，但本文沒有「檢定：」'))
        if ck:
            node['check'] = ck
    if kind in ('combat', 'netfight', 'commission', 'opinion'):
        probs.append(prob('engine-gap' if kind == 'commission' else 'node-shape', where, f'kind {kind}：遭遇、委託副本、輿論戰的本文還沒有讀法（見 commission.partial.json）'))
        return None
    # 成功／失敗
    for it in items:
        if it.label in ('成功', '結果', '完成') and kind != 'choice':
            out, ps, _ = parse_outcome(it.text, cx)
            probs.extend({**p, 'text': where + ' ' + p['text']} for p in ps)
            if out:
                node['success'] = _merge(node.get('success'), out)
        elif it.label == '失敗':
            out, ps, _ = parse_outcome(it.text, cx)
            probs.extend({**p, 'text': where + ' ' + p['text']} for p in ps)
            if out:
                node['fail'] = out
    if kind == 'choice' and done_it is not None:
        out, ps, _ = parse_outcome(re.sub(r'^完成\s*[：:]\s*', '', done_it.text), cx)
        probs.extend({**p, 'text': where + ' ' + p['text']} for p in ps)
        if out:
            node['success'] = _merge(node.get('success'), out)
    elif kind == 'choice' and not bond:
        for it in items:
            if it.label in ('成功', '結果', '完成'):
                out, ps, _ = parse_outcome(it.text, cx)
                probs.extend({**p, 'text': where + ' ' + p['text']} for p in ps)
                if out:
                    node['success'] = _merge(node.get('success'), out)
    left = [it for it in items if it.label in ('接著', '戰敗', '戰鬥', '效果', '發生什麼', '在哪', '條件', '大成功', '大失敗', '期限')]
    for it in left:
        probs.append(prob('node-shape', where, f'「{it.label}：{it.text[:40]}」這一種標籤的本文還沒有讀法'))
    if bond and kind == 'check' and not any(it.label for it in items):
        pass
    node['text'] = ' '.join(x for x in prose if x).strip() or None
    if node['text'] is None:
        del node['text']
    stat['nodes_read'] += 1
    return node


def _merge(a: dict | None, b: dict) -> dict:
    if not a:
        return b
    out = dict(a)
    for k, v in b.items():
        if k in ('set_flags', 'effects') and k in out:
            out[k] = out[k] + [x for x in v if x not in out[k]]
        elif k == 'counters' and k in out:
            out[k] = {**out[k], **v}
        elif k == 'text' and k in out:
            out[k] = out[k] + '，' + v
        else:
            out[k] = v
    return out


# ---------- 線 ----------

def line_ids(sec: Sec) -> tuple[str, str]:
    t = sec.fields.get('系列 id', (0, ''))[1]
    m = re.search(r'`([a-z][a-z0-9_]*)`', t)
    return (m.group(1) if m else ''), t


def convert_line(sec: Sec, doc_key: str, names: Names, rules: list, stat: collections.Counter, un: list) -> dict:
    qid, _ = line_ids(sec)
    rel = dict(DOCS)[doc_key]
    probs: list = []
    notes: list = []
    head = sec.heading
    prefix = qid.split('_', 1)[0]
    # 人物：標題「名字「副題」」或「名字（…）」的名字
    title_name = re.split(r'[「（(]', head.title.replace('`', ''))[0].strip()
    cx = Cx(names, rules, npc=names.npc(title_name), prefix=qid)
    cx.line_id = qid
    if not qid:
        raise Held('沒有系列 id')
    if prefix not in LINE_OF:
        probs.append(prob('dict-miss', qid, f'前綴「{prefix}」不在 DATA 14.2 的線分組'))
    e: dict = {'id': qid, 'title': re.sub(r'（`[^`]+`）\s*$', '', head.text).strip().replace('`', '')}
    sm = sec.fields.get('一句話')
    if sm:
        e['summary'] = sm[1].rstrip('。') + '。' if not sm[1].endswith('。') else sm[1]
    else:
        probs.append(prob('missing', qid, '沒有「**一句話**」', hold=False))
    e['line'] = LINE_OF.get(prefix, 'other')
    # 標籤
    tg = sec.fields.get('標籤')
    tags: list = []
    if tg:
        for t in re.findall(r'`([^`]+)`', tg[1]):
            t = t.strip()
            if re.match(r'^(ai|rogue|tendency):.+$', t) or t in ('pc_unwilling', 'target_unwilling', 'contract_dom', 'ntr', 'puppet_amnesia', 'blacktape', 'intimate_body', 'male_partner', 'female_partner', 'femboy_partner', 'trans_partner', 'futa_partner'):
                tags.append(t)
        rest = re.sub(r'`[^`]*`', '', tg[1])
        if re.search(r'[一-鿿]', re.sub(r'[整條帶、，；。🔞第步另關掉的時 ]', '', rest)) and not tags:
            notes.append(f'標籤欄「{tg[1][:50]}」讀不出標籤')
    if tags:
        e['tags'] = tags
    st = sec.fields.get('開頭')
    if st:
        e['start'] = parse_start(st[1], cx, probs, notes)
    else:
        probs.append(prob('missing', qid, '沒有「**開頭**」'))
        e['start'] = {'kind': 'auto'}
    bond = doc_key == 'BOND'
    nodes: list = []
    for nd in sec.nodes:
        n = convert_node(nd, cx, probs, notes, bond, stat)
        if n:
            nodes.append(n)
    e['nodes'] = nodes
    if sec.h4:
        probs.append(prob('engine-gap', qid, f'底下有 {len(sec.h4)} 個四級標題（{"、".join(h.title[:20] for h in sec.h4[:3])}…）：固定事件不是任務點，要由事件轉換器讀（events.py 只讀 LURE／ADULT／CITY 三份）', hold=False))
    # 尾段：結局、可錯過／互斥／期限、具名敵人
    tail_labels = [re.match(r'^\*\*([^*]+)\*\*', l.strip()).group(1) for _, l in sec.tail if re.match(r'^\*\*[^*]+\*\*', l.strip())]
    for lab in tail_labels:
        if '結局' in lab and not ('開頭' in lab):
            pass
    for ln, l in sec.tail:
        s = l.strip()
        if re.match(r'^\*\*(?:可錯過|什麼時候離開|具名敵人)', s) or re.match(r'^[-*]\s*[✕◌]', s):
            pass
    probs.append(prob('node-shape', qid, f'結局與尾段（{"、".join(dict.fromkeys(tail_labels))[:60]}）還沒有讀法：結局的報酬、互斥、可錯過、具名敵人', hold=True)) if sec.tail and any(re.match(r'^\*\*結局', l.strip()) for _, l in sec.tail) else None
    e['_probs'] = probs
    e['_notes'] = notes
    e['_src'] = {'doc': rel, 'section': head.text, 'line': head.line, 'nodes': len(sec.nodes)}
    return e


def convert(root: str = ROOT) -> dict:
    names = Names()
    rules = build_rules(names)
    entries, src, held, un = [], {}, [], []
    stat: collections.Counter = collections.Counter()
    commissions: list = []
    for key, rel in DOCS:
        doc = md.load(os.path.join(root, rel))
        for sec in sections(doc):
            stat[f'lines_{key}'] += 1
            stat[f'nodes_total_{key}'] += len(sec.nodes)
            try:
                e = convert_line(sec, key, names, rules, stat, un)
            except Held as ex:
                un.append({'kind': 'quest', 'id': sec.heading.title, 'class': 'missing', 'hold': True, 'line': sec.heading.line, 'text': sec.heading.text, 'reason': str(ex)})
                held.append({'id': sec.heading.title, 'doc': rel, 'line': sec.heading.line})
                continue
            probs, notes, s = e.pop('_probs'), e.pop('_notes'), e.pop('_src')
            for p in probs:
                un.append({'kind': 'quest', 'id': e['id'], 'class': p['class'], 'hold': p['hold'], 'line': s['line'], 'text': p['text'], 'reason': p['reason']})
            for n in notes:
                un.append({'kind': 'quest', 'id': e['id'], 'class': 'note', 'hold': False, 'line': s['line'], 'text': n[:160], 'reason': '轉換時的說明（不影響進包）'})
            if len(e['nodes']) != s['nodes']:
                un.append({'kind': 'quest', 'id': e['id'], 'class': 'node-shape', 'hold': True, 'line': s['line'], 'text': f'{len(e["nodes"])}/{s["nodes"]} 個任務點讀出來', 'reason': '有任務點沒讀出來'})
                probs.append(prob('node-shape', e['id'], '有任務點沒讀出來'))
            sch = schema.check_entry(schema.load_schema('quest'), e) if e['nodes'] else [{'path': 'nodes', 'msg': '沒有任務點'}]
            for p in sch:
                un.append({'kind': 'quest', 'id': e['id'], 'class': 'schema', 'hold': True, 'line': s['line'], 'text': p['path'], 'reason': p['msg']})
                probs.append(prob('schema', p['path'], p['msg']))
            if any(p['hold'] for p in probs):
                held.append({'id': e['id'], 'doc': rel, 'line': s['line'], 'entry': e})
                stat['held_' + key] += 1
            else:
                entries.append(e)
                src[e['id']] = {'doc': rel, 'section': s['section'], 'line': s['line']}
                stat['in_' + key] += 1
    return {'entries': entries, 'src': src, 'held': held, 'unresolved': un, 'stat': dict(stat), 'commissions': commissions}


def doc_ids(root: str = ROOT) -> dict:
    """對帳用（lib/coverage.py）：兩份文件每一條線的系列 id。"""
    out: dict = {}
    for _k, rel in DOCS:
        for sec in sections(md.load(os.path.join(root, rel))):
            qid, _ = line_ids(sec)
            if qid:
                out.setdefault(qid, {'line': sec.heading.line, 'title': sec.heading.title})
    return out


def rejected_of(r: dict) -> dict:
    out: dict = {}
    for h in r['held']:
        ps = [x for x in r['unresolved'] if x['id'] == h['id'] and x['hold']]
        out[h['id']] = {'kind': 'quest', 'problems': [{'msg': f"{x['class']}：{x['reason'][:80]}（{x['text'][:40]}）"} for x in ps[:3]]}
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='QUESTS／BOND_QUESTS → quest（IMP-38）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': [x[1] for x in DOCS], 'ticket': 'IMP-38', 'count': len(r['entries'])}
    pack.write_kind(a.out, 'quest', r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'quest.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved'], 'rejected': rejected_of(r), 'stat': r['stat']}, ensure_ascii=False, indent=2) + '\n')
    with open(os.path.join(a.out, 'quest.partial.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'held': r['held']}, ensure_ascii=False, indent=2) + '\n')
    print(f'quest：{len(r["entries"])} 條進包；暫不進包 {len(r["held"])} 條；unresolved {len(r["unresolved"])} 條 → {a.out}')
    print(r['stat'])
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
