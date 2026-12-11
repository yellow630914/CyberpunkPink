"""0e8：事件場景的主動權寫反（X1）與鏡廳三人同圈（X2）。
來源：dev/work/0e8-scene-lead-circles.md（測試 session 0s X1、X2）。
規格：LEWD_SYSTEM 3.5 節第二點（開場主動權：被迫 −35、俘虜 +30）、ENEMIES 6.1 節（帶走俘虜：主動權從主角這邊開始）、
      ADULT_EVENTS 蜜腺的警衛、她醒過來之前、女僕公會的人（版本欄：主動權開場照 ENEMIES 6.1 節）。
引擎：engine/src/features/scene/model.ts NATURE_FILTER（forced = pc_unwilling 主角非自願；captive = target_unwilling 對象非自願）、
      openingInit（forced −35）。選項是主角強迫對方，性質要寫 captive，寫 forced 會讓主角在下位，還被「主角非自願」的篩選擋。
不變式：2942。
使用者裁決後補：打工三件「主角主導」的字要讓主動權在主角（studio、peach 改 role guest；cheer 不動）、鏡廳 both「主角在中間、兩人都主導他」（role worker＋start_position 夾在中間）、鏡廳三件版本欄寫精簡版只展開 $a。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import events  # noqa: E402

_CACHE: dict = {}


def entries() -> dict:
    if not _CACHE:
        _CACHE.update({e['id']: e for e in events.convert()['entries']})
    return _CACHE


def scenes(e: dict):
    """事件裡每一個帶 adult_scene 的選項：(選項, 場景)。"""
    out = []

    def walk(o):
        if isinstance(o, dict):
            if isinstance(o.get('adult_scene'), dict):
                out.append((o, o['adult_scene']))
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(e)
    return out


def needs_target_unwilling(opt: dict) -> bool:
    need = opt.get('need') or {}
    ns = need if isinstance(need, list) else [need]  # need 可以是一串條件（0hb：content_on 加 shift_mode）
    return any(n.get('kind') == 'content_on' and n.get('tag') == 'target_unwilling' for n in ns)


class TestCaptiveLead(unittest.TestCase):
    TAKE = ('ev_ad_cap_choice', 'ev_ad_cap_nectar_guard_take', 'ev_ad_cap_maid')

    def test_take_options_are_captive(self):
        for eid in self.TAKE:
            hit = [(o, s) for o, s in scenes(entries()[eid]) if needs_target_unwilling(o)]
            self.assertEqual(len(hit), 1, eid)
            self.assertEqual(hit[0][1]['nature'], 'captive', eid)

    def test_no_forced_scene_with_target_unwilling_need(self):
        """帶 target_unwilling 的選項是對象被迫（主角帶人走）；nature=forced 是主角被迫（−35），兩者不能同時。"""
        bad = [(eid, o['id']) for eid, e in entries().items() for o, s in scenes(e) if needs_target_unwilling(o) and s.get('nature') == 'forced']
        self.assertEqual(bad, [])

    def test_trade_alternative_unchanged(self):
        for eid in ('ev_ad_cap_choice', 'ev_ad_cap_nectar_guard_take'):
            trade = [s for o, s in scenes(entries()[eid]) if s['nature'] == 'trade']
            self.assertEqual(len(trade), 1, eid)
            self.assertEqual(trade[0]['circles'], [['$pc', '$a']], eid)


class TestMirrorhallCircles(unittest.TestCase):
    def test_both_is_one_circle_of_three(self):
        """X2：資料是一圈三人；真 AI 看到的兩圈是精簡版（預設）把三人場景收成一對一（LEWD_SYSTEM 3.8 節），不是資料寫的。"""
        s = scenes(entries()['ev_ad_venue_mirrorhall_both'])
        self.assertEqual([x['circles'] for _, x in s], [[['$pc', '$a', '$b']]])

    def test_spec_documents_simple_mode(self):
        root = os.path.normpath(os.path.join(IMPORT, '..', '..'))
        with open(os.path.join(root, 'docs', 'systems', 'LEWD_SYSTEM.md'), encoding='utf-8') as f:
            t = f.read()
        self.assertIn('其餘的人收成不展開的圈', t)


# LEWD_SYSTEM 3.5 節第二點（engine model.ts nature_init、role_init）：開場主動權 = 50 + 性質 + 身分（馴化差不算）；50 以上在主角手上
NATURE_INIT = {'mutual': 0, 'trade': 0, 'work': 0, 'contract': 0, 'forced': -35, 'captive': 30}
ROLE_INIT = {'guest': 20, 'holder': 20, 'worker': -20, 'bound': -20, 'none': 0}


def lead(s: dict) -> int:
    role = 'worker' if s['role'] == 'none' and s['nature'] == 'work' else s['role']
    return 50 + NATURE_INIT[s['nature']] + ROLE_INIT[role]


def scene_of(eid: str, oid: str) -> dict:
    return next(s for o, s in scenes(entries()[eid]) if o['id'] == oid)


class TestPcLeadsWhenTextSaysSo(unittest.TestCase):
    def test_studio_partner_option1_pc_leads(self):
        s = scene_of('wk_studio_s2_partner', 'o1')   # 「抱著她，由你慢慢主導」
        self.assertGreaterEqual(lead(s), 50)
        self.assertEqual((s['nature'], s['role']), ('work', 'guest'))

    def test_peach_tasting_option2_pc_leads(self):
        s = scene_of('wk_peach_s3_tasting', 'o2')    # 「反過來讓她用嘴」
        self.assertGreaterEqual(lead(s), 50)
        self.assertEqual(scene_of('wk_peach_s3_tasting', 'o1')['role'], 'worker')   # 「照她的節奏含」維持被動

    def test_studio_other_options_stay_passive(self):
        for oid in ('o2', 'o3'):
            self.assertEqual(scene_of('wk_studio_s2_partner', oid)['role'], 'worker', oid)

    def test_cheer_locker_unchanged(self):
        """「讓她留下來看」：主角是被看的表演者，沒有說主角主導，不改。"""
        self.assertEqual(scene_of('wk_cheer_s2_locker', 'o1')['role'], 'worker')


class TestMirrorhallMiddle(unittest.TestCase):
    def test_both_pc_in_the_middle_led_by_both(self):
        s = scene_of('ev_ad_venue_mirrorhall_both', 'o1')
        self.assertLess(lead(s), 50)                  # 主角在下位：engine decider 是 $a，assignRoles 把主角排進中間（b）
        self.assertEqual(s['start_position'], '夾在中間')
        self.assertEqual(s['circles'], [['$pc', '$a', '$b']])

    def test_one_unchanged(self):
        s = scene_of('ev_ad_venue_mirrorhall_one', 'o1')
        self.assertEqual((s['nature'], s['role']), ('mutual', 'guest'))
        self.assertNotIn('start_position', s)

    def test_version_column_says_simple_mode(self):
        root = os.path.normpath(os.path.join(IMPORT, '..', '..'))
        with open(os.path.join(root, 'docs', 'content', 'ADULT_EVENTS.md'), encoding='utf-8') as f:
            lines = f.read().split('\n')
        for eid in ('ev_ad_venue_mirrorhall', 'ev_ad_venue_mirrorhall_both', 'ev_ad_venue_mirrorhall_one'):
            a = next(i for i, l in enumerate(lines) if l.startswith('### ') and f'`{eid}`' in l)
            v = next(l for l in lines[a:] if l.startswith('- **版本**'))
            self.assertIn('精簡版只展開 $a', v, eid)


if __name__ == '__main__':
    unittest.main()
