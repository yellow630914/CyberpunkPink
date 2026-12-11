"""正式局的怪癖 `quirk`（工單 0ib；原 0et）。

ITEMS 沒有怪癖表，規格只有散文：
  CYBERWARE 第 2.1 節  併發症：一筆小缺陷（quirk），裝在那件義體上，要請診所處理才拿得掉。
  CYBERWARE 第 5 節    殘響：前一個使用者的感官記憶沒洗乾淨；偶爾閃回；機制上是一個隨機的小特質，可能好可能壞，有時是任務線索。
  CRAFTING 第 4 節     二手：可能有瑕疵（flaw）；同人：帶一個怪癖（好壞都有）。
  CRAFTING 第 5.5 節   怪癖照代價算：小麻煩（卡彈、保養、授權鎖、資料回傳這類）退 0.5 格，命中 −1 之類的退 1 格；一件最多退 1 格。
規格只給種類與份量，沒有任何一筆的名字、數字：以下每一筆都是 **暫定**（內容照上面的份量擬，平衡在另一個工作階段做）。
接線：殘響（pool used）— features/cyberware/used.ts；併發症（pool complication）— surgery.ts；瑕疵、怪癖（pool flaw、doujin）— craft/assemble.ts。
零件特性 `quirk`（27 個零件）與拼裝橋的「一個隨機怪癖」還沒有人讀（盤點第 22 項；0ic）。
"""
from __future__ import annotations

DOC = 'docs/gear/CYBERWARE.md 第 2.1、5 節；docs/gear/CRAFTING.md 第 4、5.5 節'
SEC = '暫定（規格只給種類與份量）'

CY = ['cyberware']
ALL = ['weapon', 'armor', 'cyberware']


def _chk(skill: str, n: int) -> dict:
    return {'check': {'skills': [skill]}, 'amount': n}


# (id, name, desc, kind, applies, pool, stats, effects)
ENTRIES: list[tuple] = [
    # ---- 殘響（二手的義體件；好壞都有，也有純線索）----
    ('cx_echo_footsteps', '別人的腳步聲', '偶爾閃回前一個人的腳步聲，節奏很穩。', 'echo', CY, ['used'], None, [_chk('stealth', 1)]),
    ('cx_echo_lullaby', '陌生的哼歌', '安靜的時候腦子裡會冒出一段沒聽過的旋律，出奇地讓人定下來。', 'echo', CY, ['used'], None, [_chk('composure', 1)]),
    ('cx_echo_street_map', '舊地圖', '前主人走熟的街區，你也莫名認得幾條小巷。', 'echo', CY, ['used'], None, [_chk('streetwise', 1)]),
    ('cx_echo_hum', '耳鳴', '一陣一陣的高頻聲，睡前特別明顯。', 'echo', CY, ['used'], None, [_chk('investigate', -1)]),
    ('cx_echo_flinch', '殘留的反射', '有人靠近背後時，這件義體會自己縮一下。', 'echo', CY, ['used'], None, [_chk('composure', -1)]),
    ('cx_echo_stage_fright', '空蕩的觀眾席', '站到人前，會閃回一片沒有人的座位。', 'echo', CY, ['used'], None, [_chk('perform', -1)]),
    ('cx_echo_last_night', '最後一晚', '偶爾閃回一個雨夜與一扇沒關的門。沒有任何數字；這條手臂的前主人是怎麼死的，也許有人想知道。', 'echo', CY, ['used'], None, None),
    ('cx_echo_warm', '別人的體溫', '手心偶爾發熱，像剛握過誰的手。', 'echo', CY, ['used'], None, [_chk('seduce', 1)]),
    # ---- 併發症（黑診所留下的小缺陷）----
    ('cx_comp_ache', '陰雨痠痛', '接面處在濕冷的天氣會隱隱作痛。', 'complication', CY, ['complication'], None, [_chk('athletics', -1)]),
    ('cx_comp_itch', '接面發癢', '傷口收得不乾淨，常常癢得分心。', 'complication', CY, ['complication'], None, [_chk('composure', -1)]),
    ('cx_comp_twitch', '偶發抽動', '神經接得有點緊，情緒一上來就會輕輕抽動。', 'complication', CY, ['complication'], None, [_chk('firearms', -1)]),
    ('cx_comp_noise', '運轉噪音', '安靜的地方聽得到它在轉。', 'complication', CY, ['complication'], None, [_chk('stealth', -1)]),
    ('cx_comp_scar', '粗糙的縫線', '縫合的痕跡很明顯，要穿高領才遮得住。', 'complication', CY, ['complication'], None, [_chk('seduce', -1)]),
    ('cx_comp_sore', '術後敏感', '那個部位比平常更怕碰。', 'complication', CY, ['complication'], None, [{'mod': 'load_taken_pct', 'amount': 5}]),
    # ---- 瑕疵（二手、組裝失敗、排異；帶一個小缺陷）----
    ('cq_loose', '鬆動', '有個接點沒咬緊。', 'flaw', ALL, ['flaw'], {'hit': -1}, None),
    ('cq_squeaky', '吱吱響', '每次動作都有一聲輕響。', 'flaw', ALL, ['flaw'], None, [_chk('stealth', -1)]),
    ('cq_heavy_feel', '手感沉', '重心偏一點，用久了手腕會累。', 'flaw', ['weapon', 'armor'], ['flaw'], None, [_chk('athletics', -1)]),
    ('cq_dull_feel', '回饋遲鈍', '感覺回傳慢半拍。', 'flaw', CY, ['flaw'], None, [_chk('investigate', -1)]),
    ('cq_warm_up', '要暖機', '剛開始用的時候不太順。', 'flaw', ALL, ['flaw'], None, [_chk('piloting', -1)]),
    ('cq_rough_seam', '接縫粗', '拼接處不平，摩擦得到處發紅。', 'flaw', ['armor', 'cyberware'], ['flaw'], None, [_chk('composure', -1)]),
    # ---- 同人的怪癖（好壞都有；社團的脾氣）----
    ('uq_squeak', '會作響', '它在口袋裡會輕輕作響。', 'quirk', ALL, ['doujin'], None, [_chk('stealth', -1)]),
    ('uq_lucky_charm', '社團的幸運符', '做的人在裡面刻了一個小記號，帶著它莫名順利。', 'quirk', ALL, ['doujin'], None, [_chk('negotiate', 1)]),
    ('uq_glow', '會發微光', '暗處會透出一點淡淡的光，很好看，也很顯眼。', 'quirk', ALL, ['doujin'], None, [_chk('seduce', 1), _chk('stealth', -1)]),
    ('uq_sticker', '貼紙控', '外殼貼滿了社團的貼紙，撕不掉。', 'quirk', ALL, ['doujin'], None, [_chk('perform', 1)]),
    ('uq_overtuned', '過度調校', '做的人調過頭了：反應快，但是不太穩。', 'quirk', ALL, ['doujin'], {'hit': 1}, [_chk('composure', -1)]),
    ('uq_signature', '簽名款', '內側刻著製作者的簽名，懂的人會認出來。', 'quirk', ALL, ['doujin'], None, [_chk('streetwise', 1)]),
    ('uq_hand_made', '手作的癖', '每個零件都有一點不一樣，修起來要多花一點心思。', 'quirk', ALL, ['doujin'], None, [_chk('mechanics', -1)]),
    ('uq_cute_beep', '會嗶', '啟動時會嗶一聲，音色很可愛。', 'quirk', ALL, ['doujin'], None, [_chk('stealth', -1), _chk('seduce', 1)]),
]


def apply(c, Row) -> None:
    """把 ENTRIES 加進 c（kind quirk），出處進 src。"""
    class _R:
        line = 1   # 沒有表格列；出處在 section
        section = f'{DOC}（{SEC}）'
    for eid, name, desc, kind, applies, pool, stats, effects in ENTRIES:
        e = {'id': eid, 'name': name, 'desc': desc, 'kind': kind, 'applies': list(applies), 'pool': list(pool)}
        if stats:
            e['stats'] = dict(stats)
        if effects:
            e['effects'] = [dict(x) for x in effects]
        c.add('quirk', e, _R())
