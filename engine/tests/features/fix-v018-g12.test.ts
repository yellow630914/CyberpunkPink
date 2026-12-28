// fix-v018 G12（引擎那一半）：singers 列出隊上會「唱出來」的人，和 singBlocks 的「要會」是同一個條件；真的技能資料、真的素材庫。不變式 5084～5086。
import { describe, expect, it } from 'vitest'
import type { Change, Game } from '../../src'
import { meterOf, toMinutes } from '../../src'
import { makeActor, makeGame } from '../../src/testkit'
import { allFeatures } from '../../src/features'
import { readFileSync } from 'node:fs'
import { CORE_PACK, RULES_PACK } from '../../data'
import { singBlocks, singOut, singers } from '../../src/features/idol'

const SING = 'sk_idol_sing_out'
const idol = (id: string, tier: number) => makeActor({ id, name: id, role: 'companion', ext: { paths: [{ path: 'idol', slot: 'main', tier }] } } as never)
const give = (g: Game, changes: unknown[]) => g.commit({ kind: 'system', location: { ...g.state.location }, party: [], timeline: [], outcome: { result: 'x', summary: 'x' }, changes: changes as Change[] } as never)
const know = (g: Game, learned: string[], equipped: string[]) => give(g, [{ op: 'actor.ext', id: g.state.pc, key: 'abilities', value: { xp: 0, learned, equipped, spent: {} } }])

function world(): Game {
  const g = makeGame({ seed: 3, features: allFeatures(), content: [CORE_PACK] } as never).game
  give(g, [{ op: 'actor.add', actor: idol('star', 3) }, { op: 'actor.add', actor: idol('rookie', 2) }, { op: 'actor.add', actor: idol('away', 3) }, { op: 'party', id: 'star' }, { op: 'party', id: 'rookie' }])
  give(g, [{ op: 'media.make', footage: { title: '一段', text: '一段。', type: 'battle', quality: 3, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3, made_at: toMinutes(g.state.time), origin: 'own', celebrity: false, self: false, adult: false } }])
  return g
}

describe('不變式 5084、5085：singers', () => {
  it('隊上裝著「唱出來」的人，照隊伍的順序；沒裝、階數不到、不在隊上的都不列；和 singBlocks 的「要會」一致', () => {
    const g = world()
    expect(singers(g.k, g.state)).toEqual(['star'])
    know(g, [SING], [])
    expect(singers(g.k, g.state)).toEqual(['star'])
    know(g, [SING], [SING])
    expect(singers(g.k, g.state)).toEqual([g.state.pc, 'star'])
    for (const id of g.state.party) expect(singBlocks(g.k, g.state, { who: id }).includes('要會「唱出來」。'), id).toBe(!singers(g.k, g.state).includes(id))
  })

  it('夥伴唱：人氣記在她身上，主角的不動，訂閱是頻道共用的那一個', () => {
    const g = world()
    const f = Object.keys((g.state.ext.media as { footage: Record<string, unknown> }).footage)[0]!
    give(g, [{ op: 'media.clip', clip: { title: '片', angle: 'documentary', from: [f], intro: '雨夜的碼頭，兩個人對峙。', quality: 3, types: ['battle'], involves: { factions: [], people: [] }, celebrity: false, self: false, adult: false, forged: false, exclusive: true, draw: 4, trust: 3, risk: 2, uses: 2, made_at: toMinutes(g.state.time) } }])
    const ref = Object.keys((g.state.ext.media as { clips: Record<string, unknown> }).clips)[0]!
    const subs = meterOf(g.k, g.state, 'subs')
    const r = g.commit(singOut(g.k, g.state, { ref, who: 'star' }))[0]!
    expect(r.actor).toBe('star')
    expect(r.narration!.story).toEqual(['「片」這支片的內容：雨夜的碼頭，兩個人對峙。'])
    expect([meterOf(g.k, g.state, 'popularity', 'star'), meterOf(g.k, g.state, 'popularity', g.state.pc!)]).toEqual([2, 0])
    expect(meterOf(g.k, g.state, 'subs')).toBe(subs + 8)
  })
})

describe('不變式 5086：簽約的旗標和正式內容立的是同一個', () => {
  const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }).content
  it('偶像線簽約立的旗標就是規則表讀的那一個：簽了的主角唱不了，隊友照唱', () => {
    const flag = (RULES_PACK.content as unknown as Record<string, Array<Record<string, any>>>).idol_rule![0]!.sing.flag as string
    expect(JSON.stringify(C.quest!.find((q) => q.id === 'pth_idol')!.nodes)).toContain(`"set_flags":["${flag}"`)
    const g = world()
    know(g, [SING], [SING])
    give(g, [{ op: 'flag', key: flag, value: true }])
    const why = '簽了公司的偶像只能唱公司准的內容，把片唱出來是地下偶像的事。'
    expect([singBlocks(g.k, g.state, {}).includes(why), singBlocks(g.k, g.state, { who: 'star' }).includes(why)]).toEqual([true, false])
  })
})
