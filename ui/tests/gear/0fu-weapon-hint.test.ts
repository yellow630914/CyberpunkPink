// 0fu（K15）：攜帶格沒有武器時，裝備分頁說一句。dev/work/0fu-start-weapon.md。
// 三種情況：背包裡有武器、沒拿在手上（叫玩家帶上）；背包也沒有武器（說會空手、去槍店買）；武器拿在手上（沒有提醒）。
// 建角第 9 步與總覽顯示引擎的提醒（summary.notes.gear）：讀程式碼確認有接。內容用最小假資料。

import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack, ItemStack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import GearTab from '../../src/dialogs/character/GearTab.vue'
import gearStepSrc from '../../src/components/creation/GearStep.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import { weaponHint } from '../../src/lib/gearView'

const bp = (id: string, kind: string, more: Record<string, unknown>) => ({ id, kind, name: `${id}名`, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const PACK: ContentPack = {
  id: 'ui_0fu_test',
  content: {
    blueprint: [
      bp('bp_pistol', 'weapon', { name: '測試手槍', grade: 3, class: 'pistol', carry: 'side', require: [{ type: 'barrel' }] }),
      bp('bp_suit', 'armor', { name: '測試連身服', grade: 2, armor: 1, covers: ['upper', 'lower'], weight_class: 'medium', require: [{ type: 'fiber' }] }),
    ],
    part: [
      { id: 'pt_barrel', name: 'pt_barrel名', type: 'barrel', material: 'mech', brand: 'starbelle', grade: 3, price: 100, legal: 'free', cells: 1, stats: { damage: 3 }, weight: 1, size: 1, state: 'new' },
      { id: 'pt_fiber', name: 'pt_fiber名', type: 'fiber', material: 'mech', brand: 'starbelle', grade: 2, price: 100, legal: 'free', cells: 1, stats: { armor: 2 }, weight: 1, size: 1, state: 'new' },
    ],
  },
}
const made = (uid: string, blueprint: string, parts: Record<string, string | string[]> = {}): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts } })
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

function setup(inventory: ItemStack[]) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  expect(e.commit({ summary: '放進背包。', changes: inventory.map((s) => ({ op: 'item', id: s.id, qty: s.qty, ...(s.data ? { data: s.data } : {}) })) })).toBeNull()
  return { pinia, e }
}
const hint = (e: ReturnType<typeof useEngine>) => weaponHint(e.gear.look, e.gear.inventory(), e.gear.of())
async function html(pinia: ReturnType<typeof createPinia>, comp: object): Promise<string> {
  const app = createSSRApp(comp)
  app.use(pinia)
  return renderToString(app)
}

describe('0fu 裝備分頁的武器提醒', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('背包裡沒有武器：說戰鬥會空手、去槍店買；畫面上有這一句', async () => {
    const { pinia, e } = setup([made('g2', 'bp_suit', { fiber: 'pt_fiber' })])
    const h = hint(e)
    expect(h?.kind).toBe('none')
    expect(h?.text).toContain('空手')
    expect(h?.text).toContain('槍店')
    expect(await html(pinia, GearTab)).toContain('data-weapon-hint="none"')
  })

  it('背包裡有武器、沒拿在手上：叫玩家帶上；拿上之後提醒消失；脫下又出現', async () => {
    const { pinia, e } = setup([made('g1', 'bp_pistol', { barrel: 'pt_barrel' })])
    expect(hint(e)?.kind).toBe('in_bag')
    expect(hint(e)?.text).toContain('帶上')
    expect(await html(pinia, GearTab)).toContain('data-weapon-hint="in_bag"')
    expect(e.gear.equip('g1')).toBeNull()
    expect(hint(e)).toBeNull()
    expect(await html(pinia, GearTab)).not.toContain('data-weapon-hint')
    expect(e.gear.unequip('g1')).toBeNull()
    expect(hint(e)?.kind).toBe('in_bag')
  })
})

describe('0fu 建角畫面接上引擎的提醒', () => {
  it('第 9 步與第 10 步總覽都顯示 summary.notes.gear（引擎的句子，畫面不自己寫）', () => {
    expect(gearStepSrc).toContain('summary.notes.gear')
    expect(newGameSrc).toContain('summary.notes.gear')
    expect(gearStepSrc).not.toContain('夜市碼頭')
    expect(newGameSrc).not.toContain('夜市碼頭')
  })
})
