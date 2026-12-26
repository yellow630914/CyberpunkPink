// dev/work/fix-v017-waves.md F1：固定人物的屬性與基本功（NPCS 第 15 節）進內容、進角色；CORE_RULES 7.5 的十八位老師找得到、教得到；舊存檔補上。
// 正式的內容包（packs/base/pack.json）與全部的功能。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game, clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { abilitiesOf, lessonBlock, lessonDraft, skillUpBlock, skillUpDraft, teachOptions, teachableSkills } from '../../src/features/abilities'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { maxHpOf } from '../../src/features/medical'
import { CONSULT_KIND, interactions, meetChanges, npcOf, whereNow } from '../../src/features/npcs'
import { join } from '../../src/features/roster'
import { closeEvents } from '../helpers/0cs-pack'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })

const FORMAL = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'] as const
const FLAT = { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }
/** CORE_RULES 7.5 節那張表：基本功 → 老師 */
const TEACHERS: Record<string, string> = {
  brawl: 'npc_rin', athletics: 'npc_sanmao', heavy: 'npc_greta', firearms: 'npc_jo', piloting: 'npc_mara', stealth: 'npc_nana',
  mechanics: 'npc_dandelion', cyberware: 'npc_fengfeng', medicine: 'npc_nora_sin', interface: 'npc_echo', investigate: 'npc_frost', streetwise: 'npc_lian',
  intimidate: 'npc_debbie_reed', composure: 'npc_jonah', sync: 'npc_mashiro', negotiate: 'npc_lubo', seduce: 'npc_monroe', perform: 'npc_vivian_cole',
}
const MATES = FORMAL.npc!.filter((n) => n.kit).map((n) => n.id as string)
const row = (id: string): Rec => FORMAL.npc!.find((n) => n.id === id)!

const blank = (c: Record<string, Rec[]> = FORMAL, packs: unknown[] = []): Game =>
  new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: c }], packs, strict: true, ai: { ai: 0 } } as never)
function started(c: Record<string, Rec[]> = FORMAL): Game {
  const g = blank(c)
  const arr = [...creationLimits(g.k, g.state).attrArray].sort((a, b) => b - a)
  const attrPick = Object.fromEntries(['reflex', 'charm', 'body', 'intellect', 'resolve', 'tech'].map((a, i) => [a, arr[i] ?? 0]))
  const favor = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', 'under')?.favor?.choose_one?.[0]
  const draft = { name: '露', gender: 'female', age: 24, origin: 'under', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus: { reflex: 2 }, skills: {}, perks: [], bridge: 'cyb_hive_generic_100', cyber: [], gear: [] } as unknown as CreationDraft
  g.newGame({ seed: 20261226, setup: (state, k) => buildCreationReport(k, state, draft) })
  closeEvents(g)
  return g
}
const sys = (g: Game, changes: unknown[]) => g.commit({ kind: 'system', action: 'test.f1', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
/** 認識之後進名冊 */
const enter = (g: Game, id: string): void => {
  if (!(g.state.ext.npcs as Rec).rel[id]) sys(g, meetChanges(g.k, g.state, id))
  if (!Object.hasOwn((g.state.ext.roster as Rec)?.members ?? {}, id)) g.commit(join(g.k, g.state, id))
}
const reload = (g: Game, packs: unknown[] = []): Game => {
  const next = blank(FORMAL, packs)
  expect(next.load(g.save('manual', 't'))).toBeNull()
  return next
}
/** 沒有第 15 節那時候的內容包 */
const OLD: Record<string, Rec[]> = { ...FORMAL, npc: FORMAL.npc!.map(({ attrs: _a, skills: _s, ...n }) => n) }

describe('不變式（待編號）：每一位固定人物都有自己的屬性與基本功', () => {
  it('146 位都寫了六項屬性與至少一項基本功，沒有人是全 10；行者與街坊沒有兩個人的屬性一樣', () => {
    const known = new Set((RULES_PACK.content as Record<string, Rec[]>).skill!.map((s) => s.id))
    expect(FORMAL.npc!.length).toBe(146)
    const bad = FORMAL.npc!.filter((n) => !n.attrs || ATTRS.some((a) => !(n.attrs[a] >= 1 && n.attrs[a] <= 18)) || ATTRS.every((a) => n.attrs[a] === 10)
      || Object.keys(n.skills ?? {}).length === 0 || Object.entries(n.skills).some(([s, v]) => !known.has(s) || !((v as number) >= 1 && (v as number) <= 6)))
    expect(bad.map((n) => n.id)).toEqual([])
    const by = new Map<string, string[]>()
    for (const n of FORMAL.npc!) { const key = ATTRS.map((a) => n.attrs[a]).join('/'); by.set(key, [...(by.get(key) ?? []), n.id]) }
    expect([...by.values()].filter((x) => x.length > 1)).toEqual([])
  })

  it('夥伴的屬性合計不超過建角的主角（74）；除了老師那一項，基本功不超過 4 級', () => {
    expect(MATES.length).toBeGreaterThanOrEqual(12)
    for (const id of MATES.filter((x) => !['npc_odette', 'npc_axie', 'npc_sumire', 'npc_jess', 'npc_arashi', 'npc_hale', 'npc_yoi', 'npc_akatobi', 'npc_nova', 'npc_carmen', 'npc_morrison'].includes(x))) {
      const n = row(id)
      expect(ATTRS.reduce((s, a) => s + n.attrs[a], 0), id).toBeLessThanOrEqual(74)
      for (const [s, v] of Object.entries(n.skills)) expect(v as number, `${id} ${s}`).toBeLessThanOrEqual(TEACHERS[s] === id ? 6 : 4)
    }
  })

  it('變成角色與進名冊的人帶著內容寫的值，生命是 20＋體格 × 2；讀檔不再動他', () => {
    const g = started()
    enter(g, 'npc_jo')
    const jo = g.state.actors.npc_jo!
    expect(jo.attrs).toEqual(row('npc_jo').attrs)
    expect(jo.skills).toEqual(row('npc_jo').skills)
    expect(jo.hp).toBe(maxHpOf(g.k, g.state, 'npc_jo'))
    const next = reload(g)
    expect(next.state.actors).toEqual(g.state.actors)
  })
})

describe('不變式（待編號）：CORE_RULES 7.5 的老師找得到，5、6 級學得到', () => {
  let g: Game
  beforeAll(() => { g = started() })

  it('十八位都在：認識了就列得出「請教」，那一項教到 6 級；一週裡找得到人', () => {
    const ids = Object.values(TEACHERS)
    sys(g, ids.filter((id) => !(g.state.ext.npcs as Rec).rel[id]).flatMap((id) => meetChanges(g.k, g.state, id)))
    const missing: string[] = []
    for (const [skill, id] of Object.entries(TEACHERS)) {
      expect(g.state.actors[id]!.skills[skill], id).toBe(6)
      expect(teachableSkills(g.k, g.state, g.state.pc!, id), id).toContain(skill)
      expect(interactions(g.k, g.state, id).map((x) => x.kind), id).toContain(CONSULT_KIND)
      let seen = false
      for (let day = 1; day <= 14 && !seen; day++) for (const hour of [2, 7, 13, 17, 21]) {
        const s = { ...g.state, time: { ...g.state.time, day, hour, minute: 0 } } as typeof g.state
        if (whereNow(g.k, s, id)) { seen = true; break }
      }
      if (!seen) missing.push(id)
    }
    expect(missing).toEqual([])
  })

  it('跟喬學槍械：親密度不到 40 付學費上到 5 級；到了 40 不收錢，上到 6 級', () => {
    const pc = g.state.pc!
    enter(g, 'npc_jo')
    sys(g, [{ op: 'actor.skill', id: pc, skill: 'firearms', delta: 4 - (g.state.actors[pc]!.skills.firearms ?? 0) },
      { op: 'actor.ext', id: pc, key: 'abilities', value: { ...abilitiesOf(g.state, pc), xp: 200 } }, { op: 'cred', delta: 10_000 }])
    if (!g.state.party.includes('npc_jo')) sys(g, [{ op: 'party', id: 'npc_jo' }])
    const o = { skill: 'firearms', from: { npc: 'npc_jo' } }
    expect(skillUpBlock(g.k, g.state, pc, 'firearms')).not.toBeNull()
    const lessons = (level: number, price: number): void => {
      const row1 = teachOptions(g.k, g.state, { npc: 'npc_jo' }).find((x) => x.skill === 'firearms')!
      expect(row1.level).toBe(level)
      const cred = g.state.money.cred
      for (let i = 0; i < 8 && skillUpBlock(g.k, g.state, pc, 'firearms') !== null; i++) {
        expect(lessonBlock(g.k, g.state, o)).toBeNull()
        g.commit(lessonDraft(g.k, g.state, o))
        closeEvents(g)
      }
      expect(cred - g.state.money.cred).toBe(price)
      g.commit(skillUpDraft(g.k, g.state, pc, 'firearms'))
      expect(g.state.actors[pc]!.skills.firearms).toBe(level)
    }
    sys(g, [{ op: 'meter', kind: 'affinity', key: 'npc_jo', set: 10 }])
    lessons(5, 1500)
    sys(g, [{ op: 'meter', kind: 'affinity', key: 'npc_jo', set: 40 }])
    lessons(6, 0)
  })
})

describe('不變式（待編號）：舊存檔的固定人物補上內容寫的值，玩家花過的不弄丟，只補一次', () => {
  const old = (): Game => {
    const g = started(OLD)
    for (const id of ['npc_zero', 'npc_jo', 'npc_mashiro']) enter(g, id)
    expect(g.state.actors.npc_jo!.attrs).toEqual(FLAT)
    return g
  }

  it('沒動過的整組換成內容的值，生命補到新的上限；再讀一次不變', () => {
    const g = reload(old())
    for (const id of ['npc_zero', 'npc_jo', 'npc_mashiro']) {
      expect(g.state.actors[id]!.attrs, id).toEqual(row(id).attrs)
      expect(g.state.actors[id]!.skills, id).toEqual(row(id).skills)
      expect(g.state.actors[id]!.hp, id).toBe(maxHpOf(g.k, g.state, id))
    }
    expect(reload(g).state.actors).toEqual(g.state.actors)
  })

  it('換義體加的 1 點留著、資料上的跟著改；受的傷不變；歷練點升過的取高的，重疊的級數退回歷練點', () => {
    const g = old()
    sys(g, [
      { op: 'npcs.life.attr', npc: 'npc_jo', attr: 'reflex', delta: 1 }, { op: 'npcs.patch', npc: 'npc_jo', patch: { attrs: { ...FLAT, reflex: 11 } } },
      { op: 'actor.track', id: 'npc_jo', track: 'hp', delta: -15 },
      { op: 'actor.skill', id: 'npc_jo', skill: 'heavy', delta: 4 }, { op: 'actor.skill', id: 'npc_jo', skill: 'firearms', delta: 2 }, { op: 'actor.skill', id: 'npc_jo', skill: 'perform', delta: 1 },
      { op: 'actor.ext', id: 'npc_jo', key: 'abilities', value: { ...abilitiesOf(g.state, 'npc_jo'), xp: 7 } },
      { op: 'actor.track', id: 'npc_zero', track: 'hp', delta: -39 },
    ])
    const next = reload(g)
    const jo = next.state.actors.npc_jo!
    const want = row('npc_jo')
    expect(jo.attrs).toEqual({ ...want.attrs, reflex: want.attrs.reflex + 1 })
    expect(npcOf(next.k, next.state, 'npc_jo')!.attrs).toEqual(jo.attrs)
    expect(jo.hp).toBe(maxHpOf(next.k, next.state, 'npc_jo') - 15)
    expect(jo.skills).toEqual({ ...want.skills, heavy: 4, perform: 1 })
    // 重裝 1～3 級（60）、槍械 1～2 級（30）內容本來就給了；重裝第 4 級與表演照舊算他自己練的
    expect(abilitiesOf(next.state, 'npc_jo').xp).toBe(7 + 60 + 30)
    // 體格比 10 低的人：受了傷也不會因為補值倒下
    expect(next.state.actors.npc_zero!.hp).toBe(1)
  })

  it('玩家的世界包寫的人照他寫的，不動', () => {
    const mine = { ...clone(row('npc_jo')), attrs: { ...FLAT, body: 12 }, skills: { firearms: 1 } }
    const g = old()
    const next = reload(g, [{ id: 'my_pack', name: '我的包', version: 1, format: 'cpp-worldpack', role: 'player', content: { npc: [mine] } }])
    expect(next.state.actors.npc_zero!.attrs).toEqual(row('npc_zero').attrs)
    expect(next.state.actors.npc_jo!.attrs).toEqual(FLAT)
  })
})
