import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ImageSourceEditor from '../../src/components/ImageSourceEditor.vue'
import ModelSourceEditor from '../../src/components/ModelSourceEditor.vue'

/** 0lk-E：畫面上攤開的長說明收進「?」。這裡抽代表：移動教學、ComfyPanel、PublishPane、空狀態。 */
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')
const template = (p: string): string => { const s = src(p); const i = s.indexOf('<template>'); return s.slice(i, s.indexOf('<style', i) < 0 ? undefined : s.indexOf('<style', i)) }
/** 這句話是不是在某個 <Hint>…</Hint> 裡面（它前面最近的 <Hint 比最近的 </Hint> 更近）。 */
function inHint(s: string, frag: string): boolean {
  const i = s.indexOf(frag)
  if (i < 0) return false
  return s.lastIndexOf('<Hint', i) > s.lastIndexOf('</Hint>', i)
}
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() } }
async function render(pinia: ReturnType<typeof createPinia>, comp: Component): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')

describe('0lk-E 移動教學：只有一份「怎麼移動」的「?」', () => {
  const frags = ['按 E 選這條線的一站', '走到出口那一格', '到「區域」頁選一塊街區', '車資只收帳戶，不收現金晶片']
  it('MoveHint 裡四種移動方式都在 Hint 內', () => {
    const t = template('components/MoveHint.vue')
    expect(t).toContain('title="怎麼移動"')
    for (const f of frags) expect(inHint(t, f), f).toBe(true)
  })
  it('CityTransit 與 BlockPanel 都用 MoveHint，自己不再各放一份句子', () => {
    for (const p of ['components/CityTransit.vue', 'components/BlockPanel.vue']) {
      const t = template(p)
      expect(t, p).toContain('<MoveHint />')
      for (const f of ['走到出口那一格', '按 E 選這條線的一站', '不付錢，時間看車', '車資只收帳戶，不收現金晶片']) expect(t, `${p} ${f}`).not.toContain(f)
    }
    expect(template('components/BlockPanel.vue')).not.toContain('data-walk-note')
  })
})

describe('0lk-E 長說明在 Hint 內（原始碼）', () => {
  const cases: [string, string][] = [
    ['components/image/ComfyPanel.vue', 'MOSS 的 LoRA 只接模型'],
    ['components/image/ComfyPanel.vue', '預設的預處理只寫一般的描述'],
    ['components/image/ComfyPanel.vue', '貼上或選一個 API 格式的工作流程'],
    ['components/image/ComfyPanel.vue', '自訂流程沒有 LoRA 與高解析修復這幾塊'],
    ['components/media/PublishPane.vue', '不用掉任何一次，先放在素材庫'],
    ['components/editor/QuestDesignPanel.vue', 'AI 先寫大綱，你可以改'],
    ['components/editor/PackIoPanel.vue', '這一步只查包的形狀'],
    ['components/editor/CheckPanel.vue', '只擋格式錯誤與年齡低於 18'],
    ['components/live/SlotForm.vue', '走單人場景：不擲檢定'],
    ['components/live/SlotForm.vue', 'AI 開著：按「開播」時會先照描述判出'],
    ['components/workshop/UsagePane.vue', '命中率是估計'],
    ['components/workshop/RoutePage.vue', '服務商、金鑰與連線測試、成人路由在上面'],
    ['components/workshop/SetsPage.vue', '這裡匯入的是本遊戲自己的提示詞組檔'],
    ['components/opinion/OpVisit.vue', '擋得住，這一場照常打'],
    ['components/contract/BoundPanel.vue', '每天持約人會擲一次要不要下新指令'],
    ['components/media/RecordsTab.vue', '戰鬥、場景、事件結束時'],
    ['components/media/LensPanel.vue', '沒有人裝著錄影的義體'],
    ['components/channel/OpenForm.vue', '開頻道不花錢'],
    ['dialogs/DiveDialog.vue', '不收錢、不租甲板，身體留在艙裡'],
    ['components/editor/SeriesPanel.vue', '另外寫一筆 id 相同的系列'],
  ]
  for (const [p, f] of cases) it(`${p.split('/').pop()}：「${f}」在 Hint 內，只有一處`, () => {
    const t = template(p)
    expect(t.split(f).length - 1, '只出現一次').toBe(1)
    expect(inHint(t, f)).toBe(true)
  })
})

describe('0lk-E 空狀態：畫面留短句，其餘在「?」（渲染）', () => {
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }) })
  it('生圖來源：只剩「還沒有生圖來源。」', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = await render(pinia, ImageSourceEditor)
    expect(h).toMatch(/data-img-empty[^>]*>還沒有生圖來源。<span class="hint-wrap"/)
    expect(text(h)).not.toContain('手動排進佇列')
  })
  it('AI 來源：只剩「還沒有來源。」', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const h = await render(pinia, ModelSourceEditor)
    expect(h).toMatch(/data-src-empty[^>]*>還沒有來源。<span class="hint-wrap"/)
    expect(text(h)).not.toContain('程式的退路')
  })
})
