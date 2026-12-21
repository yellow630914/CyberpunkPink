// 0lj-B：技能樹左欄的「已學會」總表（照類型分組）與樹裡已學的卡的勾記號。真引擎新建角色、學一個被動。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import AbilityTreeView from '../../src/components/AbilityTreeView.vue'
import { effectLine, learnedGroups } from '../../src/lib/skillView'
import { BRIDGE_PACK } from '../helpers/giveBridge'

const ab = (id: string, kind: string, tier: number, layer: string, more: Record<string, unknown> = {}) => ({ id, name: `${id}名`, text: `${id}的**說明**。\n第二行。`, path: 'tl', category: 'meat', tier, layer, kind, cap: 2, xp: tier * 20, cells: 1, meat: null, net: null, opinion: null, ...more })
const PACK = {
  id: 'ui_0lj_b',
  content: {
    path: [{ id: 'tl', name: '測試樹', tree: '樹', category: 'meat', signature: 'tl_sig', domains: { meat: 'strong', net: 'none', opinion: 'none' }, resonance: [{ tier: 1, cells: 1, text: '共鳴。', effect: { pending: true } }] }],
    ability: [ab('tl_sig', 'active', 1, 'signature'), ab('tl_pass', 'passive', 1, 'front', { after: 'tl_sig' }), ab('tl_act', 'active', 1, 'back', { after: 'tl_sig' })],
  },
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
function setup() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK, BRIDGE_PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const id = e.state.pc!
  expect(e.commit({ summary: '給技能資料。', changes: [{ op: 'actor.ext', id, key: 'abilities', value: { xp: 100, learned: [], equipped: [], spent: {} } }] })).toBeNull()
  return { pinia, e }
}
const html = (pinia: ReturnType<typeof createPinia>, props: Record<string, unknown> = {}) => {
  const app = createSSRApp(AbilityTreeView, props)
  app.use(pinia)
  return renderToString(app)
}

describe('0lj-B 已學會總表（不變式 4355）', () => {
  it('沒學任何技能：總表寫一句；樹裡沒有勾記號', async () => {
    const { pinia, e } = setup()
    expect(learnedGroups(e.skills.paths(), e.skills.abilities(), e.skills.mine()).filter((g) => g.rows.some((r) => r.path === 'tl'))).toEqual([])
    const h = await html(pinia, { tree: 'tl' })
    expect(h).toContain('data-learned-tab')
    expect(h).not.toContain('data-learned-mark')
    const l = await html(pinia, { tree: '__learned__' })
    expect(l).toContain('還沒有學會的技能。')
  })

  it('學一個被動：總表在「被動」組、有所屬樹與容量與一行效果；樹裡那張卡有勾，其他沒有', async () => {
    const { pinia, e } = setup()
    expect(e.skills.learn('tl_sig')).toBeNull()
    expect(e.skills.learn('tl_pass')).toBeNull()
    const gs = learnedGroups(e.skills.paths(), e.skills.abilities(), e.skills.mine())
    expect(gs.map((g) => g.kind)).toEqual(['active', 'passive'])
    const pass = gs.find((g) => g.kind === 'passive')!
    expect(pass.kindName).toBe('被動')
    expect(pass.rows).toEqual([expect.objectContaining({ id: 'tl_pass', treeName: '測試樹', cap: 2, line: 'tl_pass的說明。' })])
    expect(effectLine('**粗**字\n下一行')).toBe('粗字')
    const h = await html(pinia, { tree: 'tl' })
    expect((h.match(/data-learned-mark/g) ?? []).length).toBe(2)
    const l = await html(pinia, { tree: '__learned__' })
    expect(l).toContain('data-kind-group="passive"')
    expect(l).toContain('data-learned-row="tl_pass"')
    expect(h).toMatch(/data-learned-tab[^>]*>.*?class="tx mono"[^>]*>2</)
  })
})
