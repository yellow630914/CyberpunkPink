// 驗收測試：dev/work/M7-core-prompts.md（cpp-architect）。提示詞組與組裝：
//   段落 id 的取法（提示詞組 → 這一次的覆寫 → 預設資料 → 程式）、硬規則的開關（H5 沒有開關、固定在 system 的最後）、引擎接的結構、
//   內容界線、文風、自訂、世界書的掛點 ai.lore、正文正則與輸出清理、提示詞組的清理與匯出、鏈的每一步存輸入、預覽與試跑、變數。
// 規格：PROMPTS 2.5、2.6、2.8、2.9、3.1、4、6.6、6.8、8、13.3、13.4；DECISIONS 2026-12-04 第二批裁決第 5、7 條、第三批第 2 條；dev/adr/0024 D4、D5、D11。
// 不變式 1438～1450。不做詞表檢查：這裡只驗結構與位置，不比對任何文字的內容。

import { describe, expect, it } from 'vitest'
import type { AiRequest, Feature, LoreHit, LoreQuery } from '../../src'
import {
  BUILTIN_REGEX, DEFAULT_CLEAN_TAGS, FakeProvider, HARD_H5_TEXT, HARD_SLOT, IMAGE_H5_RULE, NET_MARK, PROMPT_VAR_PATTERN, SWITCHABLE_HARD,
  applyRegex, cleanOutput, composePrompt, effectiveRegex, exportPromptset, fillVars, hardOff, joinSystem, processProse, sanitizeImagePrompts,
  sanitizePromptDefaults, sanitizePromptset, unknownVars, varsIn,
} from '../../src'
import { sectionOf } from '../../src/shell/ai/fakeProvider'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

/** 一份測試用的預設資料（形狀照 engine/data/prompts/README.md；內容是測試自己的記號）。 */
const DEFAULTS = {
  version: '0.1.0',
  hard: { H1: 'D_H1', H4: 'D_H4', H16: 'D_H16', H7: '用{{language}}寫' },
  limits: { tg_x: 'D_LIMIT_X' },
  shared: { city: 'D_CITY {{city}}', adult_scene: 'D_ADULT_SCENE' },
  vars: { city: '測試城', currency: '測試幣' },
  tasks: [
    { task: 'narrate', sections: { role: 'D_NARRATE_ROLE', negative: ['D_NEG_1', 'D_NEG_2'] }, pre: 'D_PRE', post: 'D_POST' },
    { task: 'judge', sections: { role: 'D_JUDGE_ROLE {{player}}' } },
    { task: 'text', sections: { role: 'D_TEXT_ROLE' } },
    { task: 'text:stream_chat', sections: { role: 'D_CHAT_ROLE' } },
    { task: 'image_prompt', sections: { framework: 'D_IMG_FW' }, hard: { H16: 'D_IMG_H16' } },
  ],
  styles: [
    { id: 'neon', name: '霓虹', text: 'D_STYLE_NEON', on: true, applies: ['narrate', 'adult', 'judge'] },
    { id: 'terminal', name: '終端', text: 'D_STYLE_TERM', on: false, applies: ['narrate', 'judge'] },
    { id: 'adult_base', name: '感官', text: 'D_STYLE_ADULT', on: true, applies: ['adult'], adult: true },
    { id: 'media', name: '彈幕', text: 'D_STYLE_MEDIA', on: true, applies: ['media'] },
  ],
}

const freeGame = (o: { promptset?: unknown; promptDefaults?: unknown; fake?: FakeProvider; features?: Feature[]; contentOff?: string[] } = {}) => {
  const fake = o.fake ?? new FakeProvider()
  const t = makeGame({ fake, ...(o.promptDefaults !== undefined ? { promptDefaults: o.promptDefaults } : {}), ...(o.promptset !== undefined ? { promptset: o.promptset } : {}), ...(o.features ? { features: o.features } : {}), ...(o.contentOff ? { patch: { rules: { contentOff: o.contentOff } as never } } : {}) })
  return { game: t.game, fake }
}
const lastOf = (fake: FakeProvider, task: string): AiRequest => fake.requestsFor(task).at(-1)!
const userOf = (r: AiRequest): string => r.messages.map((m) => m.content).join('\n')
const at = (s: string, x: string): number => s.indexOf(x)

/** 跑一次自由行動，拿到寫正文的輸入（給預覽用）。 */
async function narrateInput(o: Parameters<typeof freeGame>[0] = {}) {
  const g = freeGame(o)
  expect((await g.game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
  const rec = g.game.prompts.recent('narrate')[0]!
  return { ...g, input: rec.input }
}

const GATE_INPUT = { trigger: { action: '搭話', summary: '聊了一陣' }, natures: [{ id: 'mutual', name: '兩情相悅' }], goals: [] }
const IMAGE_INPUT = { purpose: 'portrait', sheet: { facts: [] }, mode: 'tags', style: '', excerpt: [], prompts: sanitizeImagePrompts({}) }

// =================================================================================================================================
describe('不變式 1438：H5 沒有開關、固定在 system 的最後', () => {
  it('每一個註冊的任務都這樣：文字的任務是 HARD_H5_TEXT、生圖是 IMAGE_H5_RULE；提示詞組的 hard.H5、hard.* 的差異、自訂都蓋不掉', async () => {
    const promptset = {
      format: 'cpp-promptset', name: '想蓋掉', hard: { H5: false, H16: false },
      tasks: { narrate: { rules: { diff: [{ at: 'hard.H5', replace: 'X' }, { at: 'hard', replace: 'X' }] } } },
      custom: [{ id: 'c1', text: 'C_SYSTEM', tasks: [], position: 'system' }, { id: 'c2', text: 'C_ADULT', tasks: [], position: 'system', adult: true }],
    }
    const { game, input } = await narrateInput({ promptset, promptDefaults: DEFAULTS })
    expect(game.prompts.notes.some((n) => n.startsWith('hard.H5'))).toBe(true)
    expect(game.prompts.promptset!.hard).toEqual({ H16: false })
    expect(game.prompts.promptset!.tasks.narrate!.rules.diff).toEqual([])
    const samples: Record<string, unknown> = { narrate: input, scene_gate: GATE_INPUT, image_prompt: IMAGE_INPUT }
    for (const task of Object.keys(samples)) {
      for (const adult of [false, true]) {
        const p = game.prompts.preview(task, samples[task], { adult })
        const h5 = task === 'image_prompt' ? `H5 ${IMAGE_H5_RULE}` : `H5 ${HARD_H5_TEXT}`
        expect(p.request.system.endsWith(h5), `${task} ${adult}`).toBe(true)
        expect(p.request.system.match(/^H5 /gm), task).toHaveLength(1)
        expect(p.composed.blocks.filter((b) => b.where === 'system').at(-1)!.id).toBe('h5')
        expect(p.hard.sent.at(-1)).toBe('H5')
        expect(p.hard.off).not.toContain('H5')
      }
    }
    // 真的送出去的請求也一樣（每一個這一次跑過的任務）
    const g2 = freeGame({ promptset, promptDefaults: DEFAULTS })
    await g2.game.act({ kind: 'free', text: '看看四周' })
    for (const r of g2.fake.requests) expect(r.system.endsWith(`H5 ${HARD_H5_TEXT}`), r.task).toBe(true)
    expect(SWITCHABLE_HARD).not.toContain('H5')
  })

  it('沒有宣告 prompt 的任務（測試的任務）也接上 H5 那一句', () => {
    const c = composePrompt(undefined, { id: 'echo' }, { system: '規則', sections: [['input', '{}']] }, { adult: false })
    expect(c.system).toBe(`規則\n\nH5 ${HARD_H5_TEXT}`)
    expect(c.systemParts).toBeUndefined()
  })
})

// =================================================================================================================================
describe('不變式 1439：輸出格式、<previous_error>、工具與退路是引擎接的', () => {
  it('輸出格式那一句接在 H5 之前，提示詞組與預設資料都改不到（沒有段落 id）；<previous_error> 在 user 那一則的最後，<notes> 之後', async () => {
    const promptset = { format: 'cpp-promptset', name: 'x', tasks: { judge: { rules: { diff: [{ at: 'output', replace: 'NOPE' }] }, post: 'P_POST' } } }
    const { game } = freeGame({ promptset })
    await game.act({ kind: 'free', text: '看看四周' })
    const rec = game.prompts.recent('judge')[0]!
    const p = game.prompts.preview('judge', rec.input, { previousError: ['錯在 a.b'] })
    const sys = p.request.system
    expect(sys).not.toContain('NOPE')
    expect(sys.endsWith(`用 submit_judgment 的格式交出。\nH5 ${HARD_H5_TEXT}`)).toBe(true)
    const user = userOf(p.request)
    expect(user.endsWith('<previous_error>\n錯在 a.b\n</previous_error>')).toBe(true)
    expect(at(user, '<notes>\nP_POST\n</notes>')).toBeGreaterThan(-1)
    expect(at(user, '<notes>')).toBeLessThan(at(user, '<previous_error>'))
    expect(p.request.schema?.name).toBe('submit_judgment')
  })
})

// =================================================================================================================================
describe('不變式 1440：硬規則是開關（預設開）；關掉只是不送那一句', () => {
  it('H16、H17 預設在寫正文與場景任務裡；關掉 H16 就沒有那一行，內容界線的摘要也拿掉；hardOff 列出來', async () => {
    const { game, input } = await narrateInput()
    const on = game.prompts.preview('narrate', input).request.system
    expect(on).toContain('\nH16 不寫血腥')
    expect(on).toContain('\nH17 不寫懷孕')
    expect(on).toContain('H16 不寫血腥、H17 不寫懷孕。')
    const off = game.prompts.preview('narrate', input, { promptset: { format: 'cpp-promptset', name: 'off', hard: { H16: false } } })
    expect(off.request.system).not.toContain('H16')
    expect(off.request.system).toContain('\nH17 不寫懷孕')
    expect(off.hard.off).toEqual(['H16'])
    expect(off.hard.sent).not.toContain('H16')
    expect(hardOff(sanitizePromptset({ hard: { H1: false, H16: false, H5: false } }).set)).toEqual(['H1', 'H16'])
  })

  it('程式的驗證照舊：H4、H10 關掉了，寫正文交「擲出 17」照樣驗證不過、重試帶 <previous_error>', async () => {
    const fake = new FakeProvider({ byTask: { narrate: [{ text: '你擲出 17，成功了。\n<covered>1</covered>' }] } })
    const { game } = freeGame({ fake, promptset: { format: 'cpp-promptset', name: 'off', hard: { H4: false, H10: false } } })
    await game.act({ kind: 'free', text: '看看四周' })
    await game.textIdle()
    const reqs = fake.requestsFor('narrate')
    expect(reqs.length).toBeGreaterThan(1)
    expect(sectionOf(reqs[1]!, 'previous_error')).toMatch(/H4/)
  })

  it('預設資料寫的硬規則照適用的任務送（H1 每個任務、H4 只在寫文字的任務）；生圖的 H16 用任務自己的文字', async () => {
    const { game, input } = await narrateInput({ promptDefaults: DEFAULTS })
    const narr = game.prompts.preview('narrate', input).request.system
    expect(narr).toContain('\nH1 D_H1')
    expect(narr).toContain('\nH4 D_H4')
    expect(narr).toContain('\nH7 用繁體中文寫')
    const gate = game.prompts.preview('scene_gate', GATE_INPUT).request.system
    expect(gate).toContain('H1 D_H1')
    const img = game.prompts.preview('image_prompt', IMAGE_INPUT).request.system
    expect(img).toContain('H16 D_IMG_H16')
    expect(img).not.toContain('D_H16')
    expect(img).not.toContain('H1 D_H1')
  })
})

// =================================================================================================================================
describe('不變式 1441：段落的取法', () => {
  it('提示詞組的差異 → 預設資料 → 程式；文字槽的鍵先找 text:<槽> 再找 text；空的段落不送；變數照換、不認得的換成空字串', async () => {
    const { game, input } = await narrateInput({ promptDefaults: DEFAULTS })
    const d = game.prompts.preview('narrate', input).composed
    expect(d.blocks.find((b) => b.id === 'rules.role')).toMatchObject({ source: 'defaults', text: 'D_NARRATE_ROLE' })
    expect(d.blocks.find((b) => b.id === 'rules.framework')).toMatchObject({ source: 'code' })
    expect(d.blocks.find((b) => b.id === 'rules.negative')!.text).toBe('D_NEG_1\nD_NEG_2')
    // 0bq：程式的退路在 execution 放語言規則（LANGUAGE_RULE），預設資料沒寫這一段時照送
    expect(d.blocks.find((b) => b.id === 'rules.execution')).toMatchObject({ source: 'code' })
    const set = { format: 'cpp-promptset', name: 'x', tasks: { narrate: { rules: { diff: [{ at: 'role', replace: 'P1' }, { at: 'role', replace: 'P2 {{city}}{{nope}}' }] } } } }
    const p = game.prompts.preview('narrate', input, { promptset: set }).composed
    expect(p.blocks.find((b) => b.id === 'rules.role')).toMatchObject({ source: 'promptset', text: 'P2 測試城' })
    // 判讀與文字槽：target
    const judge = game.prompts.preview('judge', game.prompts.recent('judge')[0]!.input).request.system
    expect(judge).toContain(`D_JUDGE_ROLE ${game.state.actors[game.state.pc!]!.name}`)
    const textInput = (slot: string) => ({ slot, describe: 'd', limits: { a: { max: 10 } }, context: {}, names: [], roster: [] })
    expect(game.prompts.preview('text', textInput('stream_chat')).request.system).toContain('D_CHAT_ROLE')
    expect(game.prompts.preview('text', textInput('pr_line')).request.system).toContain('D_TEXT_ROLE')
    expect(game.prompts.preview('text', textInput('pr_line')).target).toBe('text:pr_line')
  })

  // M7-context-core 第 5 項：system 不隨請求變。direction、bystanders 兩句拿掉 when，改成「<direction>（有才有）……」固定在 system；
  // 導演意圖本身在每次的那一層（<direction> 段落）
  it('寫正文的 direction、bystanders 兩句固定在 system；有沒有導演意圖 system 逐字相同，意圖本身只在每次的那一層', async () => {
    const { game, input } = await narrateInput()
    const plain = game.prompts.preview('narrate', input)
    expect(plain.composed.blocks.map((b) => b.id)).toEqual(expect.arrayContaining(['rules.direction', 'rules.bystanders']))
    const withDir = game.prompts.preview('narrate', { ...(input as Rec), direction: '慢慢寫' })
    expect(withDir.request.system).toBe(plain.request.system)
    expect(sectionOf(withDir.request, 'direction')).toBe('慢慢寫')
    expect(sectionOf(plain.request, 'direction')).toBeNull()
  })

  it('生圖：提示詞組的差異 → 玩家的生圖提示詞（rules）→ 預設資料 → 程式；hard.* 的覆寫不收', async () => {
    const { game } = freeGame({ promptDefaults: DEFAULTS })
    const imgInput = { ...IMAGE_INPUT, prompts: sanitizeImagePrompts({ rules: { image_prompt: { role: 'MINE_ROLE', 'hard.H16': 'NOPE' } } }) }
    const a = game.prompts.preview('image_prompt', imgInput).composed
    expect(a.blocks.find((b) => b.id === 'rules.role')).toMatchObject({ source: 'request', text: 'MINE_ROLE' })
    expect(a.blocks.find((b) => b.id === 'rules.framework')).toMatchObject({ source: 'defaults', text: 'D_IMG_FW' })
    expect(a.system).not.toContain('NOPE')
    const b = game.prompts.preview('image_prompt', imgInput, { promptset: { format: 'cpp-promptset', name: 'x', tasks: { image_prompt: { rules: { diff: [{ at: 'role', replace: 'SET_ROLE' }] } } } } }).composed
    expect(b.blocks.find((x) => x.id === 'rules.role')!.text).toBe('SET_ROLE')
  })
})

// =================================================================================================================================
describe('不變式 1442：順序與快取斷點', () => {
  it('system 的段照 PROMPTS 3.1：規則 → 內容界線 → 城市 → 前段自訂（斷點①）→ 成人區塊（斷點②）→ 輸出格式與 H5；一般與成人路由在斷點①之前一字不差', async () => {
    const { game, input } = await narrateInput({ promptDefaults: DEFAULTS })
    const gen = game.prompts.preview('narrate', input)
    const adult = game.prompts.preview('narrate', input, { adult: true })
    for (const p of [gen, adult]) {
      const sys = p.request.system
      expect(joinSystem(p.request.systemParts!).system).toBe(sys)
      const order = ['rules.role', 'hard.H16', 'content_limits', 'city', 'instructions', 'output', 'h5'].map((id) => p.composed.blocks.findIndex((b) => b.id === id))
      expect(order.every((n) => n >= 0)).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
    }
    const g = gen.request.systemParts!, a = adult.request.systemParts!
    expect(g.filter((p) => p.cache).length).toBe(1)
    expect(a.filter((p) => p.cache).length).toBe(2)
    const first = g.findIndex((p) => p.cache)
    expect(a.slice(0, first + 1)).toEqual(g.slice(0, first + 1))
    expect(g[first]!.text).toContain('<instructions>\nD_PRE')
    const adultPart = a.slice(first + 1, -1)
    expect(adultPart.map((p) => p.text).join('\n')).toContain('<adult_scene>\nD_ADULT_SCENE')
    expect(adultPart.at(-1)!.cache).toBe(true)
    expect(a.at(-1)!.cache).toBeUndefined()
    expect(gen.request.system).not.toContain('D_ADULT_SCENE')
  })
})

// =================================================================================================================================
describe('不變式 1443：內容界線', () => {
  it('第一行是開著的硬規則摘要（H5 固定）；被關掉的題材有句子的才列，句子以外不寫題材的 id；狀態不完整也不壞', async () => {
    const { game, input } = await narrateInput({ promptDefaults: DEFAULTS, contentOff: ['tg_x', 'tg_secret'] })
    const sys = game.prompts.preview('narrate', input).request.system
    const limits = /<content_limits>\n([\s\S]*?)\n<\/content_limits>/.exec(sys)![1]!.split('\n')
    expect(limits[0]).toMatch(/^開著的硬規則：H5 全員成年（固定）/)
    expect(limits).toContain('D_LIMIT_X')
    expect(sys).not.toContain('tg_secret')
    expect(sys).not.toContain('tg_x')
    const c = composePrompt({ state: { rules: {} } as never }, game.tasks.get('narrate')!, { sections: [] }, { adult: false })
    expect(c.system).toContain('<content_limits>')
  })
})

// =================================================================================================================================
describe('不變式 1444：文風', () => {
  it('只在有文風槽位、分類對得上的任務；規則裡的 <style> 兩條路由一樣，成人路由多的（套用到成人、成人向）放成人區塊的 <adult_style>；提示詞組改開關、順序與新增；匯入開著時寫正文的內建文風停用', async () => {
    const { game, input } = await narrateInput({ promptDefaults: DEFAULTS })
    const style = (p: { composed: { blocks: Array<{ id: string; text: string }> } }) => p.composed.blocks.find((b) => b.id === 'style')?.text ?? ''
    expect(style(game.prompts.preview('narrate', input))).toBe('<style>\nD_STYLE_NEON\n</style>')
    const adult = game.prompts.preview('narrate', input, { adult: true })
    expect(style(adult)).toBe('<style>\nD_STYLE_NEON\n</style>')
    expect(adult.composed.blocks.find((b) => b.id === 'style.adult')!.text).toBe('<adult_style>\nD_STYLE_ADULT\n</adult_style>')
    expect(adult.request.system.indexOf('<adult_style>')).toBeGreaterThan(adult.request.system.indexOf('</content_limits>'))
    expect(style(game.prompts.preview('scene_gate', GATE_INPUT))).toBe('')
    const textInput = (slot: string) => ({ slot, describe: 'd', limits: { a: { max: 10 } }, context: {}, names: [], roster: [] })
    expect(style(game.prompts.preview('text', textInput('stream_chat')))).toContain('D_STYLE_MEDIA')
    expect(style(game.prompts.preview('text', textInput('pr_line')))).toBe('')
    const set = { format: 'cpp-promptset', name: 'x', styles: [{ id: 'terminal', on: true }, { id: 'mine', text: 'MY_STYLE', applies: ['narrate'] }, { id: 'neon', on: false }] }
    expect(style(game.prompts.preview('narrate', input, { promptset: set }))).toBe('<style>\nD_STYLE_TERM\nMY_STYLE\n</style>')
    const imported = { ...set, imported: { on: true } }
    expect(style(game.prompts.preview('narrate', input, { promptset: imported }))).toBe('<style>\nMY_STYLE\n</style>')
    expect(style(game.prompts.preview('judge', game.prompts.recent('judge')[0]!.input, { promptset: imported }))).toBe('<style>\nD_STYLE_TERM\n</style>')
  })
})

// =================================================================================================================================
describe('不變式 1445：自訂條目與前後段', () => {
  it('位置 system 進 <instructions>、end 進 <notes>；目標任務（空的是全部；任務 id 或 text:<槽>）；成人的只在成人路由；預設資料的 pre、post 可以被提示詞組蓋', async () => {
    const set = {
      format: 'cpp-promptset', name: 'x',
      tasks: { narrate: { pre: 'SET_PRE' } },
      custom: [
        { id: 'all', text: 'C_ALL', tasks: [], position: 'system' },
        { id: 'judge_only', text: 'C_JUDGE', tasks: ['judge'], position: 'system' },
        { id: 'end', text: 'C_END', tasks: ['narrate'], position: 'end' },
        { id: 'adult', text: 'C_ADULT', tasks: ['narrate'], position: 'system', adult: true },
        { id: 'off', text: 'C_OFF', tasks: [], position: 'system', on: false },
      ],
    }
    const { game, input } = await narrateInput({ promptDefaults: DEFAULTS, promptset: set })
    const gen = game.prompts.preview('narrate', input)
    expect(gen.request.system).toContain('<instructions>\nSET_PRE\nC_ALL\n</instructions>')
    expect(gen.request.system).not.toContain('C_JUDGE')
    expect(gen.request.system).not.toContain('C_ADULT')
    expect(gen.request.system).not.toContain('C_OFF')
    expect(sectionOf(gen.request, 'notes')).toBe('D_POST\nC_END')
    const adult = game.prompts.preview('narrate', input, { adult: true })
    expect(adult.composed.blocks.find((b) => b.id === 'instructions.adult')!.text).toContain('C_ADULT')
    expect(at(adult.request.system, 'C_ADULT')).toBeLessThan(adult.request.system.lastIndexOf('\nH5 '))
  })
})

// =================================================================================================================================
describe('不變式 1446：世界書的掛點 ai.lore', () => {
  const asked: LoreQuery[] = []
  const LORE: Feature = {
    id: 'test_lore',
    install(k) {
      k.hooks.on('ai.lore', 'test_lore', (q): LoreHit[] => {
        asked.push(q)
        return [
          { id: 'l_const', name: '常駐', text: 'L_CONST', status: 'constant' },
          { id: 'l_hit', name: '觸發', text: 'L_HIT', status: 'triggered' },
          { id: 'l_adult', name: '成人常駐', text: 'L_ADULT', status: 'constant', adult: true },
          { id: 'l_idle', name: '沒觸發', text: 'L_IDLE', status: 'idle' },
          { id: 'l_over', name: '超出', text: 'L_OVER', status: 'over_budget' },
        ]
      })
    },
  }
  // M7-context-core 第 4 項：世界書預設關（預設資料的 tasks[].lore.on 打開）；觸發的條目進場景層（一條一塊 <lore name>），<worldbook> 拿掉；預算 6,000
  const LORE_ON = { version: '0.1.0', shared: {}, tasks: [{ task: 'narrate', lore: { on: true } }] }
  it('常駐進 system 的 <lore>、觸發進場景層的 <lore name>（沒有 <worldbook>）、成人的常駐只在成人路由（第 6 項）；其他狀態不送、預覽列得到', async () => {
    asked.length = 0
    const { game, fake } = freeGame({ features: [LORE], promptDefaults: LORE_ON })
    await game.act({ kind: 'free', text: '看看四周' })
    const req = lastOf(fake, 'narrate')
    expect(req.system).toContain('<lore>\nL_CONST\n</lore>')
    expect(sectionOf(req, 'worldbook')).toBeNull()
    expect(userOf(req)).toContain('<lore name="觸發">\nL_HIT\n</lore>')
    expect(req.system).not.toContain('L_HIT')
    for (const t of ['L_ADULT', 'L_IDLE', 'L_OVER']) expect(JSON.stringify(req), t).not.toContain(t)
    expect(asked.find((q) => q.task === 'narrate')).toMatchObject({ target: 'narrate', adult: false, budget: 6_000, explain: false, form: 'full' })
    const input = game.prompts.recent('narrate')[0]!.input
    const adult = game.prompts.preview('narrate', input, { adult: true })
    expect(adult.request.system).toContain('L_ADULT')
    expect(at(adult.request.system, 'L_ADULT')).toBeGreaterThan(at(adult.request.system, 'L_CONST'))
    const gen = game.prompts.preview('narrate', input)
    expect(asked.at(-1)!.explain).toBe(true)
    expect(gen.composed.lore.map((h) => [h.id, h.status])).toEqual([['l_const', 'constant'], ['l_hit', 'triggered'], ['l_adult', 'adult'], ['l_idle', 'idle'], ['l_over', 'over_budget']])
    // 生圖不問世界書
    const before = asked.length
    game.prompts.preview('image_prompt', IMAGE_INPUT)
    expect(asked.length).toBe(before)
  })

  it('沒有人回答就沒有世界書；回答的掛鉤改了狀態，嚴格模式丟錯', async () => {
    const { game, input } = await narrateInput()
    expect(game.prompts.preview('narrate', input).composed.lore).toEqual([])
    const BAD: Feature = { id: 'bad_lore', install(k) { k.hooks.on('ai.lore', 'bad_lore', (q) => { (q.state as Rec).money.cash += 1 }) } }
    const g = freeGame({ features: [BAD] })
    expect(() => g.game.prompts.preview('narrate', input)).toThrow(/ai\.lore/)
  })
})

// =================================================================================================================================
describe('不變式 1447：正文正則與輸出清理', () => {
  it('寫正文的輸出：刪思考標籤、<net> 換成段落標記、剝 HTML 與清單的標籤、外殼只剝殼；<covered> 照舊對照', async () => {
    const raw = '<think>想一想</think><story>他走進來。\n<net>訊號是粉色的。</net>\n<options>1. 打 2. 跑</options><script>x()</script></story>\n<covered>1</covered>'
    const fake = new FakeProvider({ byTask: { narrate: [{ text: raw }] } })
    const { game } = freeGame({ fake })
    const r = await game.act({ kind: 'free', text: '看看四周' })
    expect(r.status).toBe('applied')
    await game.textIdle()
    const text = r.reports[0]!.narration!.text!
    expect(text).toContain('他走進來。')
    expect(text).toContain(`${NET_MARK}訊號是粉色的。`)
    for (const bad of ['<think', '想一想', '<story', '<net>', '<options', '打 2.', '<script', '<covered']) expect(text, bad).not.toContain(bad)
    expect(r.run.step('text').marks).not.toContain('uncovered')
  })

  it('內建的兩條只能停用；提示詞組的正則照位置、範圍、任務套；編不過的跳過；清完是空的退回原文', () => {
    const rules = effectiveRegex([
      { id: 't', builtin: 'think', find: '', replace: '', on: false },
      { id: 'u1', find: '雨', replace: '雪', on: true },
      { id: 'u2', find: '(', replace: 'X', on: true },
      { id: 'u3', find: '雪', replace: '霜', on: true, scope: 'display' },
      { id: 'u4', find: '他', replace: '她', on: true, tasks: ['judge'] },
      { id: 'u5', find: '你', replace: '妳', on: true, places: ['input'] },
    ])
    expect(rules.map((r) => r.id)).toEqual([BUILTIN_REGEX[0]!.id, BUILTIN_REGEX[1]!.id, 'u1', 'u2', 'u3', 'u4', 'u5'])
    expect(rules[0]!.on).toBe(false)
    expect(applyRegex('<think>a</think>他在雨裡，你看著。', rules, { task: 'narrate', place: 'output', scope: 'store' })).toBe('<think>a</think>他在雪裡，你看著。')
    expect(applyRegex('你', rules, { task: 'narrate', place: 'input', scope: 'store' })).toBe('妳')
    expect(cleanOutput('<options>全部</options>', DEFAULT_CLEAN_TAGS)).toBe('<options>全部</options>')
    expect(processProse('<options>全部</options>\n<covered>1</covered>', 'narrate', effectiveRegex([]), DEFAULT_CLEAN_TAGS)).toBe('<options>全部</options>\n<covered>1</covered>')
  })

  it('只有寫正文與潤色經過：判定的 JSON 不動', async () => {
    const fake = new FakeProvider({ byTask: { judge: [{ text: '<think>x</think>{"degree":"success","reason":"<options>r</options>","twist":""}' }] } })
    const { game } = freeGame({ fake })
    const r = await game.act({ kind: 'free', text: '看看四周' })
    expect(r.run.step('judge').attempts![0]!.raw).toContain('<think>x</think>')
    expect((r.run.draft.judge as Rec).judgment.reason).toBe('<options>r</options>')
  })
})

// =================================================================================================================================
describe('不變式 1448：提示詞組與預設的清理只看結構', () => {
  it('不做詞表檢查：任何文字照原樣收；型別不對的丟掉並提醒；keys 一律 null；匯出拿掉 routing 的金鑰與網址', () => {
    const odd = '任何字都照收：<script>、{{user}}、全形　空白'
    const { set, notes } = sanitizePromptset({
      format: 'cpp-promptset', version: 1, name: '我的', basedOn: 'defaults@0.1.0', keys: { a: 'secret' },
      hard: { H5: false, H99: true, H2: 'no' }, tasks: { narrate: { pre: odd, rules: { diff: [{ at: 'role', replace: odd }, { at: 3 }] }, retries: 9 } },
      custom: [{ id: 'c', text: odd }], regex: [{ id: 'r', find: '', replace: '' }], clean: 'bad',
      routing: { narrate: { source: 's1', apiKey: 'K', baseUrl: 'http://x', deep: [{ headers: { a: 1 } }] } },
    })
    expect(set.tasks.narrate!.pre).toBe(odd)
    expect(set.tasks.narrate!.rules.diff).toEqual([{ at: 'role', replace: odd }])
    expect(set.tasks.narrate!.retries).toBeUndefined()
    expect(set.custom[0]).toMatchObject({ text: odd, position: 'system', on: true, tasks: [] })
    expect(set.keys).toBeNull()
    expect(set.hard).toEqual({})
    for (const p of ['hard.H5', 'hard.H99', 'hard.H2', 'diff[1]', 'regex[0]', 'clean']) expect(notes.some((n) => n.includes(p)), p).toBe(true)
    const out = exportPromptset(set)
    expect(JSON.stringify(out.routing)).toBe('{"narrate":{"source":"s1","deep":[{}]}}')
    expect(set.routing).toMatchObject({ narrate: { apiKey: 'K' } })
  })

  it('預設資料：tasks 收陣列或物件、段落可以是幾行；H5 與 hard 開頭的段落不收；沒給是空的、清理清單用程式的', () => {
    const d = sanitizePromptDefaults({ ...DEFAULTS, hard: { ...DEFAULTS.hard, H5: 'NO' }, tasks: { narrate: { sections: { role: ['a', 'b'], 'hard.H1': 'NO' } } } })
    expect(d.hard).not.toHaveProperty('H5')
    expect(d.tasks.narrate!.sections).toEqual({ role: 'a\nb' })
    expect(sanitizePromptDefaults(DEFAULTS).tasks['text:stream_chat']!.sections.role).toBe('D_CHAT_ROLE')
    expect(sanitizePromptDefaults(undefined)).toMatchObject({ version: '0.0.0', tasks: {}, styles: [] })
    expect(sanitizePromptDefaults(undefined).clean).toEqual(DEFAULT_CLEAN_TAGS)
  })

  it('舊版的預設：defaultsAt 找得到目前的與歷史的版本', () => {
    const t = makeGame({ promptDefaults: DEFAULTS })
    expect(t.game.prompts.defaultsAt('defaults@0.1.0')!.version).toBe('0.1.0')
    expect(t.game.prompts.defaultsAt('9.9.9')).toBeNull()
  })
})

// =================================================================================================================================
describe('不變式 1449：鏈的每一步存輸入（只在記憶體）', () => {
  it('每個 AI 步驟記下這一次的輸入；裡面的狀態是鏈開始時的複本，套用之後不變；不進存檔；讀檔、開新局清掉；只留最近五樓', async () => {
    const { game } = freeGame()
    const cashBefore = game.state.money.cash
    const reportsBefore = game.state.reports.length
    const r = await game.act({ kind: 'free', text: '看看四周' })
    const recs = game.prompts.recent()
    expect(recs.map((x) => x.task)).toEqual(expect.arrayContaining(['judge', 'reward', 'narrate']))
    const judge = recs.find((x) => x.task === 'judge')!
    expect(judge.chain).toBe(r.run.id)
    expect((judge.input as Rec).state).not.toBe(game.state)
    expect((judge.input as Rec).state.money.cash).toBe(cashBefore)
    expect((judge.input as Rec).state.reports.length).toBe(reportsBefore)
    expect(game.state.reports.length).toBeGreaterThan(reportsBefore)
    // 存檔的鏈紀錄（StepRecord）沒有輸入
    for (const s of r.run.steps) expect(Object.keys(s), s.id).not.toContain('input')
    const saved = game.save()
    for (let i = 0; i < 7; i++) await game.act({ kind: 'free', text: `第 ${i} 次` })
    const floors = new Set(game.prompts.recent().map((x) => x.floor))
    expect(Math.min(...floors)).toBeGreaterThanOrEqual(game.state.seq.floor - 5)
    expect(floors.size).toBeLessThanOrEqual(5)
    expect(game.load(saved)).toBeNull()
    expect(game.prompts.recent()).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1450：預覽、試跑與變數', () => {
  it('預覽不送；試跑真的問 AI、照樣驗證，但不套用：狀態、報告、回退的步數都不變；請求標 trial', async () => {
    const { game, fake } = freeGame()
    await game.act({ kind: 'free', text: '看看四周' })
    const input = game.prompts.recent('narrate')[0]!.input
    const n = fake.requests.length
    game.prompts.preview('narrate', input)
    expect(fake.requests.length).toBe(n)
    const before = JSON.stringify(game.state)
    const steps = game.undo.size
    const out = await game.prompts.trial('narrate', input)
    expect(out.status).toBe('done')
    expect(fake.requests.length).toBe(n + 1)
    expect(fake.requests.at(-1)!.meta.chain).toBe('trial')
    expect(JSON.stringify(game.state)).toBe(before)
    expect(game.undo.size).toBe(steps)
    const other = await game.prompts.trial('narrate', input, { promptset: { format: 'cpp-promptset', name: 'x', tasks: { narrate: { rules: { diff: [{ at: 'role', replace: 'TRIAL_ROLE' }] } } } } })
    expect(other.status).toBe('done')
    expect(fake.requests.at(-1)!.system).toContain('TRIAL_ROLE')
    expect(game.prompts.promptset).toBeNull()
  })

  it('變數：內建的登記在 k.prompts.vars；名字不合格與重複丟錯；值丟錯當空字串；字典列出組裝給的；不認得的變數找得到', () => {
    const { game } = freeGame({ promptDefaults: DEFAULTS })
    const ids = game.k.prompts.vars.list().map((v) => v.id)
    expect(ids).toEqual(expect.arrayContaining(['player', 'date', 'time', 'slot', 'district', 'block', 'facility']))
    expect(() => game.k.prompts.vars.define({ id: 'player', owner: 't', name: 'x', value: () => '' })).toThrow(/重複/)
    expect(() => game.k.prompts.vars.define({ id: 'Bad', owner: 't', name: 'x', value: () => '' })).toThrow(/不合格/)
    game.k.prompts.vars.define({ id: 'boom', owner: 't', name: 'x', value: () => { throw new Error('x') } })
    expect(game.k.prompts.vars.values(game.state).boom).toBe('')
    const rows = game.prompts.vars()
    expect(rows.find((r) => r.id === 'city')).toMatchObject({ owner: 'compose', value: '測試城' })
    expect(rows.find((r) => r.id === 'player')!.value).toBe(game.state.actors[game.state.pc!]!.name)
    expect(rows.find((r) => r.id === 'sink_kinds')).toMatchObject({ owner: 'task:sink', value: '' })
    expect(game.prompts.vars('judge').some((r) => r.id === 'sink_kinds')).toBe(false)
    expect(PROMPT_VAR_PATTERN.test('sink_stage')).toBe(true)
    expect(varsIn('{{a}}{{b}}{{a}}{{user::x}}')).toEqual(['a', 'b'])
    expect(unknownVars('{{city}}{{nope}}', rows.map((r) => r.id))).toEqual(['nope'])
    expect(fillVars('{{city}}-{{nope}}-{{random::a}}', { city: 'C' })).toBe('C--{{random::a}}')
  })

  it('硬規則的槽位一定在每個宣告的任務裡；每個宣告的段落 id 不重複', () => {
    const { game } = freeGame()
    for (const id of game.tasks.ids()) {
      const spec = game.tasks.get(id)!.prompt
      expect(spec, id).toBeDefined()
      expect(spec!.sections.filter((s) => s === HARD_SLOT), id).toHaveLength(1)
      const ids = spec!.sections.flatMap((s) => (typeof s === 'string' ? [s] : [s.id]))
      expect(new Set(ids).size, id).toBe(ids.length)
      expect(spec!.hard, id).not.toContain('H5')
      expect(spec!.output.trim(), id).not.toBe('')
    }
  })
})
