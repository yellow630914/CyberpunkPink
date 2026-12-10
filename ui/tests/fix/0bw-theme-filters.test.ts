// 0bw（dev/work/0bw-theme-filters.md）：內容篩選補上流竄 AI 的題材開關；一個題材的各種寫法一次關掉。不變式 2865。
import { describe, expect, it } from 'vitest'
import { THEMES } from '@engine/src'
import { FILTER_ROWS, FILTER_TAGS, rulesFromUi } from '../../src/lib/engineView'
import { useSettings } from '../../src/stores/settings'
import { createPinia, setActivePinia } from 'pinia'

describe('0bw 內容篩選：流竄 AI 的題材', () => {
  it('每個題材都有開關（束縛、暴露、NTR、性別流動併進原有的開關），名字是題材名，預設開', () => {
    setActivePinia(createPinia())
    const st = useSettings()
    const names = FILTER_ROWS.map((r) => r.name)
    for (const t of THEMES) {
      const covered = FILTER_ROWS.some((r) => FILTER_TAGS[r.k].includes(`tendency:${t.name}`))
      expect(covered, t.name).toBe(true)
    }
    for (const w of ['溺愛', '御姐', '妹系', '窺視', '痛', '支配', '服從', '戀物', '獸', '變形', '觸手', '群與融合']) expect(names, w).toContain(w)
    for (const r of FILTER_ROWS) expect(st.s[r.k], r.k).toBe(true)
  })
  it('關掉「服從」：id、中文名、tendency:服從、流竄 AI 的 ai:／rogue: 全進 contentOff；開著時沒有', () => {
    const off = rulesFromUi({ filterTheme_tg_sub: false }).contentOff as string[]
    expect(off).toEqual(expect.arrayContaining(['tg_sub', '服從', 'tendency:服從', 'ai:您的', 'rogue:您的']))
    expect(rulesFromUi({ filterTheme_tg_sub: true }).contentOff).toBeUndefined()
    expect(rulesFromUi({}).contentOff).toBeUndefined()
  })
  it('併進原有開關的題材：關拘束也關束縛題材；關 NTR 也關奪與被奪；關性別流動仍有 tendency:性別流動', () => {
    expect(rulesFromUi({ filterRestraint: false }).contentOff).toEqual(expect.arrayContaining(['restraint', '束縛', 'tendency:束縛', 'ai:絲']))
    expect(rulesFromUi({ filterNtr: false }).contentOff).toEqual(expect.arrayContaining(['ntr', 'tendency:奪與被奪', 'ai:借過一下']))
    expect(rulesFromUi({ filterFluid: false }).contentOff).toEqual(expect.arrayContaining(['tendency:性別流動', '性別流動']))
  })
  it('一個題材的開關不影響別的題材', () => {
    const off = rulesFromUi({ filterTheme_tg_sub: false }).contentOff as string[]
    expect(off).not.toContain('支配')
    expect(off).not.toContain('tendency:支配')
  })
})
