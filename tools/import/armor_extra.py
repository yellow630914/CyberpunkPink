"""護甲設計圖的 `quick`、`conceal`、`conceal_add`、`long`、免疫的 `effects`（0ep；items.py 的 do_blueprint 讀這裡）。

起因：護甲設計圖（arm_*）沒寫快取格、藏匿量、長外套與免疫；三種背心沒有多的快取格，長外套扣上不蓋住曝露，面罩與密封服的功能只在說明
（dev/work/盤點-道具效果落差.md 第 11、12、22 項；dev/work/0eo-0ep-items.md）。引擎讀：gear/numbers.ts（quick、conceal、conceal_add）、gear/look.ts（long）、
gear/passive.ts（設計圖的 effects）、core/battle/rules.ts（單位標籤 immune:<狀態 id>）。

出處：docs/gear/ITEMS.md 3.3 節表的「另外」欄。規則（照欄位原句，不補沒寫的）：
  quick        「快取格 +N」→ N（戰術背心 2、獵兵背心 3、槍靈背心 2）。
  conceal      「藏匿量 N」（沒有加號）→ N：夾克 3、長外套 5、特攻服 5、軍裝外套 3、荒地斗篷 5、天上天下 5、修女服（長袍）3、巫女（寬袖）2、哥德（裙撐）2。
  conceal_add  「藏匿量 +N」→ N：旗袍、裝甲女僕服、女僕長禮服、執事燕尾服、裝甲西裝（加在總量上，不取最大；設計圖欄位說明）。
  long         另外欄寫「扣上時全身的曝露度算 0～1」→ true（長外套）。
  0mn          打歌服（表演 +1）、護士服（free_item_once）的 effects：dev/work/0mn-unimplemented-gear.md 甲。
  immune       「擋毒與窒息」「擋毒與環境類的狀態」→ effects `{ unit_tag: 'immune:<狀態 id>' }`。戰鬥狀態表（battle_statuses.json）在 0ic 補了
               poison、suffocation、poison_gas、dust、cold、heat、radiation 這七個狀態（只是標記，沒有數字上的影響），所以標籤指得到狀態；
               但目前沒有任何來源會施加這些狀態，免疫是預備好的，要等來源（毒氣、輻射場景、毒武器）做出來才擋得到東西；
               荒地斗篷的環境免疫「裝了電源時」才有，是有條件的，不放寬成無條件，不寫。
"""
from __future__ import annotations

import re

DOC = 'docs/gear/ITEMS.md'
SEC = '3.3 節'

IMMUNE: dict[str, list[str]] = {
    'arm_gas_mask': ['poison', 'suffocation'],
    'arm_sealed_suit': ['poison_gas', 'dust', 'cold', 'heat', 'radiation'],
    'arm_spidersilk_sealed_suit': ['poison_gas', 'dust', 'cold', 'heat', 'radiation'],
}


def fields_of(series_id: str, note: str) -> tuple[dict, list[tuple]]:
    """（設計圖系列 id，「另外」欄的原句）→ （要寫進設計圖的欄位，缺口 [(class, text, why)]）。"""
    out: dict = {}
    gaps: list[tuple] = []
    note = note.replace('＋', '+')
    m = re.search(r'快取格 ?\+(\d+)', note)
    if m:
        out['quick'] = int(m.group(1))
    m = re.search(r'藏匿量 ?\+(\d+)', note)
    if m:
        out['conceal_add'] = int(m.group(1))
    else:
        m = re.search(r'藏匿量 ?(\d+)', note)
        if m:
            out['conceal'] = int(m.group(1))
    if '扣上時全身' in note:
        out['long'] = True
    if series_id in IMMUNE:
        out['effects'] = [{'unit_tag': f'immune:{s}', 'label': '密封' if 'suit' in series_id else '濾毒'} for s in IMMUNE[series_id]]
        gaps.append(('engine-gap', '、'.join(IMMUNE[series_id]),
                     '免疫標籤 immune:<狀態 id> 寫了，狀態在 battle_statuses.json 也有了（0ic：毒、窒息、毒氣、粉塵、低溫、高溫、輻射，只是標記，沒有數字上的影響），但目前沒有任何來源會施加它們，所以還沒擋到東西；來源與傷害要使用者決定'))
    if series_id == 'arm_whiteglove_armored_maid':   # 0kq-XA2（使用者 2026-12-18「照建議補上」）：「過得了掃描」近似成防掃描 1（衍生數值 scan_block；掃描漏掉身上最小的一把小型武器，features/gear/numbers.ts 的 scanFinds）
        out['effects'] = [{'stat': 'scan_block', 'amount': 1, 'label': '裝甲制服'}]
        # 原句「裝蛛絲織物・花、白百合・女僕長、陶瓷夾層・女僕長以上時，全身過得了強度 2 的掃描」：被動效果沒有「裝了某幾種零件」的條件，近似成無條件的防掃描 1；ITEMS 3.3 與 3.6 說明已改成這個做法，所以不進缺口
    if series_id == 'arm_wasteland_cloak':
        gaps.append(('engine-gap', '裝了電源時，沙塵、強光、高溫這幾種環境的狀態不扣', '有「裝了電源」的條件，被動效果沒有零件的條件；不放寬成無條件，沒有寫免疫'))
    if series_id == 'arm_idol_costume':   # 0mn（dev/work/0mn-unimplemented-gear.md 甲）：「跳舞不扣」近似成穿著時表演 +1
        out['effects'] = [{'check': {'skills': ['perform']}, 'amount': 1}]
        gaps.append(('approx', '跳舞不扣：表演的檢定不因服裝受罰', '0mn 近似：穿著時表演檢定 +1'))
    if series_id == 'arm_nurse_uniform':   # 0mn 甲：「用的時候不花快取格」近似成每場第一次用道具不花行動點（戰鬥狀態 free_item_once，同急救帶）
        out['effects'] = [{'battle_status': 'free_item_once'}]
        gaps.append(('approx', '口袋放得下醫療包，用的時候不花快取格', '設計圖沒有「某物品不佔快取格」的欄位；0mn 近似：每場戰鬥第一次用道具不花行動點'))
    if series_id == 'arm_power_armor':
        gaps.append(('engine-gap', '電源開著時不算重量級，重量也不算', '重量級是設計圖的固定欄位，引擎沒有「開著時改變」的寫法'))
    return out, gaps
