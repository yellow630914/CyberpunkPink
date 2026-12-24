// fix-v014 M7（dev/work/fix-v014.md）：站在機甲墳場的整備坑，右欄「這裡」列得出「領走」與「機甲整備」，按下「領走」真的領走。
// 正式世界（正式包重建之後才會過）。不變式（待編號）：引擎在整備坑列出的「領走」，主畫面按下去就是引擎的 mech.take，不落到「還沒有接上系統」。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { DRAFT } from '../whitebox/S5a-helper'
import { mountHeadless } from '../helpers/headlessMount'
import MainScreen from '../../src/screens/MainScreen.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { window?: unknown }).window })

type Opt = { id: string; name: string; reason?: string; run: () => unknown }

describe('fix-v014 M7：主畫面的整備坑與修車廠', () => {
  it('墳場的拾荒者營地：停著機甲時「這裡」有「領走」，按下去就背在身上；薔薇驛的修車廠有「機甲整備」', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    const ui = useUi()
    expect(e.newGame({ seed: 7, draft: DRAFT as never, packs: [] })).toEqual([])
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }] })
    await router.push('/')
    expect((await e.world.arrive('b_rustbelt_mech_graveyard', 'F4')).status).toBe('applied')
    e.commit({ summary: '測試', action: 'ui.test', changes: [{ op: 'cred', delta: 100_000 }, { op: 'meter', kind: 'rep', key: '_', delta: 60 }] } as never)
    expect(e.garage.here().map((s) => s.service)).toEqual(['yard'])
    // 機師任務給的那一種（正式包沒有開墳場的賣場）
    const unit = {
      id: 'm1', frame: 'mf_mustang_3', grade: 3, core: 'core_1', pilot: (e.state as unknown as { pc: string }).pc, where: 'yard', overhauled: true, durability_now: 40, state: 'intact',
      mounts: { weapons: [], plates: [], aux: [] }, broken: [], upkeep_owed: 0, since: 0,
    }
    e.commit({ summary: '測試', action: 'ui.test', changes: [{ op: 'mech.put', unit, seq: 1 }] } as never)

    const m = mountHeadless(MainScreen, {}, [pinia, router])
    const opts = (): Opt[] => m.setup().hereOpts as Opt[]
    const id = e.garage.list()[0]!.id
    expect(opts().some((o) => o.id === 'svc:mech' && !o.reason)).toBe(true)
    const take = opts().find((o) => o.id === `mech.take:${id}`)!
    expect(take.name).toMatch(/^領走：/)
    const toast = vi.spyOn(ui, 'toast')
    await take.run()
    expect(e.garage.list()[0]!.where).toBe('carried')
    expect(toast.mock.calls.map((c) => c[0]).join('')).not.toContain('還沒有接上')
    expect(opts().some((o) => o.id.startsWith('mech.take:'))).toBe(false)

    await e.world.arrive('b_rustbelt_rose_station', 'F3')
    expect(e.garage.here().map((s) => s.service)).toEqual(['shop'])
    expect(opts().some((o) => o.id === 'svc:mech')).toBe(true)
    m.unmount()
  })
})
