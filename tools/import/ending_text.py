"""v0.1.7：結局的 reward.text 分成敘事與規格字。

結局的字會給玩家看（結果小窗、紀錄），也進寫正文的請求；可是作者常在同一句寫報酬的規格（獨特零件「…」（II）、+5%、×0.8）、
效果在哪裡生效（好感 40 的效果、之後哪條線多一句台詞）。這些已經由獎勵與旗標結算，不該當故事讀。
做法：照「；。，」切成子句，認得出是規格的子句與括號拿出來，其餘原樣留著；不改字、不補寫。整段都是規格就沒有字。
player_text.py 的 _quest_ending_spec_pass 呼叫它，拿出來的搬進走到這個結局的任務點的 design_note（和 0i0 的設計備註括號同一個做法）。
"""
from __future__ import annotations

import re

_ITEM = r'(?:零件|義體|軟體|晶片|刃|板材|槍管|外皮|纖維|感測器|致動器|神經元|生體件|構裝|載具)'
_GRADE = r'(?<![A-Za-z])(?:IV|V|I{1,3})(?![A-Za-z])'
# 子句是規格：物品與等級、數字的加減、名冊與據點的規則、效果的條件與出處、寫給作者的說明
_SPEC = re.compile('|'.join([
    rf'獨特[^，；。「]{{0,6}}{_ITEM}', rf'同樣的零件|給獨特', rf'{_GRADE}\s*級', rf'設計圖|構裝|^報酬(?:是|：|:)', r'材料與|市面出現',
    r'[+＋−×]\s*\d', r'-\d', r'\d\s*[%％]', r'零級據點|(?:快|慢|便宜|降|低|高|提高)了?[一兩二三](?:級|成)|便宜一半|減半|加成|疊算|上限|下限|折扣',
    r'進(?:你的)?名冊|名冊候選|可以招募', r'的效果|效果提前|敵對值|信譽|公信力|豔名|親密度|好感|感載|行動點|沉溺\s*[+−]',
    r'(?:的線|線裡)|台詞|街頭事件|蠱惑事件|[一件組的]事件|的事件|區域狀態|雇傭權|情報|線索|旗標', r'是飾品|那條線再動|重新算起|(?:三毛)?同上|作廢|不標|改成這裡給|疊在上面|其他情況|另外的|關閉$',
    r'新角色可以選|擲[一兩]次|開銷減少|維修費|持有契約|之後發出|(?:之後|偶爾).{0,8}(?:出現|見得到)|委託(?:照舊|停|多|少)|每一件的報酬|物品「',
]))
# 括號裡寫這些的是規格（等級、數字、條件、物品、出處）；其餘的括號是敘事的插入句，留著
_PAREN_SPEC = re.compile('|'.join([_SPEC.pattern, rf'{_GRADE}', r'\d', r'效果|選了?|可以|時候|時$|這一區|一級|想要|部位|候選|是墊|特攻|知道你|白手套|過夜|情況|回傳|減少|多揭開|之一|路封住|找縫縫|偷來|向的行者|本人']))
_PAREN = re.compile(r'（[^（）]*）|\([^()]*\)')
_CLOSE = {'「': '」', '『': '』', '（': '）', '(': ')', '《': '》'}


def _clauses(text: str) -> list[tuple[str, str]]:
    """照「，；。」切開（引號與括號裡的不切）：[(子句, 後面的標點)]。"""
    out: list[tuple[str, str]] = []
    stack: list[str] = []
    cur = ''
    for ch in text:
        if stack and ch == stack[-1]:
            stack.pop()
        elif ch in _CLOSE:
            stack.append(_CLOSE[ch])
        if not stack and ch in '，；。':
            out.append((cur, ch))
            cur = ''
        else:
            cur += ch
    if cur:
        out.append((cur, ''))
    return out


def split_ending(text: str) -> tuple[str, list[str]]:
    """結局的字 → (敘事, 規格字們)。沒有規格字時原樣回傳。"""
    notes: list[str] = []
    kept: list[tuple[str, str]] = []
    for raw, stop in _clauses(text.replace('**', '')):
        def drop(m: re.Match) -> str:
            if _PAREN_SPEC.search(m.group(0)[1:-1]):
                notes.append(m.group(0)[1:-1].strip())
                return ''
            return m.group(0)
        body = _PAREN.sub(drop, raw).strip()
        if not body:
            continue
        # 引號裡是人說的話，不拿去比對；「事件」「名字」這類引號裡的專名也不比
        bare = re.sub(r'「[^」]*」', '「」', body)
        if _SPEC.search(bare):
            notes.append(body)
            # 規格子句收尾的句號留給前一句
            if stop == '。' and kept:
                kept[-1] = (kept[-1][0], '。')
            continue
        kept.append((body, stop))
    if not notes:
        return text, []
    if not kept:
        return '', notes
    out = ''.join(b + (s or '') for b, s in kept).rstrip('，；。')
    return (out + '。' if re.search(r'[\u4e00-\u9fff」）]$', out) else out), notes
