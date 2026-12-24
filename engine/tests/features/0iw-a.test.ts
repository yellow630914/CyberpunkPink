// 0iw-A（dev/work/0iw-a.md 第 2 節；使用者 2026-12-16）：看不見的事件安排帶一句說明——效果 event_seed 的選填 text。
// 同行也算的信任旗標（第 1 節）在 engine/tests/features/0iq-b.test.ts「0iw-A 同行也算」一組。
//
// 規格（EVENTS 2.4 event_seed 那一列、DATA 第 4 節 feed／later 一段）：
//   text：給玩家看的一句話（不能是空白，200 字以內；格式錯是驗證錯誤）。這一筆成立時（擲中，或那件本來就已經排著）它就是這一筆的白話，
//   進報告的結果（narration.results）與摘要（outcome.summary）；沒擲中不寫；沒寫 text 照舊看不見。
//   正式包：歡場代班談不成（ev_q_org_pleasure_editor 兩個選項的失敗）與工單第 2 節列的幾個失敗支帶 text。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, Report, ReportDraft } from '../../src'
import { effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { SEED_TEXT_MAX, chooseOption, directorFeature, eventRunFeature, openEventOf, seededOf } from '../../src/features/director'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Fx = Record<string, unknown>
const START = { day: 3, hour: 10, minute: 0 }
const scope = (id: string, o: Fx = {}): Fx => ({ id, triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
const ev = (id: string, sc: string, o: Fx = {}): Fx => ({ id, scope: sc, triggers: ['enter_block'], ...o })
const seed = (id: string, extra: Fx = {}): Fx => ({ kind: 'event_seed', id, ...extra })
const LINE = '這一班沒談出結果，下一班那位編輯還會再來。'

/** 最小的世界：ev_win（街上就會開）有一個選項，結果的效果由測試給；ev_later 是被排的那一件（範圍的機率 0，自己出不來）。 */
function make(outcomes: Fx, o: { check?: unknown } = {}) {
  return makeGame({
    features: [directorFeature, eventRunFeature],
    content: [{
      id: 'seed_text', content: {
        event_scope: [scope('street', { triggers: { enter_block: 1 } }), scope('rare')],
        event: [
          ev('ev_win', 'street', { text: '一件事。', options: [{ id: 'o1', text: '試試看', ...(o.check !== undefined ? { check: o.check } : {}), outcomes }] }),
          ev('ev_later', 'rare', { text: '之後的事。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] }),
        ],
      },
    } as unknown as ContentPack],
    seed: 7, patch: { time: START },
  }).game
}
type G = ReturnType<typeof make>
const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})
const resolve = (g: G, effects: unknown[], source: 'builtin' | 'ai' | 'player' = 'builtin') => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
const openWin = (g: G): void => { g.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }] })) }

describe('0iw-A event_seed.text：格式', () => {
  it('寫對的 text 收；空白、不是字串、超過 200 字擋下（驗證錯誤，整批不收）；剛好 200 字收', () => {
    const g = make({ any: [] })
    expect(resolve(g, [seed('ev_later', { text: LINE })]).errors).toEqual([])
    expect(SEED_TEXT_MAX).toBe(200)
    expect(resolve(g, [seed('ev_later', { text: '字'.repeat(200) })]).errors).toEqual([])
    for (const bad of ['', '   ', 3, true, '字'.repeat(201)]) {
      const r = resolve(g, [seed('ev_later', { text: bad })])
      expect(r.errors.join(), JSON.stringify(bad)).toContain('text 要是給玩家看的一句話')
      expect(r.changes).toEqual([])
    }
  })

  it('AI 與玩家的來源照舊不能用（ai: false），寫了 text 也一樣', () => {
    const g = make({ any: [] })
    for (const source of ['ai', 'player'] as const) expect(resolve(g, [seed('ev_later', { text: LINE })], source).errors.join(), source).toContain('不是 AI 與玩家要的結果可以用的效果')
  })
})

describe('0iw-A event_seed.text：白話', () => {
  it('成立（p 沒寫）：那一句就是這一筆的白話（前後空白拿掉）；沒寫 text 照舊沒有白話', () => {
    const g = make({ any: [] })
    expect(resolve(g, [seed('ev_later', { text: `  ${LINE} ` })]).lines).toEqual([LINE])
    expect(resolve(g, [seed('ev_later')]).lines).toEqual([])
  })

  it('沒擲中（p 0）：整筆拿掉，那一句不寫（事情不會發生）', () => {
    const g = make({ any: [] })
    const r = resolve(g, [seed('ev_later', { p: 0, text: LINE })])
    expect(r.lines).toEqual([])
    expect(r.changes).toEqual([])
  })

  it('那件本來就排著：寫了 text 照樣寫那一句、seeded 不重複記（since 不變）；沒寫 text 的照舊整筆拿掉', () => {
    const g = make({ any: [] })
    g.commit(draftOf('test.seed', resolve(g, [seed('ev_later')]).changes), { turn: false })
    const before = seededOf(g.state)
    expect(before.map((x) => x.id)).toEqual(['ev_later'])
    const r = resolve(g, [seed('ev_later', { text: LINE })])
    expect(r.lines).toEqual([LINE])
    g.commit(draftOf('test.seed2', r.changes), { turn: false })
    expect(seededOf(g.state)).toEqual(before)
    expect(resolve(g, [seed('ev_later')]).effects).toEqual([])
  })
})

describe('0iw-A event_seed.text：事件視窗的結果', () => {
  it('選項的結果裡寫了 text：收尾那一份報告的 narration.results 與摘要都有那一句，事件也排上了', () => {
    const g = make({ any: [{ kind: 'flag', key: 'tried', value: true }, seed('ev_later', { text: LINE })] })
    openWin(g)
    expect(openEventOf(g.state)!.event).toBe('ev_win')
    const rs: Report[] = g.commit(chooseOption(g.k, g.state, 'o1'))
    const close = rs.find((r) => r.action === 'event.close')!
    expect(close.narration?.results).toEqual([LINE])
    expect(close.outcome.summary).toContain(LINE)
    expect(seededOf(g.state).map((x) => x.id)).toEqual(['ev_later'])
  })

  it('有檢定的選項：失敗那一組的 text 只在失敗時出現（成功那一組沒有）', () => {
    // 擲骰照存檔的亂數：換 cursor 找出一次失敗、一次成功（chooseOption 是純函式）
    const g = make({ success: [{ kind: 'flag', key: 'won', value: true }], fail: [seed('ev_later', { text: LINE })] }, { check: ['negotiate', 13] })
    openWin(g)
    const seen: Record<string, string[]> = {}
    for (let c = 0; c < 60 && Object.keys(seen).length < 2; c++) {
      g.state.rng.cursor = c
      const d = chooseOption(g.k, g.state, 'o1')
      const degree = String(d.outcome.result)
      if (degree === 'fail' || degree === 'success') seen[degree] ??= [...(d.narration?.results ?? [])]
    }
    expect(seen.fail, '找得到一次失敗').toEqual([LINE])
    expect(seen.success, '找得到一次成功').toEqual([])
  })
})

// ---- 正式包 ----

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

/** 正式包裡每一筆 event_seed（照路徑）。 */
function seedsIn(o: unknown, path: string, out: Array<{ path: string; e: Rec }>): void {
  if (Array.isArray(o)) o.forEach((x, i) => seedsIn(x, `${path}/${i}`, out))
  else if (o && typeof o === 'object') {
    if ((o as Rec).kind === 'event_seed') out.push({ path, e: o as Rec })
    for (const [k, v] of Object.entries(o)) seedsIn(v, `${path}/${k}`, out)
  }
}
const formalSeeds = (): Array<{ path: string; e: Rec }> => {
  const out: Array<{ path: string; e: Rec }> = []
  for (const [kind, rows] of Object.entries(FORMAL.content)) for (const r of rows) seedsIn(r, `${kind}/${String(r.id)}`, out)
  return out
}

/** 工單第 2 節：寫了 text 的失敗支（路徑 → 那一句）。 */
const WANT: Record<string, string> = {
  'event/ev_q_org_pleasure_editor/options/0/outcomes/fail/1': LINE, // 0js-A：fail/0 是 meet（讓編輯留下來）
  'event/ev_q_org_pleasure_editor/options/1/outcomes/fail/1': LINE, // 0js-A：fail/0 是 meet（讓編輯留下來）
  'event/ev_q_org_pleasure_editor/options/2/outcomes/fail/1': LINE, // 0js-A：fail/0 是 meet（讓編輯留下來）
  'event/ev_ad_venue_ruri_regular/versions/default/options/0/outcomes/fail/0': '晶片沒有完全接上；之後戴著晶片上班時，它可能會在半途醒過來。',
  'event/nt_reef_ring/options/0/outcomes/fail/2': '你輸了。照擂台的規矩，贏的人會來決定你今晚怎麼過。',
  'event/wk_forge_s2_loser/options/0/outcomes/fail/0': '你輸了。照熔爐的老規矩，輸的人今晚歸贏的人。',
  'event/wk_forge_s2_loser/options/0/outcomes/fumble/1': '你輸了。照熔爐的老規矩，輸的人今晚歸贏的人。',
  'event/wk_forge_s2_loser/options/1/outcomes/fail/0': '你輸了。照熔爐的老規矩，輸的人今晚歸贏的人。',
  // 工單 0mc（V-C2 C2-093）：試吃會成功接「經理的私人訂單」
  'event/wk_peach_s3_tasting/options/0/outcomes/success/3': '經理說晚一點傳個地址給你。',
  'event/wk_peach_s3_tasting/options/1/outcomes/success/3': '經理說晚一點傳個地址給你。',
  'event/wa_col_stay_leave/options/0/outcomes/fail/2': '腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。',
  'event/wa_col_stay_leave/options/1/outcomes/fail/2': '腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。',
  'event/wa_col_stay_leave/options/2/outcomes/fail/2': '腳還是沒往出口走。下一次走進群落，這股不想走的感覺還會回來。',
  'event/ev_ad_mw_worm_onset/options/0/outcomes/any/1': '蠕蟲還在，之後還會再發作。',
}

describe('0iw-A 正式包', () => {
  it('歡場代班談不成（兩個選項的失敗）帶「這一班沒談出結果，下一班那位編輯還會再來。」；工單列的失敗支都帶各自那一句', () => {
    const got = Object.fromEntries(formalSeeds().filter((s) => typeof s.e.text === 'string').map((s) => [s.path, s.e.text as string]))
    expect(got).toEqual(WANT)
  })

  it('沒有帶 text 的 event_seed 只剩工單列為不補的（任務點 3 選「代班」時第一次排；發情蠕蟲那筆使用者 2026-12-16 要補）', () => {
    const plain = formalSeeds().filter((s) => s.e.text === undefined).map((s) => s.path).sort()
    expect(plain).toEqual(['quest/org_pleasure/nodes/2/options/1/success/effects/0'])
  })

  it('正式包每一筆 event_seed 照引擎的檢查都合格（text 不是空白、200 字以內）；載入整包不出錯', () => {
    const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    for (const s of formalSeeds()) expect(g.k.effects.validate([s.e], ctx), s.path).toEqual([])
  })
})
