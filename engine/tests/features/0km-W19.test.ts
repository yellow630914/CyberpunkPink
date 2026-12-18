// 驗收測試：0km-W19 收尾接線（dev/work/0km-W19.md）。不變式 3973；3965、3968、3970（dev/invariants.md）。
//   一、鎖槍打得到目標：成品的 traits 帶進戰鬥的武器；正式包裡有 smart 的玩家武器與敵人武器，鎖槍對它們可用、對星旗制式槍灰掉。
//   二、髮飾麥克風實際生效：media.record 的 hint.quality 加在那一則紀錄轉成素材的品質上，夾在鏡頭等級的上限內。
//   三、極級炸膛照規格；圖示清單清掉刪除的兩件道具。
// 內容：武器、敵人用正式包（packs/base/pack.json）；快駭用正式包的 cs_lock_gun 與正式的規則表；媒體用測試自帶的最小假資料。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleStatusEntry, BattleWeapon, Change, ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { Game, productOf, readyFeatures, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import statuses from '../../data/rules/battle_statuses.json'
import { allFeatures } from '../../src/features'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { enemyUnit, isOverlay, overlayInit } from '../../src/features/enemies/stats'
import { stockFacts } from '../../src/features/gear'
import { hackFeature } from '../../src/features/hack'
import { convertDraft, hintOf, mediaFeature, readMedia } from '../../src/features/media'
import { makeGame, TEST_COMBAT } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const BP = new Map(FORMAL.content.blueprint!.map((b) => [b.id as string, b]))
const ENEMY = new Map(FORMAL.content.enemy!.map((e) => [e.id as string, e]))

const real = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

// ======================================================================
// 一、鎖槍打得到目標
// ======================================================================

/** 一個兵種戰鬥裡帶的武器（掛在格上的砲塔類走 overlayInit，其餘走 enemyUnit）。 */
const foeWeapons = (id: string): BattleWeapon[] => {
  const e = real.k.content.require<Parameters<typeof isOverlay>[0]>('enemy', id)
  if (isOverlay(e)) { const w = overlayInit(real.k, real.state, id, { grade: 3, allyCount: 1 }).weapon; return w ? [w] : [] }
  return enemyUnit(real.k, real.state, { from: 'enemy', id }, { grade: 3, allyCount: 1 }).weapons as BattleWeapon[]
}

const SMART_BP = ['wpn_azure_phoenix_3', 'wpn_azure_phoenix_4', 'wpn_swallow_3', 'wpn_swallow_4', 'wpn_bixi_3', 'wpn_bixi_4', 'wpn_white_rainbow_3', 'wpn_white_rainbow_4', 'wpn_singing_phoenix']
const SMART_FOES = ['en_kl_outer', 'en_kl_turret', 'en_kl_swordmaster', 'en_kl_warden', 'en_kl_senior', 'en_drone_smart']
const ISSUE_BP = ['wpn_m1_issue_pistol', 'wpn_m3_smg', 'wpn_m4_smg']

describe('0km-W19 一：資料與成品 traits', () => {
  it('崑崙的智慧槍九筆設計圖寫 traits: [smart]；星旗制式槍照舊 unhackable；沒有別的武器帶 smart', () => {
    for (const id of SMART_BP) expect(BP.get(id)!.traits, id).toEqual(['smart'])
    for (const id of ISSUE_BP) expect(BP.get(id)!.traits, id).toEqual(['unhackable'])
    const withSmart = FORMAL.content.blueprint!.filter((b) => (b.traits ?? []).includes('smart')).map((b) => b.id).sort()
    expect(withSmart).toEqual([...SMART_BP].sort())
  })
  it('成品（原廠組合）的特性帶進戰鬥的武器：智慧槍有 smart、星旗槍有 unhackable、一般的槍兩個都沒有', () => {
    const traitsOf = (id: string) => stockFacts(real.k, real.state, id).weapon!.traits
    for (const id of SMART_BP) expect(traitsOf(id), id).toContain('smart')
    for (const id of ISSUE_BP) expect(traitsOf(id), id).toContain('unhackable')
    for (const id of ISSUE_BP) expect(traitsOf(id), id).not.toContain('smart')
    expect(traitsOf('wpn_generic_pistol_frame_v1')).not.toContain('smart')
    expect(traitsOf('wpn_generic_pistol_frame_v1')).not.toContain('unhackable')
    // 類型自己的特性（近戰、掃射……）照舊在
    expect(traitsOf('wpn_swallow_3')).toEqual(expect.arrayContaining(['smart', ...stockFacts(real.k, real.state, 'wpn_swallow_3').weapon!.traits.filter((t) => t !== 'smart')]))
    expect(productOf(real.k.content, 'wpn_swallow_3')!.traits).toContain('smart')
  })
  it('敵人：說明寫明智慧武器的六種，武器帶 smart；星旗、其他的敵人沒有', () => {
    for (const id of SMART_FOES) expect(ENEMY.get(id)!.weapons.some((w: Rec) => (w.traits ?? []).includes('smart')), id).toBe(true)
    const others = FORMAL.content.enemy!.filter((e) => !SMART_FOES.includes(e.id) && (e.weapons ?? []).some((w: Rec) => (w.traits ?? []).includes('smart')))
    expect(others.map((e) => e.id)).toEqual([])
  })
  it('敵人的武器 smart 一路帶到戰鬥的單位', () => {
    for (const id of SMART_FOES) {
      expect(foeWeapons(id).some((w) => w.traits.includes('smart')), id).toBe(true)
    }
  })
})

describe('0km-W19 一：鎖槍對真的武器', () => {
  const lock = FORMAL.content.quickhack!.find((q) => q.id === 'cs_lock_gun') as Rec
  const PACK: ContentPack = {
    id: 'w19_hack',
    content: { skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '快駭的介面。' }], battle_status: statuses as BattleStatusEntry[], quickhack: [(({ brand: _b, ...r }) => r)(lock) as never] },
  }
  const hacker = one({
    tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
    ap: { now: 30, max: 30, regen: 3 }, pools: { ram: { now: 60, max: 60, regen: 2 } },
    ext: { deck: { grade: 1, firewall: 12, slots: ['cs_lock_gun'] }, abilities: { equipped: [], tiers: { netrunner: 1 } } },
  } as never)
  const blocksFor = (weapons: BattleWeapon[]): string[] => {
    const a = arena(duel([hacker], [foe('minion', { ap: { now: 0, max: 0, regen: 0 }, weapons } as never)]), [combatFeature, hackFeature, abilitiesFeature], (k: Kernel) => { k.content.loadPack(PACK); readyFeatures(k) })
    const run = a.run()
    return a.k.battle.getAction('hack.cs_lock_gun')!.targets!(run, run.unit('a1')).find((t) => 'unit' in t.target && t.target.unit === 'f1')!.blocks
  }

  it('崑崙的智慧槍（玩家用的成品）：鎖槍可用', () => {
    for (const id of SMART_BP) expect(blocksFor([stockFacts(real.k, real.state, id).weapon!]), id).toEqual([])
  })
  it('崑崙的敵人（正式包的資料）：鎖槍可用', () => {
    for (const id of SMART_FOES) expect(blocksFor(foeWeapons(id)), id).toEqual([])
  })
  it('星旗制式槍：灰掉，原因是不能被駭；一般的槍：灰掉，原因是不是智慧武器', () => {
    for (const id of ISSUE_BP) expect(blocksFor([stockFacts(real.k, real.state, id).weapon!])[0], id).toMatch(/不能被駭/)
    expect(blocksFor([stockFacts(real.k, real.state, 'wpn_generic_pistol_frame_v1').weapon!])[0]).toMatch(/不是智慧武器/)
  })
  it('星旗的敵人（制式槍）沒有 smart：灰掉', () => {
    const star = FORMAL.content.enemy!.find((e) => e.faction === 'lonestar' && (e.weapons ?? []).length > 0)
    if (!star) return
    expect(blocksFor(foeWeapons(star.id))[0]).toMatch(/不是智慧武器|不能被駭|沒有拿武器/)
  })
})

// ======================================================================
// 二、髮飾麥克風：hint.quality 加在那一則紀錄的品質上
// ======================================================================

const TOY: Feature = {
  id: 'w19_toy',
  install(k: Kernel) {
    k.stats.addStatProvider('rec_grade', 'w19_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
    })
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'w19_toy', validate: () => [] })
    k.meters.define({ kind: 'fame', owner: 'w19_toy', name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' })
  },
}
const sys = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })

describe('0km-W19 二：髮飾麥克風與「開台囉～」實際生效', () => {
  const qualityOf = (hint: Rec, rec = 3): { quality: number; cap: number; parts: Array<{ label: string; value: number }>; bonus: number | undefined } => {
    const g = makeGame({ features: [mediaFeature, TOY, TEST_COMBAT], pc: { ext: { rec } } }).game
    const changes = g.k.hooks.run('media.record' as never, { state: g.state, source: { kind: 'live', ref: 'lv1' }, label: '一場直播', hint } as never).flatMap((r) => r.result as Change[])
    expect(changes).toHaveLength(1)
    g.commit(sys(changes))
    const rec0 = Object.values(readMedia(g.state).records)[0]!
    g.commit(convertDraft(g.k, g.state, rec0.id))
    const f = Object.values(readMedia(g.state).footage)[0]!
    const made = g.state.reports.at(-1)!.timeline.find((b) => b.tag === 'media.convert')!.data as Rec
    return { quality: f.quality, cap: made.cap, parts: made.parts, bonus: rec0.bonus }
  }
  const base = { live: true, consent: 'aware' }

  it('hintOf 讀 quality：正整數收、夾 0～2；0、負的、非整數、字串都丟掉', () => {
    expect(hintOf({ quality: 1 }).quality).toBe(1)
    expect(hintOf({ quality: 2 }).quality).toBe(2)
    expect(hintOf({ quality: 9 }).quality).toBe(2)
    for (const bad of [0, -1, 1.5, '1', null]) expect(hintOf({ quality: bad }).quality, String(bad)).toBeUndefined()
  })
  it('沒有 quality：沒有加成，品質和以前一樣', () => {
    const r = qualityOf(base)
    expect(r.bonus).toBeUndefined()
    expect(r.parts.map((p) => p.label)).not.toContain('收音的功夫')
  })
  it('quality 1：那一則紀錄記 bonus 1，轉成素材時多一項「收音的功夫」+1，品質多 1', () => {
    const none = qualityOf(base)
    const one1 = qualityOf({ ...base, quality: 1 })
    expect(one1.bonus).toBe(1)
    expect(one1.parts).toContainEqual({ label: '收音的功夫', value: 1 })
    expect(one1.quality).toBe(none.quality + 1)
  })
  it('加完仍夾在鏡頭等級的上限內：鏡頭 I 級最高 1，加成不能超過', () => {
    const r = qualityOf({ ...base, quality: 2 }, 1)
    expect(r.cap).toBe(1)
    expect(r.quality).toBe(1)
  })
  it('quality 2 不會超過上限（鏡頭 III 級、沒有高品質時：基本 1 ＋ 鏡頭 1 ＋ 加成 2 超過 3，夾在 3）', () => {
    const r = qualityOf({ ...base, quality: 2 }, 3)
    expect(r.quality).toBeLessThanOrEqual(r.cap)
    expect(r.quality).toBe(Math.min(r.cap, qualityOf(base, 3).quality + 2))
  })
  it('讀檔：紀錄的 bonus 不是 0～2 的整數就丟掉；media.add 帶壞的 bonus 驗證不過', () => {
    const g = makeGame({ features: [mediaFeature, TOY, TEST_COMBAT] }).game
    const rec = { at: toMinutes(g.state.time), source: { kind: 'live', ref: 'x' }, label: '測', by: 'pc', grade: 3, type: 'daily', involves: { factions: [], people: [] }, marks: [], exclusive: true }
    for (const bonus of [3, -1, 1.5, '1']) expect(() => g.commit(sys([{ op: 'media.add', record: { ...rec, bonus } } as never])), String(bonus)).toThrow()
    g.commit(sys([{ op: 'media.add', record: { ...rec, bonus: 2 } } as never]))
    expect(Object.values(readMedia(g.state).records)[0]!.bonus).toBe(2)
  })
})

// ======================================================================
// 三、極級炸膛照規格；圖示清單
// ======================================================================

describe('0km-W19 三：極級炸膛與圖示清單', () => {
  const fx = (id: string) => productOf(real.k.content, id)!.fx as Rec
  it('極級原廠成品的炸膛骰數：短管 1、轟天 1、煙花 4；改三不變', () => {
    expect(fx('wpn_short_barrel_max').on_use.backfire.dice).toBe(1)
    expect(fx('wpn_sky_blaster_max').on_use.backfire.dice).toBe(1)
    expect(fx('wpn_fireworks_shell_max').on_use.backfire.dice).toBe(4)
    expect(fx('wpn_short_barrel_mod3').on_use.backfire.dice).toBe(1)
    expect(fx('wpn_fireworks_shell_mod3').on_use.backfire.dice).toBe(4)
  })
  it('圖示清單（csv、第 3 層的 sprite）沒有翻譯耳夾與防錄耳釘', () => {
    const root = (p: string) => readFileSync(fileURLToPath(new URL(`../../../${p}`, import.meta.url)), 'utf8')
    for (const p of ['docs/art/icons/items.csv', 'docs/art/style/icons-l3-sprite.svg', 'ui/public/icons-items.svg', 'ui/src/data/items.ts', 'ui/src/data/items2.ts']) {
      const text = root(p)
      expect(text, p).not.toMatch(/翻譯耳夾|反錄音耳釘|防錄耳釘|acc_translator_ear_clip|acc_anti_rec_ear_stud|it_c80f05|it_203b72/)
    }
  })
})
