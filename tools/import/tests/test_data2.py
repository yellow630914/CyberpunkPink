"""DATA-2：三條惡意韌體、drug_honey 的 drug 欄位、曝光直接寫 credibility。照規格轉寫的檢查，不驗平衡。"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import items  # noqa: E402
import malware  # noqa: E402
from lib import schema  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(IMPORT))


def _read(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
        return f.read()


class Malware(unittest.TestCase):
    def test_three_entries_valid_with_sources(self):
        r = malware.convert()
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(set(by), {'mw_bug_flower', 'mw_fairy_kiss', 'mw_heat_worm', 'mw_puppet_silk'})
        for e in r['entries']:
            self.assertEqual(schema.check_entry(schema.load_schema('malware'), e), [])
            self.assertIn('CYBERWARE', r['src'][e['id']]['doc'])
            self.assertTrue(r['src'][e['id']]['mechanics'])
        self.assertFalse([u for u in r['unresolved'] if u['hold']])

    def test_stages_follow_the_doc(self):
        by = {e['id']: e for e in malware.convert()['entries']}
        worm = by['mw_heat_worm']['stages']
        self.assertEqual(worm['latent'], {'effects': []})
        self.assertEqual(worm['active']['flags'], ['no_load_decay', 'load_hourly'])
        self.assertTrue(all('leak' in s['flags'] for s in by['mw_bug_flower']['stages'].values()))
        kiss = by['mw_fairy_kiss']['stages']
        self.assertEqual(kiss['active']['effects'], [{'attr': 'resolve', 'amount': -1}])
        self.assertEqual(kiss['spread']['flags'], ['sink_weekly'])
        self.assertNotIn('stage_days', by['mw_fairy_kiss'])   # 設計書沒給新數字：不寫，用引擎預設
        self.assertNotIn('clean_dc', by['mw_fairy_kiss'])

    def test_puppet_silk(self):
        by = {e['id']: e for e in malware.convert()['entries']}
        s = by['mw_puppet_silk']
        self.assertEqual(s['pool'], ['lace'])
        self.assertEqual(s['stages']['active']['flags'], ['puppet'])
        self.assertEqual(s['stages']['latent'], {'effects': []})

    def test_every_malware_id_in_content_docs_resolves(self):
        known = {e['id'] for e in malware.convert()['entries']}
        used = set()
        for doc in ('DEFEAT_EVENTS', 'ADULT_EVENTS', 'LURE_EVENTS', 'EVENTS_CITY'):
            used |= set(re.findall(r'malware\s*\{\s*id:\s*(\w+)', _read(f'docs/content/{doc}.md')))
        self.assertEqual(used - known, set())


class DrugHoney(unittest.TestCase):
    def test_honey_has_drug_field_from_the_table(self):
        c = items.convert()
        e = next(x for x in c.out['item'] if x['id'] == 'drug_honey')
        d = e['drug']
        self.assertEqual(d['duration'], {'minutes': 120})
        self.assertEqual(d['effects'], [{'stat': 'bridge_craving', 'amount': 20}])
        self.assertEqual(d['side'], [{'mod': 'load_taken_pct', 'amount': 25}])
        self.assertEqual(d['addiction']['per_dose'], 10)
        self.assertEqual(d['addiction']['withdrawal']['days'], 5)
        self.assertIn('drug_mechanics', c.src['item']['drug_honey'])
        self.assertTrue(any(u['id'] == 'drug_honey' and u['class'] == 'engine-gap' and not u['hold'] for u in c.unresolved))

    def test_all_self_use_drugs_have_drug_and_use(self):
        c = items.convert()
        drugs = [x for x in c.out['item'] if x.get('category') == 'drug']
        self.assertEqual(len(drugs), 30)   # FIX-Q7：原 29；DOC-Q6 新增 drug_soft_landing_sample
        none = {'drug_listener', 'drug_water_lily', 'drug_all_nighter_max'}   # 對別人用／輿論戰：寫不出，只報 gap
        # FIX-Q7：drug_soft_landing_sample（DOC-Q6 新增）ITEMS 沒有成癮與機制那張表的列，只有「一次長休」「醒來沉溺 +1」，
        # 轉換器沒有可轉的 drug 機制，所以沒有 drug／use；不報 engine-gap（資料沒寫，不是引擎寫不出）。等平衡補機制後移出這組。
        unmechanized = {'drug_soft_landing_sample'}
        for x in drugs:
            if x['id'] in unmechanized:
                self.assertNotIn('drug', x)
                self.assertNotIn('use', x)
            elif x['id'] in none:
                self.assertNotIn('drug', x)
                self.assertNotIn('use', x)
                self.assertTrue(any(u['id'] == x['id'] and u['class'] == 'engine-gap' for u in c.unresolved), x['id'])
            else:
                self.assertIn('drug', x, x['id'])
                self.assertEqual(x['use'], {'ap': 1, 'target': 'self', 'effects': [{'op': 'drug'}]})
                self.assertIn('drug_mechanics', c.src['item'][x['id']])
        self.assertEqual(len([x for x in drugs if x.get('drug')]), 26)


class DefeatDocs(unittest.TestCase):
    def test_no_pool_lure_and_no_exposed_flags(self):
        t = _read('docs/content/DEFEAT_EVENTS.md')
        self.assertNotIn('pool: lure', t)
        self.assertNotIn('flag exposed_', t)
        self.assertEqual(t.count('malware { id: mw_bug_flower }'), 5)
        self.assertEqual(t.count('malware { id: mw_fairy_kiss, chance: 0.3, stage: 0 }'), 4)

    def test_exposed_events_write_credibility(self):
        p = os.path.join(IMPORT, 'out', 'defeat_event.json')
        if not os.path.exists(p):
            self.skipTest('out/defeat_event.json 還沒有（先跑 defeat.py）')
        for e in json.load(open(p, encoding='utf-8')):
            if e['id'].startswith('df_exposed_'):
                t = json.dumps(e, ensure_ascii=False)
                self.assertIn('"kind": "credibility"', t)
                self.assertNotRegex(t, r'"kind": "flag"[^}]*exposed_')


if __name__ == '__main__':
    unittest.main()
