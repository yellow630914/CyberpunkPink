// fix-v017 F14（dev/work/fix-v017-waves.md；UI「車庫」；ITEMS 14.6）：機甲佔主武器格、放回整備坑、買之前的花費、零件與整備架哪裡買、急救沒處理好寫原因。
// 正式世界。不變式 4871、4872、4874：
//   ① 背著機甲時，角色頁的主武器格寫著是機甲佔著，原本的武器不當成帶著的，也不算「露出來」；放回整備坑就恢復；
//   ② 買之前的每一列寫得出每週整備費、會佔主武器格、要幾級同步、大修價與零件；大修缺零件時寫哪幾間店有賣；
//   ③ 急救之後的提示是引擎那一份的結果，沒處理好的那一次不會只寫「做完了」。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { DRAFT } from '../whitebox/S5a-helper'
import { mountHeadless } from '../helpers/headlessMount'
import { gearGroups, weaponHint } from '../../src/lib/gearView'
import GearTab from '../../src/dialogs/character/GearTab.vue'
import MedicalPanel from '../../src/components/body/MedicalPanel.vue'
import ChangePanel from '../../src/components/garage/ChangePanel.vue'
import RepairPanel from '../../src/components/garage/RepairPanel.vue'
import RoutesPanel from '../../src/components/garage/RoutesPanel.vue'

afterEach(() => { delete (globalThis as { window?: unknown }).window })
const RIFLE = 'wpn_pump_shotgun_street'

async function start(where = true) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never, packs: [] })).toEqual([])
  if (where) expect((await e.world.arrive('b_rustbelt_mech_graveyard', 'F4')).status).toBe('applied')
  expect(e.commit({ summary: '測試', action: 'ui.test', changes: [{ op: 'cred', delta: 100_000 }, { op: 'meter', kind: 'rep', key: '_', delta: 60 }, { op: 'item', id: RIFLE, qty: 1, data: { uid: 'gun1' } }] } as never)).toBeNull()
  const html = async (comp: object, props: Record<string, unknown> = {}): Promise<string> => {
    const app = createSSRApp(comp, props)
    app.use(pinia)
    return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
  }
  return { pinia, e, ui: useUi(), html }
}

describe('不變式 4871、4872：fix-v017 F14：角色頁的主武器格', () => {
  it('買殘骸 → 領走：格子寫著機甲、武器留背包；放回整備坑就恢復', async () => {
    const { e, html } = await start()
    expect(e.gear.equip('gun1')).toBeNull()
    const routes = await html(RoutesPanel)
    expect(routes.match(/data-offer-keep/g)!.length).toBeGreaterThanOrEqual(3)
    expect(routes).toMatch(/每週整備費 [\d,]+・背在身上會佔主武器格/)
    expect(routes).toMatch(/要同步 \d 級.*大修約 [\d,]+.*另要零件 \d+ 件（最便宜約 [\d,]+）/s)

    const pc = (e.state as unknown as { pc: string }).pc
    expect(e.garage.buy({ route: 'yard', key: '0', pilot: pc } as never).why).toBeNull()
    const id = e.garage.list()[0]!.id
    expect(e.garage.list()[0]!.where).toBe('yard')
    expect(await html(RepairPanel, { view: e.garage.view(id) })).toMatch(/data-overhaul-buy[^>]*>缺的零件在這些地方有賣：.+的.+。/)

    expect(e.garage.take(id).why).toBeNull()
    const taken = e.gear.dress()!.taken
    expect(taken).toHaveLength(1)
    const cell = gearGroups(e.gear.look, e.gear.inventory(), e.gear.of(), taken).find((g) => g.id === 'carry')!.cells.find((c) => c.slot === 'main')!
    expect(cell.taken).toBe(taken[0]!.name)
    // 只帶主武器的人：被佔著就是空手，提醒寫是背著機甲；沒被佔時沒有提醒
    const only = { ...e.gear.of(), carry: { main: e.gear.of().carry.main } }
    expect(weaponHint(e.gear.look, e.gear.inventory(), only)).toBeNull()
    expect(weaponHint(e.gear.look, e.gear.inventory(), only, () => true, taken)?.text).toContain('機甲')
    const tab = await html(GearTab, { select: { group: 'carry', slot: 'main' } })
    expect(tab).toContain('data-slot-taken')
    expect(tab).toContain('留在背包，戰鬥裡不帶')
    expect(tab).toContain('data-scan-taken')

    expect(await html(ChangePanel, { view: e.garage.view(id) })).toContain('放回整備坑')
    expect(e.garage.move(id, 'yard').why).toBeNull()
    expect(e.garage.list()[0]!.where).toBe('yard')
    const back = await html(GearTab, { select: { group: 'carry', slot: 'main' } })
    expect(back).not.toContain('data-slot-taken')
    expect(back).not.toContain('data-scan-taken')
  })
})

describe('不變式 4874：fix-v017 F14：急救', () => {
  it('提示寫引擎的結果：沒處理好時說明沒處理好', async () => {
    const seen = new Set<string>()
    const { pinia, e, ui } = await start(false)
    const pc = (e.state as unknown as { pc: string }).pc
    const m = mountHeadless(MedicalPanel, {}, [pinia])
    const toast = vi.spyOn(ui, 'toast')
    for (let i = 0; i < 12 && seen.size < 2; i++) {
      // 受傷：上一次的「急救過」跟著拿掉
      expect(e.commit({ summary: '測試', action: 'ui.test', changes: [{ op: 'actor.track', id: pc, track: 'hp', delta: -2 }] } as never)).toBeNull()
      ;(m.setup().aid as (x: unknown) => void)({ id: pc, aid: { by: pc } })
      const said = String(toast.mock.calls.at(-1)![0])
      const last = e.state.reports.filter((r) => r.action === 'medical.aid').at(-1)!
      expect(said).toBe(last.outcome.summary)
      expect(said).not.toBe('急救做完了。')
      if (last.outcome.result === 'fail') { expect(said).toContain('沒有處理好'); seen.add('fail') }
      if (last.outcome.result === 'success') { expect(said).toContain('傷口處理好了'); seen.add('ok') }
    }
    expect([...seen].sort()).toEqual(['fail', 'ok'])
    m.unmount()
  })
})
