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
  飾品的「代價：回報後門」（acc_monitor_choker、acc_hologram_ring、acc_translator_ear_clip）寫不出：被回報是場景道具狀態的 after，飾品沒有場景狀態（留在 gaps）。
0km-AP（2026-12-18）：這三件的場後代價（回報後門）使用者決定捨棄，gaps 的原因寫「已決定捨棄」；換臉戒的「算戴著 SKIN」寫 scene_passive 的 grants（['skin']；scene_skin 讀）。
有條件的（在某區、對某人、某種場合、每場一次）、親和、曝露度、成人場景的效果、防掃描、記號與 AI 敘事：不寫，
成「引擎寫不出」的缺口進 gaps（items.py 轉成 unresolved；class 是 engine-gap）。純 AI 敘事與記號（「AI 讀得到……」）不算缺口。
"""
from __future__ import annotations

import copy

DOC = 'docs/gear/ITEMS.md'
SEC = '7.2 節'

ENTRIES: dict[str, dict] = {}


def chk(skill: str, amount: int) -> dict:
    return {'check': {'skills': [skill]}, 'amount': amount}


def _put(item_id: str, sec: str, style: int = 0, effects=None, conceal=None, gaps=None, passive=None, sense=None) -> None:
    e: dict = {'style_value': style, 'basis': f'{SEC} {sec}', 'gaps': list(gaps or [])}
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
AFF = '被動效果五種沒有「親和」（親和只有橋與零件讀）'
EXPO = '曝露度只有服裝讀（item.exposure 只收 clothing）'
COND = '有條件的效果，被動效果五種的 check 只有基本功與標籤，沒有地點與對象的條件（ITEMS 2.13 節：條件不放寬成無條件）'

# ---- 頸（22）----
N = '頸'
_put('acc_leather_collar', N, 1)
_put('acc_neckerchief', N, 1)
_put('acc_barcode_cover_choker', N, gaps=[G('蓋住契約人後頸的光紋；別人細看要調查 DC 16 才看得出來', '遮蓋光紋是 LEWD_SYSTEM 7.1 節的功能，沒有被動效果的寫法')])
_put('acc_masterless_collar', N, gaps=[G('在蜂巢的屋頂與地下層，對野良的交涉 +1', COND)])
_put('acc_pheromone_collar', N, effects=[chk('seduce', 1)], gaps=[G('每場戰鬥一次，花 1 點行動點，近身的一個目標感載 +1d6（神經，對沒有橋的目標無效）', '飾品沒有「每場一次的行動」的欄位（item.use 是消耗品的用法）')])
_put('acc_contract_collar', N, gaps=[G('持約人的熟人與手下對你交涉 +1', COND)], passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_favorite', 'is': 'me'}]}})   # 持約人：近似成 scene_vs_favorite me（LEWD_SYSTEM 10.6 節）
_put('acc_bell_choker', N, 1, effects=[chk('stealth', -1)], passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_voice'}]}})
_put('acc_cowbell_collar', N, 1, passive={'opening': {'fit': 2, 'when': [{'kind': 'any', 'of': [{'kind': 'scene_vs_tag', 'tag': 'tg_curvy'}, {'kind': 'scene_vs_tag', 'tag': 'tg_beast'}]}]}})
_put('acc_posture_collar', N, effects=[chk('perform', 1)], passive={'opening': {'init': -5, 'fit': 2}})
_put('acc_monitor_choker', N, passive={'on': [{'at': 'heard', 'effect': {'fit': 2}}]}, gaps=[G('代價：夜鶯也收得到這條數據（被回報）', '已決定捨棄（使用者 2026-12-18，0km-AP）：只保留場景內效果，場後的回報後門不做')])   # 對方說話時契合 +2：被動的觸發 heard（0kn-S5；LEWD_SYSTEM 10.8 S）
_put('acc_oldport_pearl', N, 1, gaps=[G('社交的親和 +1', AFF)])
_put('acc_heart_lock_necklace', N, passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_favorite', 'is': 'me'}]}})   # 拿鑰匙的人：近似成 scene_vs_favorite me（LEWD_SYSTEM 10.6 節）
_put('acc_spiked_collar', N, 1, effects=[chk('intimidate', 1)])
_put('acc_port_cover_choker', N, gaps=[G('防掃描：頸上或後頸的一件義體掃描器讀不到', '防掃描 scan_block 是零件的鍵；飾品的被動效果沒有')])
_put('acc_cutproof_collar', N, gaps=[G('近戰打你時，要害的門檻 +2', 'mod crit_margin 的方向（攻擊者或被打的人）與「只對近戰」的條件沒有寫定，不猜')])
_put('acc_kunlun_yingluo', N, 1, gaps=[G('社交的親和 +1', AFF)])
_put('acc_nun_collar', N, 1)
_put('acc_lace_choker', N, 1)
_put('acc_dog_tag', N, 1)
_put('acc_hologram_bowtie', N, 1, gaps=[G('媒體的親和 +1', AFF)])
_put('acc_beads', N, gaps=[G('兩天內在星旗、孤星連一帶，拿一把換一頓吃的或一個小人情（用掉）', '一次性的換取與條件（地區與天數）沒有被動效果的寫法')])
_put('acc_big_gold_beads', N, 1, gaps=[G('野薔薇的人看到會讓你在外環公路搭一段便車（一次）', '一次性的免費移動沒有被動效果的寫法')])

# ---- 腿（13）----
L = '腿'
_put('acc_garter_stockings', L, 1, gaps=[G('曝露度照穿法 +0～1', EXPO)])
_put('acc_holster_leg_strap', L, conceal=1)
_put('acc_sheath_leg_band', L, gaps=[G('一把大小 1 的刀放在這裡算藏好；拔它不花行動點', '藏刀與拔刀不花行動點沒有被動效果的寫法（mod action_ap 要帶行動的標籤，「拔刀」不是引擎的行動）')])
_put('acc_injector_leg_band', L, gaps=[G('放一支藥。每場戰鬥一次，用這支藥不花行動點', '「每場一次」沒有被動效果的寫法')])
_put('acc_glow_fishnets', L, 1, gaps=[G('曝露度 +1', EXPO)])
_put('acc_collab_thigh_highs', L, 1, gaps=[G('媒體的親和 +1', AFF)])
_put('acc_ankle_bell_chain', L, 1, effects=[chk('stealth', -1)], passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_voice'}]}})
_put('acc_thigh_chain', L, 1, passive={'link_bonus': [{'part': 'legs', 'fit': 2}]})   # 用出時一次 → 近似成腿足的連接每回合 +2（H 類，LEWD_SYSTEM 10.6 節）
_put('acc_magnetic_thigh_band', L, 1)
_put('acc_emg_leg_band', L, effects=[{'mod': 'initiative', 'amount': 3}])
_put('acc_couture_garter_belt', L, 1, gaps=[G('社交的親和 +1', AFF), G('曝露度照穿法 +0～1', EXPO)])
_put('acc_tokkou_leg_wraps', L, 1)
_put('acc_hologram_leg_tattoo', L, 1, gaps=[G('一週後褪掉', '用完就沒的期限沒有被動效果的寫法')])

# ---- 通用：功能（13）----
F = '通用：功能'
_put('acc_wristwatch_board', F)
_put('acc_hair_clip_mic', F, gaps=[G('收音的素材（MEDIA 第 2 節）', '素材來源由 media 功能讀（0ej 之後的延伸單），被動效果沒有')])
_put('acc_brooch_camera', F, gaps=[G('錄影的素材，品質比錄影眼低一級', '素材來源由 media 功能讀（0ej 之後的延伸單），被動效果沒有')])
_put('acc_jammer_earring', F, gaps=[G('每場戰鬥第一個打你的快駭，你的防火牆 +2', '「每場第一個」是有條件的次數；mod firewall 沒有這種條件')])
_put('acc_cheer_wristband', F)
_put('acc_pass_ring', F)
_put('acc_translator_ear_clip', F, gaps=[G('和說另一種話的人交涉時不吃語言的虧', '語言沒有被動效果的寫法'), G('代價：崑崙存一份', '已決定捨棄（使用者 2026-12-18，0km-AP）：只保留場景內效果，場後的回報後門不做')])
_put('acc_anti_rec_ear_stud', F, gaps=[G('別人的收音素材錄不到你的聲音，只有雜訊', 'media 功能的寫法，被動效果沒有')])
_put('acc_medical_bracelet', F, gaps=[G('生命掉到一半以下時自動呼叫天使急救（要有會員）；替戴的人急救時醫療 +1', '條件（替戴的人急救時）與自動呼叫，被動效果沒有')])
_put('acc_shock_ring', F, gaps=[G('每場戰鬥一次，花 1 點行動點，近身的一個目標受到 1d6 電磁傷害', '飾品沒有「每場一次的行動」的欄位')])
_put('acc_shield_arm_band', F, gaps=[G('防掃描：一件大小 0.5 以下的東西扣在環的內側，掃描器掃不到', '防掃描 scan_block 是零件的鍵；飾品的被動效果沒有')])
_put('acc_streamer_bracelet', F, gaps=[G('媒體的親和 +1', AFF)])
_put('acc_hologram_ring', F, passive={'grants': ['skin']}, gaps=[G('穿著虛擬主播風格時風格 +1（有條件，值寫 0）', COND), G('代價：夜鶯看得到 SKIN 底下的臉', '已決定捨棄（使用者 2026-12-18，0km-AP）：只保留場景內效果（算戴著 SKIN 寫成 scene_passive 的 grants），場後的回報後門不做')])

# ---- 通用：風格與身分（17）----
S = '通用：風格與身分'
_put('acc_inari_charm', S)
_put('acc_clockwork_key', S, effects=[chk('sync', 1)])
_put('acc_light_pattern_patch', S, 1, gaps=[G('一週後褪掉', '用完就沒的期限沒有被動效果的寫法')])
_put('acc_couple_ring', S)
_put('acc_guild_bronze_badge', S, gaps=[G('穿著女僕風格時風格 +1（有條件，值寫 0）；在公會的店與緋櫻家政課面前，交涉 +1', COND)])
_put('acc_silver_cross', S, 1)
_put('acc_bell_hair_tie', S, 1)
_put('acc_gold_cufflinks', S, 1, gaps=[G('社交的親和 +1', AFF)])
_put('acc_tokkou_armband', S, 1, gaps=[G('特攻姬的地盤裡交涉 +1', COND)])
_put('acc_whiteglove_headpiece', S, 1)
_put('acc_replica_brooch', S, 1)
_put('acc_idol_hairpin', S, 1, gaps=[G('媒體的親和 +1', AFF)])
_put('acc_animated_beast_ear_hairband', S, 1, passive={'opening': {'fit': 2, 'when': [{'kind': 'scene_vs_tag', 'tag': 'tg_beast'}]}})
_put('acc_bunny_ear_hairband', S, 1)
_put('acc_coin_waist_chain', S, 1, gaps=[G('跳舞時表演 +1', COND)])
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
_put('acc_body_chain', P, 1, gaps=[G('曝露度 +1', EXPO)], passive={'opening': {'fit': 2}})


def fields_of(item_id: str) -> dict | None:
    e = ENTRIES.get(item_id)
    return copy.deepcopy(e) if e else None
