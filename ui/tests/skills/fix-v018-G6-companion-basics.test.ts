// fix-v018 G6：名冊上的夥伴花自己的歷練點升基本功（CORE_RULES 7.2 節、7.4 節「夥伴的歷練點由玩家替他花」）。不變式 4973。
// 級數、花多少、能不能、原因都是引擎的（skillUpBlock／skillUpCost／skillUpDraft 收 actor）；這裡看 store 有沒有把「是誰」交給引擎、畫面有沒有照著畫。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { makeActor } from '@engine/src/testkit'
import { Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { NEEDS_TEACHER } from '@engine/src/features/abilities'
import { joinChanges } from '@engine/src/features/roster'
import { useEngine } from '../../src/stores/engine'
import BasicSkills from '../../src/components/abilities/BasicSkills.vue'
import { closesOnLog } from '../../src/lib/closeOnLog'
import RosterDialog from '../../src/dialogs/RosterDialog.vue'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import characterSrc from '../../src/dialogs/CharacterDialog.vue?raw'
import { DRAFT } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => setActivePinia(createPinia()))

const ANN = makeActor({ id: 'r_ann', name: '安', role: 'npc', skills: { negotiate: 1, stealth: 4 } })

function setup(xp: number) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 5, draft: DRAFT as never, testContent: [] })).toEqual([])
  e.setAi({ useAi: false })
  const changes = [{ op: 'actor.add', actor: structuredClone(ANN) }, { op: 'actor.ext', id: 'r_ann', key: 'abilities', value: { xp, learned: [], equipped: [], spent: {} } }]
  expect(e.commit({ summary: '安來了', changes: changes as never })).toBeNull()
  return { pinia, e }
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown>): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const row = (h: string, skill: string): string => { const at = h.indexOf(`data-basic="${skill}"`); expect(at, skill).toBeGreaterThan(-1); const next = h.indexOf('data-basic="', at + 1); return h.slice(at, next < 0 ? undefined : next) }
const pips = (r: string): number => (r.match(/<i class="[^"]*\bon\b/g) ?? []).length

describe('fix-v018 G6：夥伴升基本功', () => {
  it('升一級：扣她自己的歷練點、她的級數 +1，主角的不動；紀錄多一則寫著是她', () => {
    const { e } = setup(25)
    const pc = e.state.pc!
    const mine = { xp: e.skills.mine().xp, lv: e.skills.basicLevel('negotiate') }
    expect(e.skills.mine('r_ann').xp).toBe(25)
    expect(e.skills.basicLevel('negotiate', 'r_ann')).toBe(1)
    expect(e.skills.basicCost('negotiate', 'r_ann')).toBe(20)
    expect(e.skills.basicBlock('negotiate', 'r_ann')).toBeNull()
    const logs = e.log.length
    expect(e.skills.basicUp('negotiate', 'r_ann')).toBeNull()
    expect(e.state.actors.r_ann!.skills.negotiate).toBe(2)
    expect(e.skills.basicLevel('negotiate', 'r_ann')).toBe(2)
    expect(e.skills.mine('r_ann').xp).toBe(5)
    expect(e.state.actors[pc]!.skills.negotiate ?? 0).toBe(mine.lv)
    expect(e.skills.mine().xp).toBe(mine.xp)
    expect(e.log.length).toBe(logs + 1)
    expect(JSON.stringify(e.log)).toMatch(/安的[^"]+升到了 2 級（花 20 點歷練點）。/)
  })

  it('不能升的原因是引擎的：歷練點不夠寫她的點數；4 級再往上要有人教；被擋下時狀態不動', () => {
    const { e } = setup(25)
    const before = structuredClone(e.state.actors.r_ann)
    expect(e.skills.basicBlock('stealth', 'r_ann')).toBe(NEEDS_TEACHER)
    expect(e.skills.basicUp('stealth', 'r_ann')).toBe(NEEDS_TEACHER)
    expect(e.state.actors.r_ann).toEqual(before)
    expect(e.skills.basicUp('negotiate', 'r_ann')).toBeNull()
    expect(e.skills.basicBlock('negotiate', 'r_ann')).toMatch(/歷練點不夠（.+升到 3 級要 30 點，現在 5 點）。/)
  })

  it('同一個元件：給了 actor 畫她的級數、花費、灰掉的原因；沒給就是主角', async () => {
    const { pinia, e } = setup(25)
    const h = await html(pinia, BasicSkills, { actor: 'r_ann' })
    expect((h.match(/data-basic="/g) ?? []).length).toBe(e.creation.skills.length)
    expect(pips(row(h, 'negotiate'))).toBe(1)
    expect(row(h, 'negotiate')).toMatch(/data-basic-cost[^>]*>20</)
    expect(row(h, 'negotiate')).not.toContain('aria-disabled')
    expect(row(h, 'stealth')).toContain(`title="${NEEDS_TEACHER}"`)
    expect(e.skills.basicUp('negotiate', 'r_ann')).toBeNull()
    const again = await html(pinia, BasicSkills, { actor: 'r_ann' })
    expect(pips(row(again, 'negotiate'))).toBe(2)
    expect(row(again, 'negotiate')).toContain('歷練點不夠')
    const pc = await html(pinia, BasicSkills, {})
    expect(pips(row(pc, 'streetwise'))).toBe(e.skills.basicLevel('streetwise'))
  })

  it('名冊卡寫她的歷練點，基本功用主角那一個元件（角色視窗也用它，不另做一套）', async () => {
    const { pinia, e } = setup(25)
    expect(e.commit({ summary: '進名冊', changes: joinChanges(new Game({ features: allFeatures(), content: [CORE_PACK] }).k, e.state, 'r_ann', {}) as never })).toBeNull()
    const h = await html(pinia, RosterDialog, { entryId: 1 })
    expect(h).toMatch(/data-member-xp[^>]*>25</)
    expect(h).toContain('data-basics-of="r_ann"')
    expect(rosterSrc).toMatch(/<BasicSkills v-if="[^"]+" :actor="m\.id"/)
    expect(characterSrc).toMatch(/<BasicSkills \/>/)
  })

  it('升完名冊視窗留著（接著看新的數字、升下一項），和角色視窗一樣', () => {
    const { e } = setup(25)
    expect(e.skills.basicUp('negotiate', 'r_ann')).toBeNull()
    expect(e.feed.reports.map((r) => r.action)).toContain('ability.skill_up')
    expect(closesOnLog('roster', e.feed.reports)).toBe(false)
    expect(closesOnLog('character', e.feed.reports)).toBe(false)
  })
})
