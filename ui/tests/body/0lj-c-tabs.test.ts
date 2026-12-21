// 工單 0lj-C：角色的身體、橋、成人三頁整理（原生 details 預設收起、空段不顯示、夜課搬到技能樹）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查；收起的內容照常渲染，所以只看 details 的 open 與空段有沒有出現。

import { afterEach, describe, expect, it, vi } from 'vitest'
import AdultTab from '../../src/dialogs/character/AdultTab.vue'
import BodyTab from '../../src/dialogs/character/BodyTab.vue'
import BridgeTab from '../../src/dialogs/character/BridgeTab.vue'
import AbilityTreeView from '../../src/components/AbilityTreeView.vue'
import { NIGHT_TREE } from '../../src/lib/nightView'
import { html, setup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

/** 帶某個 data 屬性的那一個開標籤（含 open 與否） */
const tagOf = (h: string, attr: string): string | null => {
  const at = h.indexOf(attr)
  if (at < 0) return null
  return h.slice(h.lastIndexOf('<', at), h.indexOf('>', at) + 1)
}

describe('0lj-C 角色三頁：預設收起與空段不顯示（不變式 4358）', () => {
  it('身體：沉溺細項、體態預設收起（內容仍在）；沒有義體時不寫被動效果', async () => {
    const s = await setup({ begin: false })
    const h = await html(s.pinia, BodyTab)
    expect(tagOf(h, 'data-sink-more')).toMatch(/^<details/)
    expect(tagOf(h, 'data-sink-more')).not.toMatch(/\bopen\b/)
    expect(h).toContain('data-sink-floor') // 下限在細項之外
    expect(h).toContain('data-band') // 收起的內容照常渲染
    expect(tagOf(h, 'data-body-shape')).toMatch(/^<details/)
    expect(tagOf(h, 'data-body-shape')).not.toMatch(/\bopen\b/)
    expect(h).toContain('data-shape-field')
    expect(h).not.toContain('data-passives')
  })

  it('橋：沒有橋時不畫容量條；調校清單收起；沒有惡意韌體整段不顯示；沒有技能不畫篩選列', async () => {
    const s = await setup({ begin: false })
    const h = await html(s.pinia, BridgeTab)
    expect(h).toContain('data-no-bridge')
    expect(h).not.toContain('data-caps')
    expect(tagOf(h, 'data-tuning-list')).toMatch(/^<details/)
    expect(tagOf(h, 'data-tuning-list')).not.toMatch(/\bopen\b/)
    expect(h).not.toContain('data-malware')
    expect(h).not.toContain('data-sec="malware"')
    expect(h).not.toContain('data-filter')
    expect(h).toContain('data-empty')
  })

  it('成人：夜課只留一行入口（體悟與已學幾項），夜課本身在技能樹的「夜課」', async () => {
    const s = await setup({ begin: false, insight: 5 })
    const a = await html(s.pinia, AdultTab)
    expect(a).not.toContain('data-night>')
    expect(a).not.toContain('data-branch')
    expect(a).toContain('data-night-entry')
    expect(/data-adult-insight[^>]*>5</.test(a)).toBe(true)
    expect(a).not.toContain('data-param-effect') // 效果句只在橋分頁
    expect(a).not.toContain('data-param-value') // 0ll-a：橋參數只留橋分頁一份
    expect(a).toContain('data-sex-times')
    expect(a).toContain('data-axis=')

    const t = await html(s.pinia, AbilityTreeView)
    expect(t).toContain('data-night-tab')
    expect(t).not.toContain('data-branch')
    const n = await html(s.pinia, AbilityTreeView, { tree: NIGHT_TREE })
    expect(n).toContain('data-night')
    expect(n).toContain('data-branch')
    expect(n).not.toContain('data-detail')
  })

  it('建角用的技能樹（有 source）不出現夜課', async () => {
    const s = await setup({ begin: false })
    const e = (await import('../../src/stores/engine')).useEngine()
    const t = await html(s.pinia, AbilityTreeView, { source: e.skills })
    expect(t).not.toContain('data-night-tab')
  })
})
