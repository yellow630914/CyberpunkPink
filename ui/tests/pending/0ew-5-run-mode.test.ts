// 驗收測試（目前會失敗）：0ew-5 委託副本大修・畫面（一）——引擎綁定、切頁、主畫面的副本模式。
// 工單：dev/work/0ew-5-ui-run-mode.md；引擎的欄位照 dev/adr/0111 第五節（explore 的 guardView／doorView／contactView，commission 的新欄位）。
// 不變式（待編號）：進行中的活動是委託而且這一段在現實面時，畫面在主畫面的副本模式；戰鬥、內海、輿論打完都回主畫面，不回委託頁。
// 新的 lib 檔 ui/src/lib/runMode.ts 還沒有：用 import.meta.glob 取（沒有時那幾條丟「…還沒有（0ew-5）」，不卡住整個檔）。
// 綁定用 Record 讀（ui 的 tsconfig 含 tests/**，pending 的測試也要過 vue-tsc）。
// 跑法：在 ui/ 跑 npx vitest run --config vitest.pending.config.ts tests/pending/0ew-5-run-mode.test.ts
// 做完搬到 ui/tests/commission/0ew-5-run-mode.test.ts（import 的相對路徑不變）。

import { describe, expect, it, vi } from 'vitest'
import { leaveTo, netBattleLeaveTo } from '../../src/lib/netrunView'
import { returnTo } from '../../src/lib/opinionView'
import { setup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
type Fn = (...a: unknown[]) => any // eslint-disable-line @typescript-eslint/no-explicit-any

const LIBS = import.meta.glob('../../src/lib/runMode.ts')
async function runMode(): Promise<Record<string, Fn>> {
  const load = LIBS['../../src/lib/runMode.ts']
  if (!load) throw new Error('ui/src/lib/runMode.ts 還沒有（0ew-5）')
  return (await load()) as Record<string, Fn>
}

/** commissionView 的樣子（inRunMode 只讀 step 與 faces[].chosen） */
const view = (step: string, chosen: 'meat' | 'net' | 'opinion' | null): Rec => ({
  id: 'cm_x', step, faces: (['meat', 'net', 'opinion'] as const).map((face) => ({ face, chosen: face === chosen })),
})

describe('0ew-5 lib/runMode.ts：(待編號) 什麼時候是主畫面的副本模式', () => {
  it('inRunMode(view)：沒有副本、做完了是 false；選面、選路（不管哪一面）是 true；玩的時候只有現實面是 true', async () => {
    const { inRunMode } = await runMode()
    expect(inRunMode!(null)).toBe(false)
    expect(inRunMode!(undefined)).toBe(false)
    expect(inRunMode!(view('done', null))).toBe(false)
    expect(inRunMode!(view('face', null))).toBe(true)
    expect(inRunMode!(view('branch', 'net'))).toBe(true)
    expect(inRunMode!(view('branch', 'meat'))).toBe(true)
    expect(inRunMode!(view('play', 'meat'))).toBe(true)
    expect(inRunMode!(view('play', 'net'))).toBe(false)
    expect(inRunMode!(view('play', 'opinion'))).toBe(false)
  })

  it('routeOnRunStart(前一個 id, 現在的 id, 現在的網址)：委託從沒有變成有、人在 /commission → "/"；其餘 null（不換頁）', async () => {
    const { routeOnRunStart } = await runMode()
    expect(routeOnRunStart!(null, 'cm_x', '/commission')).toBe('/')
    expect(routeOnRunStart!(null, 'cm_x', '/commission?tab=call')).toBe('/')
    expect(routeOnRunStart!(null, 'cm_x', '/')).toBeNull()
    expect(routeOnRunStart!('cm_x', 'cm_x', '/commission')).toBeNull()
    expect(routeOnRunStart!(null, null, '/commission')).toBeNull()
  })

  it('routeOnRunEnd(前一個 id, 現在的 id, 最新一份委託報告的 action, 中間人的 job id)：做完、失敗 → 結算分頁；撤退留在主畫面（null）', async () => {
    const { routeOnRunEnd } = await runMode()
    expect(routeOnRunEnd!('cm_x', null, 'commission.finish', 'of_1')).toBe('/commission?tab=settle&settled=of_1')
    expect(routeOnRunEnd!('cm_x', null, 'commission.failed', null)).toBe('/commission?tab=settle')
    expect(routeOnRunEnd!('cm_x', null, 'commission.retreat', null)).toBeNull()
    expect(routeOnRunEnd!('cm_x', 'cm_x', 'commission.finish', 'of_1')).toBeNull()
    expect(routeOnRunEnd!(null, null, 'commission.finish', null)).toBeNull()
  })
})

describe('0ew-5：(待編號) 戰鬥、內海、輿論打完都回主畫面，不回委託頁', () => {
  it('netrunView.leaveTo：內海面（face.net）也回 "/"', () => {
    expect(leaveTo('face.net')).toBe('/')
    expect(leaveTo(null)).toBe('/')
  })

  it('netBattleLeaveTo：行程沒了、副本還在或手上還有委託 → "/"（副本還在時就是副本模式）', () => {
    expect(netBattleLeaveTo('/subnet', { run: false, commission: true, jobs: false })).toBe('/')
    expect(netBattleLeaveTo('/subnet', { run: false, commission: false, jobs: true })).toBe('/')
    // 行程還在、迷宮館的結算照舊回子網頁
    expect(netBattleLeaveTo('/subnet', { run: true, commission: true, jobs: false })).toBe('/subnet')
    expect(netBattleLeaveTo('/subnet', { run: false, commission: true, jobs: false, settle: true })).toBe('/subnet')
  })

  it('opinionView.returnTo：在副本裡（沒有可回的 from）回 "/"', () => {
    expect(returnTo('', true)).toBe('/')
    expect(returnTo('/opinion', true)).toBe('/')
    expect(returnTo('/city', true)).toBe('/city')
  })
})

describe('0ew-5 ui/src/stores/engine.ts：commission 那一組的新綁定（0ew-6、0ew-7 只用這些，不再改 engine.ts）', () => {
  const NAMES = ['guards', 'door', 'contact', 'contactAct', 'askGuard', 'wait', 'goal', 'alertParts', 'preview']

  it('九個綁定都在', () => {
    const { e } = setup()
    const c = e.commission as unknown as Rec
    for (const name of NAMES) expect(typeof c[name], name).toBe('function')
  })

  it('不在副本裡：guards() 是空陣列、contact()／goal()／alertParts()／preview() 是 null、door(at) 是 null；wait() 被擋（refused）', async () => {
    const { e } = setup()
    const c = e.commission as unknown as Record<string, Fn>
    expect(c.guards!()).toEqual([])
    expect(c.contact!()).toBeNull()
    expect(c.goal!()).toBeNull()
    expect(c.alertParts!()).toBeNull()
    expect(c.preview!()).toBeNull()
    expect(c.door!([4, 2])).toBeNull()
    expect((await c.wait!()).status).toBe('refused')
  })

  it('出發、選現實面：preview() 有入口與 ★；選路之後 goal() 帶 at（★ 的位置）與 text，alertParts() 是 { start, stage }', async () => {
    const { e } = setup()
    const c = e.commission as unknown as Record<string, Fn>
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    expect((await e.commission.chooseFace('meat')).status).toBe('applied')
    const p = c.preview!() as Rec
    expect(p).toMatchObject({ map: 'ui_room_a', sheet: 'a' })
    expect(p.entries.map((x: Rec) => x.marker)).toContain('E1')
    expect(p.goal).toMatchObject({ at: [4, 2] })
    expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
    const goal = c.goal!() as Rec
    expect(goal.at).toMatchObject({ sheet: 'a', at: [4, 2], marker: 'T1' })
    expect(typeof goal.text).toBe('string')
    const parts = c.alertParts!() as Rec
    expect(Array.isArray(parts.start)).toBe(true)
    expect(parts.stage).toEqual([])
    // 這件的遭遇是空的：沒有守衛、沒有遭遇卡
    expect(c.guards!()).toEqual([])
    expect(c.contact!()).toBeNull()
  })
})
