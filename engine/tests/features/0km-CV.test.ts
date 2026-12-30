// 驗收測試：0km-CV 收斂第一批（使用者 2026-12-18「照建議做」；DECISIONS 2026-12-18：發散的道具刪掉或併進現有機制，不開新機制）。
// 不變式 3964–3967（dev/invariants.md）。
//   一、翻譯耳夾、防錄耳釘刪乾淨（正式包沒有、也沒有任何東西引用）；target:outsider 標籤保留。
//   二、胸針鏡頭戴著素材品質上限 +1（media 的 footage_cap）；髮飾麥克風戴著直播紀錄品質 +1（live 的 live_record_quality）。
//   三、讀人改成被動：現實第一回合誘惑攻擊命中 +2、交涉檢定 +2；輿論戰第一回合多 1 個編輯點；內海照舊沒有效果。
// 內容：飾品用正式包（packs/base/pack.json）；技能用正式的 abilities.json、paths.json、battle_statuses.json。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import pathsJson from '../../data/rules/paths.json'
import statusesJson from '../../data/rules/battle_statuses.json'
import type { ContentPack, GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { abilitiesFeature } from '../../src/features/abilities'
import { featureMods } from '../../src/features/abilities/mods'
import { combatFeature } from '../../src/features/combat'
import { equip } from '../../src/features/gear'
import { opinionFeature, readWar } from '../../src/features/opinion'
import { makeGame, METER_CONTENT } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ITEMS = new Map(FORMAL.content.item!.map((i) => [i.id as string, i]))

// ======================================================================
// 一、刪掉的兩件
// ======================================================================

describe('0km-CV 一：翻譯耳夾與防錄耳釘刪乾淨', () => {
  const GONE = ['acc_translator_ear_clip', 'acc_anti_rec_ear_stud']
  it('正式包的物品裡沒有，整份包的文字裡也沒有它們的 id 與名字', () => {
    for (const id of GONE) expect(ITEMS.has(id), id).toBe(false)
    const text = JSON.stringify(FORMAL.content)
    for (const id of GONE) expect(text.includes(id), id).toBe(false)
    expect(text).not.toMatch(/翻譯耳夾|反錄音耳釘/)
  })
  it('飾品剩 71 件（頸 22、腿 13、通用 36）', () => {
    expect([...ITEMS.values()].filter((i) => i.category === 'accessory')).toHaveLength(71)
  })
  it('目標標籤 target:outsider 還在（features/npcs/checkTags.ts，0km-W14 保留）', () => {
    const src = readFileSync(fileURLToPath(new URL('../../src/features/npcs/checkTags.ts', import.meta.url)), 'utf8')
    expect(src).toContain('target:outsider')
  })
})

// ======================================================================
// 二、胸針鏡頭、髮飾麥克風
// ======================================================================

const PACK_CONTENT = { id: 'base', content: FORMAL.content } as unknown as ContentPack
function rig(inventory: Rec[]) {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, PACK_CONTENT],
    pc: { attrs: { body: 12, charm: 12 }, skills: {} },
    patch: { inventory, time: { day: 3, hour: 10, minute: 0 } } as never,
  })
  return game
}
type G = ReturnType<typeof rig>
const wear = (g: G, id: string) => g.commit(equip(g.k, g.state, 'pc', id))
const statOf = (g: G, id: string): number => g.k.stats.stat(g.state, 'pc', id)

describe('0km-CV 二：胸針鏡頭與髮飾麥克風', () => {
  it('資料：被動效果各一筆 stat，說明一句；沒有留著「收音的素材」之類的缺口', () => {
    expect(ITEMS.get('acc_brooch_camera')).toMatchObject({ effects: [{ stat: 'footage_cap', amount: 1 }], desc: '戴著時，素材品質的上限 +1。' })
    expect(ITEMS.get('acc_hair_clip_mic')).toMatchObject({ effects: [{ stat: 'live_record_quality', amount: 1 }], desc: '戴著時，直播存下的那則紀錄品質 +1。' })
  })
  it('胸針鏡頭：沒戴 0、戴上 1、拿下 0', () => {
    const g = rig([{ id: 'acc_brooch_camera', qty: 1 }])
    expect(statOf(g, 'footage_cap')).toBe(0)
    wear(g, 'acc_brooch_camera')
    expect(statOf(g, 'footage_cap')).toBe(1)
    expect(statOf(g, 'live_record_quality')).toBe(0)
  })
  it('髮飾麥克風：沒戴 0、戴上 1；不影響素材品質上限', () => {
    const g = rig([{ id: 'acc_hair_clip_mic', qty: 1 }])
    expect(statOf(g, 'live_record_quality')).toBe(0)
    wear(g, 'acc_hair_clip_mic')
    expect(statOf(g, 'live_record_quality')).toBe(1)
    expect(statOf(g, 'footage_cap')).toBe(0)
  })
  it('兩件一起戴：各算各的', () => {
    const g = rig([{ id: 'acc_brooch_camera', qty: 1 }, { id: 'acc_hair_clip_mic', qty: 1 }])
    wear(g, 'acc_brooch_camera')
    wear(g, 'acc_hair_clip_mic')
    expect([statOf(g, 'footage_cap'), statOf(g, 'live_record_quality')]).toEqual([1, 1])
  })
})

// ======================================================================
// 三、讀人
// ======================================================================

const READ = 'sk_socialite_read_people'
const SIGNATURE = 'sk_socialite_in_character'
const SOCIALITE = (abilitiesJson as unknown as Rec[]).filter((a) => a.path === 'socialite')
const SOC_PATH = (pathsJson as unknown as Rec[]).find((p) => p.id === 'socialite')!
const read = SOCIALITE.find((a) => a.id === READ)!

describe('0km-CV 三：讀人的資料', () => {
  it('被動；現實有兩筆第一回合才算的修正；內海與輿論欄是 null；輿論戰的編輯點寫在技能的 stats', () => {
    expect(read.kind).toBe('passive')
    expect(read.prep).toBeUndefined()
    expect(read.meat).toEqual({ mods: [
      { kind: 'tease_hit', value: 2, when: { first_round: true } },
      { kind: 'save', value: 2, tags: ['negotiate'], when: { first_round: true } },
    ] })
    expect(read.net).toBeNull()
    expect(read.opinion).toBeNull()
    expect(read.stats).toEqual([{ stat: 'opinion_first_edit', amount: 1 }])
    expect(String(read.text)).toBe('第一回合：誘惑攻擊命中 +2，交涉檢定 +2。輿論戰第一回合多 1 個編輯點。')
  })
  it('名媛樹的預備技能剩千面一個；說來聽聽、假身分的前置照舊是讀人', () => {
    expect(SOCIALITE.filter((a) => a.kind === 'prep').map((a) => a.id)).toEqual(['sk_socialite_thousand_faces'])
    expect(SOCIALITE.filter((a) => a.after === READ).map((a) => a.id).sort()).toEqual(['sk_socialite_false_identity', 'sk_socialite_tell_me'])
  })
})

const PACK: ContentPack = {
  id: 'cv_read',
  content: {
    skill: [{ id: 'seduce', name: '誘惑', attr: 'charm', desc: '誘惑。' }, { id: 'negotiate', name: '交涉', attr: 'charm', desc: '交涉。' }, { id: 'perform', name: '表演', attr: 'charm', desc: '表演。' }],
    battle_status: structuredClone(statusesJson),
    path: [structuredClone(SOC_PATH)],
    // 只載入招牌與讀人（其餘技能的內海欄要網路功能，這張單不用）
    ability: structuredClone(SOCIALITE.filter((a) => a.id === SIGNATURE || a.id === READ)),
  },
} as unknown as ContentPack

describe('0km-CV 三：讀人在現實戰鬥', () => {
  const world = (ids: string[]) => {
    const a = arena(duel([one({ skills: { seduce: 2, negotiate: 2 }, ext: { abilities: { equipped: [SIGNATURE, ...ids], tiers: { socialite: 1 } } } })], [foe('minion', { ap: { now: 0, max: 0, regen: 0 } })]),
      [combatFeature, abilitiesFeature], (k) => { k.content.loadPack(PACK) })
    return a
  }
  const hit = (a: ReturnType<typeof world>): number => { const r = a.run(); return featureMods(r, r.unit('a1'), 'tease_hit', ['tease'], r.unit('f1')).reduce((s, p) => s + p.value, 0) }
  const negotiate = (a: ReturnType<typeof world>): number => { const r = a.run(); return r.mods('save', r.unit('a1'), r.unit('f1'), undefined, ['negotiate']).reduce((s, p) => s + p.value, 0) }
  const seduceAttack = (a: ReturnType<typeof world>): number => { const r = a.run(); return r.mods('save', r.unit('a1'), r.unit('f1'), undefined, ['tease']).reduce((s, p) => s + p.value, 0) }

  it('裝著：第一回合誘惑攻擊命中 +2、交涉檢定 +2；誘惑檢定（帶 tease 的）不重複加', () => {
    const base = world([])
    const on = world([READ])
    expect([hit(base), negotiate(base)]).toEqual([0, 0])
    expect([hit(on), negotiate(on)]).toEqual([2, 2])
    expect(seduceAttack(on)).toBe(seduceAttack(base))
  })
  it('過了第一回合就沒有', () => {
    const on = world([READ])
    on.battle.round = 2
    expect([hit(on), negotiate(on)]).toEqual([0, 0])
  })
  it('沒裝（只學不裝）沒有；別的檢定（表演）不加', () => {
    // 招牌的 1 階共鳴本來就給表演 +2，所以看的是「讀人」有沒有多加一筆
    const r = world([READ]).run()
    expect(r.mods('save', r.unit('a1'), r.unit('f1'), undefined, ['perform']).filter((p) => p.label === '讀人')).toEqual([])
    expect(hit(world([]))).toBe(0)
  })
})

describe('0km-CV 三：讀人在輿論戰', () => {
  const OP_PACK = {
    id: 'cv_op',
    content: {
      topic: [{ id: 'tp', name: '議題', kind: 'ignite', scores: { kaleido: 1, sakura: 1, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: [], people: [], types: ['scandal'] } }],
      pr_opponent: [{ id: 'pr', name: '公關', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }] }],
      opinion_card: [{ id: 'card_fact', name: '報導', kind: 'line', cost: 2, wind: 2 }],
    },
  } as unknown as ContentPack
  const war = (ids: string[]) => {
    const equipped = [SIGNATURE, ...ids]
    const { game } = makeGame({
      features: [combatFeature, abilitiesFeature, opinionFeature], content: [METER_CONTENT, OP_PACK, PACK],
      pc: { ext: { abilities: { xp: 0, learned: equipped, equipped, spent: { socialite: 0 } }, paths: [{ path: 'socialite', slot: 'main', tier: 1 }] } },
      patch: { time: { day: 3, hour: 10, minute: 0 } } as Partial<GameState>,
    })
    game.launch('opinion', { topic: 'tp', foe: 'pr' })
    return game
  }
  it('裝著讀人：第一回合編輯點多 1；沒裝沒有；衍生數值 opinion_first_edit 是 1', () => {
    const off = war([])
    const on = war([READ])
    expect(on.k.stats.stat(on.state, 'pc', 'opinion_first_edit')).toBe(1)
    expect(off.k.stats.stat(off.state, 'pc', 'opinion_first_edit')).toBe(0)
    expect(readWar(on.state)!.desk[0]!.ep).toBe(readWar(off.state)!.desk[0]!.ep + 1)
  })
})
