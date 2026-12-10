// 驗收測試（目前會失敗）：0ew-6 委託副本大修・畫面（二）——階段對話框的步驟、委託頁的四個分頁、拿掉 RunTab。
// 工單：dev/work/0ew-6-ui-dialogs.md；UI 7.4.3、7.4.6 節。
// 不變式（待編號）：委託頁沒有副本分頁；/commission?tab=run 導回主畫面。
// 新的 lib 檔 ui/src/lib/commissionFlow.ts 還沒有：用 import.meta.glob 取（沒有時那幾條丟「…還沒有（0ew-6）」）。
// 跑法：在 ui/ 跑 npx vitest run --config vitest.pending.config.ts tests/pending/0ew-6-flow.test.ts
// 做完搬到 ui/tests/commission/0ew-6-flow.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'

type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type Fn = (...a: unknown[]) => any // eslint-disable-line @typescript-eslint/no-explicit-any

const LIBS = import.meta.glob('../../src/lib/commissionFlow.ts')
async function flow(): Promise<Rec> {
  const load = LIBS['../../src/lib/commissionFlow.ts']
  if (!load) throw new Error('ui/src/lib/commissionFlow.ts 還沒有（0ew-6）')
  return (await load()) as Rec
}
const RUN_TAB = import.meta.glob('../../src/components/commission/RunTab.vue')

/** commissionView 的樣子（stageSteps、prevStage 只讀這幾個欄位） */
function view(o: { stage: number; step: string; chosen?: 'meat' | 'net' | 'opinion'; auxPeople?: boolean; route?: Rec[]; links?: Rec[] }): Rec {
  return {
    id: 'cm_x', stage: o.stage, step: o.step,
    faces: (['meat', 'net', 'opinion'] as const).map((face) => ({ face, chosen: face === o.chosen })),
    aux: (['meat', 'net', 'opinion'] as const).map((face) => ({ face, people: o.auxPeople && face === 'net' ? [{ id: 'ann', name: '安', borrowed: false }] : [] })),
    route: o.route ?? [], links: o.links ?? [],
  }
}

describe('0ew-6 lib/commissionFlow.ts：委託頁的分頁（(待編號) 沒有副本分頁）', () => {
  it('COMMISSION_TABS：接案 → 踩點 → 召集 → 結算，沒有 run', async () => {
    const { COMMISSION_TABS } = await flow()
    const tabs = COMMISSION_TABS as Array<{ id: string; label: string }>
    expect(tabs.map((t) => t.id)).toEqual(['take', 'scout', 'call', 'settle'])
    for (const [i, word] of ['接案', '踩點', '召集', '結算'].entries()) expect(tabs[i]!.label).toContain(word)
  })

  it('tabRedirect：舊的 ?tab=run 導回 "/"；其餘（含沒寫）null', async () => {
    const { tabRedirect } = await flow()
    expect((tabRedirect as Fn)('run')).toBe('/')
    for (const t of ['take', 'scout', 'call', 'settle', undefined]) expect((tabRedirect as Fn)(t)).toBeNull()
  })

  it('RunTab.vue 拿掉了', () => {
    expect(Object.keys(RUN_TAB)).toEqual([])
  })
})

describe('0ew-6 lib/commissionFlow.ts：階段對話框的步驟（UI 7.4.3 節）', () => {
  it('第 1 段、沒有輔助面：選面 → 選路（輔助整步跳過）；選面時第一步是 now', async () => {
    const { stageSteps } = await flow()
    const steps = (stageSteps as Fn)(view({ stage: 1, step: 'face' })) as Rec[]
    expect(steps.map((s) => s.id)).toEqual(['face', 'branch'])
    expect(steps.map((s) => s.state)).toEqual(['now', 'todo'])
    expect(steps[1]!.label).toContain('選路')
  })

  it('第 2 段、有輔助面的人：上一段做完了 → 選面 → 輔助結算 → 選路；選路時前面都打勾', async () => {
    const { stageSteps } = await flow()
    const steps = (stageSteps as Fn)(view({ stage: 2, step: 'branch', chosen: 'meat', auxPeople: true })) as Rec[]
    expect(steps.map((s) => s.id)).toEqual(['prev', 'face', 'aux', 'branch'])
    expect(steps.map((s) => s.state)).toEqual(['done', 'done', 'done', 'now'])
  })

  it('選了輿論面：第三步叫「準備」', async () => {
    const { stageSteps } = await flow()
    const steps = (stageSteps as Fn)(view({ stage: 1, step: 'branch', chosen: 'opinion' })) as Rec[]
    expect(steps.at(-1)).toMatchObject({ id: 'branch', state: 'now' })
    expect(steps.at(-1)!.label).toContain('準備')
  })

  it('prevStage：第 1 段是 null；之後是上一段的面、路、種類與那一段拿到的連動', async () => {
    const { prevStage } = await flow()
    expect((prevStage as Fn)(view({ stage: 1, step: 'face' }))).toBeNull()
    const v = view({
      stage: 2, step: 'face',
      route: [{ stage: 1, face: 'meat', branch: 'duct', kind: 'stealth', roll: 'pass', stealth: true }],
      links: [{ id: 'badge', name: '員工證', from: 1 }, { id: 'old', name: '舊的', from: 0 }],
    })
    expect((prevStage as Fn)(v)).toMatchObject({ stage: 1, face: 'meat', branch: 'duct', kind: 'stealth', links: ['badge'] })
  })

  it('latestSettle：日誌裡最新一份 commission.finish 或 commission.failed（任務線的委託沒有中間人的入帳時用）', async () => {
    const { latestSettle } = await flow()
    const reports = [
      { id: 'r1', action: 'commission.finish', outcome: { result: 'done', summary: '舊的那件做完了。' }, narration: { results: ['評價 B'] } },
      { id: 'r2', action: 'commission.milestone', outcome: { result: 'ok', summary: '第 3 階段做完。' } },
      { id: 'r3', action: 'commission.failed', outcome: { result: 'failed', summary: '這件失敗了。' }, narration: { results: ['回到入口。'] } },
      { id: 'r4', action: 'grid.move', outcome: { result: 'ok', summary: '走了 2 格。' } },
    ]
    expect((latestSettle as Fn)(reports)).toMatchObject({ id: 'r3', action: 'commission.failed', summary: '這件失敗了。', results: ['回到入口。'] })
    expect((latestSettle as Fn)(reports.slice(0, 2))).toMatchObject({ id: 'r1', summary: '舊的那件做完了。' })
    expect((latestSettle as Fn)([])).toBeNull()
  })
})
