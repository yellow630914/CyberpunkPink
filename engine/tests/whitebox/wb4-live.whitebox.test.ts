// 白箱第 4 批（W4-24～W4-30）：features/live 的錯誤路徑與退路（五種變更的格式、模板與目標與規則表的格式、目標的篩選、讀存檔、
// 時段直播的擋法、直播不回退、車上的「開直播」）。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批（高-2 的直播目標）；起點 dev/reports/whitebox/coverage-0.md（live 分支 92.4%）。
// 規格：MEDIA 1.2 節、第 3 節「副本裡的直播不回退」、第 6 節；DATA 9.2 節（直播目標）、第 11 節（stream_template）；dev/adr/0020 第三節、V21～V26、V66；
//       M7-engine-G BL1（帶數字、帶鍵、決定性的事件）；DISTRICTS 1.2.1（車上能做的事）；GAME_DESIGN 第 3 節第 3、13 條。

import { describe, expect, it } from 'vitest'
import type { Change, Report } from '../../src'
import { ActionBlocked } from '../../src'
import type { Game } from '../../src/shell/game'
import { goalProblems, filterKey, hitMatches, readGoal, readHouse, readLive, readPeak, ruleProblems, templateFor, templateProblems, templatesOf } from '../../src/features/live/model'
import { slotEnd, slotEndBlock, slotNow, slotScene, slotSceneBlock, slotStart } from '../../src/features/live/slot'
import { slotProblems, readSlot, DEFAULT_SLOT } from '../../src/features/live/slotrules'
import { onRewind } from '../../src/features/live/rewind'
import { liveView } from '../../src/features/live/view'
import { MEDIA_SETUPS, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// 時段直播進行中只放行 live. 開頭的報告（SLOT_ALLOW），白箱的提交用 live. 開頭
const commit = (g: Game, changes: unknown[], action = 'live.wb4'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '白箱用的提交。' } })

const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; throw e }
  return ''
}

/** 開著一場兩小時的閒聊時段直播。 */
function onAir(): Game {
  const g = MEDIA_SETUPS.recorder().game
  g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2 }))
  return g
}

const SESSION = { id: 'lv1', mode: 'activity', template: 'st_combat', by: 'pc', heat: 0, tips: 0, goals: [], counts: {}, from: {}, highlights: [], host: { kind: 'battle', id: 'b1' } }

// ===================================================================================================================

describe('不變式 4083 直播的變更：格式錯誤整份報告不套、狀態不動（GAME_DESIGN 3 第 3、13 條；dev/adr/0020 第三節）', () => {
  it('沒在直播：live.add、live.heat、live.scene、live.close 都擋「現在沒有在直播」', () => {
    const g = MEDIA_SETUPS.recorder().game
    const before = stateHash(g.state)
    for (const c of [{ op: 'live.add', events: [{ event: 'crit', heat: 1, report: 'r1' }], heat: 1, tips: 0 }, { op: 'live.heat', delta: 1 }, { op: 'live.scene', state: 'on' }, { op: 'live.close', entry: { id: 'lv1' } }]) {
      expect(() => commit(g, [c]), c.op).toThrow(/現在沒有在直播/)
    }
    expect(stateHash(g.state)).toBe(before)
  })

  it.each([
    [{ ...SESSION, id: '' }, /session\.id 要是這一場的 id/],
    [{ ...SESSION, mode: 'tv' }, /session\.mode 要是 activity 或 slot/],
    [{ ...SESSION, template: '' }, /session\.template/],
    [{ ...SESSION, by: '' }, /session\.by/],
    [{ ...SESSION, heat: -1, tips: 1.5 }, /session\.heat[\s\S]*session\.tips/],
    [{ ...SESSION, goals: 'x', counts: [] }, /session\.goals 要是陣列[\s\S]*session\.counts 與 session\.from/],
    [{ ...SESSION, host: undefined }, /活動直播要有 host/],
    [{ ...SESSION, mode: 'slot', host: undefined, kind: 'dance', hours: 10, cap: -1, plan: {}, scene: 'x' }, /kind 要是[\s\S]*hours[\s\S]*cap[\s\S]*plan[\s\S]*scene/],
    [{ ...SESSION, mode: 'slot', host: undefined, kind: 'chat', hours: 1, heat: 5, cap: 3, plan: { tags: [] } }, /cap 要是 0 以上的整數，而且不小於 heat/],
    [{ ...SESSION, district_mult: 0 }, /district_mult 要是大於 0 的數字/],
    [{ ...SESSION, house: { viewers_mult: 1 } }, /session\.house 要是/],
    [{ ...SESSION, id: 'lv7' }, /這一場的 id 要是 lv1/],
    ['x', /session 要是一場直播/],
  ] as Array<[unknown, RegExp]>)('live.open %#：擋下', (session, re) => {
    const g = MEDIA_SETUPS.recorder().game
    const before = stateHash(g.state)
    expect(() => commit(g, [{ op: 'live.open', session }])).toThrow(re)
    expect(stateHash(g.state)).toBe(before)
  })

  it('已經在直播：再開一場擋下', () => {
    const g = onAir()
    expect(() => commit(g, [{ op: 'live.open', session: { ...SESSION, id: 'lv2' } }])).toThrow(/已經在直播了/)
  })

  const g = onAir()
  const cases: Array<[string, Rec, RegExp]> = [
    ['live.add 沒有事件', { op: 'live.add', events: [], heat: 0, tips: 0 }, /events 要是事件的陣列/],
    ['live.add 事件的熱度是負的', { op: 'live.add', events: [{ event: 'crit', heat: -1 }], heat: 0, tips: 0 }, /events 要是事件的陣列/],
    ['live.add value 不是整數也不是字', { op: 'live.add', events: [{ event: 'alert_reach', heat: 0, value: 1.5 }], heat: 0, tips: 0 }, /value 要是整數/],
    ['live.add key 空白', { op: 'live.add', events: [{ event: 'link_held', heat: 0, key: '' }], heat: 0, tips: 0 }, /key 要是一個 id、decisive/],
    ['live.add decisive 不是布林', { op: 'live.add', events: [{ event: 'crit', heat: 0, decisive: 1 }], heat: 0, tips: 0 }, /decisive 要是 true 或 false/],
    ['live.add heat、tips 壞', { op: 'live.add', events: [{ event: 'crit', heat: 0 }], heat: -1, tips: 0.5 }, /heat 要是 0 以上[\s\S]*tips 要是 0 以上/],
    ['live.heat delta 是 0', { op: 'live.heat', delta: 0 }, /delta 要是不為 0 的整數/],
    ['live.heat highlight 不是布林', { op: 'live.heat', delta: 1, highlight: 'y' }, /delta 要是不為 0 的整數/],
    ['live.scene 不是成人的時段直播', { op: 'live.scene', state: 'on' }, /只有成人的時段直播接得上場景/],
    ['live.close 收錯場', { op: 'live.close', entry: { id: 'lv9', at: 0, heat: 0, subs: 0, tips: 0, goals_done: 0 } }, /收的是 lv9，現在在播的是 lv1/],
    ['live.close 每一欄都壞', { op: 'live.close', entry: { id: '', at: -1, heat: -1, subs: 0.5, tips: -1, goals_done: -1 } }, /entry\.id[\s\S]*entry\.at[\s\S]*entry\.heat[\s\S]*entry\.subs[\s\S]*entry\.tips[\s\S]*entry\.goals_done/],
    ['live.close 不是物件', { op: 'live.close', entry: 3 }, /entry 要是收播的結果/],
  ]
  for (const [name, change, re] of cases) {
    it(`${name} → 擋下，狀態不動`, () => {
      const before = stateHash(g.state)
      expect(() => commit(g, [change])).toThrow(re)
      expect(stateHash(g.state)).toBe(before)
    })
  }

  it('live.heat：時段直播夾在 0～上限；highlight 只在真的加了熱度時記一筆亮點；打賞跟著實際加的熱度（MEDIA 6；M5-live-slot）', () => {
    const h = onAir()
    const s0 = readLive(h.state).session!
    commit(h, [{ op: 'live.heat', delta: -9999 }])
    expect(readLive(h.state).session!.heat).toBe(0)
    commit(h, [{ op: 'live.heat', delta: -1, highlight: true }])
    expect(readLive(h.state).session!.highlights).toEqual(s0.highlights)
    commit(h, [{ op: 'live.heat', delta: 9999, highlight: true }])
    const s = readLive(h.state).session!
    expect(s.heat).toBe(s.cap)
    expect(s.counts.highlight).toBe(1)
    expect(s.highlights.at(-1)).toMatchObject({ event: 'highlight', heat: s.cap })
  })

  it('live.add：帶數值的記最高值、帶結果的另數、熱度 0 的不記亮點；時段直播的熱度不超過上限、打賞照實際加的比例', () => {
    const h = onAir()
    const s0 = readLive(h.state).session!
    const room = (s0.cap ?? 0) - s0.heat
    commit(h, [{ op: 'live.add', events: [{ event: 'alert_reach', heat: 0, report: 'r1', value: 30 }, { event: 'alert_reach', heat: 0, report: 'r1', value: 20 }, { event: 'opinion_result', heat: 0, report: 'r1', value: 'major' }], heat: room + 10, tips: (room + 10) * 2 }])
    const s = readLive(h.state).session!
    expect(s.peak).toEqual({ alert_reach: 30 })
    expect(s.counts['opinion_result:major']).toBe(1)
    expect(s.counts.alert_reach).toBe(2)
    expect(s.highlights).toEqual(s0.highlights)
    expect(s.heat).toBe(s0.cap)
    expect(s.tips - s0.tips).toBe(room > 0 ? Math.round(((room + 10) * 2 * room) / (room + 10)) : 0)
  })
})

describe('不變式 4084 模板、目標與規則表的格式（DATA 第 11 節、9.2 節；M7-engine-G BL1）', () => {
  const TPL = { id: 'st_x', name: '測試模板', scope: 'combat', highlights: [{ event: 'crit', heat: 1 }], goals: { pick: [0, 1] } }
  it.each([
    [{ name: '' }, /name 要是模板的名字/],
    [{ scope: 'cooking' }, /scope 要是 combat、commission、adult/],
    [{ highlights: 'x' }, /highlights 要是亮點的陣列/],
    [{ highlights: [3] }, /highlights\[0\] 要是 \{ event, heat \}/],
    [{ highlights: [{ event: 'dance', heat: 101 }] }, /highlights\[0\]\.event[\s\S]*highlights\[0\]\.heat 要是 0～100/],
    [{ highlights: [{ event: 'crit', heat: 1 }, { event: 'crit', heat: 2 }] }, /highlights 的 crit 重複了/],
    [{ max_from: 3 }, /max_from 要是 \{ 事件: 上限 \}/],
    [{ max_from: { dance: 1, crit: -1 } }, /max_from 的 dance 不是事件的名字[\s\S]*max_from\.crit 要是 0～10000/],
    [{ goals: undefined }, /goals 要寫 \{ pick/],
    [{ goals: { pick: [3, 1] } }, /goals 要是 \{ pick: \[最少, 最多\] \}/],
    [{ risk: 3 }, /risk 要是 \{ hostility_mult\? \}/],
    [{ risk: { hostility_mult: 0.5 } }, /risk\.hostility_mult 要是 1～10/],
    [{ trace_round: 21 }, /trace_round 要是 0～20/],
    [{ blocks: [3] }, /blocks 要是字串的陣列/],
    [{ start_heat: 'max' }, /start_heat 只能是 'fame_tier'/],
  ] as Array<[Rec, RegExp]>)('模板 %j 擋下', (over, re) => {
    expect(templateProblems({ ...TPL, ...over }).join('\n')).toMatch(re)
  })

  it('templatesOf／templateFor：內建三筆；資料同 id 蓋掉、新 id 加在後面、格式不對的忽略；這個範圍沒有預設那一筆時用第一筆', () => {
    const list = [{ ...TPL, id: 'st_combat', name: '蓋過的', scope: 'combat' }, { ...TPL, id: 'st_bad', name: '' }, { ...TPL, id: 'st_extra', scope: 'adult', goals: 'host', risk: { hostility_mult: 2 }, trace_round: 3, blocks: ['x'], start_heat: 'fame_tier', max_from: { crit: 3 } }]
    const k = { content: { hasKind: () => true, list: () => list } }
    const all = templatesOf(k as never)
    expect(all.find((t) => t.id === 'st_combat')!.name).toBe('蓋過的')
    expect(all.some((t) => t.id === 'st_bad')).toBe(false)
    expect(all.find((t) => t.id === 'st_extra')).toMatchObject({ goals: 'host', risk: { hostility_mult: 2 }, trace_round: 3, blocks: ['x'], start_heat: 'fame_tier', max_from: { crit: 3 } })
    // 預設 st_adult 被換成別的範圍：adult 退回第一筆 adult 的
    const k2 = { content: { hasKind: () => true, list: () => [{ ...TPL, id: 'st_adult', scope: 'combat' }, { ...TPL, id: 'st_a2', scope: 'adult' }] } }
    expect(templateFor(k2 as never, 'adult')!.id).toBe('st_a2')
  })

  const GOAL = { id: 'gl_x', text: '打出要害', scope: ['combat'], check: { event: 'crit' } }
  it.each([
    [{ text: '' }, /text 要是目標的一句話/],
    [{ scope: [] }, /scope 要是 combat/],
    [{ check: 3 }, /check 要是 \{ event/],
    [{ check: { event: 'dance' } }, /check\.event 要是/],
    [{ check: { event: 'crit', count_min: -1 } }, /check\.count_min 要是 0 以上/],
    [{ check: { event: 'crit', count_min: 3, count_max: 1 } }, /count_min 不能大於 count_max/],
    [{ check: { event: 'alert_reach' } }, /check\.value 要是整數（警戒升到新高的門檻/],
    [{ check: { event: 'opinion_result', value: 'huge' } }, /check\.value 要是 major、minor、draw、lost/],
    [{ check: { event: 'decisive_clear', value: 3 } }, /check\.value 不能寫在打贏決定性的那一場：要篩數字寫 value_min/],
    [{ check: { event: 'crit', value: 3 } }, /check\.value 只有帶數值或帶結果的事件能寫/],
    [{ check: { event: 'link_held', key: '' } }, /check\.key 要是一個 id/],
    [{ check: { event: 'crit', key: 'x' } }, /check\.key 只有帶鍵的事件能寫/],
    [{ check: { event: 'crit', stage: 'final' } }, /check\.stage 只能是 'decisive'/],
    [{ check: { event: 'link_held', stage: 'decisive' } }, /check\.stage 只有帶決定性標記的事件能寫/],
    [{ check: { event: 'item_secured', value_min: 1.5 } }, /check\.value_min 要是整數/],
    [{ check: { event: 'crit', value_max: 3 } }, /check\.value_max 只有帶一個數字的事件能寫/],
    [{ check: { event: 'item_secured', value_min: 5, value_max: 2 } }, /value_min 不能大於 value_max/],
    [{ heat: 101 }, /heat 要是 0～100/],
    [{ tip_per_grade: -1 }, /tip_per_grade 要是 0 以上/],
    [{ channel: 'radio' }, /channel 要是/],
  ] as Array<[Rec, RegExp]>)('目標 %j 擋下', (over, re) => {
    expect(goalProblems({ ...GOAL, ...over }).join('\n')).toMatch(re)
  })

  it('readGoal：格式不對回 null；合格的帶 heat、tip_per_grade、channel', () => {
    expect(readGoal({ ...GOAL, text: '' } as never)).toBeNull()
    expect(readGoal({ ...GOAL, heat: 3, tip_per_grade: 10, check: { event: 'target_out', key: 'down', stage: 'decisive', value_min: 1, value_max: 3 } } as never)).toEqual({
      id: 'gl_x', text: '打出要害', scope: ['combat'], heat: 3, tip_per_grade: 10, check: { event: 'target_out', key: 'down', stage: 'decisive', value_min: 1, value_max: 3 },
    })
  })

  it.each([
    [{ viewers: 3 }, /viewers 要是一組設定/],
    [{ first_person: 'x' }, /first_person 要是一組設定/],
    [{ scene_heat: [] }, /scene_heat 要是一組設定/],
    [{ buzz: 1 }, /buzz 要是一組設定/],
    [{ adult_scene: 'y' }, /adult_scene 要是 true 或 false/],
  ] as Array<[Rec, RegExp]>)('規則表 %j 擋下', (over, re) => {
    expect(ruleProblems({ id: 'default', ...over }).join('\n')).toMatch(re)
  })

  it.each([
    ['x', /slot 要是一組設定/],
    [{ dc: [{ subs: 5, dc: 10 }] }, /slot\.dc 要是 \[\{ subs, dc \}\]/],
    [{ dc: [{ subs: 0, dc: 10 }, { subs: 0, dc: 12 }] }, /slot\.dc/],
    [{ kinds: 3 }, /slot\.kinds 要是 \{ chat, talent, stroll, adult \}/],
    [{ kinds: { dance: {} } }, /slot\.kinds 的 dance 不是時段直播的種類/],
    [{ kinds: { chat: 3 } }, /slot\.kinds\.chat 要是 \{ skills, start, street, tags \}/],
    [{ kinds: { chat: { skills: [], start: 'x', street: 'y', tags: [3] } } }, /kinds\.chat\.skills[\s\S]*kinds\.chat\.start[\s\S]*kinds\.chat\.street[\s\S]*kinds\.chat\.tags/],
  ] as Array<[unknown, RegExp]>)('時段直播的規則 %j 擋下', (v, re) => {
    expect(slotProblems(v).join('\n')).toMatch(re)
  })

  it('readSlot：不是物件回預設的複本（改它不動預設）', () => {
    const s = readSlot(3)
    expect(s).toEqual(DEFAULT_SLOT)
    expect(s).not.toBe(DEFAULT_SLOT)
  })
})

describe('不變式 4085 目標的篩選（filterKey、hitMatches；M7-engine-G BL1）', () => {
  it('沒有篩選回 undefined；有篩選時同樣的條件同一個鍵，帶結果的寫進鍵', () => {
    expect(filterKey({ event: 'crit' })).toBeUndefined()
    expect(filterKey({ event: 'opinion_result', value: 'major', stage: 'decisive' })).toBe('opinion_result?value=major&stage=decisive')
    expect(filterKey({ event: 'item_secured', value_min: 1, value_max: 5 })).toBe('item_secured?min=1&max=5')
    expect(filterKey({ event: 'link_held', key: 'lk1' })).toBe('link_held?key=lk1')
  })

  it('事件、結果、鍵、決定性、數字範圍，每一條不合都不算', () => {
    expect(hitMatches({ event: 'crit' }, { event: 'foe_down' })).toBe(false)
    expect(hitMatches({ event: 'opinion_result', value: 'major' }, { event: 'opinion_result', value: 'minor' })).toBe(false)
    expect(hitMatches({ event: 'link_held', key: 'a' }, { event: 'link_held', key: 'b' })).toBe(false)
    expect(hitMatches({ event: 'crit', stage: 'decisive' }, { event: 'crit' })).toBe(false)
    expect(hitMatches({ event: 'item_secured', value_min: 3 }, { event: 'item_secured' })).toBe(false)
    expect(hitMatches({ event: 'item_secured', value_min: 3 }, { event: 'item_secured', value: 2 })).toBe(false)
    expect(hitMatches({ event: 'item_secured', value_max: 3 }, { event: 'item_secured', value: 4 })).toBe(false)
    expect(hitMatches({ event: 'item_secured', value_min: 3, value_max: 4 }, { event: 'item_secured', value: 3 })).toBe(true)
  })
})

describe('不變式 4086 讀存檔：state.ext.live 壞掉的部分當成空的、不丟錯（dev/adr/0020 第三節）', () => {
  it('壞的 session 欄位逐一丟掉；壞的 log 逐筆丟掉；__proto__ 不進次數', () => {
    const counts = JSON.parse('{"crit":2,"__proto__":5,"x":-1}')
    const state = {
      ext: {
        live: {
          seq: 3,
          session: {
            id: 'lv3', mode: 'slot', template: 'slot', by: 'pc', heat: -4, tips: 'x', host: { kind: 'party', id: 'x' }, where: [],
            goals: [{ id: 'g1', check: { event: 'crit', value: 1.5, stage: 'late' }, heat: -1 }, { id: '', check: {} }, { id: 'g2', check: 3 }],
            highlights: [{ event: 'crit', heat: 2 }, { event: '', heat: 1 }], counts, from: 3, peak: { alert_reach: -5, x: 'y' }, secret: 'yes',
            house: { id: 'h1', viewers_mult: 500, tips_mult: -1, cut: 3, to_channel: 0, tags: ['a', 'a', 3] },
            district_mult: -1, faction: '', grade: 0,
            camera: { id: 'c1', by: 'pc', pov: { kind: 'eye', who: 3 }, grade: 'x' },
            kind: 'dance', hours: 12, plan: { tags: ['funny', 3], direction: 'sideways' }, roll: { natural: 3 }, cap: -1, scene: 'later', half_done: 'y',
            chat: ['a', 3, 'b'], chat_done: [],
          },
          log: [
            { id: 'lv1', at: 5, mode: 'slot', template: 'slot', heat: 3, subs: 1.5, tips: 2, goals_done: 1, viewers: -1, tier: '', grade: 0, buzz: { heat: 4, text: 'x' }, goals: [{ text: 'a', done: true }, { text: 3 }] },
            { id: 'lv2', at: 'x' }, null,
          ],
        },
      },
    }
    const l = readLive(state as never)
    expect(l.seq).toBe(3)
    const s = l.session!
    expect(s).toMatchObject({ id: 'lv3', heat: 0, tips: 0, where: {}, counts: { crit: 2 }, from: {}, peak: { alert_reach: -5 }, plan: { tags: ['funny'] }, chat: ['a', 'b'] })
    expect(s.host).toBeUndefined()
    expect(s.goals).toEqual([{ id: 'g1', text: 'g1', heat: 0, tip: 0, done: false, check: { event: 'crit' } }])
    expect(s.highlights).toEqual([{ event: 'crit', heat: 2, report: '' }])
    expect(Object.getPrototypeOf(s.counts)).toBe(Object.prototype)
    expect(s.house).toEqual({ id: 'h1', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 1, tags: ['a'] })
    expect(s.camera).toEqual({ id: 'c1', label: 'c1', pov: { kind: 'eye' }, pov_text: 'eye', by: 'pc', grade: 1, first_person: false })
    for (const f of ['secret', 'district_mult', 'faction', 'grade', 'kind', 'hours', 'roll', 'cap', 'scene', 'half_done', 'chat_done']) expect(s, f).not.toHaveProperty(f)
    expect(l.log).toEqual([{ id: 'lv1', at: 5, mode: 'slot', template: 'slot', heat: 3, subs: 0, tips: 2, goals_done: 1, goals: [{ text: 'a', done: true }] }])
  })

  it('readHouse 與 readPeak：不是物件或沒有 id 回 undefined；peak 一筆都不合格回 undefined', () => {
    expect(readHouse(3)).toBeUndefined()
    expect(readHouse({ viewers_mult: 1 })).toBeUndefined()
    expect(readHouse({ id: 'h', cut: 0.5, to_channel: false })).toEqual({ id: 'h', viewers_mult: 1, tips_mult: 1, to_channel: false, cut: 0.5 })
    expect(readPeak('x')).toBeUndefined()
    expect(readPeak({ a: 1.5 })).toBeUndefined()
  })

  it('沒有 ext.live：讀成沒在播、seq 0、log 空；liveView 回 on: false', () => {
    expect(readLive({ ext: {} } as never)).toEqual({ session: null, seq: 0, log: [] })
    const g = MEDIA_SETUPS.recorder().game
    expect(liveView(g.k, g.state)).toMatchObject({ on: false, session: null })
    expect(slotNow(g.k, g.state)).toBeNull()
  })
})

describe('不變式 4087 時段直播的擋法：收播、開始表演（MEDIA 第 6 節；M5-live-slot、M5-live-houses V66）', () => {
  it('沒在直播：收播與開始表演都說「現在沒有在直播」；硬做丟 ActionBlocked', () => {
    const g = MEDIA_SETUPS.recorder().game
    expect(slotEndBlock(g.k, g.state)).toBe('現在沒有在直播。')
    expect(slotSceneBlock(g.k, g.state)).toBe('現在沒有在直播。')
    expect(reason(() => slotEnd(g.k, g.state))).toBe('現在沒有在直播。')
    expect(reason(() => slotScene(g.k, g.state))).toBe('現在沒有在直播。')
  })

  it('不是成人的時段直播：開始表演擋「不是接場景的成人時段直播」；表演進行中、已經結束各一句', () => {
    const g = onAir()
    expect(slotSceneBlock(g.k, g.state)).toBe('這一場不是接場景的成人時段直播。')
    const s = readLive(g.state).session!
    for (const [scene, why] of [['on', '表演已經開始了。'], ['done', '表演已經結束了：可以收播了。']] as const) {
      g.state.ext.live = { ...(g.state.ext.live as Rec), session: { ...s, kind: 'adult', scene } }
      expect(slotSceneBlock(g.k, g.state)).toBe(why)
    }
    g.state.ext.live = { ...(g.state.ext.live as Rec), session: { ...s, kind: 'adult', scene: 'on' } }
    expect(slotEndBlock(g.k, g.state)).toBe('表演還沒結束。')
  })

  it('掛在活動上的直播不能用時段直播的收播（要把活動做完或提早收播）', () => {
    const g = onAir()
    const s = readLive(g.state).session!
    g.state.ext.live = { ...(g.state.ext.live as Rec), session: { ...s, mode: 'activity', host: { kind: 'battle', id: 'b1' } } }
    expect(slotEndBlock(g.k, g.state)).toBe('這是掛在活動上的直播：要把那場活動做完，或提早收播。')
    expect(slotNow(g.k, g.state)).toBeNull()
  })

  it('開播時自訂的描述太長：只收前 text_max 個字、寫一筆夾值', () => {
    const g = MEDIA_SETUPS.recorder().game
    const d = slotStart(g.k, g.state, { kind: 'chat', hours: 1, text: '字'.repeat(DEFAULT_SLOT.text_max + 5) })
    expect(Array.from(d.input as string)).toHaveLength(DEFAULT_SLOT.text_max)
    expect(d.clamps![0]).toMatchObject({ path: 'input', from: DEFAULT_SLOT.text_max + 5, to: DEFAULT_SLOT.text_max })
  })
})

describe('不變式 4088 直播不回退（MEDIA 第 3 節；dev/adr/0020 第三節）', () => {
  it('回去之前根本沒有 ext.live：不補任何東西', () => {
    const g = MEDIA_SETUPS.recorder().game
    const cur = structuredClone(g.state)
    delete (cur.ext as Rec).live
    expect(onRewind(g.k, cur, g.state)).toBeUndefined()
  })

  it('回去之前的狀態與快照一樣（沒有新收的、沒有在播）：不補', () => {
    const g = MEDIA_SETUPS.recorder().game
    expect(onRewind(g.k, g.state, structuredClone(g.state))).toBeUndefined()
  })

  it('回去之前還在播：當場收掉（標 lost），訂閱、打賞與 log 補在回去之後的狀態上；seq 取較大的', () => {
    const before = MEDIA_SETUPS.recorder().game
    const restored = structuredClone(before.state)
    before.commit(slotStart(before.k, before.state, { kind: 'chat', hours: 2 }))
    const out = onRewind(before.k, before.state, restored)!
    const ext = out.find((c) => c.op === 'ext') as Rec
    const value = ext.value as { session: unknown; seq: number; log: Array<Rec> }
    expect(value.session).toBeNull()
    expect(value.seq).toBe(1)
    expect(value.log.at(-1)).toMatchObject({ id: 'lv1', lost: true })
  })
})

describe('不變式 4089 車上能做的事：開直播（DISTRICTS 1.2.1；M7-engine-followups-feature 第二節）', () => {
  it('能開就沒有 block；已經在直播時 block 是開播選項的第一句原因', () => {
    const g = MEDIA_SETUPS.recorder().game
    const ask = () => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: Array<Rec> }>).call(g.k.hooks, 'transit.ride_uses', { state: g.state }).find((r) => r.owner === 'live')!.result[0]!
    expect(ask()).toMatchObject({ id: 'live.start', name: '開直播', block: null })
    g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 1 }))
    expect(typeof ask().block).toBe('string')
  })
})
