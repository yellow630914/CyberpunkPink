"""說明文字對齊實作（工單 0ib；原 0eu）。

設計書的說明寫得比引擎做的多：句子裡的數字或效果引擎沒有，玩家讀了會以為有。這裡不改設計書，在匯入時用下面的置換表把「引擎沒做的那一句」
換成引擎真的做的（或拿掉）。每一筆留下原文與出處（blueprint.src.json／item.src.json 的 desc_aligned），引擎補上之後（0ic）把那一筆從表裡刪掉即可還原。

依據（引擎現況）：
  快駭  data/rules/battle_statuses.json 與 features/hack：blind→off_eye（命中 −2、1 回合）、lock_gun→off_smartgun（命中 −2、1 回合）、joint_jam→off_limb（命中 −2、1 回合）、
        downclock→off_reflex（回合開始行動點 −1、1 回合）、shed_shell→off_generic（沒有數字）、cut_dose→pump_jam（只停藥泵與冷卻）、mark→marked（對他的命中 +2，到來源的回合開始）、
        white_noise 只打目標一人（1d6；III 1d6＋2；IV 2d6）、resonance 1d6（IV 2d6），沒有「每層餘韻再加」。
  武器  沒有卡彈機制（沒有人讀「卡彈」）；沒有搜身機制。
  服裝  items 的「重量」引擎不讀（只有 weight 欄位），說明裡的「重量 ±N」不是效果。
沒有對得上實作的（forget、lure、disarm、loop_camera、false_alarm、push_gear、載具的筆記、it_ration_day 等）不動，列在工單 dev/work/0ib-items-content.md「說明與實作還對不上」。
"""
from __future__ import annotations

import re

# (種類, id, 原文裡的一句, 換成什麼, 為什麼)
SWAPS: list[tuple[str, str, str, str, str]] = [
    ('quickhack', 'cs_blind', '他的攻擊 −3', '他的命中 −2', 'off_eye：命中 −2'),
    ('quickhack', 'cs_lock_gun', '他不能用它射擊或連射', '他的命中 −2', 'off_smartgun：命中 −2'),
    ('quickhack', 'cs_joint_jam', '卡住的是義腿時，他不能換位；卡住的是義臂時，他的射擊、近戰與換彈各多花 1 點行動點', '他的命中 −2', 'off_limb：命中 −2'),
    ('quickhack', 'cs_downclock', '加速器多給的那 1 點行動點沒有了，熱驅動的加值歸零', '他的下一回合開始時行動點 −1', 'off_reflex：回合開始行動點 −1'),
    ('quickhack', 'cs_cut_dose', '這段時間他排不掉感載，戰鬥藥的效果也暫停', '這段時間他不能用藥泵與冷卻', 'pump_jam：只停藥泵與冷卻'),
    ('quickhack', 'cs_white_noise', '敵方相鄰兩格裡的人各受 1d6 感載。檢定擲一次，分別對每個人的防火牆。III：各 1d6＋2。IV：各 2d6', '目標受 1d6 感載。III：1d6＋2。IV：2d6', 'by_grade 只打目標一人'),
    ('quickhack', 'cs_resonance', '，他身上每有一層餘韻再 +2。III：每層 +3。IV：基礎改成 2d6', '。IV：2d6', '沒有「每層餘韻再加」'),
    ('quickhack', 'cs_mark', '控制類程式可以打他，隊友對他的快駭檢定 +1。III：隊友對他的所有攻擊 +1', '所有對他的攻擊命中 +2，持續到你的下一回合開始。III：同上', 'marked：hit_against +2，到來源的回合開始'),
    # 0ic 對照引擎：這幾個程式的 do 只有檢定加一個狀態（hack/ops.ts、battle_statuses.json），說明裡的其餘句子引擎沒有做
    ('quickhack', 'cs_forget', '戰鬥中：他的瞄準與監視取消，他放在別人身上的標記也取消。III：一次兩個有標記的人。', '戰鬥中：他的下一次攻擊命中 −1（分心）。', 'do 只有 status distracted（下一次攻擊命中 −1）；沒有取消標記，也沒有一次打兩個'),
    ('quickhack', 'cs_lure', '有標記的目標下一次攻擊，目標改成你指定的我方一個人，例如站在前排、護甲最厚的那一個。III：他接下來的兩次攻擊都照這樣改。IV：也可以指定他自己的隊友，但他是精英或首領時不行', '有標記的目標的下一次攻擊命中 −1（分心）', 'do 只有 status distracted；沒有改變攻擊的目標'),
    ('quickhack', 'cs_disarm', '：他下一回合要先花 1 點行動點換武器，才能攻擊。III：武器掉到他那一格外面，要拿回同一把得花 2 點。IV：一次兩個有標記的人', '：他的下一回合少 1 點行動點', 'do 只有 status ap_minus_1（下一回合行動點 −1）；沒有掉武器，也沒有一次打兩個'),
    ('quickhack', 'cs_push_gear', '，這一回合不能換檔，回灌照新的檔位算', '，回灌照新的檔位算', 'do 只有 hack.mech_push，沒有寫 mech_link_jam，推完還是可以換檔'),
    ('quickhack', 'cs_push_gear', '。IV：到他的下一回合結束都不能換檔', '', '同上：沒有不能換檔的部分'),
    ('quickhack', 'cs_false_alarm', '戰鬥中：敵人的「呼叫增援」晚一回合到。III：戰鬥中晚兩回合。IV：那一區的勢力這一次不加敵對值', '戰鬥中沒有效果', 'do 只有檢定；沒有讓呼叫增援延後，也沒有勢力敵對值的掛點'),
    ('blueprint', 'wpn_m1_issue_pistol', '全套星旗的裝備一起用時不容易卡彈。', '', '沒有卡彈機制'),
    ('blueprint', 'wpn_m2_issue_pistol', '全套星旗的裝備一起用時不容易卡彈。', '', '沒有卡彈機制'),
    ('blueprint', 'wpn_m3_issue_pistol', '全套星旗的裝備一起用時不容易卡彈。', '', '沒有卡彈機制'),
    ('blueprint', 'wpn_sleeve_gun_master', '，搜身才找得到', '', '沒有搜身機制'),
    ('blueprint', 'wpn_sleeve_gun_artisan', '，搜身才找得到', '', '沒有搜身機制'),
    ('blueprint', 'wpn_homemade_neural_gun_v1', '做工粗，偶爾會卡彈。', '做工粗。', '沒有卡彈機制'),
    ('blueprint', 'wpn_homemade_neural_gun_v2', '做工粗，偶爾會卡彈。', '做工粗。', '沒有卡彈機制'),
]

_WEIGHT = [(re.compile(r'重量 [+−\-]\d，'), ''), (re.compile(r'；重量 [+−\-]\d'), ''), (re.compile(r'，重量 [+−\-]\d'), '')]


def apply_blueprints(ok: list[dict], src: dict) -> list[str]:
    """設計圖的說明（ITEMS 3.6 節）是 blueprint_desc 最後才填的：置換要在它之後（items.main）。"""
    miss: list[str] = []
    by = {e['id']: e for e in ok}
    for kind, eid, old, new, why in SWAPS:
        if kind != 'blueprint':
            continue
        e = by.get(eid)
        if e is None or old not in (e.get('desc') or ''):
            miss.append(f'blueprint:{eid}')
            continue
        src.setdefault(eid, {}).setdefault('desc_aligned', []).append({'was': old, 'now': new, 'why': why, 'doc': '工單 0ib（說明對齊實作）'})
        e['desc'] = e['desc'].replace(old, new, 1)
    return miss


def apply(c) -> list[str]:
    """對 c.out 的快駭與物品做置換；回傳沒有對上的清單（原文不在那一筆的 desc 裡）。"""
    miss: list[str] = []
    by = {k: {e['id']: e for e in c.out.get(k, [])} for k in ('quickhack', 'item')}
    for kind, eid, old, new, why in SWAPS:
        if kind == 'blueprint':
            continue
        e = by[kind].get(eid)
        if e is None or old not in (e.get('desc') or ''):
            miss.append(f'{kind}:{eid}')
            continue
        src = c.src[kind].setdefault(eid, {})
        src.setdefault('desc_aligned', []).append({'was': old, 'now': new, 'why': why, 'doc': '工單 0ib（說明對齊實作）'})
        e['desc'] = e['desc'].replace(old, new, 1)
    for e in c.out.get('item', []):
        if not e['id'].startswith('wear_') or '重量' not in (e.get('desc') or ''):
            continue
        d = e['desc']
        for rx, rep in _WEIGHT:
            d = rx.sub(rep, d)
        if d != e['desc']:
            c.src['item'].setdefault(e['id'], {}).setdefault('desc_aligned', []).append({'was': '重量 ±N', 'now': '', 'why': '服裝的重量引擎不讀，不是效果', 'doc': '工單 0ib（說明對齊實作）'})
            e['desc'] = d
    return miss
