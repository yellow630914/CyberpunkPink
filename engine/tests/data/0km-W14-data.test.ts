// 0km-W14 的資料：正式包（packs/base/pack.json）裡飾品與工具的被動、W12 交下來的道具資料（treat、on_subdue、battle_use、uses、scan_block、use.meat）。
// 依據 dev/work/0km-plan.md 3.25、3.27、5.1 W14 列；docs/log/DECISIONS.md 2026-12-18。轉換器的測試在 tools/import/tests/test_0km_w14.py；引擎的行為在 tests/features/0km-W14.test.ts。
// 這裡做兩件事：一、資料長什麼樣（逐件抽查）；二、正式包整份載得進去（features/gear 的 ready 查 acc_exposure、expires_days、battle_use、on_subdue、uses），
// 而且戴上去之後引擎真的算（條件檢定的 at／vs、親和同類不疊、鏽水的恐懼抗性與冰后原型只確認還在）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, ItemEntry, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { equip } from '../../src/features/gear'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ITEMS = new Map((FORMAL.content.item as Rec[]).map((i) => [i.id as string, i]))
const item = (id: string): Rec => {
  const e = ITEMS.get(id)
  if (!e) throw new Error(`正式包沒有 ${id}`)
  return e
}

const SOCIAL = ['acc_oldport_pearl', 'acc_kunlun_yingluo', 'acc_couture_garter_belt', 'acc_gold_cufflinks']
const MEDIA = ['acc_hologram_bowtie', 'acc_collab_thigh_highs', 'acc_streamer_bracelet', 'acc_idol_hairpin']

describe('0km-W14 資料：親和（被動的第七種）', () => {
  it('八件飾品：社交四件、媒體四件，都寫 { affinity, amount: 1 }', () => {
    for (const id of SOCIAL) expect(item(id).effects, id).toContainEqual({ affinity: 'social', amount: 1 })
    for (const id of MEDIA) expect(item(id).effects, id).toContainEqual({ affinity: 'media', amount: 1 })
    const all = [...ITEMS.values()].filter((e) => (e.effects ?? []).some((x: Rec) => 'affinity' in x)).map((e) => e.id).sort()
    expect(all).toEqual([...SOCIAL, ...MEDIA].sort())
  })
})

describe('0km-W14 資料：條件檢定、曝露度、期限', () => {
  it('條件檢定的寫法：地區 at、對象 vs、風格 if', () => {
    expect(item('acc_masterless_collar').effects).toEqual([{ check: { skills: ['negotiate'], at: ['hive', 'under'], vs: ['nora'] }, amount: 1 }])
    expect(item('acc_tokkou_armband').effects).toEqual([{ check: { skills: ['negotiate'], at: ['sakuramachi'] }, amount: 1 }])
    expect(item('acc_translator_ear_clip').effects).toEqual([{ check: { skills: ['negotiate'], vs: ['outsider'] }, amount: 1 }])
    expect(item('acc_translator_ear_clip').desc).toContain('外地人')
    expect(item('acc_hologram_ring').effects).toEqual([{ stat: 'style_value', amount: 1, if: [{ kind: 'style', tag: 'vtuber' }] }])
    expect(item('acc_guild_bronze_badge').effects).toContainEqual({ stat: 'style_value', amount: 1, if: [{ kind: 'style', tag: 'maid' }] })
    expect(item('acc_coin_waist_chain').effects).toEqual([{ check: { tags: ['dance'] }, amount: 1 }])
  })

  it('飾品的曝露度用 acc_exposure（核心不收飾品的 exposure）；期限飾品 expires_days 7', () => {
    for (const id of ['acc_garter_stockings', 'acc_couture_garter_belt', 'acc_glow_fishnets', 'acc_body_chain']) expect(item(id).acc_exposure, id).toBe(1)
    for (const e of ITEMS.values()) if (e.category === 'accessory') expect(e.exposure, e.id).toBeUndefined()
    for (const id of ['acc_hologram_leg_tattoo', 'acc_light_pattern_patch']) expect(item(id).expires_days, id).toBe(7)
  })

  it('確認：鏽水的抵抗壓制（0km-AP 近似，取代 W13 的恐懼與威嚇）、冰后原型（FU1）還在', () => {
    const rust = item('drug_rust_water').drug.effects as Rec[]
    expect(rust).toContainEqual({ check: { tags: ['resist:suppressed'] }, amount: 2, label: '鏽水（抵抗壓制）' })
    const ice = (FORMAL.content.tuning as Rec[]).find((t) => t.id === 'tn_ice_queen_proto')!
    expect(ice.effects).toContainEqual({ check: { tags: ['resist_lure', 'resist_lace'] }, amount: 5 })
    expect(ice.effects).toContainEqual({ check: { tags: ['subdue'], vs: ['sink_edge'] }, amount: 2 })
  })
})

describe('0km-W14 資料：旗標型被動（3.27）', () => {
  const stat = (id: string, name: string): number[] => (item(id).effects as Rec[]).filter((x) => x.stat === name).map((x) => x.amount)
  it('bench_anywhere：機械工具組 1、攜帶式工作台 2（同一個 best，只取最大的）', () => {
    for (const g of [1, 2, 3]) expect(stat(`tool_mech_toolkit_${g}`, 'bench_anywhere'), String(g)).toEqual([1])
    expect(stat('tool_portable_workbench', 'bench_anywhere')).toEqual([2])
    for (const id of ['tool_mech_toolkit_1', 'tool_portable_workbench']) expect((item(id).effects as Rec[]).find((x) => x.stat === 'bench_anywhere')!.best).toBe('tool:bench')
    for (const g of [1, 2, 3]) expect(item(`tool_mech_toolkit_${g}`).effects).toContainEqual({ check: { tags: ['off_bench'] }, amount: g, best: 'tool:mech_toolkit', label: '機械工具組' })
  })
  it('cyber_strip_anywhere、no_bridge_log', () => {
    expect(stat('tool_cyber_toolkit_2', 'cyber_strip_anywhere')).toEqual([1])
    expect(stat('tool_cyber_toolkit_3', 'cyber_strip_anywhere')).toEqual([1])
    expect(stat('tool_board', 'no_bridge_log')).toEqual([1])
  })
  it('工具的檢定標籤：mech_lock、climb、disguise、mimic_voice、drone_command', () => {
    const tags: Array<[string, string, number]> = [
      ['tool_lockpick_set_1', 'mech_lock', 1], ['tool_lockpick_set_2', 'mech_lock', 2], ['tool_grapple_gun', 'climb', 2], ['tool_backstage_chest', 'disguise', 2],
      ['tool_voice_bowtie', 'mimic_voice', 2], ['tool_remote_console_2', 'drone_command', 2], ['tool_remote_console_3', 'drone_command', 3],
    ]
    for (const [id, tag, n] of tags) expect(item(id).effects, id).toContainEqual(expect.objectContaining({ check: { tags: [tag] }, amount: n }))
  })
})

describe('0km-W14 資料：W12 交下來的', () => {
  it('急救凝膠 treat、鎖橋器 on_subdue、項圈與戒指的 battle_use、掃描器、醫療包 uses、防掃描', () => {
    for (const g of [1, 2, 3, 4]) expect(item(`it_medgel_${g}`).use.effects, String(g)).toContainEqual({ op: 'treat' })
    expect(item('it_bridge_lock').tags).toContain('restraint')
    expect(item('it_bridge_lock').on_subdue).toEqual([{ op: 'status', status: 'bridge_off' }])
    expect(item('acc_pheromone_collar').battle_use).toEqual({ ap: 1, per_battle: 1, range: [1, 1], do: [{ op: 'load', amount: '1d6', type: 'neural' }] })
    expect(item('acc_shock_ring').battle_use).toEqual({ ap: 1, per_battle: 1, range: [1, 1], do: [{ op: 'damage', amount: '1d6', type: 'em' }] })
    expect(item('tool_handheld_scanner').battle_use).toEqual({ ap: 0, per_turn: 1, target: 'foe', do: [{ op: 'status', status: 'scanned' }] })
    for (const g of [1, 2, 3]) expect(item(`tool_medkit_${g}`).uses, String(g)).toBe(5)
    for (const id of ['tool_shield_bag', 'acc_shield_arm_band', 'acc_port_cover_choker']) expect(item(id).effects, id).toContainEqual(expect.objectContaining({ stat: 'scan_block', amount: 1 }))
  })

  it('有同名快駭的十四個腳本：十個寫成 use: { meat, net }（現實那一半要有 quickhack 才用得了）；迴圈攝影機與誤報同名快駭戰鬥中沒有效果，不寫', () => {
    const scripts = [...ITEMS.values()].filter((e) => /^it_script_(jammer|cut_dose|reveal|resonance|loop_camera|false_alarm)_/.test(e.id))
    expect(scripts.length).toBe(14)
    const meat = scripts.filter((e) => e.use?.meat)
    expect(meat.length).toBe(10)
    for (const e of meat) {
      expect(e.use.meat, e.id).toMatchObject({ ap: 1, target: 'foe', tag_required: 'quickhack' })
      // 0km-FU2-net：只寫分層 { meat, net }：use 本身沒有 ap／effects／modes，內海那一半在 use.net
      expect(Object.keys(e.use).sort(), e.id).toEqual(['meat', 'net'])
      expect(e.use.net, e.id).toMatchObject({ ap: 1, target: 'foe' })
      expect(e.use.net.effects.length, e.id).toBeGreaterThan(0)
      expect(e.use.net.modes, e.id).toBeUndefined()
    }
    for (const e of scripts.filter((s) => !s.use?.meat)) expect(e.id).toMatch(/loop_camera|false_alarm/)
    // 其餘四種（抹除、補 RAM、降溫、破解）沒有同名快駭，只有內海那一半
    for (const e of [...ITEMS.values()].filter((i) => /^it_script_(eraser|backfill|cooldown_patch|enlighten)_/.test(i.id))) expect(e.use?.meat, e.id).toBeUndefined()
  })
})

// ---- 正式包整份載進來、戴上去之後引擎真的算 ----

const PACK_CONTENT = { id: 'base', content: FORMAL.content } as unknown as ContentPack
function rig(inventory: Rec[]) {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, PACK_CONTENT],
    pc: { attrs: { body: 12, charm: 12 }, skills: { negotiate: 2 } },
    patch: { inventory, time: { day: 3, hour: 10, minute: 0 } } as never,
  })
  return game
}
type G = ReturnType<typeof rig>
const step = (changes: Change[]): ReportDraft => ({ kind: 'system', action: 'test.step', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const wear = (g: G, id: string) => g.commit(equip(g.k, g.state, 'pc', id))
const mods = (g: G, ctx: Rec) => g.k.stats.checkModifiers(g.state, 'pc', { attr: 'charm', skill: 'negotiate', tags: [], ...ctx })
const sum = (parts: Array<{ value: number }>) => parts.reduce((n, p) => n + p.value, 0)

describe('0km-W14 資料：正式包載得進去、戴上去引擎真的算', () => {
  it('整份正式包載入不丟錯：飾品與工具的新欄位都過 features/gear 的 ready', () => {
    expect(() => rig([])).not.toThrow()
    const g = rig([])
    expect((g.k.content.get('item', 'acc_garter_stockings') as ItemEntry & Rec).acc_exposure).toBe(1)
    expect((g.k.content.get('item', 'acc_hologram_leg_tattoo') as ItemEntry & Rec).expires_days).toBe(7)
  })

  it('無主項圈：在蜂巢（或地下層）對野良交涉 +1；不在那兩區或對象不是野良就沒有', () => {
    const g = rig([{ id: 'acc_masterless_collar', qty: 1 }])
    wear(g, 'acc_masterless_collar')
    expect(sum(mods(g, { tags: ['place:hive', 'target:nora'] }))).toBe(1)
    expect(sum(mods(g, { tags: ['place:under', 'target:nora'] }))).toBe(1)
    expect(sum(mods(g, { tags: ['place:oldport', 'target:nora'] }))).toBe(0)
    expect(sum(mods(g, { tags: ['place:hive', 'target:hizakura'] }))).toBe(0)
    expect(sum(mods(g, { tags: ['place:hive'] }))).toBe(0)
  })

  it('翻譯耳夾：對外地人（target:outsider）交涉 +1，其他人沒有；特攻臂章只在櫻町', () => {
    const g = rig([{ id: 'acc_translator_ear_clip', qty: 1 }, { id: 'acc_tokkou_armband', qty: 1 }])
    wear(g, 'acc_translator_ear_clip')
    expect(sum(mods(g, { tags: ['target:outsider'] }))).toBe(1)
    expect(sum(mods(g, { tags: ['target:nora'] }))).toBe(0)
    wear(g, 'acc_tokkou_armband')
    expect(sum(mods(g, { tags: ['place:sakuramachi'] }))).toBe(1)
    expect(sum(mods(g, { tags: ['place:hive'] }))).toBe(0)
  })

  it('親和：社交四件戴在一起，交涉與誘惑的檢定只加 1（同類只取最大的一件）；媒體的親和不加交涉', () => {
    const g = rig(['acc_oldport_pearl', 'acc_kunlun_yingluo', 'acc_gold_cufflinks', 'acc_hologram_bowtie'].map((id) => ({ id, qty: 1 })))
    for (const id of ['acc_oldport_pearl', 'acc_kunlun_yingluo', 'acc_gold_cufflinks', 'acc_hologram_bowtie']) wear(g, id)
    const one = (skill: string) => sum(mods(g, { skill }))
    expect(one('negotiate')).toBe(1)
    expect(one('seduce')).toBe(1)
    expect(one('perform')).toBe(1)
    expect(one('firearms')).toBe(0)
  })

  it('背包的工具給全隊：醫療包 first_aid +N（同一個 best）、機械工具組的 off_bench 與開鎖工具的 mech_lock 只對自己的標籤', () => {
    const g = rig([{ id: 'tool_medkit_1', qty: 1 }, { id: 'tool_medkit_3', qty: 1 }, { id: 'tool_mech_toolkit_2', qty: 1 }, { id: 'tool_lockpick_set_2', qty: 1 }])
    expect(sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'tech', skill: 'medicine', tags: ['first_aid'] }))).toBe(3)
    expect(sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'tech', skill: 'mechanics', tags: ['craft', 'off_bench'] }))).toBe(2)
    expect(sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'tech', skill: 'mechanics', tags: ['craft'] }))).toBe(0)
    expect(sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'tech', skill: 'mechanics', tags: ['explore', 'pick', 'mech_lock'] }))).toBe(2)
    expect(g.k.stats.stat(g.state, 'pc', 'bench_anywhere')).toBe(1)
  })

  it('攜帶式工作台與機械工具組同帶：bench_anywhere 取最大的 2，不疊成 3；義體工具組 II 起不用工作台拆義體', () => {
    const g = rig([{ id: 'tool_mech_toolkit_1', qty: 1 }, { id: 'tool_portable_workbench', qty: 1 }, { id: 'tool_cyber_toolkit_2', qty: 1 }])
    expect(g.k.stats.stat(g.state, 'pc', 'bench_anywhere')).toBe(2)
    expect(g.k.stats.stat(g.state, 'pc', 'cyber_strip_anywhere')).toBe(1)
    g.commit(step([{ op: 'item', id: 'tool_portable_workbench', qty: -1 }]))
    expect(g.k.stats.stat(g.state, 'pc', 'bench_anywhere')).toBe(1)
  })
})
