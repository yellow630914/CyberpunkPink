// 白箱 S3 批找到的錯的重現（報告 dev/reports/whitebox/S3.md；編號對應 S3-1～S3-4）。只收集、沒有修程式：
// it.fails 是已知的錯（修好之後會變成「意外通過」，把 .fails 拿掉就是回歸測試）；旁邊的 it 是前提，現在就要過。
// 規格：PROMPTS 2.6「輸出清理」；dev/adr/0112、待修 0hn；shell/ai/promptset.ts sanitizePromptset 的說明；AI_TASKS 第 4 節。所有角色都是成年人。

import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_CLEAN_TAGS, FakeProvider, applyStImport, blankPromptset, importSt, sanitizePromptset } from '../../src'
import type { CleanTag, ContentPack } from '../../src'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { sceneFeature } from '../../src/features/scene'
import type { SceneSetup } from '../../src/features/scene'
import { cleanOutput } from '../../src/shell/ai/regex'
import { askedQty, reconcileSpend } from '../../src/shell/ai/rewardFormat'
import { makeActor, makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })

type Rec = Record<string, any>

describe('S3-1 中文名字的標籤清不掉（PROMPTS 2.6「輸出清理」）', () => {
  const clean = (text: string, tag: string, mode: CleanTag['mode']) => cleanOutput(text, [{ tag, mode, on: true }])
  /** 模型每一次都這樣寫：日誌上的正文，與寫正文送了幾次。 */
  const written = async (text: string, promptset?: unknown): Promise<{ text: string | undefined; asked: number }> => {
    const { game, fake } = makeGame({ fake: { byTask: { narrate: Array.from({ length: 9 }, () => ({ text })) } }, ...(promptset ? { promptset } : {}) })
    await game.act({ kind: 'free', text: '看雨' })
    await game.textIdle()
    return { text: game.state.reports.at(-1)!.narration?.text, asked: fake!.requestsFor('narrate').length }
  }
  const narrated = async (text: string, promptset?: unknown) => (await written(text, promptset)).text
  /** 一份會要模型寫 <tag> 的 SillyTavern 預設，匯入之後的提示詞組。 */
  const imported = (tag: string) => {
    const preset = { prompts: [{ identifier: 'a', name: '格式', role: 'system', content: `最後寫一段 <${tag}>目前的狀態</${tag}>` }], prompt_order: [{ character_id: 100001, order: [{ identifier: 'a', enabled: true }] }] }
    return applyStImport(blankPromptset('我的'), importSt({ text: JSON.stringify(preset), name: 'p.json' } as never))
  }

  it('前提：預設清單裡有「正文」；英文名字的標籤剝得掉', async () => {
    expect(DEFAULT_CLEAN_TAGS.find((t) => t.tag === '正文')).toMatchObject({ on: true, mode: 'unwrap' })
    expect(clean('<content>雨下著。</content>', 'content', 'unwrap')).toBe('雨下著。')
    expect(clean('雨下著。<status>HP 1</status>', 'status', 'strip')).toBe('雨下著。')
    expect(await narrated('<content>\n雨下著。\n</content>')).toBe('雨下著。')
  })

  it.fails('S3-1a 模型用 <正文> 包住正文：日誌上不該出現標籤', async () => {
    expect(await narrated('<正文>\n雨下著。\n</正文>')).toBe('雨下著。')
  })

  it.fails('S3-1b 整段剝的中文標籤（狀態欄）：內容不該留在正文裡', () => {
    expect(clean('雨下著。<狀態欄>HP 1</狀態欄>', '狀態欄', 'strip')).toBe('雨下著。')
  })

  it('前提：匯入 SillyTavern 預設時，成對的標籤（中英文都是）自動加進清理的清單；英文的正文裡清得掉', async () => {
    expect(imported('status_bar').clean).toContainEqual({ tag: 'status_bar', mode: 'strip', on: true })
    expect(imported('狀態欄').clean).toContainEqual({ tag: '狀態欄', mode: 'strip', on: true })
    expect(await written('雨下著。\n<status_bar>HP 1</status_bar>', imported('status_bar'))).toEqual({ text: '雨下著。', asked: 1 })
  })

  it.fails('S3-1c 匯入的預設要模型寫 <狀態欄>：正文裡不該留著狀態欄', async () => {
    expect(await narrated('雨下著。\n<狀態欄>HP 1</狀態欄>', imported('狀態欄'))).toBe('雨下著。')
  })

  it.fails('S3-1d 同一份預設：每一則正文都因為留著的狀態欄被 H10 退回、多送一次請求', async () => {
    expect((await written('雨下著。\n<狀態欄>HP 1</狀態欄>', imported('狀態欄'))).asked).toBe(1)
  })
})

describe('S3-2 玩家說要買幾個，一百以上的中文數字看錯（待修 0hn；askedQty「看不懂是 undefined」）', () => {
  const q = (t: string) => askedQty(t, '汽水')
  const goods = [{ id: 'soda', name: '汽水', price: 5 }]
  const paid = (qty: number, said: string): number => ((reconcileSpend([{ kind: 'item', id: 'soda', qty }, { kind: 'cash', amount: -5 * qty }], goods, said) as Rec[])[1]!).amount

  it('前提：九十九以內與阿拉伯數字看得對；付的錢照標價', () => {
    expect([q('買二十五罐汽水'), q('買 100 罐汽水')]).toEqual([25, 100])
    expect(paid(20, '我買二十罐汽水')).toBe(-100)
    expect(paid(100, '我買 100 罐汽水')).toBe(-500)
  })

  it.fails('S3-2a 一百罐、兩百罐、一百二十罐：不是讀對，就是當成沒寫數量', () => {
    for (const [text, n] of [['買一百罐汽水', 100], ['買兩百罐汽水', 200], ['買一百二十罐汽水', 120], ['給我來三千罐汽水', 3000]] as const) expect([undefined, n]).toContain(q(text))
  })

  it.fails('S3-2c 沒寫數量，只是句子裡剛好有「一起」「第一次」：不該當成要買一個', () => {
    for (const text of ['我們一起買汽水', '第一次買汽水']) expect(q(text), text).toBeUndefined()
  })

  it.fails('S3-2b 說買一百罐、拿到一百罐：付的錢不該只剩一罐的', () => {
    expect(paid(100, '我買一百罐汽水')).toBe(-500)
  })
})

describe('S3-3 讀提示詞組時丟掉或截短的東西，有些沒有提醒（sanitizePromptset 的說明「型別不對的欄位丟掉並記一條 note」）', () => {
  const notes = (o: Rec): string[] => sanitizePromptset({ format: 'cpp-promptset', version: 1, name: '我的', ...o }).notes as string[]
  const long = '字'.repeat(32_001)

  it('前提：自訂段落與規則改寫太長時有提醒；都合格時沒有提醒', () => {
    expect(notes({ custom: [{ id: 'c', name: '段', text: long, on: true, at: 'pre' }] })).not.toEqual([])
    expect(notes({ tasks: { narrate: { pre: '短的' } } })).toEqual([])
  })

  for (const [id, what, o] of [
    ['a', '任務的前後文字太長被丟掉', { tasks: { narrate: { pre: long } } }],
    ['b', '文風的文字太長被丟掉', { styles: [{ id: 's', name: '我的文風', text: long, on: true }] }],
    ['c', '共用文字、變數太長被丟掉', { shared: { city: long }, vars: { city: long } }],
    ['d', '重試次數超出範圍被丟掉', { tasks: { narrate: { retries: 9 } } }],
    ['e', '自訂段落不是一串，整個丟掉', { custom: 'x' }],
  ] as Array<[string, string, Rec]>) {
    it.fails(`S3-3${id} ${what}：要有提醒`, () => { expect(notes(o)).not.toEqual([]) })
  }
})

describe('S3-4 場景收尾算回報的夾值提醒出現兩次（AI_TASKS 第 4 節）', () => {
  const PACK: ContentPack = { id: 's3_bugs', content: { night_skill: [], position: [{ id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null, links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }] }], item: [], tendency_tag: [] } }
  const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
  const settle = async (amount: number): Promise<string[]> => {
    const fake = new FakeProvider({ byTask: { reward: [{ json: { items: [{ kind: 'cash', amount, from: { source: 'settle' } }] } }] } })
    const { game } = makeGame({
      features: [characterFeature, lewdFeature, sceneFeature], content: [PACK], fake, ai: { ai: 1 },
      pc: { ext: { bridge, scene: { skills: [], positions: [] } } } as never, actors: [makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: [], positions: [] } } })],
    })
    expect((await game.sceneBegin({ with: ['npc_ann'], nature: 'trade', role: 'worker', mode: 'simple' } as SceneSetup)).status).toBe('applied')
    expect((await game.sceneFinish()).ended).toBe(true)
    return (game.state.reports.at(-1)!.clamps ?? []).map((c) => c.notice)
  }

  it('前提：給得起的金額沒有提醒；給太多時提醒有出現', async () => {
    expect(await settle(10)).toEqual([])
    expect((await settle(99_999_999)).some((n) => n.includes('實際拿到'))).toBe(true)
  })

  it.fails('S3-4 同一句提醒只該有一次', async () => {
    const n = await settle(99_999_999)
    expect(n).toEqual([...new Set(n)])
  })
})
