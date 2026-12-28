// 白箱第 4 批（W4-16～W4-23）：features/defeat 的錯誤路徑與退路（段落的 inherit／patch／more 展開、最多會被拿多少、不演版的走法、
// 敵人戰敗欄的寫法、入口的擋法與當場接受、三選一的錯誤路徑、待處理清單）。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批；起點 dev/reports/whitebox/coverage-0.md（defeat 分支 87.7%：body 81%、pending 20%）。
// 規格：COMBAT_SYSTEM 8.3～8.5 節；ENEMIES 第 6 節；DATA 第 5 節；dev/adr/0056 第一節（版本、inherit、patch、more）；dev/adr/0060 第三節（chain）；
//       M7-engine-followups-5 U11（敵人的 defeat 欄：none、inherit、disconnect、then）；UI 3.3（待處理清單）；0ik⑩（最多會被拿多少）。

import { describe, expect, it } from 'vitest'
import type { Effect, GameState } from '../../src'
import { ActionBlocked, createKernel } from '../../src'
import {
  acceptDefeat, chooseDefeatOption, defeatEntryLaunch, defeatFeature, defeatOf, defeatPending, defeatView, enterDefeat, entryProblem,
  retryDefeat, skipDefeat, stageDefeat, watchDefeat,
} from '../../src/features/defeat'
import { chainRefs, flatStages, playSkipped, possibleTakes } from '../../src/features/defeat/body'
import { defeatRefsOf, winnersOf } from '../../src/features/defeat/choose'
import { chainTargetAnswer, onBattleEnd, onEventEnd } from '../../src/features/defeat/flow'
import type { DefeatEventEntry } from '../../src/features/defeat/model'
import { floorWithoutDays } from '../../src/features/defeat/model'
import { TEST_COMBAT, makeGame, makeState } from '../../src/testkit'

type Rec = Record<string, unknown>

const FEATURES = [defeatFeature, TEST_COMBAT]
const BASE = { id: 'df_x', name: '測試戰敗', kind: 'generic', factions: [], fails_commission: false }
const entry = (versions: Rec, over: Rec = {}): DefeatEventEntry => ({ ...BASE, versions, ...over }) as unknown as DefeatEventEntry
const problems = (e: Rec): string => createKernel([defeatFeature]).content.validate('defeat_event', [{ ...BASE, ...e }]).join('\n')
const opt = (id: string, outcomes: Rec = {}, more: Rec = {}): Rec => ({ id, text: `選 ${id}`, outcomes, ...more })
const pack = (events: unknown[]) => ({ id: 'wb4df', content: { faction: [{ id: 'nora', name: '野良', short: '野良', class: 'street' }], defeat_event: events as never } })
const EV_OK = { ...BASE, id: 'df_ok', versions: { default: { text: '你醒在巷子裡。', effects: [] } } }

const game = (events: unknown[] = [EV_OK]) => makeGame({ features: FEATURES, content: [pack(events)] }).game

/** 手寫一份等待中的戰敗（純函式的錯誤路徑用；不經過戰鬥）。 */
function pending(state: GameState, over: Rec = {}): void {
  state.ext.defeat = {
    event: 'df_ok', version: 'default', outcome: 'lose', fails_commission: false, lines: [], choices: ['accept', 'retry', 'stage'],
    view: 'skippable', skipped: false, battle: 'b9', stage: 'ask', ...over,
  }
}

const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; return `Error: ${(e as Error).message}` }
  return ''
}

// ===================================================================================================================

describe('不變式 4075 戰敗事件的格式：段落的 patch、more、版本的 requires 與 cast（DATA 第 5 節；ADR 0056 1.1、1.2；GI-7；EVENTS 2.4）', () => {
  it.each([
    [{ versions: { default: { text: 't', stages: [{ patch: { a: {} } }] } } }, /stages\[0\]\.patch 只能和 inherit 一起寫/],
    [{ versions: { default: { text: 't', stages: [{ inherit: 'stages.0', options: [{}], more: [{}] }] } } }, /stages\[0\]\.more 不能和 options 一起寫/],
    [{ versions: { default: { text: 't', stages: [{ inherit: 'stages.0', patch: { a: 3 } }] } } }, /patch 要是 \{ 選項 id: 改法（物件） \}/],
    [{ versions: { default: { text: 't', stages: [{ inherit: 'stages.0', more: [] }] } } }, /more 要是選項（物件）的陣列，至少一個/],
    [{ versions: { default: { text: 't', stages: [] } } }, /stages 要是一段一段（物件）的陣列，至少一段/],
    [{ versions: { default: { text: 't', options: [] } } }, /options 要是選項（物件）的陣列，至少一個/],
    [{ versions: { default: { text: 't', options: [{}], effects: [] } } }, /effects（舊寫法）、stages、options 只能寫一種/],
    [{ versions: { default: { text: 't' } } }, /versions\.default\.effects 要是效果（物件）的陣列/],
    [{ versions: { default: { text: 't', effects: [], requires: { kind: 'flag' } } } }, /版本不收 requires/],
    [{ versions: { default: { text: 't', effects: [], cast: ['x'] } } }, /versions\.default\.cast 要是登場角色/],
    [{ versions: { default: { text: 't', effects: [] }, masc: { text: ' ' } } }, /versions\.masc\.text 要是一段敘事（不寫就照 default 的開頭）/],
    [{ versions: { masc: { cast: [] } } }, /versions\.masc\.text 要是一段敘事[\s\S]*versions\.masc\.effects/],
    [{ versions: { default: { text: 't', effects: [{ kind: 'hostility_floor', faction: 'nora', value: 10 }] } } }, /hostility_floor）在戰敗事件裡一定要寫 days/],
    [{ cast: 'x', versions: { default: { text: 't', effects: [] } } }, /cast 要是登場角色（物件）的陣列/],
  ] as Array<[Rec, RegExp]>)('%j 擋下', (e, re) => {
    expect(problems(e)).toMatch(re)
  })

  it('有 default 時 masc 只寫 cast 是合格的（只換登場角色；ADR 0056 1.1）', () => {
    expect(problems({ versions: { default: { text: 't', effects: [] }, masc: { cast: [{ role: 'a' }] } } })).toBe('')
  })

  it('floorWithoutDays：不論包在哪一層都找得到沒寫 days 的下限；寫了 days 的不算（EVENTS 2.4）', () => {
    expect(floorWithoutDays([{ kind: 'hostility_floor' }])).toEqual(['[0]'])
    expect(floorWithoutDays({ a: { b: [{ kind: 'hostility_floor', days: 3 }, { kind: 'hostility_floor' }] } })).toEqual(['a.b[1]'])
    expect(floorWithoutDays({ kind: 'hostility_floor' })).toEqual(['(根)'])
    expect(floorWithoutDays('x')).toEqual([])
  })
})

describe('不變式 4076 段落的展開（flatStages）：inherit、swap、patch、more 的每一條錯誤路徑（ADR 0056 1.2）', () => {
  const base = { text: '第一段', stages: [{ text: '開頭 $a 抓住了你。', options: [opt('o1'), opt('o2'), opt('o3')] }] }

  it('inherit 寫錯格式、指到不存在的版本、不存在的段、繞回自己：回傳原因（字串），不丟錯', () => {
    expect(flatStages(entry({ default: { text: 't', stages: [{ inherit: 'nope' }] } }), 'default')).toMatch(/要寫成「版本\.stages\.第幾段」/)
    expect(flatStages(entry({ default: { text: 't', stages: [{ inherit: 'yuri.stages.0' }] } }), 'default')).toMatch(/指的版本 yuri 不存在/)
    expect(flatStages(entry({ default: base, masc: { text: 't', stages: [{ inherit: 'default.stages.5' }] } }), 'masc')).toMatch(/沒有 default\.stages\.5 這一段/)
    expect(flatStages(entry({ default: { text: 't', stages: [{ inherit: 'stages.0' }] } }), 'default')).toMatch(/inherit 繞回了自己（default\.0 → default\.0）/)
  })

  it('沒有那一版走 default；default 也沒有走寫了的第一版；只換 cast 的版本用 default 的段落', () => {
    const e = entry({ default: base, masc: { cast: [{ role: 'a' }] } })
    expect(flatStages(e, 'yuri')).toEqual(flatStages(e, 'default'))
    expect(flatStages(e, 'masc')).toEqual(flatStages(e, 'default'))
    const onlyYuri = entry({ yuri: base })
    expect((flatStages(onlyYuri, 'default') as Array<{ text?: string }>)[0]!.text).toBe('開頭 $a 抓住了你。')
  })

  it('swap 只換繼承來的段落與文字；patch remove 拿掉、改欄位、outcomes 蓋、add 接在後面；more 加在最後', () => {
    const e = entry({
      default: base,
      yuri: {
        text: 't', stages: [{
          inherit: 'default.stages.0', swap: { a: 'b' },
          patch: { o1: { remove: true }, o2: { text: '改過', outcomes: { any: [{ kind: 'cash', amount: -5 }] }, add: { any: [{ kind: 'cash', amount: -1 }], fail: 'x' } } },
          more: [{ text: '新的' }],
        }],
      },
    })
    const [s] = flatStages(e, 'yuri') as unknown as Array<{ text?: string; options: Array<Rec> }>
    expect(s!.text).toBe('開頭 $b 抓住了你。')
    expect(s!.options.map((o) => o.id)).toEqual(['o2', 'o3', 'm1'])
    expect(s!.options[0]).toMatchObject({ text: '改過', outcomes: { any: [{ kind: 'cash', amount: -5 }, { kind: 'cash', amount: -1 }], fail: [] } })
  })

  it('more 的 id 撞到繼承來的、改完一個不剩、改完超過 4 個：回傳原因', () => {
    const mk = (stage: Rec) => entry({ default: base, masc: { text: 't', stages: [{ inherit: 'default.stages.0', ...stage }] } })
    expect(flatStages(mk({ more: [{ id: 'o1', text: 'x' }] }), 'masc')).toMatch(/masc\.0：more 的選項 id o1 和繼承來的撞到了/)
    expect(flatStages(mk({ patch: { o1: { remove: true }, o2: { remove: true }, o3: { remove: true } } }), 'masc')).toMatch(/改完之後一個選項都不剩/)
    expect(flatStages(mk({ more: [{ text: 'a' }, { text: 'b' }] }), 'masc')).toMatch(/改完之後有 5 個選項，最多 4 個/)
    expect(flatStages(mk({ patch: { o9: { text: 'x' } } }), 'masc')).toMatch(/masc\.0：patch 的 o9 不是繼承來的選項（有：o1、o2、o3）/)
  })

  it('沒有 id 的選項照順序補 o1、o2……', () => {
    const [s] = flatStages(entry({ default: { text: 't', stages: [{ options: [{ text: 'a' }, 'junk', { text: 'b' }] }] } }), 'default') as unknown as Array<{ options: Rec[] }>
    expect(s!.options.map((o) => o.id)).toEqual(['o1', 'o2'])
  })

  it('載入時就擋下：展開之後超過 4 個選項（FIX-reach）', () => {
    const bad = { ...BASE, id: 'df_many', versions: { default: base, masc: { text: 't', stages: [{ inherit: 'default.stages.0', more: [{ text: 'a' }, { text: 'b' }] }] } } }
    expect(() => game([bad])).toThrow(/最多 4 個/)
  })
})

describe('不變式 4077 最多會被拿多少（possibleTakes；0ik⑩、COMBAT_SYSTEM 8.3）', () => {
  const never = () => false

  it('每一段取最壞的選項的最壞的一格、各段相加；拿裝備看 defeat.gear 的回答，fight 不算', () => {
    const e = entry({
      default: {
        text: 't', stages: [
          { options: [opt('a', { success: [{ kind: 'cash', amount: -100 }], fail: [{ kind: 'cash', amount: -300 }, { kind: 'cash', amount: -50 }] }), opt('b', { any: [{ kind: 'cash', amount: -200 }] })] },
          { options: [opt('c', { any: [{ kind: 'cash', amount: 50 }, { kind: 'strip_gear' }, 'junk'], fail: 'x' })] },
          { options: [opt('d', { any: [{ kind: 'fight', enemies: [] }] })] },
        ],
      },
    })
    expect(possibleTakes(e, 'default', never)).toEqual({ money: 350, gear: false })
    expect(possibleTakes(e, 'default', (fx: Effect) => fx.kind === 'strip_gear' || fx.kind === 'fight')).toEqual({ money: 350, gear: true })
  })

  it('看不準時回 null（照規則上限寫）：接另一件事（chain）、扣的錢不是數字、段落解不開', () => {
    expect(possibleTakes(entry({ default: { text: 't', options: [opt('a', { any: [{ kind: 'chain', event: 'df_y' }] })] } }), 'default', never)).toBeNull()
    expect(possibleTakes(entry({ default: { text: 't', options: [opt('a', { any: [{ kind: 'cash', amount: '1d6' }] })] } }), 'default', never)).toBeNull()
    expect(possibleTakes(entry({ default: { text: 't', stages: [{ inherit: 'bad' }] } }), 'default', never)).toBeNull()
  })

  it('chainRefs：options、more、patch 的 outcomes 與 add 裡每一個 chain 指的 id 都列', () => {
    const e = entry({
      default: { text: 't', stages: [{ options: [opt('a', { any: [{ kind: 'chain', event: 'df_1' }, { kind: 'chain' }] })], more: [opt('m', { fail: [{ kind: 'chain', event: 'df_2' }] })] }] },
      masc: { text: 't', stages: [{ inherit: 'default.stages.0', patch: { a: { outcomes: { any: [{ kind: 'chain', event: 'df_3' }] }, add: { fail: [{ kind: 'chain', event: 'df_4' }] } }, b: 3 } }] },
    })
    expect(chainRefs(e).sort()).toEqual(['df_1', 'df_2', 'df_3', 'df_4'])
  })
})

describe('不變式 4078 不演版的走法（playSkipped；COMBAT_SYSTEM 8.3 節的「不演」、AI_TASKS 3.14 只看流程）', () => {
  it('預覽（roll: false）時有檢定的那一段不擲、寫一句提醒；ends 的選項在那一段停', () => {
    const g = game()
    const e = entry({
      default: {
        text: 't', stages: [
          { options: [opt('a', { success: [{ kind: 'cash', amount: 10 }] }, { check: ['streetwise', 'hard'], ends: true })] },
          { options: [opt('b', { any: [{ kind: 'cash', amount: 99 }] })] },
        ],
      },
    })
    const r = playSkipped(g.k, g.state, e, 'default', { roll: false, purpose: 'wb4' })
    expect(typeof r).not.toBe('string')
    const p = r as Exclude<typeof r, string>
    expect(p.notes).toEqual(['第 1 段「選 a」要擲一次檢定，結果看骰面。'])
    expect(p.rolls).toBe(0)
    expect(p.effects).toEqual([])
    expect(p.path).toEqual(['a'])
  })

  it('真的擲（roll: true）：每段擲一次、時間軸記一拍；檢定格式壞的照沒有檢定走 any；$pc 換成主角、$a 這類要登場角色的略過並寫一句', () => {
    const g = game()
    const e = entry({
      default: {
        text: 't', stages: [
          { options: [opt('a', { critical: [{ kind: 'cash', amount: 1 }], success: [{ kind: 'cash', amount: 2 }], fail: [{ kind: 'cash', amount: 3 }], fumble: [{ kind: 'cash', amount: 4 }] }, { check: ['streetwise', 'charm', 12], flags: ['no_fail', 7] })] },
          { options: [opt('b', { any: [{ kind: 'cash', amount: 5 }] }, { check: ['x', 'not_a_tier'] })] },
          { options: [opt('c', { any: [{ kind: 'relation', who: '$a', amount: 1 }, { kind: 'flag', key: 'wb4_$pc', value: true }, { kind: 'flag', key: '$pc', value: true }] })] },
        ],
      },
    })
    const r = playSkipped(g.k, g.state, e, 'default', { roll: true, purpose: 'wb4' }) as Exclude<ReturnType<typeof playSkipped>, string>
    expect(r.rolls).toBe(1)
    expect(r.timeline).toHaveLength(1)
    expect(r.timeline[0]!.tag).toBe('defeat.roll')
    expect(r.flags).toEqual(['no_fail'])
    expect(r.effects).toEqual([{ kind: 'cash', amount: expect.any(Number) }, { kind: 'cash', amount: 5 }, { kind: 'flag', key: 'wb4_$pc', value: true }, { kind: 'flag', key: g.state.pc, value: true }])
    expect(r.notes).toEqual(['第 3 段有一筆要等登場角色才定得下來的結果，沒有算進去。'])
  })

  it('need 不成立的選項跳過；一段裡沒有選得了的就整段略過', () => {
    const g = game()
    const no = { kind: 'defeat_net' }
    const e = entry({ default: { text: 't', stages: [{ options: [opt('a', { any: [{ kind: 'cash', amount: 1 }] }, { need: no })] }, { options: [opt('b', {}, { need: [no] }), opt('c', { any: [{ kind: 'cash', amount: 2 }] })] }] } })
    const r = playSkipped(g.k, g.state, e, 'default', { roll: true, purpose: 'wb4' }) as Exclude<ReturnType<typeof playSkipped>, string>
    expect(r.path).toEqual(['c'])
    expect(r.effects).toEqual([{ kind: 'cash', amount: 2 }])
  })

  it('段落解不開：回傳原因（字串）', () => {
    const g = game()
    expect(playSkipped(g.k, g.state, entry({ default: { text: 't', stages: [{ inherit: 'x' }] } }), 'default', { roll: false, purpose: 'wb4' })).toMatch(/inherit/)
  })
})

describe('不變式 4079 敵人的戰敗欄（winnersOf、defeatRefsOf；M7-engine-followups-5 U11；ENEMIES 第 6、9 節）', () => {
  const k = (enemies: Record<string, Rec>) => ({ content: { hasKind: (kind: string) => kind === 'enemy', get: (_kind: string, id: string) => enemies[id] } })
  const unit = (id: string, enemy: string, over: Rec = {}) => ({ id, side: 'foe', enemy, tags: [], out: null, ...over })
  const battle = (units: Rec[], faction?: string) => ({ units: Object.fromEntries(units.map((u) => [u.id, u])), origin: { by: 'test', ...(faction ? { faction } : {}) }, field: {} })

  it('寫法：字串、陣列、{ event, then }、none、inherit、disconnect（含 sink 範圍與 deposit）；壞的忽略', () => {
    expect(defeatRefsOf('df_a')).toEqual(['df_a'])
    expect(defeatRefsOf(['df_a', '', 3, 'df_b'])).toEqual(['df_a', 'df_b'])
    expect(defeatRefsOf([])).toEqual([])
    expect(defeatRefsOf({ event: ['df_c', 4] })).toEqual(['df_c'])
    expect(defeatRefsOf({ event: 5 })).toEqual([])
    expect(defeatRefsOf('none')).toEqual([])
    expect(defeatRefsOf(null)).toEqual([])
    const w = winnersOf(k({ e1: { defeat: { disconnect: true, sink: [2, 6], deposit: true } } }) as never, battle([unit('u1', 'e1')]) as never)
    expect(w.disconnect).toEqual({ sink: [2, 6], deposit: true })
    expect(w.enemies).toEqual([])
    const bad = winnersOf(k({ e1: { defeat: { disconnect: true, sink: [1, 'x'] } } }) as never, battle([unit('u1', 'e1')]) as never)
    expect(bad.disconnect).toEqual({})
    const plain = winnersOf(k({ e1: { defeat: 'disconnect' } }) as never, battle([unit('u1', 'e1')]) as never)
    expect(plain.disconnect).toEqual({})
  })

  it('then 記在每一個事件上；只寫 inherit 的看同場其他人（倒下的也算）；none 與白蕾絲不算贏的人', () => {
    const data = { boss: { defeat: { event: ['df_1', 'df_2'], then: 'df_t' }, faction: 'f_b' }, minion: { defeat: 'inherit' }, ghost: { defeat: 'none', faction: 'f_g' }, white: { defeat: 'df_w' } }
    const w = winnersOf(k(data) as never, battle([unit('b', 'boss', { out: 'down' }), unit('m', 'minion'), unit('g', 'ghost'), unit('w', 'white', { tags: ['lace:white'] })]) as never)
    expect(w.enemies).toEqual(['df_1', 'df_2'])
    expect(w.then).toEqual({ df_1: 'df_t', df_2: 'df_t' })
    // 勢力：場地沒寫時看「站著的人」裡第一個有勢力的（倒下的首領不算）
    expect(w.faction).toBeUndefined()
    // 只剩白蕾絲站著：沒有贏的人，勢力看場地
    const onlyWhite = winnersOf(k(data) as never, battle([unit('b', 'boss', { out: 'down' }), unit('w', 'white', { tags: ['lace:white'] })], 'f_place') as never)
    expect(onlyWhite.enemies).toEqual([])
    expect(onlyWhite.faction).toBe('f_place')
  })

  it('贏的全是非人形機器：勢力用機器自己的，沒有才用場地的', () => {
    const data = { drone: { kind: 'machine', faction: 'f_m' }, dog: { kind: 'machine', humanoid: true } }
    expect(winnersOf(k(data) as never, battle([unit('d', 'drone')], 'f_place') as never)).toMatchObject({ machines: true, faction: 'f_m' })
    expect(winnersOf(k(data) as never, battle([unit('h', 'dog')], 'f_place') as never)).toMatchObject({ machines: false, faction: 'f_place' })
  })
})

describe('不變式 4080 戰敗入口（defeat.entry）的擋法與當場接受（dev/work/M5-defeat-entry.md）', () => {
  it.each([
    [null, /要給一個設定物件/],
    [{}, /要寫 reason/],
    [{ reason: 'x', faction: '' }, /faction 要是字串/],
    [{ reason: 'x', retry: 3 }, /retry 要是字串/],
    [{ reason: 'x', foes: 'e1' }, /foes 要是敵人 id 的陣列/],
    [{ reason: 'x', fails_commission: 'y' }, /fails_commission 要是 true 或 false/],
    [{ reason: 'x', who: '' }, /who 要是角色的 id/],
    [{ reason: 'x', who: 'a_ghost' }, /被帶走的人「a_ghost」不在狀態裡/],
  ] as Array<[unknown, RegExp]>)('entryProblem(%j) 擋下', (raw, re) => {
    expect(entryProblem(makeState(), raw)).toMatch(re)
  })

  it('沒有主角也沒給 who：擋下', () => {
    const s = makeState()
    s.pc = '' as never
    expect(entryProblem(s, { reason: 'x' })).toMatch(/沒給 who，也沒有主角/)
  })

  it('defeatEntryLaunch 帶 origin 時是複本（改 launch 不動呼叫者的物件）', () => {
    const origin = { by: 'test', ext: { a: 1 } }
    const l = defeatEntryLaunch({ reason: 'x' }, origin as never)
    ;(l.origin!.ext as Rec).a = 2
    expect(origin.ext.a).toBe(1)
    expect(defeatEntryLaunch({ reason: 'x' })).not.toHaveProperty('origin')
  })

  it('setup 壞掉、已經有戰敗在等：丟 ActionBlocked，不寫任何東西', () => {
    const g = game()
    expect(reason(() => enterDefeat(g.k, g.state, { reason: '' }, { by: 'test' }))).toMatch(/要寫 reason/)
    pending(g.state)
    expect(reason(() => enterDefeat(g.k, g.state, { reason: 'x' }, { by: 'test' }))).toBe('已經有一場戰敗在等了，先把它處理完。')
  })

  it('沒有任何可用的事件：當場當成接受了結果（defeat.accept、不留等待中的戰敗），委託那一句照 origin 寫', () => {
    const g = game([])
    const d = enterDefeat(g.k, g.state, { reason: 'wb4', fails_commission: true }, { by: 'commission', ref: 'cm1' })
    expect(d.action).toBe('defeat.accept')
    expect(d.outcome.summary).toBe('沒有對得上的戰敗事件，直接當成接受了結果。這一趟的委託算失敗。')
    expect(d.changes).toEqual(expect.arrayContaining([{ op: 'uid', advance: 1 }]))
    expect(d.changes.some((c) => c.op === 'ext' && (c as Rec).key === 'defeat')).toBe(false)
  })
})

describe('不變式 4081 三選一與看不看的錯誤路徑（COMBAT_SYSTEM 8.4 節；UI 4.1）', () => {
  it('沒有等待中的戰敗：看、不看、接受、選項、重來、回到階段都丟錯；defeatView 是 null；待處理清單是空的', () => {
    const g = game()
    for (const fn of [watchDefeat, skipDefeat, acceptDefeat, retryDefeat, stageDefeat]) expect(() => fn(g.k, g.state)).toThrow(/沒有等待中的戰敗/)
    expect(() => chooseDefeatOption(g.k, g.state, 'bail')).toThrow(/沒有等待中的戰敗/)
    expect(defeatView(g.k, g.state)).toBeNull()
    expect(defeatPending(g.k, g.state)).toEqual([])
  })

  it('看：已經不演、已經在演、已經看過，各一句原因', () => {
    const g = game()
    pending(g.state, { skipped: true, stage: 'played' })
    expect(reason(() => watchDefeat(g.k, g.state))).toMatch(/這一次不演戰敗事件/)
    pending(g.state, { stage: 'playing' })
    expect(reason(() => watchDefeat(g.k, g.state))).toBe('戰敗事件已經在演了。')
    pending(g.state, { stage: 'played' })
    expect(reason(() => watchDefeat(g.k, g.state))).toBe('戰敗事件已經看過了。')
  })

  it('看：沒有事件視窗（這一局沒裝事件）時改成只列出結果（defeat.skip、加一句演不起來），不卡住玩家（0ik③）', () => {
    const g = game()
    pending(g.state, { lines: ['錢被拿走了。'] })
    const d = watchDefeat(g.k, g.state)
    expect(d.action).toBe('defeat.skip')
    expect(d.narration!.results).toEqual(['錢被拿走了。', '這一次戰敗事件演不起來，只列出結果；下面的選項照常可以選。'])
    expect((d.changes[0] as Rec).value).toMatchObject({ skipped: true, stage: 'played' })
  })

  it('不看：一律要看、本來就不看、已經不用決定，各一句原因', () => {
    const g = game()
    pending(g.state, { view: 'always' })
    expect(reason(() => skipDefeat(g.k, g.state))).toBe('存檔規則設成一律要看戰敗事件。')
    pending(g.state, { view: 'never' })
    expect(reason(() => skipDefeat(g.k, g.state))).toMatch(/本來就只列出結果/)
    pending(g.state, { view: 'skippable', stage: 'played' })
    expect(reason(() => skipDefeat(g.k, g.state))).toBe('現在不用決定要不要看戰敗事件。')
  })

  it('接受：還沒決定看不看時擋下，句子照存檔規則（skippable 與 always 不同）', () => {
    const g = game()
    pending(g.state, { view: 'skippable', stage: 'ask' })
    expect(reason(() => acceptDefeat(g.k, g.state))).toBe('先決定要不要看戰敗事件。')
    pending(g.state, { view: 'always', stage: 'ask' })
    expect(reason(() => acceptDefeat(g.k, g.state))).toBe('戰敗事件要先看完，才能接受結果。')
  })

  it('選項：沒有這個選項時丟錯（訊息是原因）', () => {
    const g = game()
    pending(g.state, { stage: 'played' })
    expect(() => chooseDefeatOption(g.k, g.state, 'bail')).toThrow(/戰敗現在沒有「bail」這個選項/)
  })

  it('戰鬥來的戰敗：重來與回到階段要走 Game.retryBattle／rewindToStage（ActionBlocked）', () => {
    const g = game()
    pending(g.state, { stage: 'played' })
    expect(reason(() => retryDefeat(g.k, g.state))).toMatch(/走 Game\.retryBattle、Game\.rewindToStage/)
    expect(reason(() => stageDefeat(g.k, g.state))).toMatch(/走 Game\.retryBattle/)
  })

  it('入口來的戰敗：沒寫 retry、指定的快照不在、沒有階段快照時各一句原因；有階段快照時回到 stage、有重來的快照時退而用它（兩種都換一批骰子）', () => {
    const g = game()
    pending(g.state, { stage: 'played', entry: { reason: 'x', who: g.state.pc } })
    expect(reason(() => retryDefeat(g.k, g.state))).toBe('這一次沒有可以重來的那一場。')
    expect(reason(() => stageDefeat(g.k, g.state))).toBe('這個階段開始時沒有留快照，不能回去。')
    pending(g.state, { stage: 'played', entry: { reason: 'x', who: g.state.pc, retry: 'opinion' } })
    expect(reason(() => retryDefeat(g.k, g.state))).toBe('這一場開戰前沒有留快照，不能重來。')
    g.state.snapshots.push({ kind: 'opinion' } as never)
    const r = retryDefeat(g.k, g.state)
    expect(r.rewind).toMatchObject({ kind: 'opinion', fresh: true })
    const s = stageDefeat(g.k, g.state)
    expect(s.rewind).toMatchObject({ kind: 'opinion', fresh: true })
    g.state.snapshots.push({ kind: 'stage' } as never)
    expect(stageDefeat(g.k, g.state).rewind).toEqual({ kind: 'stage', summary: '你回到這個階段開始的時候。', fresh: true })
    const v = defeatView(g.k, g.state)!
    expect(v.choices.find((c) => c.id === 'retry')).toMatchObject({ name: '重來這一場', can: true })
    expect(v.entry).toEqual({ reason: 'x', who: g.state.pc, where: null })
  })

  it('defeatView：斷線的戰敗不拿錢不拿裝備；事件被拿掉時名字與種類用 id 與 generic', () => {
    const g = game()
    pending(g.state, { event: 'disconnect', stage: 'played', skipped: true, disconnect: { sink: 3 } })
    const v = defeatView(g.k, g.state)!
    expect(v.event).toMatchObject({ name: '斷線', kind: 'disconnect' })
    expect(v.accept).toMatchObject({ money_max: 0, gear_taken: false })
    pending(g.state, { event: 'df_removed', stage: 'played', skipped: true })
    expect(defeatView(g.k, g.state)!.event).toMatchObject({ name: 'df_removed', kind: 'generic' })
  })

  it('defeatView：事件演過了（cash0 有、played、沒跳過）接受不會再拿；演的途中被拿走的從上限扣掉', () => {
    const g = game()
    pending(g.state, { stage: 'played', skipped: false, cash0: 1000, played: { option: 'o1', flags: [] } })
    expect(defeatView(g.k, g.state)!.accept).toMatchObject({ money_max: 0, gear_taken: false })
    g.state.money.cash = 900
    pending(g.state, { stage: 'ask', skipped: false, cash0: 1000 })
    const v = defeatView(g.k, g.state)!
    expect(v.accept.money_max).toBeGreaterThanOrEqual(0)
    expect(v.accept.money_max).toBeLessThanOrEqual(1000)
  })
})

describe('不變式 4082 流程的掛點：事件做完、chain 的對象、打贏時清掉被取代的戰敗、待處理清單（COMBAT_SYSTEM 8.4；ADR 0060 第三節；UI 3.3）', () => {
  it('onEventEnd：不是戰敗開的、ref 對不上、沒有等待中的戰敗都不理；chain 帶出來的第二件接在後面、不蓋掉第一件的選項', () => {
    const g = game()
    expect(onEventEnd(g.state, { by: 'defeat', ref: 'b9' }, {})).toBeUndefined()
    pending(g.state, { stage: 'playing', fails_commission: true })
    expect(onEventEnd(g.state, { by: 'director' }, {})).toBeUndefined()
    expect(onEventEnd(g.state, { by: 'defeat', ref: 'b_other' }, {})).toBeUndefined()
    const first = onEventEnd(g.state, { by: 'defeat', ref: 'b9' }, { option: 'o2', flags: ['no_fail', 3], degree: 'success' })!
    const next = (first.changes![0] as Rec).value as Rec
    expect(next).toMatchObject({ stage: 'played', fails_commission: false, played: { option: 'o2', flags: ['no_fail'], degree: 'success' } })
    g.state.ext.defeat = next
    const chained = onEventEnd(g.state, { by: 'director', ext: { caller: 'defeat', caller_ref: 'b9' } }, { flags: ['fail'] })!
    expect((chained.changes![0] as Rec).value).toMatchObject({ fails_commission: true, played: { option: 'o2', flags: ['no_fail', 'fail'], degree: 'success', chained: 'done' } })
  })

  it('chainTargetAnswer：沒有等待中的戰敗、或 id 不是戰敗事件時不回答；是的話組成內嵌的事件', () => {
    const g = game()
    expect(chainTargetAnswer(g.k as never, g.state, 'df_ok', undefined)).toBeUndefined()
    pending(g.state)
    expect(chainTargetAnswer(g.k as never, g.state, 'df_nope', undefined)).toBeUndefined()
    expect(chainTargetAnswer(g.k as never, g.state, 'df_ok', 'masc')!.inline).toMatchObject({ id: 'df_ok' })
  })

  it('onBattleEnd 打贏或脫離：等待中的戰敗屬於別的一場就清掉；同一場或沒有就不動', () => {
    const g = game()
    const b = { id: 'b_new', units: {}, origin: { by: 'test' }, field: {}, mode: 'meat', steps: [] }
    expect(onBattleEnd(g.k as never, g.state, b as never, 'win')).toBeUndefined()
    pending(g.state)
    expect(onBattleEnd(g.k as never, g.state, b as never, 'fled')).toEqual({ changes: [{ op: 'ext', key: 'defeat', value: null }] })
    expect(onBattleEnd(g.k as never, g.state, { ...b, id: 'b9' } as never, 'win')).toBeUndefined()
  })

  it('onBattleEnd 熔斷的場地（field.safe）：只丟開打前的快照；帶 defeat_play 的照走戰敗', () => {
    const g = game([{ ...EV_OK, default: true }])
    const b = { id: 'b1', units: {}, origin: { by: 'test' }, field: { safe: true }, mode: 'meat', steps: [] }
    expect(onBattleEnd(g.k as never, g.state, b as never, 'lose')).toEqual({ changes: [{ op: 'snapshot.drop', kind: 'battle' }] })
    const played = onBattleEnd(g.k as never, g.state, { ...b, origin: { by: 'test', ext: { defeat_play: true } } } as never, 'lose')!
    expect((played.changes[0] as Rec).op).toBe('ext')
  })

  it('onBattleEnd 沒有任何可用的事件：不留等待中的戰敗，只丟快照', () => {
    const g = game([])
    const b = { id: 'b1', units: {}, origin: { by: 'test' }, field: {}, mode: 'meat', steps: [] }
    expect(onBattleEnd(g.k as never, g.state, b as never, 'surrender')).toEqual({ changes: [{ op: 'snapshot.drop', kind: 'battle' }] })
  })

  it('待處理清單：事件查得到寫名字；查不到寫通用的一句；擋路、沒有期限', () => {
    const g = game()
    pending(g.state)
    expect(defeatPending(g.k, g.state)).toEqual([{ id: 'defeat:b9', kind: 'defeat', title: '測試戰敗：還沒決定怎麼收場', blocking: true, due: null, ref: 'b9' }])
    pending(g.state, { event: 'df_gone' })
    expect(defeatPending(g.k, g.state)[0]!.title).toBe('戰敗之後的事還沒決定')
    const bare = { content: { hasKind: () => false, get: () => undefined } }
    expect(defeatPending(bare as never, g.state)[0]!.title).toBe('戰敗之後的事還沒決定')
    expect(defeatOf(g.state)!.event).toBe('df_gone')
  })
})
