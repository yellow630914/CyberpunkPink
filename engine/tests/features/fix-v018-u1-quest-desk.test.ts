// v0.1.8 U1：任務點開的輿論戰，開打前選誰坐編輯台、帶哪些料（OPINION 4.3a、4.3b；和委託選路時的 desk、bring 同一套）。用正式基本包。
// 不變式 5006：任務點的輿論戰帶 desk、bring 時和委託走同一套開場（座位、進牌庫、扣 1 次）；沒選就和以前一模一樣；擋下時什麼都沒變；重來退回次數，認輸不退。
import { describe, expect, it, vi } from 'vitest'
import type { Change, Game } from '../../src'
import { toMinutes } from '../../src'
import { retryDefeat } from '../../src/features/defeat'
import { concede, readWar, resolveVisit } from '../../src/features/opinion'
import { WAR_OP } from '../../src/features/opinion/model'
import { readMedia } from '../../src/features/media/model'
import { actorOf } from '../../src/features/npcs'
import { QUEST_ACTIVITY, actNode, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
const nodeOf = (q: string, n: string): Rec => (listOf('quest') as Rec[]).find((x) => x.id === q)!.nodes.find((x: Rec) => x.id === n)
const put = (g: Game, changes: Change[]): void => g.k.changes.applyAll(g.state, changes)
const uses = (g: Game, ref: string): number => readMedia(g.state).footage[ref]!.uses

/** 站到任務點、開好視窗（還沒按開打） */
function at(q: string, n: string, o: { mate?: string } = {}): Game {
  const g = packGame(1)
  const node = nodeOf(q, n)
  const test = g.k.conditions.test.bind(g.k.conditions)
  g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'flag' || c?.kind === undefined ? test(c as never, ctx) : true)) as never
  for (const f of [...(node.requires?.flags ?? []), ...(node.requires?.flags_any ?? []).slice(0, 1)] as string[]) g.state.flags[`story:${f}`] = true as never
  const st = readStore(g.state)
  st.active[q] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  put(g, [storeChange(st) as Change])
  for (const id of [...(node.allies ?? []), ...(o.mate ? [o.mate] : [])] as string[]) {
    if (!g.state.actors[id]) put(g, actorOf(g.k, g.state, id) as Change[])
    if (!g.state.party.includes(id)) g.state.party.push(id)
  }
  if (node.at?.where === 'site') g.launch('site', { site: node.at.site, floor: (g.k.content.get('site', node.at.site) as unknown as Rec).floors[0].id })
  else {
    g.state.maps.at = null as never
    if (node.at?.where === 'block') g.state.location = { ...g.state.location, block: node.at.block, facility: node.at.facility } as never
  }
  delete g.state.ext.director
  g.launch(QUEST_ACTIVITY, { quest: q, node: n })
  return g
}
/** 素材庫放一件和議題有關的料，回編號 */
function footage(g: Game, q: string, n: string, used = 3): string {
  const topic = nodeOf(q, n).opinion.setup.topic
  const involves = (typeof topic === 'string' ? (g.k.content.get('topic', topic) as unknown as Rec) : topic).involves
  put(g, [{
    op: 'media.make',
    footage: { title: '側拍', text: '一段素材。', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: involves?.factions ?? [], people: involves?.people ?? [] }, uses: used, made_at: 1, origin: 'own', celebrity: false, self: false, adult: false },
  } as unknown as Change])
  return Object.keys(readMedia(g.state).footage).at(-1)!
}

describe('不變式 5006：任務點的輿論戰選座位、帶料', () => {
  it('選了兩個人、帶一件料：兩個人都坐上去，料變成牌庫裡的牌、扣 1 次，任務照樣在等這一場', () => {
    const g = at('cp_jo', '4', { mate: 'npc_penny' })
    const ref = footage(g, 'cp_jo', '4')
    g.commit(actNode(g.k, g.state, undefined, { desk: ['pc', 'npc_penny'], bring: [ref] }))
    const w = readWar(g.state)!
    expect(w.desk.map((s) => s.actor)).toEqual(['pc', 'npc_penny'])
    expect(w.brought).toEqual([{ ref, card: `bring:${ref}` }])
    expect([...w.deck, ...w.hand]).toContain(`bring:${ref}`)
    expect(uses(g, ref)).toBe(2)
    expect(windowView(g.k, g.state)).toMatchObject({ node: '4', step: 'wait' })
  })

  it('不選（沒有第四個參數、空的、空名單）：開出去的 setup 就是任務寫的，主角一個人坐；有腳本化開場的也一樣，帶了料開場照舊', () => {
    for (const [q, n] of [['cp_jo', '4'], ['fx_chihaya', '5d'], ['fc_blackspring', '3c']] as const) {
      const g = at(q, n)
      const setup = nodeOf(q, n).opinion.setup
      for (const pick of [undefined, {}, { desk: [], bring: [] }]) expect(actNode(g.k, g.state, undefined, pick).launch![0]!.setup, `${q} ${n}`).toEqual(setup)
      const ref = footage(g, q, n)
      const base = actNode(g.k, g.state, undefined, { bring: [ref] }).launch![0]!.setup as Rec
      expect(base).toEqual({ ...setup, bring: [ref] })
      g.commit(actNode(g.k, g.state, undefined, { bring: [ref] }))
      const w = readWar(g.state)!
      expect(w.desk.map((s) => s.actor)).toEqual(['pc'])
      const lines = g.state.reports.find((r) => r.action === 'opinion.start')!.timeline.map((b) => b.text).join('')
      for (const o of (setup.opens ?? []) as Rec[]) expect(lines, `${q} ${n}`).toContain(o.line.replace(/。+$/, ''))
    }
  })

  it('不在隊伍裡的人、用完的料：引擎擋下、說得出原因；視窗還開著、料沒有扣、不選照樣開得了', () => {
    const g = at('cp_jo', '4')
    const ref = footage(g, 'cp_jo', '4')
    const before = JSON.stringify(g.state)
    expect(() => g.commit(actNode(g.k, g.state, undefined, { desk: ['npc_penny'], bring: [ref] }))).toThrow(/編輯台/)
    expect(() => g.commit(actNode(g.k, g.state, undefined, { bring: [ref, 'ft_none'] }))).toThrow(/ft_none/)
    expect(JSON.stringify(g.state)).toBe(before)
    expect(windowView(g.k, g.state)!.step).toBe('open')
    g.commit(actNode(g.k, g.state))
    expect(readWar(g.state)).not.toBeNull()
  })

  it('被帶走之後重來：回到視窗還沒選的樣子，料退回 1 次；認輸：和委託一般的輸一樣不退', () => {
    const g = at('cp_jo', '4')
    const ref = footage(g, 'cp_jo', '4')
    g.commit(actNode(g.k, g.state, undefined, { bring: [ref] }))
    const w = structuredClone(readWar(g.state)!)
    put(g, [{ op: WAR_OP, war: { ...w, pending: 'visit', foe: { ...w.foe, capture: true } } } as unknown as Change])
    g.commit(resolveVisit(g.k, g.state))
    expect(uses(g, ref)).toBe(2)
    g.commit(retryDefeat(g.k, g.state))
    expect(readWar(g.state)).toBeNull()
    expect(uses(g, ref)).toBe(3)
    expect(windowView(g.k, g.state)).toMatchObject({ node: '4', step: 'open' })

    g.commit(actNode(g.k, g.state, undefined, { bring: [ref] }))
    g.commit(concede(g.k, g.state))
    expect(readWar(g.state)).toBeNull()
    expect(uses(g, ref)).toBe(2)
  })
})
