// 0js-A（待修清單 0jo／0jq／0jr 的引擎與資料部分；使用者原則：近似、最小的改法）。
// 不變式 3689：
//   ① event_seed 的 tokens（{ 代號: 值 }）記在長出來的那一筆上，放行時當觸發點的代號帶過去，cast 寫 gen 的那一位就是同一個人。
//      歡場代班（ev_q_org_pleasure_editor）失敗再排一次時帶 tokens { a: $a } 並先 meet，下一班的編輯是同一位（0jo）。
//   ② 戴晶片那一班的殘留句寫「只記得開頭和結尾」，接著的編輯事件不矛盾（0jo；選項 3 照 0jl 不限打工做法）。
//   ③ 歡場任務點 3「狗仔，或者代班」寫了 at（半夢），左欄與備忘錄有地點可以帶路（0jr）。
//   ④ 新年參拜進行中，稻荷神社那一格有參拜事件（0jq）。
//   ⑤ 主畫面指南寫「更多」裡的按鈕（0jr）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, ReportDraft } from '../../src'
import { effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseOption, directorFeature, directorOf, eventRunFeature, openEventOf, seededOf } from '../../src/features/director'
import { AMNESIA_RESIDUE } from '../../src/features/work'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Fx = Record<string, unknown>
type Rec = Record<string, any>
const START = { day: 3, hour: 10, minute: 0 }
const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})

// ---- ① event_seed 的 tokens ----

/** 編輯事件：chain_only、cast $a 是生成的人；唯一的選項失敗（沒有檢定、一定走 any）就把自己和 $a 一起重排。 */
function makeEditor(seedEffect: Fx) {
  return makeGame({
    features: [directorFeature, eventRunFeature],
    content: [{
      id: 'js_a', content: {
        event_scope: [{ id: 'rare', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
        event: [{
          id: 'ev_editor', scope: 'rare', triggers: ['enter_block'], chain_only: true, repeat_days: 7, text: '編輯來了。',
          cast: [{ role: 'a', gen: { kind: 'citizen' } }],
          options: [{ id: 'o1', text: '談', outcomes: { any: [seedEffect] } }],
        }],
      },
    } as unknown as ContentPack],
    seed: 7, patch: { time: START },
  }).game
}
type G = ReturnType<typeof makeEditor>
const resolve = (g: G, effects: unknown[]) => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
const seedFirst = (g: G): void => { g.commit(draftOf('test.seed', resolve(g, [{ kind: 'event_seed', id: 'ev_editor' }]).changes), { turn: false }) }
const step = (g: G): void => { g.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] })) }
const castA = (g: G): string => openEventOf(g.state)!.cast.a!

describe('0js-A ①：event_seed.tokens', () => {
  it('格式：{ 代號: 字串 }、1～4 個、代號小寫英數底線；不合的擋下', () => {
    const g = makeEditor({ kind: 'event_seed', id: 'ev_editor', tokens: { a: '$a' } })
    expect(resolve(g, [{ kind: 'event_seed', id: 'ev_editor', tokens: { a: 'npc_x' } }]).errors).toEqual([])
    for (const bad of [{}, [], 'a', { a: 3 }, { A: 'x' }, { a: '' }, { a: 'x', b: 'x', c: 'x', d: 'x', e: 'x' }]) {
      expect(resolve(g, [{ kind: 'event_seed', id: 'ev_editor', tokens: bad }]).errors.join(), JSON.stringify(bad)).toContain('tokens 要是')
    }
  })

  it('記在 seeded 那一筆上；沒寫 tokens 的那一筆沒有這個欄位（和以前一樣）；換不到的 $a 拿掉', () => {
    const g = makeEditor({ kind: 'event_seed', id: 'ev_editor' })
    g.commit(draftOf('t', resolve(g, [{ kind: 'event_seed', id: 'ev_editor', tokens: { a: 'npc_x' } }]).changes), { turn: false })
    expect(seededOf(g.state)).toEqual([{ id: 'ev_editor', since: expect.any(Number), tokens: { a: 'npc_x' } }])
    const h = makeEditor({ kind: 'event_seed', id: 'ev_editor' })
    h.commit(draftOf('t', resolve(h, [{ kind: 'event_seed', id: 'ev_editor' }]).changes), { turn: false })
    expect(Object.keys(seededOf(h.state)[0]!)).toEqual(['id', 'since'])
    const i = makeEditor({ kind: 'event_seed', id: 'ev_editor' })
    i.commit(draftOf('t', resolve(i, [{ kind: 'event_seed', id: 'ev_editor', tokens: { a: '$a' } }]).changes), { turn: false })
    expect(Object.keys(seededOf(i.state)[0]!)).toEqual(['id', 'since'])
    expect(directorOf(g.state).seeded![0]!.tokens).toEqual({ a: 'npc_x' })
  })

  it('端到端：失敗重排帶 tokens { a: $a }，下一班放行的事件 $a 是同一位；不帶 tokens 就換人', () => {
    const g = makeEditor({ kind: 'event_seed', id: 'ev_editor', tokens: { a: '$a' } })
    seedFirst(g)
    step(g)
    const first = castA(g)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_editor'])
    expect(seededOf(g.state)[0]!.tokens).toEqual({ a: first })
    step(g)
    expect(openEventOf(g.state)!.event).toBe('ev_editor')
    expect(castA(g), '同一位編輯').toBe(first)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    step(g)
    expect(castA(g), '第三班還是他').toBe(first)

    // 對照：沒帶 tokens 的重排，下一班是另一個人
    const h = makeEditor({ kind: 'event_seed', id: 'ev_editor' })
    seedFirst(h)
    step(h)
    const one = castA(h)
    h.commit(chooseOption(h.k, h.state, 'o1'))
    step(h)
    expect(castA(h)).not.toBe(one)
  })
})

// ---- 正式包 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const byId = (kind: string, id: string): Rec => FORMAL.content[kind]!.find((x) => x.id === id)!

describe('0js-A ①：歡場代班的編輯是同一位', () => {
  it('三個選項的失敗都先 meet $a、再把自己排回去並帶 tokens { a: $a }', () => {
    const e = byId('event', 'ev_q_org_pleasure_editor')
    expect(e.options).toHaveLength(3)
    for (const o of e.options) {
      expect(o.outcomes.fail, o.id).toEqual([
        { kind: 'meet', npc: '$a' },
        { kind: 'event_seed', id: 'ev_q_org_pleasure_editor', tokens: { a: '$a' }, text: '這一班沒談出結果，下一班那位編輯還會再來。' },
      ])
    }
  })

  it('整包載入，這三筆效果照引擎的檢查合格', () => {
    const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    for (const o of byId('event', 'ev_q_org_pleasure_editor').options) expect(g.k.effects.validate(o.outcomes.fail, ctx), o.id).toEqual([])
  })
})

describe('0js-A ②：晶片那一班', () => {
  it('殘留句寫「只記得開頭和結尾」，不再說「怎麼也想不起細節」', () => {
    expect(AMNESIA_RESIDUE).toContain('只記得開頭和結尾')
    expect(AMNESIA_RESIDUE).not.toContain('怎麼也想不起')
  })

  it('代班事件的選項照 0jl：選項 1 要戴晶片、選項 2 要清醒、選項 3 不限打工做法（不想進成人場景的人晶片那一班也有得選）', () => {
    const e = byId('event', 'ev_q_org_pleasure_editor')
    const modes = e.options.map((o: Rec) => [o.need ?? []].flat().filter((n: Rec) => n.kind === 'shift_mode').map((n: Rec) => n.mode))
    expect(modes).toEqual([['chip'], ['awake'], []])
  })
})

describe('0js-A ③：「狗仔，或者代班」有地點', () => {
  it('任務點 3 寫了 at：半夢的街區（和 3c、3d、3e 同一處）', () => {
    const q = byId('quest', 'org_pleasure')
    const node = (id: string): Rec => q.nodes.find((n: Rec) => n.id === id)
    expect(node('3').at).toEqual(node('3c').at)
    expect(node('3').at.where).toBe('block')
    expect(node('3').at.block).toBe('b_kabuki42_mid_north')
  })
})

describe('0js-A ④：新年參拜的稻荷神社', () => {
  it('事件資料：街頭、神社坡的神社設施、城市大事 new_year 進行中；一兩個選項以上，沒有戰鬥與成人場景', () => {
    const e = byId('event', 'ev_st_sakura_new_year_prayer')
    expect(e.scope).toBe('street')
    expect(e.triggers).toEqual(['enter_facility'])
    expect(e.where).toEqual({ block: 'b_sakuramachi_shrine_hill', facility: 'shrine' })
    expect(e.requires).toEqual({ kind: 'flag', key: 'city_event:new_year' })
    expect(FORMAL.content.block!.find((b) => b.id === 'b_sakuramachi_shrine_hill')!.facilities.F1.type).toBe('shrine')
    expect(e.options.length).toBeGreaterThanOrEqual(2)
    const text = JSON.stringify(e)
    expect(text).not.toContain('adult_scene')
    expect(text).not.toContain('"fight"')
  })

  it('整包載入、新年參拜進行中站到神社那一格：事件放得出來；沒有大事就不出', () => {
    const run = (flag: boolean): string | null => {
      const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, seed: 5, patch: { time: { day: 6, hour: 10, minute: 0 } } }).game
      g.commit(draftOf('t', [
        ...(flag ? [{ op: 'flag', key: 'city_event:new_year', value: true } as never] : []),
        ...resolve(g as never, [{ kind: 'event_seed', id: 'ev_st_sakura_new_year_prayer' }]).changes,
      ]), { turn: false })
      g.commit(draftOf('t2', [{ op: 'time', minutes: 5 }], { location: { district: 'sakuramachi', block: 'b_sakuramachi_shrine_hill' }, triggers: [{ point: 'enter_facility', where: { district: 'sakuramachi', block: 'b_sakuramachi_shrine_hill', facility: 'shrine' } }] }))
      return openEventOf(g.state)?.event ?? null
    }
    expect(run(true)).toBe('ev_st_sakura_new_year_prayer')
    expect(run(false)).toBeNull()
  })
})

describe('0js-A ⑤：主畫面指南', () => {
  it('g_main 說名冊、技能樹、備忘錄收在「更多」裡', () => {
    const g = byId('guide', 'g_main')
    const text = JSON.stringify(g)
    expect(text).toContain('收在「更多」裡')
    expect(text).not.toContain('角色、背包、名冊、技能樹、備忘錄等等')
  })
})
