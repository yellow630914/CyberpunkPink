import { DEFAULT_RULES } from '@engine/src'

/**
 * 建角各步驟就地調的起始數字（M7-ui-creation-knobs；CHARACTER 5.6 節）。只做欄位對應與調整鈕的範圍，不寫規則：
 * 每一格是設定的一個欄位（key）對到引擎存檔規則的一個鍵（rule；rulesFromUi 送進去），預設值讀引擎的 DEFAULT_RULES。
 * 範圍：引擎的 sanitizeRules 只夾了單項上限（0～6）與「不可以是負的」，其餘引擎沒有上限；
 * 特質點的 0～8 是 UI 15.1 節早就寫的，其他上限是暫定（見工單），之後引擎夾值了再以引擎為準。
 */
export type KnobKey = 'traitPoints' | 'startSkillPoints' | 'startSkillMax' | 'startCyberPoints' | 'startXp' | 'startMoney'

export interface Knob {
  key: KnobKey
  /** 引擎存檔規則的鍵 */
  rule: 'startPerkPoints' | 'startSkillPoints' | 'startSkillMax' | 'startCyberPoints' | 'startXp' | 'startMoney'
  name: string
  /** 數字後面的單位字樣（錢用 money，前面加 C$） */
  unit: string
  money?: boolean
  def: number
  lo: number
  hi: number
  step: number
  /** 範圍的出處：引擎夾的、UI 15.1 節寫的，還是暫定 */
  source: 'engine' | 'doc' | 'tentative'
  hint: string
}

export const KNOBS: Record<KnobKey, Knob> = {
  startSkillPoints: { key: 'startSkillPoints', rule: 'startSkillPoints', name: '起始基本功點數', unit: '點', def: DEFAULT_RULES.startSkillPoints, lo: 0, hi: 30, step: 1, source: 'tentative', hint: '第 4 步可以分配的點數。調得比已經分配的少時，下一步會被擋住，要自己退掉一些，不會自動退。' },
  startSkillMax: { key: 'startSkillMax', rule: 'startSkillMax', name: '基本功單項上限', unit: '級', def: DEFAULT_RULES.startSkillMax, lo: 0, hi: 6, step: 1, source: 'engine', hint: '建角時單項最高幾級；出身的加一另外算。基本功最高就是引擎的上限。' },
  startCyberPoints: { key: 'startCyberPoints', rule: 'startCyberPoints', name: '起始義體點數', unit: '點', def: DEFAULT_RULES.startCyberPoints, lo: 0, hi: 30, step: 1, source: 'tentative', hint: '第 6 步買橋與義體的點數；沒花完的點數換成現金。' },
  traitPoints: { key: 'traitPoints', rule: 'startPerkPoints', name: '起始特質點', unit: '點', def: DEFAULT_RULES.startPerkPoints, lo: 0, hi: 8, step: 1, source: 'doc', hint: '用這些點買特質。出身另外送一個出身特質；缺陷可以退點。角色建好之後就用不到了。' },
  startXp: { key: 'startXp', rule: 'startXp', name: '起始歷練點', unit: '點', def: DEFAULT_RULES.startXp, lo: 0, hi: 1000, step: 50, source: 'tentative', hint: '第 8 步在技能樹上花的歷練點；沒花完的留著，建角之後照常用。' },
  startMoney: { key: 'startMoney', rule: 'startMoney', name: '基本現金', unit: '', money: true, def: DEFAULT_RULES.startMoney, lo: 0, hi: 20000, step: 500, source: 'tentative', hint: '開局現金的底數；沒花完的義體點數與裝備點數另外換成現金，加在它上面（「開局的現金」那一欄列出全部的組成）。' },
}

/** 設定裡這六個欄位（traitPoints 沿用舊名，其餘跟引擎的鍵同名） */
export const KNOB_KEYS = Object.keys(KNOBS) as KnobKey[]

/** 調整鈕按一下之後的值；出了範圍回傳 null（呼叫的人說範圍） */
export function knobNext(k: KnobKey, now: number, dir: 1 | -1): number | null {
  const kn = KNOBS[k]
  const v = now + dir * kn.step
  return v < kn.lo || v > kn.hi ? null : v
}

/** 範圍的一句話（調到頭時的提示；錢有 C$） */
export function knobRange(k: KnobKey): string {
  const kn = KNOBS[k]
  const f = (n: number) => (kn.money ? `C$${n.toLocaleString('en-US')}` : String(n))
  return `範圍是 ${f(kn.lo)}～${f(kn.hi)}。`
}

/** 數字顯示 */
export function knobText(k: KnobKey, v: number): string {
  const kn = KNOBS[k]
  return kn.money ? `C$${v.toLocaleString('en-US')}` : `${v}${kn.unit}`
}
