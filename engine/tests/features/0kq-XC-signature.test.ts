// 驗收測試：工單 0kq-X 的 C 組（世界）#1 敵人招牌行動。用正式基本包（engine/packs/base/pack.json）：
//   名冊最常見的幾種招牌行動（額外傷害骰的攻擊、標記與全隊命中 +1、被攻擊時命中 −N 的反應、遮蔽升一級）已轉成
//   enemy: true 的技能、敵人的 signature 引用它們；敵人身上裝著、AI 用得出來、反應真的改了命中。
// 資料出處：tools/import/dict/enemy_signature.json（轉換器 tools/import/enemy_signature.py）。
// 同時確認 C 組處理完的幾項資料：詞條的四件事件進了包、ai.note 去掉、「（未生效）」一個都不剩（C 組的範圍）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack } from '../../src'
import { aiStep, createKernel, performAction, readyFeatures } from '../../src'
import { eventWeight } from '../../src/features/director'
import { makeState } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { unitBuffs } from '../../src/features/abilities/unitdata'
import type { Arena } from '../helpers/battle'
import { arena, one, raw } from '../helpers/battle'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, unknown>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as ContentPack & { content: Record<string, Rec[]> }
const ENEMIES = FORMAL.content.enemy as Array<Rec & { id: string; kind?: string; grades: number[]; signature?: Array<string | { name: string; text: string }> }>
const ABILITIES = new Map((FORMAL.content.ability as Rec[]).map((a) => [a.id as string, a]))
const dice = (...v: number[]) => [...v, ...Array(150).fill(1)]

const refs = (): Array<[string, string]> => ENEMIES.flatMap((e) => (e.signature ?? []).filter((s): s is string => typeof s === 'string' && s.startsWith('ab_sig_')).map((s): [string, string] => [e.id, s]))

const world = (foes: unknown[], mode: 'meat' | 'net' = 'meat', cover = [0, 0, 0, 0]): Arena => arena(
  { mode, grade: 3, cover: { ally: [0, 0, 0, 0], foe: cover }, allies: [raw(one({ weapon: 'pistol' }, 1)), raw(one({ weapon: 'pistol' }, 2))] as never, foes: foes as never },
  allFeatures(),
  (k) => { k.content.loadPack(RULES_PACK as never); k.content.loadPack(FORMAL as never); readyFeatures(k) },
)
const enemyAt = (id: string, slot: number) => ({ from: 'enemy', id, grade: ENEMIES.find((e) => e.id === id)!.grades[0]!, slot })
const idOf = (enemy: string, name: string): string => {
  const e = ENEMIES.find((x) => x.id === enemy)!
  const hit = (e.signature ?? []).filter((s): s is string => typeof s === 'string' && s.startsWith('ab_sig_')).find((s) => String(ABILITIES.get(s)!.name).includes(name))
  expect(hit, `${enemy} 的 ${name}`).toBeTruthy()
  return hit!
}

describe('名冊最常見的招牌行動進了正式包（資料）', () => {
  it('引用的能力查得到、標了 enemy、名字與說明是名冊的原文、有效果', () => {
    const all = refs()
    expect(all.length).toBeGreaterThanOrEqual(40)
    expect(new Set(all.map(([, a]) => a)).size).toBeGreaterThanOrEqual(25)
    for (const [, id] of all) {
      const ab = ABILITIES.get(id)
      expect(ab, id).toBeTruthy()
      expect(ab!.enemy, id).toBe(true)
      expect(String(ab!.name).length, id).toBeGreaterThan(0)
      expect(String(ab!.text).length, id).toBeGreaterThan(10)
      expect(ab!.meat || ab!.net, id).toBeTruthy()
      expect(['active', 'reaction']).toContain(ab!.kind)
    }
  })
  it('同一段原文的敵人（基準敵人與它的具名敵人）共用同一個能力；轉不了的型態原樣留 { name, text }', () => {
    const sig = (id: string) => ENEMIES.find((e) => e.id === id)!.signature!
    expect(sig('en_sb_sergeant')).toContain(idOf('en_sb_sergeant', '集火'))
    expect(sig('en_nm_fc_starbelle_1')).toContain(idOf('en_sb_sergeant', '集火'))
    // 位移、感載、釘住等沒轉：站穩（身後那一格；遮蔽的 who 沒有 behind）、換位不花行動點
    expect(sig('en_sb_sergeant').some((s) => typeof s !== 'string' && s.name === '站穩')).toBe(true)
    expect(sig('en_honey_dancer').every((s) => typeof s !== 'string')).toBe(true)
  })
  it('「（未生效）」一個都不剩（敵人、任務、事件、委託詞條、區域、輿論對手這幾種）', () => {
    for (const kind of ['enemy', 'quest', 'event', 'commission_modifier', 'district', 'pr_opponent', 'special_map', 'guide', 'city_event']) {
      const left = (FORMAL.content[kind] ?? []).filter((e) => JSON.stringify(e).includes('未生效')).map((e) => e.id)
      expect(left, kind).toEqual([])
    }
  })
  it('ai.note（給編輯者看的備註）進包時去掉', () => {
    expect(ENEMIES.filter((e) => (e as Rec).ai && 'note' in ((e as Rec).ai as Rec)).map((e) => e.id)).toEqual([])
  })
  it('詞條的四件事件進了包', () => {
    const ids = new Set((FORMAL.content.event as Rec[]).map((e) => e.id))
    for (const id of ['cm_party_crowd', 'cm_crowd_shield', 'cm_drunk_target_fit', 'cm_reporter_footage']) expect(ids.has(id), id).toBe(true)
  })
})

describe('額外傷害骰的攻擊：AI 用得出來、行動點照扣、記一拍', () => {
  const cases: Array<[string, string]> = [
    ['en_hz_hk_seat', '一閃'], ['en_orihime_premier', '雙刃'], ['en_rouge_redpole', '斬'], ['en_chrome_welder', '紅熱刃'], ['en_bs_knight_captain', '橫掃'], ['en_hz_hk_maid', '清掃'],
  ]
  for (const [en, name] of cases) {
    it(`${en}「${name}」`, () => {
      const id = idOf(en, name)
      const a = world([enemyAt(en, 1)])
      const b = a.foe(1)
      b.ap.now = b.ap.max = 6
      expect((b.ext.abilities as { equipped: string[] }).equipped).toContain(id)
      const def = a.k.battle.getAction(id)!
      expect(def).toBeTruthy()
      expect(def.aiScore!(a.run(), b, a.ally(1))).toBe(3)
      const r = a.run(dice(0, 0, 15, 0, 0, 15))
      expect(aiStep(r, b)).toBe(true)
      expect(r.beats.some((x) => x.tag === 'skill' && (x.data as Rec | undefined)?.ability === id)).toBe(true)
      expect(b.ap.now).toBe(6 - 2)
      expect(b.uses[id] ?? 0).toBeLessThanOrEqual(1)
    })
  }
  it('多一顆傷害骰：同樣的骰面下，招牌打出來的傷害比一般的攻擊高', () => {
    const id = idOf('en_orihime_premier', '雙刃')
    const dmg = (sig: boolean): number => {
      const a = world([enemyAt('en_orihime_premier', 1)])
      const b = a.foe(1)
      b.ap.now = b.ap.max = 6
      const t = a.ally(1)
      const before = t.hp!.now
      const r = a.run(dice(12, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4))
      if (sig) performAction(r, b, a.k.battle.getAction(id)!, { unit: t.id }, { action: id })
      else r.attack(b, t, {})
      return before - t.hp!.now
    }
    expect(dmg(true)).toBeGreaterThan(dmg(false))
  })
})

describe('標記（命中 +2）與全隊命中 +1', () => {
  it('集火：標記一個目標，目標身上掛標記；行動點 −1', () => {
    const id = idOf('en_sb_sergeant', '集火')
    const a = world([enemyAt('en_sb_sergeant', 1)])
    const b = a.foe(1)
    b.ap.now = b.ap.max = 6
    const def = a.k.battle.getAction(id)!
    const r = a.run(dice(...Array(40).fill(10)))
    const t = a.ally(1)
    performAction(r, b, def, { unit: t.id }, { action: id })
    expect(t.statuses.map((s) => s.id)).toContain('marked')
    expect(b.ap.now).toBe(5)
  })
  it('全員注意：她這一方每個人掛上命中 +1，到她下一回合開始', () => {
    const id = idOf('en_police_inspector', '全員注意')
    const a = world([enemyAt('en_police_inspector', 1), enemyAt('en_hz_patrol', 2)])
    const b = a.foe(1)
    b.ap.now = b.ap.max = 6
    const r = a.run(dice(...Array(40).fill(10)))
    performAction(r, b, a.k.battle.getAction(id)!, undefined as never, { action: id })
    expect(unitBuffs(b).some((x) => x.id === 'sig_team_hit')).toBe(true)
    expect(unitBuffs(a.foe(2)).some((x) => x.id === 'sig_team_hit')).toBe(true)
    expect(b.ap.now).toBe(5)
  })
})

describe('遮蔽升一級', () => {
  it('橫車：她那一格的遮蔽升一級、每場一次', () => {
    const id = idOf('en_chrome_roadhunter', '橫車')
    const a = world([enemyAt('en_chrome_roadhunter', 1)])
    const b = a.foe(1)
    b.ap.now = b.ap.max = 6
    const def = a.k.battle.getAction(id)!
    expect(a.battle.cover.foe[0]!.level).toBe(0)
    const r = a.run(dice(...Array(40).fill(10)))
    performAction(r, b, def, undefined as never, { action: id })
    expect(a.battle.cover.foe[0]!.level).toBe(1)
    expect(b.uses[id]).toBe(1)
    expect(def.blocks!(a.run(), b).length).toBeGreaterThan(0)
  })
  it('守夜（內海的程式）：內海欄的遮蔽升一級', () => {
    const id = idOf('en_bs_warden', '守夜')
    expect(ABILITIES.get(id)!.net).toBeTruthy()
    expect(ABILITIES.get(id)!.meat).toBeUndefined()
  })
})

describe('被攻擊時命中 −N 的反應', () => {
  const hitOf = (a: Arena, target: ReturnType<Arena['foe']>): number => {
    const r = a.run(dice(12, ...Array(10).fill(3)))
    return r.attack(a.ally(1), target, {}).total
  }
  it('侍立：相鄰的友軍被攻擊時那一擊命中 −2，行動點 −1；沒有守衛時同樣的骰面高 2', () => {
    const id = idOf('en_hz_hk_maid', '侍立')
    const a = world([enemyAt('en_hz_patrol', 1), enemyAt('en_hz_hk_maid', 2)])
    const guard = a.foe(2)
    guard.ap.now = 3
    expect((guard.ext.abilities as { equipped: string[] }).equipped).toContain(id)
    const withGuard = hitOf(a, a.foe(1))
    expect(guard.ap.now).toBe(2)
    const b = world([enemyAt('en_hz_patrol', 1), enemyAt('en_hz_patrol', 2)])
    expect(hitOf(b, b.foe(1)) - withGuard).toBe(2)
  })
  it('完璧：每回合第一次被攻擊時命中 −3（不花行動點），第二次不再扣', () => {
    const a = world([enemyAt('en_hz_hk_seat', 1)])
    const seat = a.foe(1)
    const ap = seat.ap.now
    const first = hitOf(a, seat)
    const second = hitOf(a, seat)
    expect(seat.ap.now).toBe(ap)
    expect(second - first).toBe(3)
  })
})

describe('媽咪「懷裡」結局之後：媽咪的蠱惑事件比較常出現（rogue_mommy 3 以上 ×1.5）', () => {
  it('weight_mods 讀 rogue_mommy 計數器；沒到 3 不加權，到了 ×1.5；荊棘小姐的事件不受影響', () => {
    const k = createKernel(allFeatures())
    k.content.loadPack(RULES_PACK as never)
    k.content.loadPack(FORMAL as never)
    readyFeatures(k)
    const state = makeState()
    for (const id of ['wa_mommy_dream', 'wa_mommy_net']) {
      const e = k.content.get('event', id) as never
      state.counters['story:rogue_mommy'] = 2
      const base = eventWeight(k, state, e)
      state.counters['story:rogue_mommy'] = 3
      expect(eventWeight(k, state, e), id).toBeCloseTo(base * 1.5, 9)
    }
    const thorn = k.content.get('event', 'wa_thorn_dream') as never
    state.counters['story:rogue_mommy'] = 2
    const b = eventWeight(k, state, thorn)
    state.counters['story:rogue_mommy'] = 5
    expect(eventWeight(k, state, thorn)).toBeCloseTo(b, 9)
  })
})

describe('敵人掉落：常見的幾種純文字項目轉成 { item, chance }；「預設」去掉', () => {
  const drops = (id: string) => (ENEMIES.find((e) => e.id === id) as unknown as { loot: Rec[] }).loot.filter((l) => 'item' in l)
  it('鎮溺隊的抑制劑、蜜腺醫師的冷卻劑、酒保的感官藥劑、煙火師的炸藥：物品查得到、機率在 0～1', () => {
    const items = new Map((FORMAL.content.item as Rec[]).map((i) => [i.id as string, i]))
    for (const id of ['en_suppress_vanguard', 'en_suppress_marksman', 'en_suppress_leader', 'en_suppress_ace', 'en_honey_medic', 'en_chrome_pourer', 'en_fest_pyro']) {
      // 首領另外有一件保證的（v0.1.7 F2），這裡只看轉出來的那一件
      const ds = drops(id).filter((d) => d.top !== true)
      expect(ds.length, id).toBe(1)
      expect(items.has(ds[0]!.item as string), `${id} 的 ${String(ds[0]!.item)}`).toBe(true)
      expect(ds[0]!.chance as number).toBeGreaterThan(0)
      expect(ds[0]!.chance as number).toBeLessThanOrEqual(1)
    }
    expect(drops('en_suppress_ace')[1]).toMatchObject({ item: 'it_suppressant' })
  })
  it('「預設」「照預設」不再當掉落項目；轉不了的原樣留 { text }', () => {
    const texts = ENEMIES.flatMap((e) => ((e as Rec & { loot?: Rec[] }).loot ?? []).map((l) => l.text))
    expect(texts).not.toContain('預設')
    expect(texts).not.toContain('照預設')
    expect(texts.length).toBeGreaterThan(300)
  })
})
