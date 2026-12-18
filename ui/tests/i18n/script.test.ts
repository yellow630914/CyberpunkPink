// 「鍊」先分辨、繁簡不分的搜尋與名字比對、提示詞的逐字轉換（移植自 ElondiaRPG 的 chainChar.spec 與 script 的比對）
import { describe, expect, it } from 'vitest'
import { canonicalName, textHas, toSimplifiedText } from '../../src/i18n/script'
import { toSimplifiedUi } from '../../src/i18n/uiScript'

const CASES: [string, string][] = [
  ['鍊甲', '链甲'], ['鋼鍊甲', '钢链甲'], ['隕鍊甲', '陨链甲'], ['比鍊甲硬', '比链甲硬'], ['舊鍊甲', '旧链甲'],
  ['腳鍊', '脚链'], ['步鍊', '步链'], ['細鍊', '细链'], ['腰鍊', '腰链'], ['胸鍊', '胸链'], ['身體鍊', '身体链'],
  ['腿鍊', '腿链'], ['鈴鍊', '铃链'], ['短鍊', '短链'], ['額鍊', '额链'], ['頸鍊', '颈链'], ['項鍊', '项链'],
  ['鍊子', '链子'], ['鐵鍊', '铁链'], ['拉鍊', '拉链'], ['金鍊甲', '金链甲'], ['項鍊金扣', '项链金扣'], ['錢幣腰鍊', '钱币腰链'],
  ['鍊金術', '炼金术'], ['請鍊金師', '请炼金师'], ['鍛鍊', '锻炼'], ['鍛鍊法', '锻炼法'], ['淬鍊', '淬炼'], ['鍊成', '炼成'],
]

describe('繁轉簡的「鍊」', () => {
  it.each(CASES)('%s → %s', (t, s) => {
    expect(toSimplifiedText(t)).toBe(s)
    expect(toSimplifiedUi(t)).toBe(s)
  })
})

describe('逐字轉換不換用語', () => {
  it('故事與名字只轉字形', () => {
    expect(toSimplifiedText('快取格・程式「破城槌」・資料夾・使用者・儲存')).toBe('快取格・程式「破城槌」・资料夹・使用者・储存')
    expect(toSimplifiedText('HP 10/20')).toBe('HP 10/20')
  })
})

describe('搜尋與名字比對繁簡不分', () => {
  it('textHas：簡體輸入找得到繁體資料', () => {
    expect(textHas('共鳴晶體', '共鸣晶体')).toBe(true)
    expect(textHas('共鳴晶體', '共鳴')).toBe(true)
    expect(textHas('共鳴晶體', '治疗')).toBe(false)
    expect(textHas('項鍊', '项链')).toBe(true)
    expect(textHas(undefined, 'x')).toBe(false)
    expect(textHas('anything', '')).toBe(true)
  })
  it('canonicalName：換成資料裡的寫法，對不上時照原樣', () => {
    const list = ['治療藥水', '共鳴晶體']
    expect(canonicalName('治疗药水', list)).toBe('治療藥水')
    expect(canonicalName('治療藥水', list)).toBe('治療藥水')
    expect(canonicalName('新東西', list)).toBe('新東西')
  })
})
