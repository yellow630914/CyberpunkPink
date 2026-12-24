"""機甲骨架的 `traits`、`links`、`desc`（0kq-XA2；items.py 的 do_mech_frame 讀這裡）。

起因：正式包 28 筆 mech_frame 沒有 `traits`、`desc`（ITEMS 14.2 節的「特性」欄從沒匯入），引擎已經讀特性（features/mech/traits.ts、copilot.ts、refit.ts、model.ts 的 links）。
使用者 2026-12-18「照建議補上」（dev/work/0kq-A.md「沒有標記但要讓使用者知道的」第二條；dev/work/0kq-XA2.md）。

出處：docs/gear/ITEMS.md 14.2 節表的「特性」欄（一個系列一列；同系列各級共用）。每一筆的出處進 mech_frame.src.json 的 `traits_basis`。

規則：
  traits  只寫引擎讀得到的招牌：tough、show、spirit、external_link、unstable、echo_takeover、open_deep、unhackable_frame（工單列的八個），
          加上同一欄寫了、引擎也讀的 overspec（拼裝機、試作零號；features/mech/refit.ts）與 twin_seat（雛；copilot.ts）。寫法同 DATA 7.6 節的範例：{ id, 參數 } 或 { 鍵: true }。
  links   「輕連結：連結量只算 1 台」→ links 1（鵲橋；features/mech/model.ts 的 links 欄）。
  desc    給玩家看的說明：「特性」欄的句子裡，引擎做得到的照抄（數值照欄位），做不到的刪掉（CLAUDE.md：說明和引擎不一致時改說明）。
          刪掉的句子與原因在下面 DROPPED，進 mech_frame.unresolved.json（class engine-gap），不猜、不補。
"""
from __future__ import annotations

DOC = 'docs/gear/ITEMS.md'
SEC = '14.2 節「特性」欄'

TOUGH = {'id': 'tough', 'per_battle': 1, 'effect': 'crit_to_hit'}   # DATA 7.6 節範例的寫法

# 系列 id → (traits, links, desc)
SERIES: dict[str, tuple[list, int | None, str]] = {
    'mf_mustang': ([TOUGH, {'unhackable_frame': True}], None,
                   '星旗的機甲，橄欖綠的機身，機鼻上畫著機師自己。耐操：每場一次，機體受到的重創改成一次普通的命中。沒有晶片的槽，機體本身駭不了。'),
    'mf_m_40_wartime_type': ([], None, '蕾絲戰爭時的舊型號，已經停產了。孤星連的排長手上的就是這一具。'),
    'mf_valkyrie': ([], None, '輕型、偏暴露的外骨骼，名字從緋櫻的徵兵廣告來。授權鎖：更換的零件只吃緋櫻自己的牌子。'),
    'mf_idol_warrior_mech': (['show', 'open_deep'], None,
                             '戰姬事業部的機甲，有官方塗裝。公演：被直播時，命中與豁免 +2。開場深檔：敵方機師啟動的那一回合直接開到深檔，不算換檔。授權鎖：零件只吃緋櫻自己的牌子。V 級的花冠是中心位專用，有名字，不賣。'),
    'mf_sword': (['spirit'], None,
                 '機甲裡有一個器靈（劍靈人設的陪伴 AI）：機甲的武器命中 +1，每回合第一次換彈不花行動點。潛網者對它快駭可以鎖住一件武器一回合。器靈要訂閱：每週付骨架價的 3%，沒付成時命中加值與換彈都不算。'),
    'mf_paladin': (['external_link'], None,
                   '黑泉私兵的重型外骨骼，白色的板甲上漆著紋章。外接鏈路：回灌固定 10%，不看檔位，只能開淺檔與標準檔，鏈路駭不了。重：持續固定 4 回合，每回合只多回 1 點行動點。'),
    'mf_magpie_bridge': ([], 1, '給無人機用的機甲，背上是兩座無人機架。輕連結：連結量只算 1 台（一般的機甲算 2 台）。'),
    'mf_jury_mech': (['unstable', 'overspec'], None,
                     '熔爐用墳場撿來的骨頭焊起來的，三具殘骸拼成一具也常見。過頭：可以裝高一級的零件，超規不必檢定。不穩：回灌固定 35%，機甲武器擲出自然 1 時，那件武器這一場炸掉不能用；每次啟動機師沉溺 +2。'),
    'mf_itasha_armor': ([], None, '社團把喜歡的角色畫滿整具機甲，是最便宜的一款。'),
    'mf_salvager': (['echo_takeover'], None,
                    '墳場的拾荒者從殘骸裡拼出來的。殘響：核心裡還有殘骸的同步。每場啟動時擲一顆 d6：1 時殘響接手一個回合（機甲自己打最近的敵人，不聽機師的），6 時持續 +1 回合。'),
    'mf_proto_zero': (['overspec'], None, '社團的實驗機，兩個掛點自己挑。超規：每個槽都收高一級的零件。'),
    'mf_old_seven': ([], None, '喬的七號機：二〇四六年留在緋夜港機庫的 M-40 排長機，黛比從星旗的報廢單上買回來，花了半年修好。灰綠色，機鼻上什麼也沒畫。'),
    'mf_chick': (['show', 'open_deep', 'twin_seat'], None,
                 '戰姬事業部給候補生練習用的機甲，白殼沒有塗裝，肩上漆著真白的候補生編號。公演：被直播時，命中與豁免 +2。開場深檔：敵方機師啟動的那一回合直接開到深檔，不算換檔。授權鎖：更換的零件只吃緋櫻自己的牌子。雙座：練習機有教官的副座，副駕用副武器只花 1 點行動點。'),
}

# 「特性」欄裡刪掉的句子：（系列 id, 原句, 原因）。引擎做不到、或不確定做得到，都不放進說明。
DROPPED: list[tuple[str, str, str]] = [
    ('mf_m_40_wartime_type', '戰時零件：受到電磁傷害時，機甲停一回合（那一回合機師照常行動，機甲的武器與行動點加值不能用）', '沒有「電磁傷害停機一回合」的機制（電磁只讓回灌升一檔）'),
    ('mf_valkyrie', '機師的身體有一大半露在外面：啟動期間機師的風格照算', '沒有「機甲啟動期間機師的風格照算」的讀取處'),
    ('mf_valkyrie', '同步的加成較高：檔位給的檢定加值多 1（深 +3、全 +5）', '沒有骨架層級的同步加成欄位'),
    ('mf_valkyrie', '授權鎖：沒解鎖的骨架只認登記在案的機師', '授權鎖只做「零件只吃同牌子」（mech rules 的 locked_brands）；沒有「只認登記機師」，說明改成只寫做得到的那一句'),
    ('mf_idol_warrior_mech', '殘響：深檔以上每場第一次過載時，機師聽得見前任的聲音（劇情用，沒有數值）', '沒有數值也沒有機制，不放在說明（避免像是有效果）'),
    ('mf_idol_warrior_mech', '開場深檔：己方機師啟動時直接開深檔、不算換檔', 'open_deep 只替敵方機師做（features/mech/traits.ts：己方由駕駛的介面決定）；說明只寫敵方'),
    ('mf_sword', '資料回傳崑崙', '零件特性 data_return 沒有讀取處，機甲層級也沒有'),
    ('mf_paladin', '外接鏈路：用頭盔接同步，不經過橋；沒有橋的人也開得動（同步這一項基本功照算）', '只確定回灌固定 10%、檔位上限壓到標準、鏈路駭不了；「沒有橋也開得動」沒有逐項核對，不放在說明'),
    ('mf_magpie_bridge', '啟動時可以放出一台無人機，不花行動點；啟動期間指揮無人機命中 +1', '沒有對應的讀取處'),
    ('mf_itasha_armor', '怪癖：啟動時場上的觀看數 +3，所有人都看著你；同步 1 級就開得動', '沒有骨架層級的「觀看數」或「同步需求」讀取處'),
    ('mf_proto_zero', '怪癖：每場第一次換檔時擲一顆 d6，1 時燒掉一件輔助槽的零件（戰後要換）', '沒有對應的讀取處'),
    ('mf_old_seven', '戰時零件拆掉了：電磁傷害照樣加倍；沒有鎖：序號被喬銼掉，沒有授權鎖也沒有遠端，星旗駭不到它', '沒有對應的讀取處（沒有 unhackable_frame 的寫法，規格也沒寫駭不了）'),
    ('mf_chick', '乾淨的核心：只有真白自己的同步，沒有前任的殘響；授權鎖被她拆了，零件不挑牌子', '沒有對應的讀取處（雛的牌子不在 locked_brands 裡，零件本來就不挑）'),
]


def fields_of(series_id: str) -> dict | None:
    """回要寫進骨架的 { traits?, links?, desc }；沒有這個系列回 None。"""
    row = SERIES.get(series_id)
    if not row:
        return None
    traits, links, desc = row
    out: dict = {'desc': desc}
    if traits:
        out['traits'] = [dict(t) if isinstance(t, dict) else t for t in traits]
    if links is not None:
        out['links'] = links
    return out
