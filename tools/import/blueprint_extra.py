"""設計圖還沒轉的兩個欄位：型係數 `price_mult`、建角買得到的限制 `available`（工單 IMP-45）。

只用標準庫。items.py 的 main 在設計圖過欄位表之後呼叫 apply()；每張被寫了欄位的設計圖，出處進 blueprint.src.json 的 `extra` 欄
（`price_mult`、`available` 各記哪一條規則、設計書的哪一節）。報告寫 out/blueprint.extra.json。

## price_mult（ITEMS 1.4 節「型係數」，第 77 行）

成品目錄價 ＝ 零件價合計 × 1.2 × 型係數（引擎 productPrice 讀設計圖的 price_mult，沒寫是 1）。型係數照 1.4 節：
- 衝鋒槍（smg）、霰彈槍（shotgun）×1.5
- 步槍（rifle）、狙擊槍（sniper）、輕機槍（lmg）、重武器（heavy）×2.8
- 防彈衣、戰術背心、重甲這類佔護甲欄的：護甲設計圖的基礎護甲 `armor` 是 1 的，×1.5
- 義眼（義體部位 eye）×1.4
- III 級以上的甲板（有 `deck` 欄、等級 ≥ 3）×1.75
- 其他 ×1（不寫欄位）
武器類是 weapon_class 的 id（ITEMS 3.2 節分類列）；神經槍、神經近戰、干擾、近戰、手槍不在表上，×1。

## available（CHARACTER 5.4 節「牌子」那一列與 2.1 節；引擎 availableBlock）

設計書的規則：企業出身才買得到「那家企業」的貨與橋；其他出身買得到無牌、同人、織女、星旗（CHARACTER 5.4「牌子」、2.1「出身不限制選擇，只影響有些型號買不買得到」）。
轉法：十二家企業（CHARACTER 出身表 `corp` 的 favor 十二選一）裡，織女與星旗對所有出身開放，其餘十家的設計圖寫
`available: { origins: ['corp'], faction: <牌子 id> }`（引擎：出身是企業，而且那個出身選的好感勢力就是這家）。
牌子的 id 與勢力 id 同名（hizakura、kunlun……）。沒有勢力的街頭牌子（胭脂堂、無宿眾、聖堂……）設計書沒有說它們只給誰，不寫（見 IMP-45 問題）。
"""
from __future__ import annotations

import json
import os

PRICE_MULT_SECTION = 'ITEMS 1.4 節（型係數）'
AVAILABLE_SECTION = 'CHARACTER 5.4 節（牌子）與 2.1 節'

WEAPON_MULT = {'smg': 1.5, 'shotgun': 1.5, 'rifle': 2.8, 'sniper': 2.8, 'lmg': 2.8, 'heavy': 2.8}
ARMOR_SLOT_MULT = 1.5
EYE_MULT = 1.4
DECK_MULT = 1.75
DECK_GRADE_MIN = 3

# 十二家企業（CHARACTER 出身表：企業的 favor 十二選一）。織女、星旗對所有出身開放（CHARACTER 5.4）。
CORPS = ('hizakura', 'starbelle', 'kunlun', 'nectar', 'nightingale', 'kaleido', 'eden', 'blackspring', 'angel', 'orihime', 'netvigil', 'sweetheart')
OPEN_CORPS = ('orihime', 'starbelle')
CORP_ORIGIN = 'corp'


def price_mult_of(bp: dict) -> tuple[float | None, str]:
    """回 (係數, 為什麼)；係數 1 回 (None, '')。"""
    kind = bp['kind']
    if kind == 'weapon' and bp.get('class') in WEAPON_MULT:
        return WEAPON_MULT[bp['class']], f'武器類 {bp["class"]}'
    if kind == 'armor' and bp.get('armor') == 1:
        return ARMOR_SLOT_MULT, '基礎護甲 1（佔護甲欄）'
    if kind == 'cyberware':
        if 'deck' in bp and bp.get('grade', 0) >= DECK_GRADE_MIN:
            return DECK_MULT, f'{bp["grade"]} 級甲板'
        if bp.get('slot') == 'eye':
            return EYE_MULT, '義眼'
    return None, ''


def available_of(bp: dict) -> dict | None:
    brand = bp.get('brand')
    if brand in CORPS and brand not in OPEN_CORPS:
        return {'origins': [CORP_ORIGIN], 'faction': brand}
    return None


# 任務結局的限定品：不上架、建角也不能選（工單 0mg，V-C10 025；使用者 2026-12-23 第 8 題）
QUEST_ONLY = ('cyb_open_once_more', 'cyb_silver_duty_pack', 'cyb_who_taught_you', 'cyb_cradle', 'cyb_all_lined_up', 'cyb_empty_bowl', 'wpn_last_shot', 'wpn_singing_phoenix')


def apply(blueprints: list[dict], src: dict, doc: str, out_dir: str, batch: dict) -> dict:
    mult_n: dict[str, int] = {}
    avail_n: dict[str, int] = {}
    for bp in blueprints:
        extra: dict = {}
        m, why = price_mult_of(bp)
        if m is not None:
            bp['price_mult'] = m
            extra['price_mult'] = {'doc': doc, 'section': PRICE_MULT_SECTION, 'line': 77, 'rule': why}
            mult_n[str(m)] = mult_n.get(str(m), 0) + 1
        if bp['id'] in QUEST_ONLY:
            bp['no_shelf'] = True
            bp['creation'] = False
        a = available_of(bp)
        if a is not None:
            bp['available'] = a
            extra['available'] = {'doc': 'docs/systems/CHARACTER.md', 'section': AVAILABLE_SECTION, 'rule': f'企業出身選 {a["faction"]} 才買得到'}
            avail_n[a['faction']] = avail_n.get(a['faction'], 0) + 1
        if extra:
            src[bp['id']]['extra'] = extra
    report = {
        'price_mult': {'件數': sum(mult_n.values()), '各係數件數': mult_n},
        'available': {'件數': sum(avail_n.values()), '各牌子件數': avail_n},
        'deck': sorted(b['id'] for b in blueprints if 'deck' in b),
    }
    with open(os.path.join(out_dir, 'blueprint.extra.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, '_note': '設計圖的型係數、建角買得到的限制、甲板的報告（IMP-45）。規則見 tools/import/blueprint_extra.py 檔頭；每張的出處在 blueprint.src.json 的 extra 欄。', 'report': report}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return report
