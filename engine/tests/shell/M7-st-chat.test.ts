// 驗收測試：dev/work/M7-st-chat.md（cpp-architect）。匯入的酒館預設在送出時的轉接層：
//   只套在寫正文、system 的排法（前段條目 → 橋接句 → 本遊戲 → H5 在最後）、messages 的排法（前段其餘 → 對話紀錄 → late → 本次要求）、
//   對話紀錄（最近五樓）、深度注入、{{lastUserMessage}}、巨集照順序算、預填改成指示、promptOnly 正則照深度、取樣、給畫面的開關。
// 規格：PROMPTS 2.6、2.9、3.1；dev/adr/0024 D7 與「實作補記：M7-st-chat」。
// 最高準則（使用者 2026-12-04）：匯入的字照原樣送出，這裡只驗位置與代換，不比對任何文字的內容是不是「合適」。

import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AiMessage, AiRequest } from '../../src'
import {
  FakeProvider, HARD_H5_TEXT, RECENT_FLOORS, ST_BRIDGE, ST_CHAR_FALLBACK, ST_FIRST_USER, ST_HISTORY_FLOORS, ST_PREFILL_LEAD,
  applyStImport, blankPromptset, importSt, paramsFor, readImported, sanitizeTaskParams, setStEntry, setStImported, stParams,
} from '../../src'
import { makeActor, makeGame } from '../../src/testkit'
import { previewView } from '../../src/studio'

type Rec = Record<string, any>

// ---- 測試自己組的匯入區塊（形狀照 studio/st 的 StBlock 加 on） ----
const E = (id: string, text: string, o: Rec = {}): Rec => ({ id, name: id, role: 'system', text, on: true, place: 'front', ...o })
const HISTORY = (on = true): Rec => ({ id: 'chatHistory', name: 'Chat History', role: 'system', text: '', on, place: 'front', marker: 'chatHistory' })
const block = (entries: Rec[], o: Rec = {}): Rec => ({ name: '測試預設', on: true, entries, sampling: {}, ...o })
const withBlock = (b: Rec | undefined, extra: Rec = {}): Rec => ({ ...blankPromptset('測試'), ...(b ? { imported: b } : {}), ...extra })

const NPC = makeActor({ id: 'npc_lian', name: '阿蓮', role: 'npc' })

function setup(o: { promptset?: Rec; fake?: FakeProvider; ai?: Rec; actors?: ReturnType<typeof makeActor>[] } = {}) {
  const fake = o.fake ?? new FakeProvider()
  const t = makeGame({ fake, ...(o.promptset ? { promptset: o.promptset } : {}), ...(o.ai ? { ai: o.ai } : {}), ...(o.actors ? { actors: o.actors } : {}) })
  return { game: t.game, fake }
}
async function act(g: ReturnType<typeof setup>, text: string, target?: string): Promise<void> {
  const r = await g.game.act({ kind: 'free', text, ...(target ? { target } : {}) })
  expect(r.status, text).toBe('applied')
  // 寫正文在套用之後背景跑（M7-live-text）：等它寫完，下一步的對話紀錄才有這一段
  await g.game.textIdle()
}
const lastReq = (fake: FakeProvider, task: string): AiRequest => fake.requestsFor(task).at(-1)!
const all = (r: AiRequest): string => r.messages.map((m) => m.content).join('\n')
const lastUser = (r: AiRequest): string => [...r.messages].reverse().find((m) => m.role === 'user')!.content
const roles = (r: AiRequest): string[] => r.messages.map((m) => m.role)
const proseOf = (g: ReturnType<typeof setup>): string[] => g.game.state.reports.filter((r) => r.narration?.text).map((r) => r.narration!.text!)
/** 在 s 裡依序出現（每一個都找得到，而且位置遞增）。 */
const inOrder = (s: string, parts: string[]): void => {
  let at = -1
  for (const p of parts) {
    const i = s.indexOf(p, at + 1)
    expect(i, `「${p}」要出現在前一個之後`).toBeGreaterThan(at)
    at = i
  }
}

// =================================================================================================================================
describe('只套在寫正文；沒有匯入、匯入關著、沒有條目時請求逐位元組相同', () => {
  it('匯入開著時 judge、reward 的請求和沒有匯入時一樣；narrate 不一樣', async () => {
    const b = block([E('A', 'A_TEXT'), HISTORY(), E('L', 'L_TEXT', { place: 'late' })])
    const on = setup({ promptset: withBlock(b) })
    const off = setup({ promptset: withBlock(undefined) })
    await act(on, '看看四周')
    await act(off, '看看四周')
    for (const task of ['judge', 'reward']) expect(lastReq(on.fake, task), task).toEqual(lastReq(off.fake, task))
    expect(lastReq(on.fake, 'narrate')).not.toEqual(lastReq(off.fake, 'narrate'))
  })

  it('匯入關著（on: false）、條目是空的：narrate 的請求和沒有匯入一樣', async () => {
    const base = setup({ promptset: withBlock(undefined) })
    await act(base, '看看四周')
    for (const b of [block([E('A', 'A_TEXT'), HISTORY()], { on: false }), block([])]) {
      const g = setup({ promptset: withBlock(b) })
      await act(g, '看看四周')
      expect(lastReq(g.fake, 'narrate')).toEqual(lastReq(base.fake, 'narrate'))
    }
  })

  it('潤色開著時，polish 也照匯入的排法送', async () => {
    const g = setup({ promptset: withBlock(block([E('A', 'A_TEXT')])), ai: { ai: 1, polish: { free: 1 } } })
    await act(g, '看看四周')
    const p = lastReq(g.fake, 'polish')
    expect(p.system.startsWith(`A_TEXT\n\n${ST_BRIDGE}\n\n`)).toBe(true)
  })
})

// =================================================================================================================================
describe('system 的排法：開頭那一段 system 條目 → 橋接句 → 本遊戲 → H5 在最後', () => {
  it('開頭連續的 system 條目在最前面、接橋接句；之後的條目不進 system；H5 仍是最後一行', async () => {
    const b = block([E('A', 'A_TEXT'), E('B', 'B_TEXT'), E('C', 'C_TEXT', { role: 'user' }), E('D', 'D_TEXT'), HISTORY(), E('L', 'L_TEXT', { place: 'late' })])
    const g = setup({ promptset: withBlock(b) })
    await act(g, '看看四周')
    const sys = lastReq(g.fake, 'narrate').system
    expect(sys.startsWith(`A_TEXT\n\nB_TEXT\n\n${ST_BRIDGE}\n\n`)).toBe(true)
    expect(sys).not.toContain('C_TEXT')
    expect(sys).not.toContain('D_TEXT')
    expect(sys).not.toContain('L_TEXT')
    expect(sys.endsWith(`H5 ${HARD_H5_TEXT}`)).toBe(true)
    expect(sys.match(/^H5 /gm)).toHaveLength(1)
  })

  it('前段第一條不是 system：system 從橋接句開始；前段一條都沒送出：沒有橋接句', async () => {
    const g1 = setup({ promptset: withBlock(block([E('C', 'C_TEXT', { role: 'user' }), E('D', 'D_TEXT')])) })
    await act(g1, '看看四周')
    expect(lastReq(g1.fake, 'narrate').system.startsWith(`${ST_BRIDGE}\n\n`)).toBe(true)
    const g2 = setup({ promptset: withBlock(block([E('A', 'A_TEXT', { on: false }), E('B', ''), HISTORY(), E('L', 'L_TEXT', { place: 'late' })])) })
    await act(g2, '看看四周')
    const r = lastReq(g2.fake, 'narrate')
    expect(r.system).not.toContain(ST_BRIDGE)
    expect(all(r)).toContain('L_TEXT')
  })

  it('條目的字照字面送出（HTML、script 也一樣，不剝、不改）', async () => {
    const raw = '<div onclick="x()">原樣</div><script>alert(1)</script>{{City}}'
    const g = setup({ promptset: withBlock(block([E('A', raw), HISTORY(), E('L', raw, { place: 'late' })])) })
    await act(g, '看看四周')
    const r = lastReq(g.fake, 'narrate')
    expect(r.system.startsWith(`${raw}\n\n${ST_BRIDGE}`)).toBe(true)
    expect(lastUser(r)).toContain(raw)
  })
})

// =================================================================================================================================
describe('messages 的排法與對話紀錄', () => {
  it('前段其餘（system 改 user）→ 對話紀錄（舊到新）→ 這一步的 user → late → 本次要求；相鄰同角色合成一則', async () => {
    const b = block([E('A', 'A_TEXT'), E('C', 'C_TEXT', { role: 'user' }), E('D', 'D_TEXT'), HISTORY(), E('L', 'L_TEXT', { place: 'late' })])
    const g = setup({ promptset: withBlock(b) })
    await act(g, '第一句')
    await act(g, '第二句')
    await act(g, '第三句')
    const r = lastReq(g.fake, 'narrate')
    const prose = proseOf(g).slice(0, 2)
    expect(roles(r)).toEqual(['user', 'assistant', 'user', 'assistant', 'user'])
    expect(r.messages[0]!.content).toBe('C_TEXT\n\nD_TEXT\n\n第一句')
    expect(r.messages[1]!.content).toBe(prose[0])
    expect(r.messages[2]!.content).toBe('第二句')
    expect(r.messages[3]!.content).toBe(prose[1])
    const last = r.messages[4]!.content
    expect(last.startsWith('第三句\n\nL_TEXT\n\n<')).toBe(true)
    inOrder(last, ['第三句', 'L_TEXT', '<mode>', '<results>', '<input>'])
  })

  it('只取最後 5 份有正文的紀錄（和試跑的五樓一樣）；被收回的不算', async () => {
    expect(ST_HISTORY_FLOORS).toBe(RECENT_FLOORS)
    const g = setup({ promptset: withBlock(block([HISTORY()])) })
    for (let i = 1; i <= 7; i++) await act(g, `第${i}句`)
    await act(g, '第8句')
    const users = lastReq(g.fake, 'narrate').messages.filter((m) => m.role === 'user').map((m) => m.content)
    expect(users.slice(0, 5)).toEqual(['第3句', '第4句', '第5句', '第6句', '第7句'])
    expect(users[5]!.startsWith('第8句\n\n<')).toBe(true)
    // 收回第 7 句那一份：下一次的對話紀錄裡沒有它，往前多取一份
    const seventh = g.game.state.reports.find((r) => r.input === '第7句')!
    seventh.retracted = true
    await act(g, '第9句')
    const users2 = lastReq(g.fake, 'narrate').messages.filter((m) => m.role === 'user').map((m) => m.content)
    expect(users2.slice(0, 5)).toEqual(['第3句', '第4句', '第5句', '第6句', '第8句'])
  })

  it('沒有開著的 chatHistory 槽位：不帶對話紀錄，也不帶這一步的 user；late 照樣在本次要求之前', async () => {
    const g = setup({ promptset: withBlock(block([E('A', 'A_TEXT'), HISTORY(false), E('L', 'L_TEXT', { place: 'late' })])) })
    await act(g, '第一句')
    await act(g, '第二句')
    const r = lastReq(g.fake, 'narrate')
    expect(roles(r)).toEqual(['user'])
    expect(all(r)).not.toContain(proseOf(g)[0]!)
    expect(r.messages[0]!.content.startsWith('L_TEXT\n\n<')).toBe(true)
  })

  it('第一則是 assistant 時最前面補一則 user（ST_FIRST_USER）', async () => {
    const g = setup({ promptset: withBlock(block([E('A', 'A_TEXT'), E('X', 'X_TEXT', { role: 'assistant' }), HISTORY()])) })
    await act(g, '看看四周')
    const r = lastReq(g.fake, 'narrate')
    expect(roles(r)).toEqual(['user', 'assistant', 'user'])
    expect(r.messages[0]!.content).toBe(ST_FIRST_USER)
    expect(r.messages[1]!.content).toBe('X_TEXT')
  })

  it('沒有玩家原話的鏈：這一步的 user 是行動摘要一行；有寫法指令時用寫法指令', async () => {
    const b = block([HISTORY(), E('L', 'LUM=[{{lastUserMessage}}]', { place: 'late' })])
    const g = setup({ promptset: withBlock(b) })
    const draft = (action: string, kind = 'event') => ({ kind, action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '結束了。' } }) as any
    expect((await g.game.commitNarrated(draft('ev_no_such_event'), { mode: 'new' })).status).toBe('applied')
    await g.game.textIdle()
    expect(lastUser(lastReq(g.fake, 'narrate'))).toContain('LUM=[（事件）]')
    expect((await g.game.commitNarrated(draft('戰鬥', 'combat'), { mode: 'new', direction: '寫得冷一點' })).status).toBe('applied')
    await g.game.textIdle()
    expect(lastUser(lastReq(g.fake, 'narrate'))).toContain('LUM=[寫得冷一點]')
    // 前一份紀錄沒有玩家原話：對話紀錄裡那一樓的 user 是行動摘要
    await act(g, '看看四周')
    const r = lastReq(g.fake, 'narrate')
    expect(r.messages.filter((m) => m.role === 'user').map((m) => m.content).slice(0, 2)).toEqual(['（事件）', '（戰鬥）'])
    expect(lastUser(r)).toContain('LUM=[看看四周]')
  })
})

// =================================================================================================================================
describe('深度注入', () => {
  it('0 在最後一則之後、1 在這一步的 user 之前、比對話紀錄深的在最前面；都在 late 與本次要求之前', async () => {
    const b = block([
      HISTORY(),
      E('X0', 'X0_TEXT', { place: { depth: 0 } }),
      E('Y1', 'Y1_TEXT', { place: { depth: 1 } }),
      E('Z9', 'Z9_TEXT', { place: { depth: 99 } }),
      E('L', 'L_TEXT', { place: 'late' }),
    ])
    const g = setup({ promptset: withBlock(b) })
    await act(g, '第一句')
    await act(g, '第二句')
    const r = lastReq(g.fake, 'narrate')
    expect(roles(r)).toEqual(['user', 'assistant', 'user'])
    expect(r.messages[0]!.content).toBe('Z9_TEXT\n\n第一句')
    expect(r.messages[2]!.content.startsWith('Y1_TEXT\n\n第二句\n\nX0_TEXT\n\nL_TEXT\n\n<')).toBe(true)
  })

  it('assistant 的深度條目照角色插（對話紀錄中間多一則 assistant）；沒有對話紀錄時排在本次要求之前', async () => {
    const g = setup({ promptset: withBlock(block([HISTORY(), E('Q', 'Q_TEXT', { role: 'assistant', place: { depth: 0 } })])) })
    await act(g, '第一句')
    const r = lastReq(g.fake, 'narrate')
    expect(roles(r)).toEqual(['user', 'assistant', 'user'])
    expect(r.messages[0]!.content).toBe('第一句')
    expect(r.messages[1]!.content).toBe('Q_TEXT')
    const g2 = setup({ promptset: withBlock(block([HISTORY(false), E('Q', 'Q_TEXT', { place: { depth: 2 } })])) })
    await act(g2, '第一句')
    expect(lastReq(g2.fake, 'narrate').messages[0]!.content.startsWith('Q_TEXT\n\n<')).toBe(true)
  })
})

// =================================================================================================================================
describe('巨集：只算匯入的字，照請求裡的順序', () => {
  const run = async (entries: Rec[], o: { target?: boolean; text?: string } = {}) => {
    const g = setup({ promptset: withBlock(block(entries)), actors: [NPC] })
    await act(g, o.text ?? '看看四周', o.target ? NPC.id : undefined)
    return { g, r: lastReq(g.fake, 'narrate') }
  }

  it('user、char（有對象、沒有對象）、lastUserMessage、time、date；名字不分大小寫', async () => {
    const t = 'U={{user}}|U2={{USER}}|C={{char}}|L={{LastUserMessage}}|T={{time}}|D={{date}}'
    const { g, r } = await run([E('A', t), HISTORY()], { target: true, text: '跟她說話' })
    const time = g.game.state.reports.at(-1)!.time.start
    expect(r.system).toContain(`U=測試主角|U2=測試主角|C=阿蓮|L=跟她說話|T=${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}|D=第 ${time.day} 天`)
    const { r: r2 } = await run([E('A', 'C={{char}}')])
    expect(r2.system).toContain(`C=${ST_CHAR_FALLBACK}`)
  })

  it('setvar／getvar 照請求裡的順序：前段設的 late 拿得到；late 設的、比它前面的深度條目拿不到', async () => {
    const { r } = await run([
      E('A', '{{setvar::a::甲}}A={{getvar::a}}'),
      HISTORY(),
      E('D', 'D={{getvar::b}}.', { place: { depth: 0 } }),
      E('L', 'L={{getvar::a}}{{setvar::b::乙}}B={{getvar::b}}', { place: 'late' }),
    ])
    expect(r.system.startsWith('A=甲')).toBe(true)
    expect(lastUser(r)).toContain('D=.')
    expect(lastUser(r)).toContain('L=甲B=乙')
  })

  it('addvar、incvar、巢狀、註解、trim、newline、noop；認不得的、本遊戲的變數原樣留著', async () => {
    const t = [
      '{{setvar::s::2}}{{addvar::s::3}}S={{getvar::s}}',
      '{{setvar::t::甲}}{{addvar::t::乙}}T={{getvar::t}}',
      'I={{incvar::i}},{{incvar::i}}',
      '{{setvar::u::甲}}J=[{{incvar::u}}]',
      '{{setvar::n::{{random::丙::丙}}}}N={{getvar::n}}',
      'K=[{{// 說明 {{setvar::k::1}} }}{{getvar::k}}]',
      'P=[前\n\n{{trim}}\n後]',
      'Q=[a{{newline}}b{{noop}}]',
      'R=[{{foo::bar}}{{city}}{{player}}{{getvar::unset]',
    ].join('|')
    const { r } = await run([E('A', t)])
    expect(r.system.startsWith('S=5|T=甲乙|I=1,2|J=[]|N=丙|K=[]|P=[前後]|Q=[a\nb]|R=[{{foo::bar}}{{city}}{{player}}{{getvar::unset]')).toBe(true)
  })

  it('random 與 roll：寫法、寫錯是空字串；同一個狀態一定同一個結果；不動存檔的亂數', async () => {
    const t = 'R1={{random::甲::甲}}|R2={{random:乙,乙}}|D1={{roll:2d1}}|D2={{roll 1d1+3}}|D3={{roll::1}}|D4=[{{roll:abc}}]|X={{random::1::2::3::4::5::6::7::8::9}}{{roll:1d1000}}'
    const g = setup({ promptset: withBlock(block([E('A', t)])) })
    await act(g, '看看四周')
    const input = g.game.prompts.recent('narrate')[0]!.input
    const before = JSON.stringify(g.game.state)
    const p1 = g.game.prompts.preview('narrate', input)
    const p2 = g.game.prompts.preview('narrate', input)
    expect(JSON.stringify(g.game.state)).toBe(before)
    expect(p1.request.system).toBe(p2.request.system)
    expect(p1.request.system.startsWith('R1=甲|R2=乙|D1=2|D2=4|D3=1|D4=[]|X=')).toBe(true)
  })

  it('變數只活在一份請求：下一次請求重新開始', async () => {
    const g = setup({ promptset: withBlock(block([E('A', 'V=[{{getvar::p}}]{{setvar::p::1}}I={{incvar::k}}')])) })
    await act(g, '第一句')
    await act(g, '第二句')
    for (const r of g.fake.requestsFor('narrate')) expect(r.system.startsWith('V=[]I=1')).toBe(true)
  })

  it('本遊戲自己的自訂與規則裡的酒館巨集照舊原樣（只算匯入的字）', async () => {
    const set = withBlock(block([E('A', 'A={{user}}')]), { custom: [{ id: 'c1', name: 'c1', text: '自訂={{user}}', on: true, tasks: [], position: 'system' }] })
    const g = setup({ promptset: set })
    await act(g, '看看四周')
    const sys = lastReq(g.fake, 'narrate').system
    expect(sys.startsWith('A=測試主角')).toBe(true)
    expect(sys).toContain('自訂={{user}}')
  })
})

// =================================================================================================================================
describe('預填', () => {
  it('預設改成本次要求最後一段（<previous_error> 之前）；巨集照算', async () => {
    const g = setup({ promptset: withBlock(block([HISTORY()], { prefill: { text: '「{{user}}走進來。」' } })), fake: new FakeProvider({ byTask: { narrate: [{ error: { kind: 'auth' } }] } }) })
    const r = await g.game.act({ kind: 'free', text: '看看四周' })
    // 寫正文失敗（M7-live-text）：結果已經套用，那一條的正文失敗
    expect(r.status).toBe('applied')
    await g.game.textIdle()
    expect(r.run.textStatus).toBe('failed')
    const sent = lastReq(g.fake, 'narrate')
    expect(sent.messages.at(-1)!.role).toBe('user')
    expect(lastUser(sent).endsWith(`${ST_PREFILL_LEAD}\n「測試主角走進來。」`)).toBe(true)
    const recent = g.game.prompts.recent('narrate')[0]!
    const p = g.game.prompts.preview('narrate', recent.input, { previousError: ['錯在 x'], ...(recent.state ? { state: recent.state } : {}) })
    expect(lastUser(p.request).endsWith(`${ST_PREFILL_LEAD}\n「測試主角走進來。」\n\n<previous_error>\n錯在 x\n</previous_error>`)).toBe(true)
  })

  it('服務商收預填（supports.prefill）：最後一則是 assistant、沒有那一段指示', async () => {
    const fake = new FakeProvider({ supports: { prefill: true } })
    const g = setup({ promptset: withBlock(block([HISTORY()], { prefill: { text: '「{{user}}走進來。」' } })), fake })
    await act(g, '看看四周')
    const sent = lastReq(fake, 'narrate')
    expect(sent.messages.at(-1)).toEqual({ role: 'assistant', content: '「測試主角走進來。」' })
    expect(all(sent)).not.toContain(ST_PREFILL_LEAD)
  })
})

// =================================================================================================================================
describe('正則：只改對話紀錄，照深度', () => {
  it('prompt 的照 minDepth／maxDepth；store 的輸入正則不看深度、也改 {{lastUserMessage}}；display 的不套；條目與本次要求不改', async () => {
    const regex = [
      { id: 'r1', find: '第一句', replace: '〔改〕', on: true, places: ['input'], scope: 'prompt', minDepth: 2 },
      { id: 'r2', find: '假的服務商', replace: '〔AI〕', on: true, places: ['output'], scope: 'prompt', maxDepth: 1 },
      { id: 'r3', find: '看', replace: '瞧', on: true, places: ['input'], scope: 'store' },
      { id: 'r4', find: '句', replace: 'X', on: true, places: ['input', 'output'], scope: 'display' },
    ]
    const b = block([E('A', 'A 看 假的服務商'), HISTORY(), E('L', 'LUM=[{{lastUserMessage}}] 看', { place: 'late' })])
    const g = setup({ promptset: withBlock(b, { regex }) })
    await act(g, '第一句看')
    await act(g, '第二句看')
    await act(g, '第三句看')
    const r = lastReq(g.fake, 'narrate')
    const prose = proseOf(g)
    expect(prose[0]).toContain('假的服務商')
    expect(r.messages.map((m) => m.content).slice(0, 4)).toEqual(['〔改〕瞧', prose[0], '第二句瞧', prose[1]!.replaceAll('假的服務商', '〔AI〕')])
    expect(r.system.startsWith('A 看 假的服務商')).toBe(true)
    expect(lastUser(r).startsWith('第三句瞧\n\nLUM=[第三句瞧] 看\n\n<')).toBe(true)
    // 存檔的正文不動
    expect(proseOf(g)[1]).toContain('假的服務商')
  })
})

// =================================================================================================================================
describe('取樣：只套在寫正文；任務自己的設定 > 匯入的取樣 > *', () => {
  it('narrate 帶匯入的取樣、範圍外的那一欄不用；judge 不帶', async () => {
    const sampling = { temperature: 0.7, top_p: 0.9, top_k: 40, frequency_penalty: 0.1, presence_penalty: 0.2, max_tokens: 9000, effort: 'high' }
    const g = setup({ promptset: withBlock(block([E('A', 'A')], { sampling })) })
    await act(g, '看看四周')
    expect(lastReq(g.fake, 'narrate').params).toEqual({ temperature: 0.7, topP: 0.9, topK: 40, frequencyPenalty: 0.1, presencePenalty: 0.2, maxTokens: 9000, effort: 'high' })
    expect(lastReq(g.fake, 'judge').params).toBeUndefined()
    const bad = setup({ promptset: withBlock(block([E('A', 'A')], { sampling: { temperature: 9, top_k: 0, max_tokens: 999999, effort: 'nope' } })) })
    await act(bad, '看看四周')
    expect(lastReq(bad.fake, 'narrate').params).toBeUndefined()
  })

  it('TaskParams 多的四欄照範圍清；stParams 對欄位名；paramsFor 的第三個參數排在 * 與任務自己的中間', () => {
    expect(sanitizeTaskParams({ topP: 0.5, topK: 3, frequencyPenalty: -2, presencePenalty: 2 })).toEqual({ topP: 0.5, topK: 3, frequencyPenalty: -2, presencePenalty: 2 })
    expect(sanitizeTaskParams({ topP: 1.1, topK: 2.5, frequencyPenalty: -2.1, presencePenalty: Infinity })).toBeUndefined()
    expect(sanitizeTaskParams({ topK: 0 })).toBeUndefined()
    expect(stParams({ top_p: 0.3, top_k: 5, frequency_penalty: 1, presence_penalty: -1, max_tokens: 10, temperature: 0 })).toEqual({ topP: 0.3, topK: 5, frequencyPenalty: 1, presencePenalty: -1, maxTokens: 10, temperature: 0 })
    expect(stParams(null)).toBeUndefined()
    const settings = { params: { '*': { temperature: 1, topP: 0.1 }, narrate: { topP: 0.2 } } }
    expect(paramsFor(settings, 'narrate', { temperature: 0.5, topP: 0.9, topK: 7 })).toEqual({ temperature: 0.5, topP: 0.2, topK: 7 })
    expect(paramsFor(settings, 'narrate')).toEqual({ temperature: 1, topP: 0.2 })
    expect(paramsFor({}, 'judge', undefined)).toBeUndefined()
  })

  it('逐欄：任務自己的蓋過匯入的，匯入的蓋過 *', async () => {
    const ai = { ai: 1, params: { '*': { effort: 'low', temperature: 1.5 }, narrate: { maxTokens: 500 } } }
    const g = setup({ promptset: withBlock(block([E('A', 'A')], { sampling: { temperature: 0.7, max_tokens: 9000, effort: 'high' } })), ai })
    await act(g, '看看四周')
    expect(lastReq(g.fake, 'narrate').params).toEqual({ effort: 'high', temperature: 0.7, maxTokens: 500 })
    expect(lastReq(g.fake, 'judge').params).toEqual({ effort: 'low', temperature: 1.5 })
  })
})

// =================================================================================================================================
describe('預覽和真的送出去的一樣', () => {
  it('同一個狀態：preview 的 system、messages、params 等於送出去的第一次；blocks 有 st.* 的塊、角色對得上', async () => {
    const b = block([E('A', 'A_TEXT'), E('X', 'X_TEXT', { role: 'assistant' }), HISTORY(), E('L', 'L_TEXT', { place: 'late' })], { sampling: { effort: 'high' } })
    const fake = new FakeProvider({ byTask: { narrate: [{ text: '（劇本）第一段。\n<covered></covered>' }, { error: { kind: 'auth' } }] } })
    const g = setup({ promptset: withBlock(b), fake })
    await act(g, '第一句')
    // 寫正文失敗（M7-live-text）：結果已經套用；預覽用那一步開始時的狀態（RecentInput.state），和送出去的一樣
    expect((await g.game.act({ kind: 'free', text: '第二句' })).status).toBe('applied')
    await g.game.textIdle()
    const sent = lastReq(fake, 'narrate')
    const recent = g.game.prompts.recent('narrate')[0]!
    const p = g.game.prompts.preview('narrate', recent.input, recent.state ? { state: recent.state } : {})
    expect(p.request.system).toBe(sent.system)
    expect(p.request.systemParts).toEqual(sent.systemParts)
    expect(p.request.messages).toEqual(sent.messages)
    expect(p.request.params).toEqual(sent.params)
    const ids = p.composed.blocks.map((x) => x.id)
    expect(ids.slice(0, 2)).toEqual(['st.entry:A', 'st.bridge'])
    const by = (id: string) => p.composed.blocks.find((x) => x.id === id)!
    expect(by('st.entry:A').where).toBe('system')
    expect(by('st.start')).toMatchObject({ where: 'messages', role: 'user', text: ST_FIRST_USER })
    expect(by('st.entry:X')).toMatchObject({ where: 'messages', role: 'assistant' })
    expect(by('st.turn')).toMatchObject({ where: 'messages', role: 'user', text: '第二句' })
    expect(by('st.entry:L')).toMatchObject({ where: 'messages', role: 'user' })
    const hist = p.composed.blocks.filter((x) => x.id.startsWith('st.history:'))
    expect(hist.map((x) => [x.role, x.text])).toEqual([['user', '第一句'], ['assistant', '（劇本）第一段。']])
    // 塊的順序就是請求裡的順序：最後一塊之前是本次要求的段落
    expect(ids.indexOf('st.entry:L')).toBeLessThan(ids.indexOf('section.mode'))
    // AI 工坊的預覽認得新的塊：分組與來源的名字
    const view = previewView(p)
    expect(view.rows.find((x) => x.id === 'st.entry:A')).toMatchObject({ group: 'imported', sourceLabel: '匯入的酒館預設' })
    expect(view.rows.find((x) => x.id === 'st.turn')).toMatchObject({ group: 'history', sourceLabel: '對話紀錄' })
    expect(view.groups.map((g) => g.group)).toEqual(expect.arrayContaining(['imported', 'history']))
  })
})

// =================================================================================================================================
describe('讀匯入區塊與給畫面的開關', () => {
  it('readImported：壞掉的條目丟掉、radio 同組只留第一條開著；不是物件、沒有 entries 回 null', () => {
    const b = readImported(block([
      E('r1', 'R1', { group: { name: 'g', exclusive: true } }),
      E('r2', 'R2', { group: { name: 'g', exclusive: true } }),
      E('m1', 'M1', { group: { name: 'h', exclusive: false } }),
      E('m2', 'M2', { group: { name: 'h', exclusive: false } }),
      { id: '', text: 'x' }, { id: 'bad', text: 3 }, 'nope' as unknown as Rec,
      E('d', 'D', { place: { depth: -1 } }),
    ]))!
    expect(b.entries.map((e) => [e.id, e.on])).toEqual([['r1', true], ['r2', false], ['m1', true], ['m2', true], ['d', true]])
    expect(b.entries.at(-1)!.place).toBe('front')
    expect(readImported(null)).toBeNull()
    expect(readImported({ name: 'x', on: true })).toBeNull()
  })

  it('setStEntry：打開 radio 的一條時同組其他的關掉；menu 可以複選；原物件不動。setStImported：整份的開關', () => {
    const set = withBlock(block([
      E('r1', 'R1', { group: { name: 'g', exclusive: true } }),
      E('r2', 'R2', { on: false, group: { name: 'g', exclusive: true } }),
      E('m1', 'M1', { group: { name: 'h', exclusive: false } }),
      E('m2', 'M2', { on: false, group: { name: 'h', exclusive: false } }),
    ]))
    const copy = JSON.stringify(set)
    const a = setStEntry(set as any, 'r2', true)
    expect((a.imported as Rec).entries.map((e: Rec) => [e.id, e.on])).toEqual([['r1', false], ['r2', true], ['m1', true], ['m2', false]])
    const c = setStEntry(a, 'm2', true)
    expect((c.imported as Rec).entries.map((e: Rec) => e.on)).toEqual([false, true, true, true])
    expect(JSON.stringify(set)).toBe(copy)
    expect((setStImported(set as any, false).imported as Rec).on).toBe(false)
    expect(setStEntry(set as any, 'no_such', true)).toEqual(set)
    expect(setStEntry(blankPromptset('x'), 'r1', true)).toEqual(blankPromptset('x'))
  })

  it('從 importSt 一路接上：匯入、放進提示詞組、跑一次，請求照排法（同一份格式）', async () => {
    const preset = {
      prompts: [
        { identifier: 'main', name: 'Main', role: 'system', content: 'MAIN {{user}}' },
        { identifier: 'chatHistory', name: 'Chat History', marker: true },
        { identifier: 'jb', name: 'JB', role: 'system', content: 'JB={{lastUserMessage}}' },
        { identifier: 'deep', name: 'Deep', role: 'system', content: 'DEEP', injection_position: 1, injection_depth: 0 },
      ],
      prompt_order: [{ character_id: 100001, order: [{ identifier: 'main', enabled: true }, { identifier: 'chatHistory', enabled: true }, { identifier: 'jb', enabled: true }, { identifier: 'deep', enabled: true }] }],
      temperature: 0.8,
    }
    const res = importSt({ file: 'mini.json', text: JSON.stringify(preset) })
    const g = setup({ promptset: applyStImport(blankPromptset('x'), res) as unknown as Rec })
    await act(g, '看看四周')
    const r = lastReq(g.fake, 'narrate')
    expect(r.system.startsWith(`MAIN 測試主角\n\n${ST_BRIDGE}`)).toBe(true)
    expect(lastUser(r).startsWith('看看四周\n\nDEEP\n\nJB=看看四周\n\n<')).toBe(true)
    expect(r.params).toEqual({ temperature: 0.8 })
  })
})

// =================================================================================================================================
const SAMPLES = new URL('../../../dev/fixtures-external/st/', import.meta.url)
const sample = (f: string): string | null => (existsSync(new URL(f, SAMPLES)) ? readFileSync(new URL(f, SAMPLES), 'utf8') : null)

describe('兩份樣本：匯入之後真的跑一次自由行動', () => {
  for (const file of ['Izumi_1029.json', 'Meowssiah-2.1.7.json']) {
    const text = sample(file)
    it.skipIf(text === null)(`${file}：不丟錯、H5 在最後、巨集算完（沒有剩下的 setvar／getvar／lastUserMessage）、玩家打的字在請求裡`, async () => {
      const res = importSt({ file, text: text! })
      expect(res.ok).toBe(true)
      const g = setup({ promptset: applyStImport(blankPromptset('樣本'), res) as unknown as Rec })
      await act(g, '測試的一句')
      await act(g, '第二個測試的一句')
      const r = lastReq(g.fake, 'narrate')
      expect(r.system.endsWith(`H5 ${HARD_H5_TEXT}`)).toBe(true)
      expect(r.messages[0]!.role).toBe('user')
      expect(r.messages.at(-1)!.role).toBe('user')
      const everything = `${r.system}\n${all(r)}`
      for (const m of ['{{setvar', '{{getvar', '{{lastUserMessage}}', '{{user}}', '{{random', '{{roll']) expect(everything, m).not.toContain(m)
      expect(all(r)).toContain('第二個測試的一句')
      for (let i = 1; i < r.messages.length; i++) expect(r.messages[i]!.role, `第 ${i} 則和前一則角色不同`).not.toBe(r.messages[i - 1]!.role)
      const msgs: AiMessage[] = r.messages
      expect(msgs.filter((m) => m.role === 'assistant').length).toBeGreaterThan(0)
    })
  }
})
