"""切片 A 轉換器（IMP-3-slice-a、IMP-3b）：每個轉換器的單元測試。

不寫死設計書的行號或筆數：筆數與設計書裡數得出來的東西對（標題、表的列數），其餘比結構（欄位在不在、值合不合欄位表）。
待補的格子（（待補）（待平衡）（待街區））的檢查是用暫存的假文件，不依賴現在文件寫了什麼。
"""
import json
import os
import re
import tempfile
import unittest

import commission_templates
import facility
import factions
import maps
import pr_opponent
import transit
from lib import coverage, pack, refs, schema
from tests.helpers import ROOT


ROSTER_HEAD = '| id | 勢力 | 簡稱 | 類 | 級別 | 跟誰 | 文化分支 | 地盤 |\n|---|---|---|---|---|---|---|---|\n'


def write_tmp(text: str) -> str:
    f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
    f.write(text)
    f.close()
    return f.name


class FactionsTest(unittest.TestCase):
    def test_roster_matches_doc_table(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, factions.DOC))
        hs = md.headings(doc)
        sec = next(h for h in hs if h.level == 2 and h.text.startswith('1. 名單'))
        t = next(x for x in md.tables(doc, sec.line, sec.end, hs) if x.header[:2] == ['id', '勢力'])
        rows = [r for r in t.rows if r.ok]
        r = factions.convert()
        v = factions.validate(r)
        self.assertEqual(v['rejected'], {})
        got = {e['id']: e for e in r['entries']}
        # 名單表每一列都轉了（簡稱不是（待補））；id、全名照名單表，short 照 DATA 1.1 的短名（介面平常的叫法，不是矩陣標題的簡稱；v0.1.7 F19）
        names = factions.short_names()
        self.assertEqual([names[k] for k in ('kaleido', 'eden', 'angel', 'whisper', 'hizakura')], ['萬華鏡', '伊甸園', '天使急救', '牆語者', '緋櫻'])
        for row in rows:
            fid = row.by['id'].strip('`')
            if fid in got:
                self.assertEqual(got[fid]['name'], md.strip_md(row.by['勢力']))
                self.assertEqual(got[fid]['short'], names[fid])
        self.assertEqual(len(got) + sum(1 for u in r['unresolved'] if u['class'] == 'design-pending'), len(rows))
        self.assertEqual(len(set(got)), len(got))
        self.assertTrue({e['class'] for e in got.values()} <= {'corp', 'street', 'public'})
        self.assertTrue(all(s['doc'] == 'docs/world/FACTIONS.md' and s['section'] and s['line'] for s in r['src'].values()))

    def test_pending_short_is_not_written_and_reported(self):
        path = write_tmp('## 1. 名單\n\n' + ROSTER_HEAD + '| `a` | 甲公司 | 甲 | 企業 | 主要 | — | — | — |\n| `b` | 乙幫 | （待補） | 街頭 | 主要 | — | — | — |\n')
        try:
            r = factions.convert(path)
        finally:
            os.unlink(path)
        self.assertEqual([(e['id'], e['short']) for e in r['entries']], [('a', '甲')])
        pend = [u for u in r['unresolved'] if u['class'] == 'design-pending']
        self.assertEqual([u['id'] for u in pend], ['b'])
        self.assertIn('設計書待補', pend[0]['reason'])   # 不用全名湊


class HostilityMultTest(unittest.TestCase):
    def test_hostility_mult_from_sample_and_rule(self):
        r = factions.convert()
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(by['police']['hostility_mult'], {'oldport': 0})
        self.assertEqual(by['honey']['hostility_mult'], {'kabuki42': 1})
        self.assertEqual(by['eden']['hostility_mult'], {'kabuki42': 1, 'oldport': 0})   # 樣本寫 kabuki42，規則句（企業）加 oldport
        self.assertEqual(by['hizakura']['hostility_mult'], {'oldport': 0})
        self.assertNotIn('hostility_mult', by['rouge'])                                 # 幫派不寫
        self.assertEqual(r['district_hostility']['crown']['hostility_mult'], {'*': 2})
        self.assertEqual(r['district_hostility']['kabuki42']['hostility_mult'], {'*': 0.5})
        v = factions.validate(r)
        self.assertEqual(v['rejected'], {})


class FacilityTest(unittest.TestCase):
    def test_sites_16_ids_come_from_the_table(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, facility.DOC))
        hs = md.headings(doc)
        sec = next(h for h in hs if h.level == 2 and h.text.startswith('16. 設施總表'))
        want = []
        for t in md.tables(doc, sec.line, sec.end, hs):
            if t.header[:3] == ['設施', 'id', '功能']:
                want += [r.by['id'].strip('`') for r in t.rows if r.ok]
        r = facility.convert()
        self.assertEqual([e['id'] for e in r['entries']], [w for w in want if not w.startswith('（')])
        self.assertEqual(len(set(want)), len(want))
        self.assertEqual(facility.validate(r)['rejected'], {})
        c = next((x for x in r['entries'] if x['id'] == 'convenience_store'), None)
        if c is not None:
            self.assertEqual(c['functions'], ['buy', 'work'])
        self.assertTrue(any(u['class'] == 'dict-miss' for u in r['unresolved']))

    def test_pending_id_is_not_written_and_reported(self):
        head = '## 16. 設施總表\n\n### 16.1 買賣\n\n| 設施 | id | 功能 | 出現在哪些區 | 營業時段 | 出處 |\n|---|---|---|---|---|---|\n'
        path = write_tmp(head + '| **超商** | `convenience_store` | 買 | x | 全天 | y |\n| **新店** | （待補） | 買 | x | 全天 | y |\n')
        try:
            r = facility.convert(path)
        finally:
            os.unlink(path)
        self.assertEqual([e['id'] for e in r['entries']], ['convenience_store'])
        self.assertTrue(any(u['class'] == 'design-pending' and '新店' in u['text'] for u in r['unresolved']))

    def test_split_top_keeps_parentheses(self):
        self.assertEqual(facility.split_top('買（藥、食）、賣', '、'), ['買（藥、食）', '賣'])
        codes, miss = facility.functions_of('買、娛樂、打工', {'買': 'buy', '打工': 'work'})
        self.assertEqual((codes, miss), (['buy', 'work'], ['娛樂']))


class MapsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = maps.convert()
        cls.v = maps.validate(cls.r)

    def test_counts(self):
        # 模板數與圖數對設計書的標題：## 有 map_ id 的、### 有圖 id 的（單張的模板一張）
        from lib import md
        doc = md.load(os.path.join(ROOT, maps.DOC))
        hs = md.headings(doc)
        temps = [h for h in hs if h.level == 2 and h.id and h.id.startswith('map_')]
        n_sheets = {h.id: len([x for x in hs if x.level == 3 and x.id and h.line < x.line <= h.end]) or 1 for h in temps}
        self.assertEqual(len(self.r['doc_ids']), len(temps))
        # 每個模板不是進包就是在 rejected（有理由），不會憑空少
        self.assertEqual(len(self.v['entries']) + len(self.v['rejected']), len(temps))
        for e in self.v['entries']:
            self.assertEqual(len(e['sheets']), n_sheets[e['id']], e['id'])

    def test_single_sheet_ids_come_from_the_doc_line(self):
        # 單張的模板：圖 id 與名稱讀「**圖**：id `…`，名稱「…」」，沒有就不進包、不自己取名
        import re as _re
        text = open(os.path.join(ROOT, maps.DOC), encoding='utf-8').read()
        lines = _re.findall(r'^\*\*圖\*\*：id `([a-z0-9_]+)`，名稱「(.+?)」', text, _re.M)
        singles = {e['sheets'][0]['id']: e['sheets'][0]['name'] for e in self.v['entries'] if len(e['sheets']) == 1}
        for sid, nm in singles.items():
            self.assertIn((sid, nm), lines)

    def test_need_comes_from_the_table_and_pending_is_not_written(self):
        need, why = maps.parse_need('`{"basic": "stealth", "dc_plus": 0}`')
        self.assertEqual((need, why), ({'basic': 'stealth', 'dc_plus': 0}, None))
        self.assertEqual(maps.parse_need('—'), (None, None))
        need, why = maps.parse_need('`{"scouted": "（待補）", "basic": "athletics", "dc_plus": 0}`')
        self.assertIsNone(need)
        self.assertEqual(why[0], 'design-pending')
        need, why = maps.parse_need('`{"basic": "negotiate", "dc_plus": 0}`；「或冒充司機」（待補）')
        self.assertEqual(need, {'basic': 'negotiate', 'dc_plus': 0})
        self.assertEqual(why[0], 'design-pending')
        need, why = maps.parse_need('—；有拍攝時可以擲表演混進去 `{"basic": "perform", "dc_plus": 0}`（「有拍攝時」的鍵待補）')
        self.assertIsNone(need)
        self.assertEqual(why[0], 'design-pending')
        # 進包的入口：need 都過欄位表，待補的值不會漏進去
        for e in self.v['entries']:
            for sh in e['sheets']:
                for c in sh.get('cells', []):
                    self.assertNotIn('待補', json.dumps(c.get('need', {}), ensure_ascii=False))

    def test_layout_rows_square(self):
        for e in self.v['entries']:
            for s in e['sheets']:
                w, h = s['size']
                self.assertEqual(len(s['layout']), h)
                self.assertTrue(all(len(row) == w for row in s['layout']))

    def test_matches_doc_json_samples(self):
        """設計書裡有完整 JSON 樣本的樣板，轉出來的和樣本逐欄相同（name、need 是文件散文，不比）。"""
        samples = maps.samples()
        done = 0
        for mid in ('map_office_small', 'map_club'):
            got = next(e for e in self.v['entries'] if e['id'] == mid)
            want = samples[mid]
            norm = lambda x: json.loads(json.dumps(x))  # noqa: E731
            for k, val in want.items():
                if k in ('name', 'need', '_src'):
                    continue   # need：設計書入口表的 need 用規則表的基本功 id，樣本寫舊的 performance（DOC-L-fields R4）
                if k == 'sheets':  # cells 的順序：樣本照格子排，表照出現順序；順序不是欄位的意思，照 id 排再比
                    for gs, ws in zip(got['sheets'], val):
                        for kk, vv in ws.items():
                            a, b = gs.get(kk), vv
                            if kk == 'cells':
                                a, b = sorted(a, key=lambda c: c['id']), sorted(b, key=lambda c: c['id'])
                                a = [{k_: v_ for k_, v_ in c.items() if k_ != 'need'} for c in a]
                                b = [{k_: v_ for k_, v_ in c.items() if k_ != 'need'} for c in b]
                                for c in b:   # 0mf（V-C8 C8-036）：名稱裡的註記拿掉了；DATA.md 的樣本還是舊名
                                    c['name'] = c['name'].replace('（人質放在這裡）', '')
                            self.assertEqual(norm(a), norm(b), f'{mid}.sheets.{kk}')
                    continue
                self.assertEqual(got.get(k), val, f'{mid}.{k}')
            done += 1
        self.assertEqual(done, 2)

    def test_every_entry_has_source(self):
        for e in self.v['entries']:
            s = self.v['src'][e['id']]
            self.assertTrue(s['doc'].startswith('docs/') and s['section'] and s['line'])

    def test_schema_ok(self):
        table = schema.load_schema('special_map')
        for e in self.v['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])


class CommissionTemplatesTest(unittest.TestCase):
    def test_decode_objects(self):
        objs, bad = commission_templates.decode_objects('{"a": 1}\n{"b": [2]}')
        self.assertEqual(objs, [{'a': 1}, {'b': [2]}])
        self.assertEqual(bad, [])

    def test_doc_ids_match_headings(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        hs = md.headings(doc)
        types = [h for h in hs if h.level == 3 and h.id and h.id.startswith('ct_type_')]
        mods = [h for h in hs if h.level == 4 and h.id and h.line > next(x.line for x in hs if x.level == 2 and x.text.startswith('詞條'))
                and h.line < next(x.line for x in hs if x.level == 2 and x.text.startswith('現實面的地圖模板'))]
        self.assertEqual(len(commission_templates.doc_ids_of('commission_type')), len(types))
        self.assertEqual(len(commission_templates.doc_ids_of('commission_modifier')), len(mods))
        self.assertGreater(len(commission_templates.doc_ids_of('stream_goal')), 0)
        self.assertGreaterEqual(len(commission_templates.doc_ids_of('commission_link')), 20)

    def test_modifier_text_is_verbatim_and_effect_has_only_derivable_keys(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        r = commission_templates.convert_modifiers(doc, md.headings(doc))
        v = commission_templates.validate_simple('commission_modifier', r)
        self.assertEqual(v['rejected'], {})
        self.assertEqual(len(v['entries']), len(commission_templates.doc_ids_of('commission_modifier')))
        e = next(x for x in v['entries'] if x['id'] == 'party_tonight')
        self.assertIn('混進賓客', e['text'])
        for x in v['entries']:
            self.assertNotIn('待補', json.dumps(x['effect'], ensure_ascii=False))
            self.assertTrue(set(x['effect']) <= {'lock_face', 'attached', 'foes_plus', 'alert_start', 'stage', 'foes_minus', 'foes_add', 'extra_encounter', 'reinforce', 'alert_rise', 'trace_start', 'trace_rise', 'checks', 'attack', 'also', 'opinion'}, x['id'])   # IMP-19：opinion 照寫（工單 C）
            self.assertNotIn('待補', json.dumps(x['effect'], ensure_ascii=False))

    def test_parse_effect_opinion_kept_and_mech_placeholder(self):
        pe = commission_templates.parse_effect
        eff, notes = pe('- **效果的欄位**（`effect`）：`{ "opinion": { "wind": -1 }, "stage": "pick", "alert_rise": 5 }`')
        self.assertEqual(eff, {'opinion': {'wind': -1}, 'stage': 'pick', 'alert_rise': 5})        # IMP-19：effect.opinion 工單 C 已接，照寫
        self.assertFalse(any(c == 'pending-engine' for c, w in notes))
        eff, notes = pe('- **效果的欄位**（`effect`）：`{ "stage": "decisive", "attached": [ { "enemy": "<機甲的 id，待補>", "count": 1 } ] }`')
        self.assertEqual(eff, {'stage': 'decisive', 'foes_add': ['elite']})   # AM4

    def test_parse_effect(self):
        pe = commission_templates.parse_effect
        self.assertEqual(pe('- **效果的欄位**（`effect`）：`{ "alert_start": 20 }`（警戒起始 +20）')[0], {'alert_start': 20})
        eff, notes = pe('- **效果的欄位**（`effect`）：`{ "lock_face": { "stage": （生成時定）, "face": "net" } }`')
        self.assertEqual(eff, {})
        self.assertEqual(notes[0][0], 'design-pending')
        eff, notes = pe('- **效果的欄位**（`effect`）：`{ "foes_plus": 1, "stage": （決定性階段，數字隨規模，待補） }`')
        self.assertEqual(eff, {})   # stage 待補：只加在那一階段的 foes_plus 也不寫
        eff, notes = pe('- **效果的欄位**（`effect`）：`{ "attached": [ { "enemy": （待補：哪一台機甲）, "count": 1 } ] }`')
        self.assertEqual(eff, {})
        self.assertEqual(pe('- **效果的欄位**（`effect`）：（欄位表沒有對應的鍵，待架構師）。'), ({}, []))

    def test_type_and_link_pending_not_written(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        r = commission_templates.convert_types_links(doc, md.headings(doc))
        for t in r['types']:
            if 'brief' in t['_state']:
                self.assertNotIn('brief', t)
        for l in r['links']:
            for fld in ('from', 'to', 'type', 'name'):
                if fld in l['_state']:
                    self.assertNotIn(fld, l)
                else:
                    self.assertIn(fld, l)
        row = commission_templates._link_row({'名稱': '（待補）', '`from`': '`meat`、`net`（兩面都給，欄位只收一個）', '`to`': '`meat`', '`type`': '（待補）'}, 'x')
        self.assertEqual(row['_state'], {'name': 'pending', 'type': 'pending'})
        self.assertEqual(row['from'], ['meat', 'net'])   # IMP-17（AF2）：兩面都給＝陣列（舊的「a、b」也認）
        self.assertEqual(row['to'], 'meat')
        arr = commission_templates._link_row({'名稱': 'x', '`from`': '[`meat`, `net`]', '`to`': '`net`', '`type`': '`open`'}, 'y')
        self.assertEqual((arr['from'], arr['to'], arr['type'], arr['_state']), (['meat', 'net'], 'net', 'open', {}))
        bad = commission_templates._link_row({'名稱': 'x', '`from`': '[`meat`, `meat`]', '`to`': '`net`', '`type`': '`open`'}, 'z')
        self.assertEqual(bad['_state'], {'from': 'bad'})
        self.assertEqual(commission_templates._branches('潛行 `stealth` → `stealth`（隱匿）；交涉 `talk` → （待補）；x'), ({'stealth': 'stealth'}, ['talk']))
        # 「無」＝這一型沒有那種分支（S5）：不寫那個鍵，也不算待補
        self.assertEqual(commission_templates._branches('潛行 `stealth` → 無（這一型沒有潛行分支）；交涉 `talk` → `negotiate`（交涉）。'), ({'talk': 'negotiate'}, []))
        self.assertEqual(commission_templates._branches('潛行 `stealth` → `stealth`（隱匿）；交涉 `talk` → 無（這一型沒有交涉分支）。'), ({'stealth': 'stealth'}, []))
        self.assertEqual(commission_templates._branches('潛行 `stealth` → 無（x）；交涉 `talk` → 無（y）。'), ({}, []))

    def test_goals_with_unknown_events_are_not_written(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        r = commission_templates.convert_goals(doc, md.headings(doc))
        v = commission_templates.validate_simple('stream_goal', r)
        # 筆數不寫死（文件補了事件、直播目標就會變）：每個 id 不是進包就是有理由，沒過的都是「事件不在引擎認得的清單」
        self.assertEqual(len(v['entries']) + len(v['rejected']) + len(r['skipped']), len(r['doc_ids']))   # skipped＝文件只登記 id、沒有圍欄的
        self.assertTrue(v['entries'])
        for i, x in v['rejected'].items():
            self.assertTrue(x['problems'], i)


class PrOpponentTest(unittest.TestCase):
    def test_fields_block_weights_and_offers(self):
        r = pr_opponent.convert()
        self.assertEqual(len(r['entries']), len(pr_opponent.doc_ids()))
        by = {x['id']: x for x in r['entries']}
        e = by['pr_hizakura']
        self.assertEqual(e['faction'], 'hizakura')
        self.assertIn(e.get('start'), ('opposite', 'center'))
        # 權重 JSON 照讀（不再只記先後）；（預設，待平衡）記在 defaults
        self.assertEqual(e['cell_priority']['sakura'], 5)
        self.assertEqual(set(e['cell_priority']), set(pr_opponent.CELLS.values()))
        self.assertIn('cell_priority', e['defaults'])
        # once：JSON 內的 offer_per_grade
        self.assertEqual(e['once'][0]['offer_per_grade'], 2000)
        for x in r['entries']:
            self.assertTrue(set(x['cell_order']) <= set(pr_opponent.CELLS.values()))
            self.assertIn('cell_priority', x)
            self.assertNotIn('cell_priority', x['_state'])
            self.assertNotIn('strength', x['_state'])
            for a in x['actions']:
                self.assertTrue(a['when'] is None or isinstance(a['when'], str))
                self.assertNotIn('待補', json.dumps(a.get('when'), ensure_ascii=False))
            for o in x['once']:
                if o.get('do') == 'bribe':
                    self.assertIn('offer_per_grade', o, x['id'])
        # IMP-18：「欄位」塊的 signature、first_capture、capture_when 讀進來；「不寫」的不算缺
        self.assertEqual(by['pr_hizakura']['signature']['effect'], {'cost': {'counter': 1}})
        self.assertEqual(by['pr_hizakura']['once'][1]['squad'], 'en_squad_housekeeping')
        self.assertEqual(by['pr_eden']['signature']['effect'], {'bribe_times': 2})
        self.assertEqual([o['do'] for o in by['pr_eden']['once']], ['bribe', 'visit'])
        self.assertEqual(by['pr_jess']['first_capture'], {'cell': 'kaleido', 'any_adjacent': True})
        self.assertEqual(by['pr_nora']['first_capture'], {'cell': 'whisper', 'any_adjacent': True})
        self.assertEqual(by['pr_tokko']['capture_when'], 'you_apology == 0')
        for x in r['entries']:
            self.assertEqual(x['_state'], {}, x['id'])
            for a in x['actions']:
                self.assertNotIn('待補', json.dumps(a.get('when'), ensure_ascii=False))
        # 9.1 的新條件（含 or）原樣進 when
        whens = [a['when'] for x in r['entries'] for a in x['actions']] + [o['when'] for x in r['entries'] for o in x['once']]
        self.assertTrue(any(' or ' in w for w in whens))
        self.assertTrue(any('you_took >= 1' in w for w in whens))

    def test_pack_entry_has_signature_and_schema_checked(self):
        from lib import schema
        r = pr_opponent.convert()
        table = schema.load_schema('pr_opponent')
        ok = bad = 0
        for e in r['entries']:
            pe = pr_opponent.to_pack_entry(e)
            self.assertIsNotNone(pe, e['id'])
            if schema.check_entry(table, pe):
                bad += 1
            else:
                ok += 1
        self.assertEqual((ok, bad), (30, 0))   # AO1：cred_def 寫 { "lt": 101, "amount": 1 } 後 30／30

    def test_weights_reject_bad_json(self):
        self.assertIsNone(pr_opponent._weights('- `cell_priority`：先後 `tape`')[0])
        self.assertIsNone(pr_opponent._weights('`{ "tape": 99 }`')[0])
        w, _ = pr_opponent._weights('`{ ' + ', '.join(f'"{c}": 1' for c in pr_opponent.CELLS.values()) + ' }`')
        self.assertEqual(len(w), 9)

    def test_doc_ids(self):
        from lib import md
        doc = md.load(os.path.join(ROOT, pr_opponent.DOC))
        self.assertEqual(len(pr_opponent.doc_ids()), len([h for h in md.headings(doc) if h.level == 4 and h.id and h.id.startswith('pr_')]))


class TransitTest(unittest.TestCase):
    def test_lines(self):
        r = transit.convert()
        self.assertEqual([x['name'] for x in r['lines']], ['地鐵紅線', '地鐵櫻線', '輕軌環線', '外環巴士', '渡輪'])
        red = r['lines'][0]
        self.assertTrue(red['id'].startswith('tl_'))
        self.assertEqual((red['kind'], red['minutes_per_stop']), ('metro', 5))
        self.assertEqual(red['stops'][0]['name'], '冠冕中央')
        self.assertEqual(len(r['skipped']), 2)
        # AY8（IMP-20）：站照名字到 LAYOUTS 找設施 F；街區還沒畫的站 block、at 是 None，那條線進不了包（有缺站的線帶 _state，站都找到的線沒有）
        layouts = maps.convert_layouts()
        fac = {(b, f['id']): f['name'] for b, fs in layouts['facilities'].items() for f in fs}
        for x in r['lines']:
            missing = [s['name'] for s in x['stops'] if s['at'] is None]
            self.assertEqual('stops[].block、at' in x['_state'], bool(missing), x['name'])   # 缺站才帶這個 _state
            if missing:
                self.assertEqual(sorted(x['_state']), ['stops[].block、at'])
                self.assertTrue(all(m in x['_state']['stops[].block、at'] for m in missing))
            else:
                self.assertEqual(x['_state'], {}, x['name'])
            self.assertTrue(set(x['pay']) <= {'cred', 'cash'})
            for s in x['stops']:
                self.assertEqual(s['block'] is None, s['at'] is None)
                if s['at']:
                    self.assertEqual(fac[(s['block'], s['at'])], f'{x["name"]}「{s["name"]}」')
        # DRAW-4 之後：五條線整條進包（沒有缺站、`_state` 空）；每一站的 block、at 指到畫好的街區或橋接區上的 F
        self.assertEqual({x['name'] for x in r['lines'] if not x['_state']}, {x['name'] for x in r['lines']})
        self.assertEqual([s['name'] for x in r['lines'] for s in x['stops'] if s['at'] is None], [])
        self.assertEqual({s['name']: (s['block'], s['at']) for s in red['stops'] if s['block'] != 'b_crown_plaza'},
                         {'四十二番街上城': ('b_kabuki42_upper', 'F9'), '四十二番街中城': ('b_kabuki42_mid_north', 'F9'), '四十二番街下城': ('b_kabuki42_lower', 'F8'), '蜂巢天井': ('b_hive_atrium', 'F9'),
                          '東門': ('b_rustbelt_east_gate', red['stops'][-1]['at'])})   # 紅線東門放東門外（DRAW-4 BF7）
        self.assertEqual(red['stops'][0]['block'], 'b_crown_plaza')
        # 站數照 DISTRICTS 的站表（每一站有一個 `id`「名」），不寫死
        from lib import md
        doc = md.load(os.path.join(ROOT, transit.DOC))
        want = sum(len(re.findall(r'`[a-z0-9_]+`「.+?」', row.cells[1])) for t in md.tables(doc, 1, len(doc.lines), md.headings(doc)) if t.header and t.header[0] == '線' and len(t.header) == 2 for row in t.rows if row.ok)
        self.assertEqual(sum(len(x['stops']) for x in r['lines']), want)
        self.assertGreater(want, 0)
        # 四種交通都有線
        self.assertEqual({x['kind'] for x in r['lines']}, {'metro', 'light_rail', 'bus', 'ferry'})

    def test_pack_entries_and_refs(self):
        """BE4：整條進包的線全部進 pack_entries；引用檢查（block、at 在 LAYOUTS 與包的 special_map 裡找得到）0 個問題，壞的引用抓得到。"""
        r = transit.convert()
        entries, src, rejected = transit.pack_entries(r)
        self.assertEqual(rejected, {})
        self.assertEqual([e['name'] for e in entries], [x['name'] for x in r['lines']])
        self.assertEqual(sorted(src), sorted(e['id'] for e in entries))
        layouts = maps.convert_layouts()
        v = maps.validate(layouts)
        ids = {e['id'] for e in v['entries']}
        self.assertEqual(transit.ref_problems(entries, layouts, ids), [])
        import copy
        bad = copy.deepcopy(entries)
        bad[0]['stops'][0]['block'] = 'b_no_such_block'
        bad[1]['stops'][0]['at'] = 'F99'
        bad[2]['stops'][1]['id'] = bad[2]['stops'][0]['id']
        got = transit.ref_problems(bad, layouts, ids)
        self.assertEqual(len(got), 3, got)
        self.assertTrue(transit.ref_problems(entries, layouts, ids - {'map_b_crown_plaza'}))
        # 有缺站的線不進包：假的標記表只給紅線
        part, _, rej = transit.pack_entries(transit.convert(markers={}))
        self.assertEqual(part, [])
        self.assertEqual(len(rej), len(r['lines']))

    def test_complete_line_when_every_stop_has_a_marker(self):
        # 每一站都找得到設施 F 的線不再有 _state（街區都畫好之後的樣子）：用假的標記表驗
        markers = {f'{n}「{s}」': [{'block': 'b_x', 'at': f'F{i}'}] for n, ss in {'地鐵紅線': ['冠冕中央', '四十二番街上城', '四十二番街中城', '四十二番街下城', '蜂巢天井', '東門']}.items() for i, s in enumerate(ss, 1)}
        r = transit.convert(markers=markers)
        red = next(x for x in r['lines'] if x['name'] == '地鐵紅線')
        self.assertEqual(red['_state'], {})
        self.assertEqual([s['at'] for s in red['stops']], [f'F{i}' for i in range(1, 7)])
        self.assertTrue(all('_state' in x and x['_state'] for x in r['lines'] if x['name'] != '地鐵紅線'))


class BuildTransitSwitchTest(unittest.TestCase):
    def test_transit_in_pack_after_slice_c(self):
        """BG1(b)：切片 C 轉出 block 之後 INCLUDE_TRANSIT 是 True，包裡有 transit_line，引用檢查 0 個問題（IMP-30）。"""
        import build_slice_a
        self.assertTrue(build_slice_a.INCLUDE_TRANSIT)
        out = os.path.join(ROOT, 'tools', 'import', 'out', 'slice-a.pack.json')
        if not os.path.exists(out):
            self.skipTest('還沒跑 build_slice_a.py')
        self.assertIn('transit_line', pack.read_pack(out)['content'])
        e, _, _ = transit.pack_entries(transit.convert())
        self.assertEqual(transit.ref_problems(e, maps.convert_layouts()), [])


class CoverageSliceATest(unittest.TestCase):
    def test_every_doc_only_has_a_reason(self):
        for k in ('special_map', 'faction', 'facility_type', 'stream_goal', 'commission_modifier', 'commission_type', 'commission_link', 'pr_opponent', 'transit_line'):
            self.assertIn(k, coverage.DOC_SOURCES)
            self.assertEqual(len(coverage.doc_ids(k)) > 0, True, k)


class BuildPackTest(unittest.TestCase):
    def test_pack_manifest_and_refs(self):
        out = os.path.join(ROOT, 'tools', 'import', 'out')
        p = pack.read_pack(os.path.join(out, 'slice-a.pack.json')) if os.path.exists(os.path.join(out, 'slice-a.pack.json')) else None
        if p is None:
            self.skipTest('還沒跑 build_slice_a.py')
        self.assertEqual(pack.manifest_problems(p), [])
        self.assertEqual(p['role'], 'base')


if __name__ == '__main__':
    unittest.main()
