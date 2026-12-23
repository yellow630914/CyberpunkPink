"""飾品的 `style` 值與 `effects`（0ep；items.py 的 do_item 讀這裡）。

起因：正式包的 73 件飾品（category accessory）沒有 `style`、`effects`；39 件的說明寫「風格 +1」，另有檢定加值、先攻等承諾，
引擎已經讀飾品的 `style`（gear/index.ts）與 `effects`（gear/passive.ts wornPassives）、`conceal`（gear/numbers.ts concealment）
（dev/work/盤點-道具效果落差.md 第 13 項；dev/work/0eo-0ep-items.md）。

出處：docs/gear/ITEMS.md 7.2 節（各表的「效果」欄與「風格」欄；「寫法的約定」說飾品的份量與有條件的效果）；
      docs/systems/CORE_RULES.md 7.4 節（一格＝一類檢定 +2、先攻 +3，寫成被動效果的數字）；docs/gear/ITEMS.md 2.13 節（被動效果的寫法）。

寫法（原樣轉寫，不補表上沒寫的）：
  style.tag    「風格」欄第一個風格（換成 LEWD_SYSTEM 第 2 節的 id；和 7.1 節服裝同一個做法），由 items.py 讀 row 決定；欄寫「—」的沒有風格，不寫 style。
  style.value  效果欄的「風格 +N」（沒寫是 0；和服裝一樣，標籤照樣寫）。「看得到時風格 +1」（小星星）：7.2 節穿孔那一節說「看得到的時候才算風格」，照 +1 寫（引擎的 style 只算看得到的）。
               「穿著某風格時風格 +1」（公會銅章、換臉戒）是有條件的，不放寬成無條件（ITEMS 2.13 節），值寫 0。
  effects      只寫引擎的被動效果五種（attr、stat、check、mod、unit_tag）寫得出來、而且沒有條件的句子：
               「誘惑 +1」→ check skills [seduce]；「表演 +1」→ [perform]；「威嚇 +1」→ [intimidate]；「同步 +1」→ [sync]；
               「隱匿 −1」（會響）→ check skills [stealth] −1；「先攻 +3」→ mod initiative。
  conceal      「藏匿量 +1」（飾品寫的加在總量上）→ 物品的 conceal。
0kn-D1（2026-12-18；dev/work/0kn-scene-items.md 的 F、G、H 類；引擎 0kn-S3、LEWD_SYSTEM 10.6 節）：成人場景的效果寫 `scene_passive`（開場 opening 可帶 when；link_bonus），
  穿孔的部位敏感寫 `part_sense`（{ 部位 id: 加減 }，部位由玩家選的 { pick: n }）。條件的方向：scene_vs_* 都是「對方」；「持約人」「拿鑰匙的人」近似成 scene_vs_favorite { is: me }（10.6 節）；
  「你用某部位建立的連接，用出時契合 +2」（H 類）沒有一次性的寫法，近似成 link_bonus（那個部位的連接每回合 +2）。
0kn-D2（2026-12-18）：監聽頸圈 acc_monitor_choker 的「對方說話時契合 +2」寫 scene_passive on heard（0kn-S5；LEWD_SYSTEM 10.8 S）。
  飾品的「代價：回報後門」（acc_monitor_choker、acc_hologram_ring；翻譯耳夾 0km-CV 已刪）寫不出：被回報是場景道具狀態的 after，飾品沒有場景狀態（留在 gaps）。
0km-AP（2026-12-18）：這三件（翻譯耳夾後來被 0km-CV 刪掉）的場後代價（回報後門）使用者決定捨棄，gaps 的原因寫「已決定捨棄」；換臉戒的「算戴著 SKIN」寫 scene_passive 的 grants（['skin']；scene_skin 讀）。
0km-W14（2026-12-18；dev/work/0km-plan.md 3.25、3.27；DECISIONS 2026-12-18）：被動效果現在有七種，原本寫不出的下列都寫了：
  親和         { affinity: 'social' | 'media', amount }（八件；同一類不疊，和零件的親和取大）
  有條件的檢定  { check: { skills, at?, vs?, style? } }：at ＝ 區 id，vs ＝ 對方的勢力 id 或類別（target:<字>），全部成立才算
  風格的條件加值 { stat: 'style_value', amount, if: [{ kind: 'style', tag }] }（公會銅章穿女僕風格、換臉戒穿虛擬主播風格）
  檢定還不存在的 { check: { tags: [...] } }：帶標籤寫資料（dance 跳舞），等那個檢定出來自動生效
  曝露度        item.acc_exposure（0～3；飾品用，gear 算全身曝露度時加上）
  防掃描        { stat: 'scan_block', amount }（0km-W12）
  戰鬥動作      battle_use { ap, per_battle, range, do }（0km-W12 的 gear_use；費洛蒙項圈、電擊戒指）
  期限          expires_days（戴上之後幾天褪掉；全息腿貼、光紋貼片）
  近似的記在 gaps，class 是 approx：地區條件只認「區」、「照穿法 +0～1」取 +1、防掃描讀的是攜帶的小型武器（翻譯耳夾 0km-CV 已刪）。
成人場景的效果、媒體素材、記號與 AI 敘事（珠串的換取、醫療手環的自動呼叫、光紋的遮蓋）：不寫，
成「引擎寫不出」的缺口進 gaps（items.py 轉成 unresolved；class 是 engine-gap）。純 AI 敘事與記號（「AI 讀得到……」）不算缺口。
"""
from __future__ import annotations

import copy

DOC = 'docs/gear/ITEMS.md'
SEC = '7.2 節'

ENTRIES: dict[str, dict] = {}


def chk(skill: str, amount: int) -> dict:
    return {'check': {'skills': [skill]}, 'amount': amount}


def cchk(skill: str, amount: int, **cond) -> dict:
    """有條件的檢定加值（0km-W14；core/rules/passive.ts 的 check.at／vs／style，全部成立才算）：基本功對上，另外還要地區（at）、對方的標籤或陣營（vs）、打扮（style）。"""
    return {'check': {'skills': [skill], **cond}, 'amount': amount}


def tchk(tags: list, amount: int, **cond) -> dict:
    """只認情境標籤的檢定加值（0km-W14）：那一個檢定還不存在的，照樣寫資料，等那個檢定帶這個標籤就自動生效（skills 與 tags 是「有一邊對上就算」，所以只寫 tags）。"""
    return {'check': {'tags': list(tags), **cond}, 'amount': amount}


def aff(cat: str, amount: int = 1) -> dict:
    """親和（0km-W1 G10 的被動第七種；社交 social、媒體 media、現實 meat、內海 net）：和零件的親和同一個讀法、同一類不疊。"""
    return {'affinity': cat, 'amount': amount}


def style_plus(tag: str, amount: int = 1) -> dict:
    """「穿著某風格時風格 +N」（0km-W14）：衍生數值 style_value 的條件加值，條件 style（身上看得到的那幾件裡這個風格的值至少 1）。"""
    return {'stat': 'style_value', 'amount': amount, 'if': [{'kind': 'style', 'tag': tag}]}


def scan_block(amount: int = 1) -> dict:
    """防掃描（0km-W12：衍生數值 scan_block；掃描漏掉身上最小的 N 把小型武器）。"""
    return {'stat': 'scan_block', 'amount': amount}


def A(text: str, why: str) -> tuple:
    return ('approx', text, why)


def _put(item_id: str, sec: str, style: int = 0, effects=None, conceal=None, gaps=None, passive=None, sense=None, battle_use=None, exposure=None, expires_days=None) -> None:
    e: dict = {'style_value': style, 'basis': f'{SEC} {sec}', 'gaps': list(gaps or [])}
    if battle_use is not None:   # 0km-W14：戴著就多一個戰鬥動作（item.battle_use；0km-W12 的 gear_use）
        e['battle_use'] = battle_use
    if exposure is not None:   # 0km-W14：飾品的曝露度（item.acc_exposure；gear 的 look.ts 算全身曝露度時加上）
        e['acc_exposure'] = exposure
    if expires_days is not None:   # 0km-W14：戴上之後幾天褪掉（item.expires_days；gear 的 expiry.ts）
        e['expires_days'] = expires_days
    if passive is not None:   # 0kn-D1：成人場景的被動（scene_passive，寫法同共鳴；LEWD_SYSTEM 10.6 節）
        e['scene_passive'] = passive
    if sense is not None:   # 0kn-D1：穿孔的部位敏感（part_sense；LEWD_SYSTEM 10.6 節）
        e['part_sense'] = sense
    if effects:
        e['effects'] = list(effects)
    if conceal is not None:
        e['conceal'] = conceal
    assert item_id not in ENTRIES, item_id
    ENTRIES[item_id] = e


def G(text: str, why: str) -> tuple:
    return ('engine-gap', text, why)


SCENE = '成人場景的開場效果：飾品的 scene 不在這一張（0ep 只補 style、effects）；引擎的被動效果沒有場景的鍵'

# 0km-W14（dev/work/0km-plan.md 3.25、3.27；DECISIONS 2026-12-18）：親和（被動第七種 affinity）、有條件的檢定（check.at／vs／style）、曝露度（item.acc_exposure）、
# 防掃描（stat scan_block）、每場一次的戰鬥動作（battle_use）、期限（expires_days）都寫上了；下面幾個是近似的說明。
COND = '「持約人的熟人與手下」沒有對應的對象標籤（檢定的 target:* 只有勢力類別與勢力 id；0km-W14）'
LOC = '地區條件只認「區」（情境標籤 place:<區 id>），沒有區裡的某一塊（屋頂、店面）'
EXPO_NOTE = '「照穿法 +0～1」取 +1（item.acc_exposure：腿上的長外套扣上、腿看不到時不算；穿法的差別沒有資料可以讀）'

# ---- 頸（22）----
N = '頸'
_put('acc_leather_collar', N, 1)
_put('acc_neckerchief', N, 1)
_put('acc_barcode_cover_choker', N, gaps=[G('蓋住契約人後頸的光紋；別人細看要調查 DC 16 才看得出來', '遮蓋光紋是 LEWD_SYSTEM 7.1 節的功能，沒有被動效果的寫法')])
_put('acc_masterless_collar', N, effects=[cchk('negotiate', 1, at=['hive', 'under'], vs=['nora'])],
     gaps=[A('在蜂巢的屋頂與地下層，對野良的交涉 +1', f'{LOC}：近似成整個蜂巢區與地下層；對象對上勢力 nora（野良）的人（檢定的 target:nora）')])
_put('acc_pheromone_collar', N, effects=[chk('seduce', 1)],
     battle_use={'ap': 1, 'per_battle': 1, 'range': [1, 1], 'do': [{'op': 'load', 'amount': '1d6', 'type': 'neural'}]})   # 0km-W12 的 battle_use：近身一個目標，神經 1d6 感載（沒有橋的目標，load 效果自己說無效）
_put('acc_contract_collar', N, effects=[chk('negotiate', 1)], gaps=[A('持約人的熟人與手下對你交涉 +1', '0mn（使用者 2026-12-23，dev/work/0mn-unimplemented-gear.md 甲）：近似成戴著就交涉 +1，不分對象')], passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_favorite', 'is': 'me'}]}})   # 持約人：近似成 scene_vs_favorite me（LEWD_SYSTEM 10.6 節）
_put('acc_bell_choker', N, 1, effects=[chk('stealth', -1)], passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_voice'}]}})
_put('acc_cowbell_collar', N, 1, passive={'opening': {'fit': 2, 'when': [{'kind': 'any', 'of': [{'kind': 'scene_vs_tag', 'tag': 'tg_curvy'}, {'kind': 'scene_vs_tag', 'tag': 'tg_beast'}]}]}})
_put('acc_posture_collar', N, effects=[chk('perform', 1)], passive={'opening': {'init': -5, 'fit': 2}})
_put('acc_monitor_choker', N, passive={'on': [{'at': 'heard', 'effect': {'fit': 2}}]}, gaps=[G('代價：夜鶯也收得到這條數據（被回報）', '已決定捨棄（使用者 2026-12-18，0km-AP）：只保留場景內效果，場後的回報後門不做')])   # 對方說話時契合 +2：被動的觸發 heard（0kn-S5；LEWD_SYSTEM 10.8 S）
_put('acc_oldport_pearl', N, 1, effects=[aff('social')])
_put('acc_heart_lock_necklace', N, passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_favorite', 'is': 'me'}]}})   # 拿鑰匙的人：近似成 scene_vs_favorite me（LEWD_SYSTEM 10.6 節）
_put('acc_spiked_collar', N, 1, effects=[chk('intimidate', 1)])
_put('acc_port_cover_choker', N, effects=[scan_block()],
     gaps=[A('防掃描：頸上或後頸的一件義體掃描器讀不到', '近似成 scan_block 1：掃描漏掉身上最小的一件義體（features/cyberware/lock.ts 的 scanAnswer）與最小的一把小型武器（0km-FU2、0km-W12）；不限頸上或後頸的那一件（0kq-XA）')])
_put('acc_cutproof_collar', N, effects=[{'mod': 'crit_margin_against', 'amount': 2, 'tags': ['melee']}])   # 0kq-XA2（使用者 2026-12-18「照建議補上」）：近戰打你的人，要害的門檻 +2（core/battle/rules.ts 的 crit_margin_against：問的是被打的人；近戰的一擊帶 melee）
_put('acc_kunlun_yingluo', N, 1, effects=[aff('social')])
_put('acc_nun_collar', N, 1)
_put('acc_lace_choker', N, 1)
_put('acc_dog_tag', N, 1)
_put('acc_hologram_bowtie', N, 1, effects=[aff('media')])
_put('acc_beads', N, gaps=[G('兩天內在星旗、孤星連一帶，拿一把換一頓吃的或一個小人情（用掉）', '一次性的換取與條件（地區與天數）沒有被動效果的寫法')])
_put('acc_big_gold_beads', N, 1, gaps=[G('野薔薇的人看到會讓你在外環公路搭一段便車（一次）', '一次性的免費移動沒有被動效果的寫法')])

# ---- 腿（13）----
L = '腿'
_put('acc_garter_stockings', L, 1, exposure=1, gaps=[A('曝露度照穿法 +0～1', EXPO_NOTE)])
_put('acc_holster_leg_strap', L, conceal=1)
_put('acc_sheath_leg_band', L, effects=[{'battle_status': 'free_draw_once'}])   # 0kq-XA2：每場第一次換武器（拔刀）不花行動點（戰鬥狀態 free_draw_once，被動 battle_status 開打時掛上；0km-W1 S37）
_put('acc_injector_leg_band', L, effects=[{'battle_status': 'free_item_once'}])   # 0kq-XA2：每場第一次用道具（用藥）不花行動點（戰鬥狀態 free_item_once；0km-W1 S36）
_put('acc_glow_fishnets', L, 1, exposure=1)
_put('acc_collab_thigh_highs', L, 1, effects=[aff('media')])
_put('acc_ankle_bell_chain', L, 1, effects=[chk('stealth', -1)], passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_voice'}]}})
_put('acc_thigh_chain', L, 1, passive={'link_bonus': [{'part': 'legs', 'fit': 2}]})   # 用出時一次 → 近似成腿足的連接每回合 +2（H 類，LEWD_SYSTEM 10.6 節）
_put('acc_magnetic_thigh_band', L, 1)
_put('acc_emg_leg_band', L, effects=[{'mod': 'initiative', 'amount': 3}])
_put('acc_couture_garter_belt', L, 1, effects=[aff('social')], exposure=1, gaps=[A('曝露度照穿法 +0～1', EXPO_NOTE)])
_put('acc_tokkou_leg_wraps', L, 1)
_put('acc_hologram_leg_tattoo', L, 1, expires_days=7)   # 戴上一週後褪掉（item.expires_days；features/gear/expiry.ts）

# ---- 通用：功能（11）----
F = '通用：功能'
_put('acc_wristwatch_board', F, effects=[{'stat': 'no_bridge_log', 'amount': 1, 'best': 'tool:no_bridge_log', 'label': '板子'}])   # 當板子用：效果照 tool_board（工單 0mg，V-C10 054）
_put('acc_hair_clip_mic', F, effects=[{'stat': 'live_record_quality', 'amount': 1}])   # 0km-CV（使用者 2026-12-18 收斂）：戴著時直播存下的那則紀錄品質 +1（features/live 的 RECORD_QUALITY_STAT）；不再做「收音的素材」
_put('acc_brooch_camera', F, effects=[{'stat': 'footage_cap', 'amount': 1}])   # 0km-CV：戴著時素材品質的上限 +1（features/media 的 CAP_STAT）；不再做「錄影的素材」
_put('acc_jammer_earring', F, gaps=[G('每場戰鬥第一個打你的快駭，你的防火牆 +2', '「每場第一個」是有條件的次數；mod firewall 沒有這種條件')])
_put('acc_cheer_wristband', F)
_put('acc_pass_ring', F)
_put('acc_medical_bracelet', F, gaps=[G('生命掉到一半以下時自動呼叫天使急救（要有會員）；替戴的人急救時醫療 +1', '條件（替戴的人急救時）與自動呼叫，被動效果沒有')])
_put('acc_shock_ring', F, battle_use={'ap': 1, 'per_battle': 1, 'range': [1, 1], 'do': [{'op': 'damage', 'amount': '1d6', 'type': 'em'}]})   # 0km-W12 的 battle_use
_put('acc_shield_arm_band', F, effects=[scan_block()],
     gaps=[A('防掃描：一件大小 0.5 以下的東西扣在環的內側，掃描器掃不到', '近似成 scan_block 1：掃描漏掉身上攜帶格裡最小的一把小型武器（大小 1 以下；0km-W12 的防掃描）')])
_put('acc_streamer_bracelet', F, effects=[aff('media')])
_put('acc_hologram_ring', F, effects=[style_plus('vtuber')], passive={'grants': ['skin']}, gaps=[G('代價：夜鶯看得到 SKIN 底下的臉', '已決定捨棄（使用者 2026-12-18，0km-AP）：只保留場景內效果（算戴著 SKIN 寫成 scene_passive 的 grants），場後的回報後門不做')])

# ---- 通用：風格與身分（17）----
S = '通用：風格與身分'
_put('acc_inari_charm', S)
_put('acc_clockwork_key', S, effects=[chk('sync', 1)])
_put('acc_light_pattern_patch', S, 1, expires_days=7)   # 戴上一週後褪掉（item.expires_days）
_put('acc_couple_ring', S)
_put('acc_guild_bronze_badge', S, effects=[style_plus('maid'), cchk('negotiate', 1, vs=['maids', 'hizakura'])],
     gaps=[A('在公會的店與緋櫻家政課面前，交涉 +1', '對象對上勢力 maids（女僕公會，公會的店的人）與 hizakura（緋櫻；家政課是緋櫻的一課，沒有「課」的標籤，緋櫻的人都算）')])
_put('acc_silver_cross', S, 1)
_put('acc_bell_hair_tie', S, 1)
_put('acc_gold_cufflinks', S, 1, effects=[aff('social')])
_put('acc_tokkou_armband', S, 1, effects=[cchk('negotiate', 1, at=['sakuramachi'])],
     gaps=[A('特攻姬的地盤裡交涉 +1', f'{LOC}：特攻姬的地盤近似成特攻姬所在的區（櫻町 sakuramachi，區資料的勢力表有 tokko 的只有它）')])
_put('acc_whiteglove_headpiece', S, 1)
_put('acc_replica_brooch', S, 1)
_put('acc_idol_hairpin', S, 1, effects=[aff('media')])
_put('acc_animated_beast_ear_hairband', S, 1, passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_beast'}]}})
_put('acc_bunny_ear_hairband', S, 1)
_put('acc_coin_waist_chain', S, 1, effects=[{'check': {'skills': ['perform']}, 'amount': 1}],   # 沒有檢定帶 dance，改成表演檢定 +1（工單 0mg，V-C10 075）
     gaps=[G('跳舞時表演 +1', '沒有「跳舞」的檢定；近似成所有表演檢定 +1')])
_put('acc_straw_hat', S, 1)
_put('acc_harness_chain_belt', S, 1)

# ---- 通用：穿孔與身體飾品（8）----
P = '通用：穿孔與身體飾品'
_put('acc_nipple_ring', P, 1, sense={'chest': 10})
_put('acc_bell_nipple_ring', P, sense={'chest': 10}, passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_voice'}]}})
_put('acc_magnetic_nipple_chain', P, sense={'chest': 10}, gaps=[G('別人用手接你的胸時，用出時契合 +2', '寫在戴的人身上的被動只看自己建立的連接；「別人接我」的條件 scene 沒有（on_link；留給 0kn-S5）')])
_put('acc_tongue_stud', P, sense={'mouth': 10}, passive={'link_bonus': [{'part': 'mouth', 'fit': 2}]})   # 用出時一次 → 近似成口的連接每回合 +2（H 類）
_put('acc_navel_ring', P, 1)
_put('acc_intimate_piercing', P, sense={'front': 10})
_put('acc_smart_piercing', P, sense={'pick': 10}, gaps=[G('拿著 App 的人在成人場景裡花 1 點行動點，讓你感載 +1d6（不建立連接，不必在同一圈）', '遙控飾品的行動 scene 沒有（遙控只有道具有 remote）'), G('戴在胸或私處（買的時候選）', '買的時候選部位沒有欄位，近似成 part_sense { pick: 10 }（最敏感的部位）'), G('帶出門照 7.3 節的「穿出門」', '飾品不是掛載')])
_put('acc_body_chain', P, 1, exposure=1, passive={'opening': {'fit': 2}})


def fields_of(item_id: str) -> dict | None:
    e = ENTRIES.get(item_id)
    return copy.deepcopy(e) if e else None
