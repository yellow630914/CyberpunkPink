import { it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { TEST_HULL, enemyUnit, hullPilot, partyUnit } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
vi.mock('../../src/router', () => ({ FULL_PAGES: [], router: {} }))
it('x', () => {
  setActivePinia(createPinia())
  const e = useEngine()
  e.newGame({ seed: 7, testFeatures: [TEST_HULL] })
  const raw = (u: unknown) => ({ from: 'unit', unit: u })
  e.startBattle({ mode: 'meat', grade: 1, cover: { ally: [0,0,0,0], foe: [0,0,0,0] }, allies: [raw(partyUnit(0,1))], foes: [raw(hullPilot(1, { mount: { turns: 3 } }))], origin: { escapable: false, place: 'x' } } as never)
  for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
  throw new Error(JSON.stringify(Object.values(e.battle!.units).map((u) => [u.id, u.side, JSON.stringify(u.hull), (u as any).hidden])) + ' ' + JSON.stringify(Object.keys(e.battle!.units.f1!.ext)) + '#' +JSON.stringify(Object.values(e.battle!.units).map((u) => [u.id, u.side, !!u.hull, (u as any).hidden])))
})
