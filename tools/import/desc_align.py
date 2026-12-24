"""說明文字對齊實作（工單 0ib；原 0eu）。

設計書的說明寫得比引擎做的多：句子裡的數字或效果引擎沒有，玩家讀了會以為有。這裡不改設計書，在匯入時用下面的置換表把「引擎沒做的那一句」
換成引擎真的做的（或拿掉）。每一筆留下原文與出處（blueprint.src.json／item.src.json 的 desc_aligned），引擎補上之後（0ic）把那一筆從表裡刪掉即可還原。

依據（引擎現況）：
  快駭  data/rules/battle_statuses.json 與 features/hack：white_noise 只打目標一人（1d6；III 1d6＋2；IV 2d6）、resonance 1d6（IV 2d6），沒有「每層餘韻再加」。
        （0km-W6 起 blind、lock_gun、joint_jam、downclock、cut_dose、mark 的效果碼接上新狀態 S23～S31，說明與引擎一致，這幾筆置換已刪掉。）
  武器  沒有卡彈機制（沒有人讀「卡彈」）；沒有搜身機制。
  服裝  items 的「重量」引擎不讀（只有 weight 欄位），說明裡的「重量 ±N」不是效果。
沒有對得上實作的（forget、lure、disarm、loop_camera、false_alarm、push_gear、載具的筆記、it_ration_day 等）不動，列在工單 dev/work/0ib-items-content.md「說明與實作還對不上」。
"""
from __future__ import annotations

import re

# (種類, id, 原文裡的一句, 換成什麼, 為什麼)
SWAPS: list[tuple[str, str, str, str, str]] = [
    ('quickhack', 'cs_white_noise', '敵方相鄰兩格裡的人各受 1d6 感載。檢定擲一次，分別對每個人的防火牆。III：各 1d6＋2。IV：各 2d6', '目標受 1d6 感載。III：1d6＋2。IV：2d6', 'by_grade 只打目標一人'),
    ('quickhack', 'cs_resonance', '，他身上每有一層餘韻再 +2。III：每層 +3。IV：基礎改成 2d6', '。IV：2d6', '沒有「每層餘韻再加」'),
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
    # ---- 工單 0mg（dev/reports/verify/V-C10.md；每一筆註解是條目編號） ----
    ('item', 'it_fake_id', '一次性／淺層／深層', '用來冒充別人的一份假身分。', 'C10-010：效果欄的內部分級不是說明'),
    ('item', 'acc_guild_bronze_badge', '只賣給公會的人。', '', 'C10-011：服飾店抽得到'),
    ('item', 'acc_tokkou_armband', '只有特攻姬認的人拿得到。', '', 'C10-011：服飾店抽得到'),
    ('item', 'it_toy_tentacle_gel', '每週營養劑 20', '每次用出花營養劑 20', 'C10-012：mount.upkeep_per_use 每用出一次收一次'),
    ('item', 'it_toy_living_tentacle', '每週營養劑 40', '每次用出花營養劑 40', 'C10-012：同上'),
    ('item', 'it_toy_tentacle_tank', '每週營養劑 120。', '', 'C10-013：沒有保養欄位'),
    ('construct', 'cs_spam_flooder_3', '。III 級起（深檔以上）：掃射的壓制同時打到相鄰的一格', '', 'C10-014：沒有範圍'),
    ('construct', 'cs_spam_flooder_4', 'III 級起（深檔以上）：掃射的壓制同時打到相鄰的一格。', '', 'C10-014：沒有範圍'),
    ('construct', 'cs_holy_shield_2', '重：防護 5 以上，SKIN 的風格值 −1，戰鬥每回合追蹤度多 +1', '黑泉的防護構裝。', 'C10-015：II 級防護 4，沒有追蹤度，風格值也不讀'),
    ('construct', 'cs_holy_shield_3', 'SKIN 的風格值 −1，', '', 'C10-015：沒有風格欄位'),
    ('construct', 'cs_holy_shield_4', 'SKIN 的風格值 −1，', '', 'C10-015：沒有風格欄位'),
    ('blueprint', 'wpn_plasma_sword_knight', '黑泉不賣，只會從騎士身上掉下來。', '市面上偶爾流出一把。', 'C10-019：槍店與黑市會上架，沒有掉落'),
    ('blueprint', 'wpn_plasma_sword_lord', '黑泉不賣，只會從騎士身上掉下來。', '市面上偶爾流出一把。', 'C10-019：同上'),
    ('blueprint', 'cyb_all_lined_up', '裝在腦裡', '裝在左眼裡', 'C10-020：部位是左眼'),
    ('blueprint', 'arm_costume_2', '組裝時指定要扮的角色，風格就會照那個角色，適合角色扮演。', '適合角色扮演的戲服。', 'C10-021：組裝沒有指定角色的選項'),
    ('blueprint', 'arm_costume_3', '組裝時指定要扮的角色，風格就會照那個角色，適合角色扮演。', '適合角色扮演的戲服。', 'C10-021：同上'),
    ('blueprint', 'arm_modded_1', '，組裝時可以選短版或露版，露版是成人向', '', 'C10-021：組裝沒有版型選項'),
    ('blueprint', 'arm_modded_2', '，組裝時可以選短版或露版，露版是成人向', '', 'C10-021：同上'),
    ('blueprint', 'arm_honey_tailor_1', '，組裝時可以選開版，把開的那一側露出來', '', 'C10-021：同上'),
    ('blueprint', 'arm_honey_tailor_2', '，組裝時可以選開版，把開的那一側露出來', '', 'C10-021：同上'),
    ('blueprint', 'arm_honey_tailor_3', '，組裝時可以選開版，把開的那一側露出來', '', 'C10-021：同上'),
    ('item', 'it_quest_cockpit_log', '那一條線只拿它證明核心還活著，之後的線才讀。沒有數值', '', 'C10-035：寫給做資料的人的註記'),
    ('item', 'it_quest_b2_culture_log', '（QUESTS `fc_nectar` 的「洩密」結局帶出來；牌庫的用法由那一條線寫）。沒有數值', '。', 'C10-035：同上'),
    ('item', 'it_quest_oldnet_map', '沒有數值', '', 'C10-035：同上'),
    ('item', 'it_soda_can', '，沒有數值', '', 'C10-035：同上'),
    ('item', 'it_beer_can', '，沒有數值', '', 'C10-035：同上'),
    ('item', 'it_coffee_can', '，沒有數值', '', 'C10-035：同上'),
    ('item', 'it_quest_service_sheet_copy', '（QUESTS `fx_chihaya` 的「千早離開」結局；`fx_chihaya_secret` 或 `fx_chihaya_list_pc` 時給人看，不用檢定）', '', 'C10-035：同上'),
    ('item', 'it_noise_pack', '（灰掉，原因「這裡沒有追蹤度。」）', '', 'C10-035：同上'),
    ('item', 'it_toy_kikkou_rope_harness', '穿出門照規則 5。', '', 'C10-036：遊戲裡沒有編號的規則'),
    ('item', 'it_toy_egg_panties', '穿出門照規則 5。', '', 'C10-036：同上'),
    ('item', 'acc_kunlun_yingluo', '（AI 敘事）', '', 'C10-037：寫給做資料的人的註記'),
    ('item', 'acc_lace_choker', '（AI 敘事）', '', 'C10-037：同上'),
    ('item', 'acc_dog_tag', '（AI 敘事）', '', 'C10-037：同上'),
    ('item', 'acc_inari_charm', '在櫻町，特攻姬對你的第一印象好一點（AI 敘事與好感的起點）。', '特攻姬認得這個御守。', 'C10-037：第一印象的加成沒有做'),
    ('item', 'acc_silver_cross', '黑泉的地盤裡，私兵不會先對你開槍（AI 敘事）。', '黑泉的人認得這枚十字。', 'C10-037：不先開槍沒有做'),
    ('item', 'acc_heart_lock_necklace', '；AI 讀得到「誰拿著這把鑰匙」', '', 'C10-037：同上'),
    ('item', 'acc_beads', '記號：AI 讀得到你去過串珠夜。', '串珠夜的紀念品。', 'C10-037：同上'),
    ('item', 'acc_couple_ring', '沒有數值；AI 讀得到「這兩個人是一對」。', '兩個人戴同款，看得出是一對。', 'C10-037：同上'),
    ('item', 'acc_animated_beast_ear_hairband', '，AI 讀得到你的心情', '', 'C10-037：同上'),
    ('item', 'it_toy_lipstick', '（AI 敘事）', '', 'C10-037：同上'),
    ('item', 'it_toy_photosensitive_tattoo_pen', '（AI 敘事）', '', 'C10-037：同上'),
    ('item', 'it_toy_subdermal_brand', '（改造師拿掉要 300），AI 讀得到「他是誰的」', '', 'C10-037、055：拿掉的價錢沒有做'),
    ('quickhack', 'cs_push_gear', '。機甲的讀法見下面「機甲的快駭」', '', 'C10-038：遊戲裡沒有「下面」'),
    ('construct', 'cs_support_window_1', '回報後門同上', '回報後門：在夜鶯的子網裡，戰鬥每回合追蹤度多 +1', 'C10-039：「同上」是表格的寫法'),
    ('construct', 'cs_support_window_2', '回報後門同上', '回報後門：在夜鶯的子網裡，戰鬥每回合追蹤度多 +1', 'C10-039：同上'),
    ('construct', 'cs_support_window_3', '回報後門同上', '回報後門：在夜鶯的子網裡，戰鬥每回合追蹤度多 +1', 'C10-039：同上'),
    ('construct', 'cs_support_window_4', '回報後門同上', '回報後門：在夜鶯的子網裡，戰鬥每回合追蹤度多 +1', 'C10-039：同上'),
    ('item', 'wear_wine_steel_boned_corset', '風格 +1；腰收細：風格 +1 只在外面看得到時算。', '風格 +2；腰收細。', 'C10-050：風格值固定 2'),
    ('item', 'drug_water_lily', '只在戰鬥外用：下在飲料裡或噴在臉上', '下在飲料裡或噴在臉上的藥。', 'C10-051：沒有使用的效果'),
    ('item', 'it_nutrient_premium', '生體件成長時可以指定新屬性的方向', '給生體件用的高級營養劑。', 'C10-051：同上'),
    ('item', 'it_ration_day', '一天的飯。連著兩週只吃糰糧：定力 +1，衝動事件少一些', '一天的飯。', 'C10-051：同上'),
    ('item', 'tool_jumper_cable', '從實體的資料埠潛入，不走無線：這次潛入追蹤度從 −5 開始（最低 0），每次快駭的追蹤度少 1。身體要待在資料埠旁', '接實體資料埠用的線。', 'C10-051：同上'),
    ('item', 'tool_relay', '放在現場（1 點行動點）。你在現實的快駭，目標只要中繼器看得到就打得到。夜鶯的回報後門照算', '放在現場用的中繼器。', 'C10-051：同上'),
    ('item', 'tool_drone_repair_kit', '戰後不回工作台，修好一台被擊落的無人機：機械 DC 13，工具 +2。一包用 3 次', '修無人機用的維修包。', 'C10-051：同上'),
    ('item', 'it_script_loop_camera_1', '。現實：一台攝影機重播十秒前的畫面一個場景，那台攝影機看守的區域隱匿檢定 +2', '', 'C10-052：現實沒有這個用法'),
    ('item', 'it_script_loop_camera_2', '。現實：一台攝影機重播十秒前的畫面一個場景，那台攝影機看守的區域隱匿檢定 +2', '', 'C10-052：同上'),
    ('item', 'it_script_false_alarm_1', '。現實：讓剛觸發的一個警報不響，這一次警戒不上升；戰鬥中，敵人的「呼叫增援」晚一回合到', '', 'C10-052：同上'),
    ('item', 'it_script_false_alarm_2', '。現實：讓剛觸發的一個警報不響，這一次警戒不上升；戰鬥中，敵人的「呼叫增援」晚一回合到', '', 'C10-052：同上'),
    ('item', 'it_script_resonance_2', '一個敵人受 1d6 感載', '一個敵人受 2d6 感載', 'C10-053：II 級加強'),
    ('item', 'it_script_reveal_2', '失效到他的下一回合結束', '失效兩回合，這段時間躲不回去', 'C10-053：II 級加強'),
    ('item', 'acc_magnetic_nipple_chain', '成人場景裡別人用手接你的胸時，用出時契合 +2。', '', 'C10-054：不生效'),
    ('item', 'acc_pass_ring', '，碰一下就開', '', 'C10-054：不生效'),
    ('item', 'it_toy_good_boy_collar', '主動權在對方手上的回合，你用迎合時契合 +2。', '', 'C10-055：不生效'),
    ('item', 'it_toy_haptic_gloves', '這一場你每回合第一次用手建立連接，用出時對方再 +1d3。', '', 'C10-055：不生效'),
    ('item', 'it_toy_tentacle_gloves', '你的一隻手這一場算「觸手」部位（不多一個部位），滿足「纏身」。這隻手建立的第一條連接，用出時契合 +2。', '', 'C10-055：不生效'),
    ('item', 'it_toy_tracker_collar', '成人場景裡他開場主動權 +10。', '', 'C10-055：不生效'),
    ('item', 'it_toy_tracker_collar', '，換契合 +2', '', 'C10-055：不生效'),
    ('item', 'it_toy_inhaled_sense_amp', '濃度算藥：每次成癮 +10（4.1 節）。', '', 'C10-055：不生效'),
    ('item', 'it_toy_bondage_tape', '；貼在口上時是「說不出」的狀態', '', 'C10-055：不生效'),
    ('item', 'it_toy_smart_chastity_belt', 'App 上設一個時間，或由拿鑰匙的人解。', '由拿鑰匙的人解。', 'C10-055：不生效'),
    ('item', 'it_toy_sense_share_net', '每回合有人高潮時，其他人感載各 +1d3。', '', 'C10-055：不生效'),
    ('item', 'it_toy_group_cast_headphones', '這一場你說話時，這一圈的每個人都算對象，契合各自算。', '戴上：這一圈的人，契合各 +2。', 'C10-055：照實際的效果寫'),
    ('quickhack', 'cs_blind', '。IV：失效兩回合，而且他的武器上的瞄具一起失效，所以沒有義眼、只靠瞄具的人也打得到', '', 'C10-056：瞄具失效沒有做'),
    ('quickhack', 'cs_cut_dose', '。IV：這段時間隊友對他用的冷卻與除錯也沒有效果', '', 'C10-056：IV 那句移到基本說明'),
    ('quickhack', 'cs_cut_dose', '戰鬥藥的效果也暫停', '戰鬥藥的效果也暫停，隊友對他用的冷卻與除錯也沒有效果', 'C10-056：同上，I 級起就有效'),
    ('quickhack', 'cs_joint_jam', '卡住目標的一件義肢一回合。卡住的是義腿時，他不能換位；卡住的是義臂時，他的射擊、近戰與換彈各多花 1 點行動點。III：卡兩回合。IV：兩件義肢一起卡。', '卡住目標的義腿一回合，他不能換位。III：兩回合。IV：義臂一起卡，射擊、近戰與換彈各多花 1 點行動點。', 'C10-057：I～III 只卡得到義腿'),
    ('blueprint', 'arm_spidersilk_sealed_suit_3', '要靠每週的營養劑養著。', '', 'C10-058：沒有保養費'),
    ('blueprint', 'arm_spidersilk_sealed_suit_4', '要靠每週的營養劑養著。', '', 'C10-058：同上'),
    ('blueprint', 'arm_work_coverall_1', '，風格不會因為弄髒而掉', '', 'C10-059：沒有弄髒的機制'),
    ('blueprint', 'arm_work_coverall_2', '，風格不會因為弄髒而掉', '', 'C10-059：同上'),
    ('item', 'it_toy_paradise_lock', '；〔契約支配〕關閉時只剩鎖', '', 'C10-066：寫給設計者的註記'),
    ('item', 'acc_contract_collar', '〔契約支配〕關閉時只剩標記與定位。', '', 'C10-066：同上'),
    ('blueprint', 'cyb_seedbed_bloom', '，它是一條任務線的起點', '', 'C10-069：寫給設計者的註記'),
    ('blueprint', 'cyb_seedbed_fruit', '，它是一條任務線的起點', '', 'C10-069：同上'),
]

_WEIGHT = [(re.compile(r'重量 [+−\-]\d，'), ''), (re.compile(r'；重量 [+−\-]\d'), ''), (re.compile(r'，重量 [+−\-]\d'), '')]


# ---- 工單 0mg：服裝的小屬性（C10-007、008、033、034） ----
# 服裝只有風格、曝露度、藏匿量、護甲、透明、長外套生效；效果欄寫的其他數字引擎不讀（使用者 2026-12-23 第 7 題：刪掉）。
_CLOTH_DEAD = re.compile(
    r'^(隱匿 [+−]\d|社交 [+−]\d|媒體 [+−]\d|(夜裡|暗處)隱匿 −\d|認出你的臉 −\d|掃不到|防掃描|每週保濕|跳舞不扣|沙塵、強光、高溫不扣|耐髒'
    r'|只算聽的感知 \+\d|感知類 \+\d|擋吸入的毒與窒息|醫療包不佔快取格|戴著的人看出去察覺 −\d|靴：重量 \d|大小 \d 以下的東西掃不到'
    r'|屏蔽襯裡：.*|鞋底發光：夜裡隱匿 −\d|鞋底不出聲：.*|走起來會響：.*|一動就響：.*|晶片可以被駭|夜鶯的回報後門'
    r'|在露露餐館打工時檢定 \+\d|樓梯、碎石地與戰鬥中|反應的檢定 −\d|換位多花 \d 點行動點|穿短裙時下身的曝露度 −\d|最少到 \d)$')


def _clean_clothing(eid: str, desc: str) -> str:
    head, sep, rest = desc.partition('。')
    if not sep or not rest:
        return desc
    rest = rest.rstrip('。').replace('戴著的人看出去，察覺', '戴著的人看出去察覺')
    rest = rest.replace('護甲 1（設計圖）', '護甲 1').replace('連頭巾，佔頭部', '連頭巾')
    segs = []
    for seg in rest.split('；'):
        if _CLOTH_DEAD.match(seg):
            continue
        toks = [t for t in seg.split('，') if not _CLOTH_DEAD.match(t)]
        if toks:
            segs.append(re.sub(r'：(迴避 −\d|用手的技術檢定 −\d)$', '', '，'.join(toks)))
    if eid == 'wear_neon_clear_raincoat' and '藏匿量 3' in segs:   # C10-008：扣上也不蓋住底下，藏匿量是 0
        segs.remove('藏匿量 3')
    if '合法性：登記' in segs and '登記' in segs:   # C10-033：重複
        segs.remove('登記')
    return head + '。' + ('；'.join(segs) + '。' if segs else '')


# C10-027：劇情物件與假身分在建角不能選（沒寫 creation: false 的 1～2 級消耗品會出現在建角目錄）
_NOT_AT_CREATION = ('it_fake_id', 'it_quest_cockpit_log', 'it_quest_b2_culture_log', 'it_quest_service_sheet_copy', 'it_quest_admin_credential', 'it_quest_oldnet_map')

# C10-061：玩家拿得到（任務、事件、戰敗給的）而沒有任何數值、特性、效果的零件。ITEMS.md 寫的效果引擎沒有現成的鍵可以照樣做，先寫一句說明。
_MEMENTO_PARTS = ('part_resignation_letter', 'part_cracked_voice', 'part_kotori_lens', 'part_kotori_drone', 'part_nightlight', 'part_unclasped_ring', 'part_one_breath', 'part_sweet_tooth', 'part_lattice_window', 'part_purge_list', 'part_stitching', 'part_blank_field', 'part_stitch_probe', 'part_moonlight', 'part_fitting_mirror', 'part_relief_valve', 'part_hem_tug', 'part_cultured_muscle_manifold_bloom_prototype', 'part_soft_wall_club_quirk', 'part_default_value')

# 工單 0mg（V-C10 061 甲）：這兩件寫好的效果，有現成的鍵可以原樣轉寫（ITEMS.md 的「說明：」句）；其餘的照乙寫紀念用
_PART_EFFECTS = {
    'part_last_unsubscribe_button': {'effects': [{'check': {'skills': ['composure'], 'tags': ['resist_lure']}, 'amount': 2}]},   # 抵抗蠱惑的定力 +2（「掙脫 +2」沒有鍵）
    'part_seventh_clockwork': {'stats': {'skill_sync': 2}},   # 同步 +2（切換面具不花行動點、隔天定力 −1 沒有鍵）
}


# ---- 工單 0mg：成人道具的「基準」改寫成實際的數字（C10-046；照那一件的 scene） ----
def _toy_numbers(desc: str, scene: dict) -> str:
    use = scene.get('on_use') or {}
    die = use.get('their_load')
    if isinstance(die, list):   # 多出來的那一顆在句子裡另外寫「對方再 +1d3」
        die = die[0]
    link = scene.get('link') or {}
    base = f"對方感載 +{die}，契合 +{use.get('fit')}"
    tick = f"每回合對方感載 +{link.get('their_load')}" + (f"，契合 +{link['fit']}" if link.get('fit') else '')
    d = desc.replace('沒有用出的基準', '沒有用出的效果')
    d = d.replace('用出：兩個人各基準', f"用出：兩個人的感載各 +{die}，契合 +{use.get('fit')}")
    d = d.replace('連接：兩條，各基準', f"連接：兩條，每回合各 +{link.get('their_load')}")
    d = d.replace('連接：基準（夾著的熱）', f'連接（夾著的熱）：{tick}')
    d = d.replace('連接：基準', f'連接：{tick}')

    def one(m):   # 「基準」之後同一句裡的「契合 +N」已經算進 scene 的 fit
        return base + re.sub(r'，契合 \+\d+', '', m.group(1))

    return re.sub(r'基準((?:，(?:對方再 \+\d+d\d+|契合 \+\d+|主動權 \+\d+))*)', one, d)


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
    by = {k: {e['id']: e for e in c.out.get(k, [])} for k in ('quickhack', 'item', 'construct')}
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
    for e in c.out.get('item', []):
        d = e.get('desc') or ''
        new, why = d, ''
        if e['id'].startswith('wear_'):
            new, why = _clean_clothing(e['id'], d), '服裝的小屬性不生效（C10-007、008、033、034）'
        elif '基準' in d and e.get('scene'):
            new, why = _toy_numbers(d, e['scene']), '「基準」改寫成實際的數字（C10-046）'
        if new != d:
            c.src['item'].setdefault(e['id'], {}).setdefault('desc_aligned', []).append({'was': d, 'now': new, 'why': why, 'doc': '工單 0mg'})
            e['desc'] = new
    for e in c.out.get('item', []):
        if e['id'] in _NOT_AT_CREATION:
            e['creation'] = False
    for e in c.out.get('part', []):
        if e['id'] in _PART_EFFECTS:
            e.update(_PART_EFFECTS[e['id']])
        elif e['id'] in _MEMENTO_PARTS:
            e['desc'] = '紀念用的東西，裝上沒有數值效果。'
            e['no_shelf'] = True   # 紀念品不進商店的零件貨架（使用者 2026-12-23：商店賣零件）
        if 'price' not in e:
            e['no_shelf'] = True   # 設計書沒定價的獨一無二的零件：載入時會補暫定價，不寫就會被當成普通貨上架
    for k in ('part', 'blueprint'):   # C10-044：零件與設計圖名字的半形間隔號統一成「・」
        for e in c.out.get(k, []):
            if '·' in (e.get('name') or ''):
                e['name'] = e['name'].replace('·', '・')
    return miss
