// 白箱 S4（dev/work/long-run-2026-12-23.md 第二節）：聲音提示、音樂的情境、素材清單（shell/audio）與特效提示（shell/fx）沒走到的分支。
// 規格：docs/art/AUDIO.md；DATA 第 17 節；dev/adr/0024、0124；不變式 1591～1600、3715～3719。引擎只推「該放哪一槽」，真的播放在介面（ui/src/audio、ui/src/fx）。
// 跑法：npx vitest run tests/whitebox/S4-audio-fx.whitebox.test.ts

import { describe, expect, it } from 'vitest'
import type { CheckRoll, Feature, FxBattleCue, Report, ReportAct, ReportKind, TimelineBeat } from '../../src'
import { audioManifest, cuesOf, fxOf, musicContextOf, musicFor } from '../../src'
import { makeKernel, makeState } from '../../src/testkit'

let n = 0
function rep(o: { kind?: ReportKind; timeline?: unknown; changes?: unknown; adult?: boolean; action?: string; actor?: string; acts?: unknown } = {}): Report {
  const t = { day: 3, hour: 12, minute: 0 }
  return {
    id: `r${++n}`, kind: o.kind ?? 'action', ...(o.action ? { action: o.action } : {}), time: { start: t, end: t }, location: { district: 'neon', block: 'street', scene: '街上' },
    party: [], timeline: o.timeline ?? [], changes: o.changes ?? [], outcome: { result: 'ok', summary: '' }, ...(o.adult ? { adult: true } : {}), ...(o.actor ? { actor: o.actor } : {}), ...(o.acts ? { acts: o.acts } : {}),
  } as unknown as Report
}
const beat = (tag?: string, data?: Record<string, unknown>, degree?: string, actor?: string): TimelineBeat =>
  ({ layer: 'meat', text: tag ?? '一句敘述', ...(tag ? { tag } : {}), ...(data ? { data } : {}), ...(degree ? { roll: { degree } as unknown as CheckRoll } : {}), ...(actor ? { actor } : {}) })
const fx = (r: Report | Report[], s = makeState()) => fxOf(makeKernel(), s, Array.isArray(r) ? r : [r])
const battle = (r: Report): FxBattleCue[] => fx(r).filter((c): c is FxBattleCue => c.family === 'battle')
const act = (o: Partial<ReportAct>): ReportAct => ({ unit: 'a1', action: 'x', icon: 'shoot', from: 0, to: 9, ...o }) as ReportAct
const heatState = (heat: number) => { const s = makeState(); s.ext.live = { session: { id: 'lv1', mode: 'activity', template: 'tpl', by: s.pc, heat } }; return s }

describe('聲音提示（docs/art/AUDIO.md 第 2 節；不變式 4442）', () => {
  it('成人場景的報告：主動權易手、檢定各出自己的槽；戰鬥的拍子不出聲；都沒有就安靜', () => {
    const swap = beat('round', { init_swap: [{ with: 'npc_b', to: 'npc_b' }] })
    const r = rep({ adult: true, timeline: [swap, beat(undefined, undefined, 'fail'), beat('hit', { target: 'x' }), beat()] })
    expect(cuesOf(makeKernel(), makeState(), [r]).map((c) => [c.beat, c.slot])).toEqual([[0, 'sfx_scene_swap'], [1, 'sfx_check_fail']])
  })

  it('大額打賞用大的那一槽；特效與聲音同一個判斷', () => {
    const r = rep({ changes: [{ op: 'live.add', heat: 5, tips: 40 }] })
    expect(cuesOf(makeKernel(), makeState(), [r]).map((c) => c.slot)).toEqual(['sfx_live_tip_big'])
    expect(fx(r).map((c) => c.slot)).toEqual(['sfx_live_tip_big'])
  })

  it('不完整的報告（沒有變更、沒有拍子、數字壞掉）不丟錯、不出聲', () => {
    const bad = [rep({ changes: null, timeline: null }), rep({ changes: [{ op: 'cred', delta: Number.NaN }, { op: 'location', to: 5 }, { op: 'item' }] }), null as unknown as Report]
    expect(cuesOf(makeKernel(), makeState(), bad)).toEqual([])
    expect(fx(bad)).toEqual([])
  })
})

describe('音樂的情境（docs/art/AUDIO.md 第 3 節；SITES 17.7）', () => {
  it('活動、條件丟錯時當成沒有：音樂照樣選得出來', () => {
    const broken: Feature = {
      id: 'broken',
      install(k) {
        k.activity.define({ kind: 'scene', owner: 'broken', order: 1, active: () => { throw new Error('壞了') }, allow: [], reason: () => '' })
        k.conditions.register({ kind: 'at_home', owner: 'broken', validate: () => [], test: () => { throw new Error('壞了') } })
      },
    }
    const k = makeKernel([broken]), ctx = musicContextOf(k, makeState())
    expect(ctx).toMatchObject({ activities: [], home: false, title: false })
    expect(musicFor(k, ctx).bgm.length).toBeGreaterThan(0)
  })

  it('沒有地點的狀態（標題畫面）：都是 null，只放標題的曲子', () => {
    const k = makeKernel(), s = makeState()
    const ctx = musicContextOf(k, { ...s, location: undefined } as never, { title: true })
    expect(ctx).toMatchObject({ title: true, district: null, block: null, facility: null, facility_bgm: null })
    expect(musicFor(k, ctx)).toMatchObject({ bgm: ['bgm_title'], amb: [] })
    // 沒有區、夜晚
    expect(musicFor(k, { ...ctx, title: false, night: true }).bgm).toEqual(['bgm_night', 'bgm_day'])
  })
})

describe('素材清單與製作名單（DATA 第 17 節；Q42）', () => {
  it('循環的起訖、淡入淡出、冷卻照素材；街區的設施寫壞的略過；製作名單照授權、作者、網址排，合成音不列', () => {
    const k = makeKernel([{ id: 'places', install(x) { x.content.defineKind({ kind: 'block', owner: 'places', validate: () => [] }); x.content.defineKind({ kind: 'district', owner: 'places', validate: () => [] }) } }])
    k.content.load('district', [{ id: 'neon' }])
    k.content.load('block', [{ id: 'b1', facilities: [1] }, { id: 'b2' }, { id: 'b3', facilities: { F1: 3, F2: { bgm: '不是 id' }, F10: { bgm: 'tune_a' }, F3: { bgm: 'tune_a', name: '夜店' } } }] as never)
    const lic = (id: string, license?: object, src = `audio/${id}.ogg`, more = {}) => ({ id, src, ...(license ? { license } : {}), ...more })
    k.content.load('audio_asset', [
      lic('bgm_title', { name: 'CC-BY', author: 'Zed' }, undefined, { loop: { start: 1, end: 9 }, fade_ms: 700, name: '標題曲' }), lic('bgm_day', { name: 'CC-BY', author: 'Amy', url: 'https://b' }), lic('bgm_night', { name: 'CC-BY', author: 'Amy', url: 'https://a' }),
      lic('bgm_boss', { name: 'CC-BY' }), lic('bgm_battle', { name: 'CC0' }), lic('bgm_home', { name: 'CC-BY', author: 'Amy', url: 'https://a' }), lic('bgm_battle_net', { name: 'CC-BY', author: 'Amy' }), lic('ui_click', { name: '自製' }, 'synth:click'), lic('amb_city'),
    ])
    const m = audioManifest(k), slot = (id: string) => m.slots.find((s) => s.id === id)!
    expect(slot('bgm_title').asset).toMatchObject({ loop: { start: 1, end: 9 }, fade_ms: 700, name: '標題曲', cooldown_ms: 0 })
    expect(slot('amb_city').asset).toMatchObject({ loop: true })
    expect(slot('bgm_p_tune_a').label).toContain('夜店')
    expect(slot('bgm_d_neon').label).toContain('neon')
    expect(m.credits.map((c) => [c.license, c.author, c.url])).toEqual([
      ['CC-BY', undefined, undefined], ['CC-BY', 'Amy', undefined], ['CC-BY', 'Amy', 'https://a'], ['CC-BY', 'Amy', 'https://b'], ['CC-BY', 'Zed', undefined], ['CC0', undefined, undefined],
    ])
    expect(m.credits[2]!.slots).toHaveLength(2)
  })
})

describe('戰鬥的特效提示（dev/adr/0124；不變式 3715、3716）', () => {
  it('範圍的一擊取最好的結果；後面才知道的屬性補上；感載另外記；沒打中的沒有傷害', () => {
    const area = (tag: string, target: string, o = {}) => beat(tag, { attacker: 'a1', target, area: true, ...o })
    const r = rep({ timeline: [area('miss', 'f1'), area('graze', 'f2'), beat('damage', { target: 'f2', amount: 3, type: 'thermal' }), beat('load', { target: 'f2', amount: 2 }), area('crit', 'f3', { amount: 9 }), beat('load', { target: 'f3', amount: 1 }), area('hit', 'f3', { amount: 1 })] })
    const cues = battle(r)
    expect(cues).toHaveLength(1)
    expect(cues[0]).toMatchObject({ act: 'area', result: 'crit', slot: 'sfx_crit', elem: 'thermal', amount: 13, load: 3, targets: ['f1', 'f2', 'f3'], beats: [0, 1, 2, 3, 4, 5, 6] })
    expect(cues[0]!.hits).toEqual([{ unit: 'f1', result: 'miss' }, { unit: 'f2', result: 'graze', amount: 3, load: 2 }, { unit: 'f3', result: 'crit', amount: 9, load: 1 }, { unit: 'f3', result: 'hit', amount: 1 }])
  })

  it('巢狀的行動取最裡面那一個；不同行動的範圍攻擊各一個', () => {
    const hit = (target: string) => beat('hit', { attacker: 'a1', target, area: true })
    const r = rep({ timeline: [hit('f1'), hit('f2')], acts: [act({ from: 0, to: 9 }), act({ from: 1, to: 2 }), act({ from: 0, to: 9 })] })
    expect(battle(r).map((c) => c.targets)).toEqual([['f1'], ['f2']])
  })

  it('一擊的動作照出手的人做的行動：駭入、技能、近戰；別人反擊的照拍子自己的', () => {
    const one = (icon: string, data: object = {}, unit = 'a1') => battle(rep({ timeline: [beat('hit', { attacker: 'a1', target: 'f1', ...data })], acts: [act({ icon, unit })] }))[0]!.act
    expect([one('hack'), one('skill'), one('melee'), one('pump'), one('hack', { melee: true }, 'b1'), one('沒有的圖示')]).toEqual(['hack', 'skill', 'melee', 'shoot', 'melee', 'shoot'])
  })

  it('接著的狀態、傷害、倒下：動作與屬性跟著打出它的那一擊；帶快駭的技能是 hack；都不知道是 other', () => {
    const r = rep({ timeline: [
      beat('hit', { attacker: 'a1', target: 'f1', type: 'thermal', melee: true }), beat('item', { by: 'a1' }), beat('damage', { target: 'f1', amount: 2 }), beat('down', { target: 'f1' }),
      beat('damage', { target: 'f9', status: 'burn', amount: 1, type: 'thermal' }), beat('skill', { unit: 'a1', hack: 'h1' }), beat('load', { overlay: 'd1', amount: 1 }), beat('cover.raise', { unit: 'a1', side: 'ally', slot: 2 }),
    ] })
    expect(battle(r).map((c) => [c.beat, c.act, c.elem, c.actor])).toEqual([
      [0, 'melee', 'thermal', 'a1'], [1, 'other', null, 'a1'], [2, 'melee', 'thermal', 'a1'], [3, 'melee', 'thermal', 'a1'], [4, 'status', 'thermal', null], [5, 'hack', null, 'a1'], [6, 'other', null, null], [7, 'cover', null, 'a1'],
    ])
    expect(battle(r).at(-1)!.cell).toEqual({ side: 'ally', slot: 2 })
  })

  it('打在召喚物上的一擊、不知道誰打的：照樣有提示', () => {
    expect(battle(rep({ timeline: [beat('miss', { overlay: 'd1' }), beat('hit', { overlay: 'd2', area: true }), beat('hit', {})] })).map((c) => [c.act, c.actor, c.targets])).toEqual([['shoot', null, ['d1']], ['area', null, ['d2']], ['other', null, []]])
  })
})

describe('成人場景、直播、整份的特效提示（dev/adr/0124；不變式 3716～3719；人物都是成年人）', () => {
  it('對象：一個、好幾個、第二個人都列；接部位的兩條、第二個人的那一條；自己來的沒有對象', () => {
    const r = rep({ adult: true, timeline: [
      beat('tease', { to: 'npc_b', targets: { npc_b: 1, npc_c: 1 }, second: { id: 'npc_d' } }, undefined, 'pc'),
      beat('skill', { to: 'npc_b', my_part: 'hand', their_part: 'waist', second_pair: { my_part: 'mouth', their_part: 'neck' }, second: { id: 'npc_c', my_part: 'hand', their_part: 'back' } }, undefined, 'pc'),
      beat('item', { my_part: 'hand', their_part: 'waist', second_pair: { my_part: 'x' }, second: { id: 'npc_c' } }, undefined, 'pc'),
      beat('skill', { my_part: 'hand', their_part: 'waist' }), beat('climax', {}, undefined, 'npc_b'),
      beat('round', { init_swap: [{ with: 'npc_b', to: 'npc_b' }, { with: 'npc_c', to: 'pc' }, 5, { with: 'npc_c' }] }), beat('talk'),
    ] })
    const cues = fx(r).filter((c) => c.family === 'scene')
    expect(cues[0]).toMatchObject({ act: 'tease', targets: ['npc_b', 'npc_c', 'npc_d'] })
    expect(cues[1]).toMatchObject({ act: 'link', parts: [
      { by: 'pc', part: 'hand', to: 'npc_b', their: 'waist' }, { by: 'pc', part: 'mouth', to: 'npc_b', their: 'neck' }, { by: 'pc', part: 'hand', to: 'npc_c', their: 'back' },
    ] })
    expect(cues[2]).toMatchObject({ act: 'link', parts: [{ by: 'pc', part: 'hand', to: 'pc', their: 'waist' }] })
    expect(cues[3]).not.toHaveProperty('parts')
    expect(cues[4]).toMatchObject({ act: 'climax', targets: [] })
    expect(cues.slice(5, 7)).toMatchObject([{ act: 'init_swap', actor: 'npc_b', targets: ['pc'] }, { act: 'init_swap', actor: 'pc', targets: ['npc_c'] }])
    expect(cues[7]).toMatchObject({ act: 'talk', actor: null })
  })

  it('錢變少、拿到特質；沒有主角時不算成長', () => {
    const s = makeState()
    const r = rep({ changes: [{ op: 'cash', delta: -30 }, { op: 'actor.perk', id: s.pc, perk: 'p1' }, { op: 'actor.perk', id: s.pc, perk: 'p2', remove: true }, { op: 'actor.perk', id: 'npc_b', perk: 'p3' }] })
    expect(fx(r, s)).toMatchObject([{ family: 'money', act: 'out', amount: -30 }, { family: 'grow', act: 'perk', skills: [], perks: ['p1'] }])
    expect(fx(r, { ...s, pc: null } as never).map((c) => c.family)).toEqual(['money'])
  })

  it('直播：熱度往上（live.heat）算打賞；時段直播的打賞在收播那一拍；開播與收播那一份不算彈幕暴增', () => {
    const live = (r: Report | Report[], heat = 6) => fx(r, heatState(heat)).filter((c) => c.family === 'live')
    expect(live(rep({ changes: [{ op: 'live.heat', delta: 3 }] })).map((c) => c.act)).toEqual(['tip', 'flood'])
    expect(live(rep({ changes: [{ op: 'live.open' }, { op: 'live.heat', delta: 3 }] })).map((c) => c.act)).toEqual(['tip'])
    // 開播之前的那一份：這一場還沒有，不算暴增
    expect(live([rep({ changes: [{ op: 'live.add', heat: 6, tips: 1 }] }), rep({ changes: [{ op: 'live.open' }] })]).map((c) => c.act)).toEqual(['tip'])
    const slot = (heat: number) => live(rep({ timeline: [beat('live.end', { mode: 'slot', tips: 20, heat })] })).map((c) => [c.act, 'size' in c ? c.size : null])
    expect([slot(1), slot(4)]).toEqual([[['tip', 'small']], [['tip', 'big']]])
  })

  it('任務開始沒有 id、開播那一拍帶骰：轉場與檢定各一個', () => {
    expect(fx(rep({ timeline: [beat('quest.start'), beat('live.go', {}, 'critical', 'pc')] }))).toMatchObject([
      { family: 'transition', act: 'quest' }, { family: 'transition', act: 'live', degree: 'critical' }, { family: 'check', act: 'critical', actor: 'pc' },
    ])
  })
})
