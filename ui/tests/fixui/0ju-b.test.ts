// 0ju-B：0js 重驗的介面部分。不變式 3698：店內點任務步驟會走到店主旁；路上事件結束跳結果小窗；開場小窗開著時出口灰掉並寫原因（介面只編排，不寫規則）。
// 行為已在實機（Playwright 開 dev server）驗過；這裡守住真正的原因與幾個文字。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'

const src = (p: string): string => readFileSync(p, 'utf8')
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

describe('0ju-B', () => {
  it('路上事件結果：交給 ui 的是剛算好的卡，不是 v-model 讀回來的舊值（讀回來永遠是 null，結果小窗沒開）', () => {
    const t = src('src/components/EventBody.vue')
    expect(t).toContain('const card = cardOf(r.reports)')
    expect(t).toContain('ui.eventResult = card')
    expect(t).not.toContain('ui.eventResult = result.value')
  })
  it('店內點步驟就在這間店：往店主（fixer.here）旁邊走，不是只說「已經在了」', () => {
    const t = src('src/screens/MainScreen.vue')
    expect(t).toContain('e.fixer.here().map(f => f.npc)')
    expect(t).toContain('far.approach.to')
  })
  it('開場小窗開著：出口灰掉並寫原因', () => {
    const t = src('src/screens/MainScreen.vue')
    expect(t).toContain('const introWhy')
    expect(t).toContain(':title="x.blocked ?? introWhy ?? e.judgeWhy ?? undefined"')
  })
  it('狀態列大事標籤有省略號、小窗關掉拿掉紅字、小窗開著時提示放左上', () => {
    expect(src('src/components/StatusBar.vue')).toMatch(/\.ce-top \.tag \{ display: block;[^}]*text-overflow: ellipsis/)
    expect(src('src/components/commission/TakePanel.vue')).toContain('watch(introOpen, (o) => { if (!o) refusal.value = \'\' })')
    expect(src('src/components/DialogHost.vue')).toContain('with-intro')
  })
  it('變更晶片的勢力簡稱換成全名（好感（特攻姬））；不是勢力簡稱的括號不動', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed: 7, draft: DRAFT as never })).toEqual([])
    const s = JSON.parse(e.save()).state
    expect(e.describeChanges(s, [{ op: 'meter', kind: 'favor', key: 'tokko', delta: 1 } as never])).toEqual(['好感（特攻姬） +1'])
  })
})
