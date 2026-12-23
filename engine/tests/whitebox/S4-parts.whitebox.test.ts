// 白箱 S4（dev/work/long-run-2026-12-23.md 第二節）：生圖的純函式——外面來的設定、能力表、組請求與夾值、寫法、分鏡的讀法與請求、版本與存放、服務的路由。
// 只補既有測試沒走到的分支；找到的錯在 S4-bugs.whitebox.test.ts 與 dev/reports/whitebox/S4.md。
// 跑法：npx vitest run tests/whitebox/S4-parts.whitebox.test.ts

import { describe, expect, it } from 'vitest'
import type { ImageCaps, ImageStore, ImageVersionMeta } from '../../src'
import { AiError, DEFAULT_IMAGE_PROMPTS, DEFAULT_IMAGE_SETTINGS, FAKE_IMAGE_CAPS, FakeImageProvider, FakeProvider, ImageHub, MemoryImageStore } from '../../src'
import { clampRequest, composeRequest, positionCenter, tagExcerpt } from '../../src/shell/image/compose'
import { LAYOUT_BROKEN, castDescription, cleanWritten, compositionOf, defaultWritingId, fillTemplate, portraitValues, writingById, writingIdFor } from '../../src/shell/image/describe'
import { sanitizeImagePrompts } from '../../src/shell/image/prompts'
import { autoCount, numberedParagraphs, reportParagraphs } from '../../src/shell/image/report'
import { IMAGE_SOURCE_OPTIONS_MAX_BYTES, MAX_IMAGE_SOURCES, normalizeCaps, sanitizeImageSettings, sanitizeImageSources } from '../../src/shell/image/settings'
import { checkStoryboard, extractStoryboardJson, imagePromptTask, planJson, readStoryboard, storyboardProblemOf, storyboardTask } from '../../src/shell/image/tasks'
import type { StoryboardInput } from '../../src/shell/image/tasks'
import { addVersion, clearCurrent, parseImageKey, planStorage, pruneVersions, removeCurrentVersion, setCurrentVersion, updateMeta } from '../../src/shell/image/versions'
import { S4_PROMPTS, commit, s4 } from './S4-helper'

const caps = (o: Partial<ImageCaps> = {}): ImageCaps => ({ ...FAKE_IMAGE_CAPS, ...o })
const P = sanitizeImagePrompts(S4_PROMPTS)
const rules = () => s4().game.state.rules

describe('外面來的生圖設定與來源（DATA 16 節；不變式 4440）', () => {
  it('設定：不是物件、欄位不對的用預設；寫法只留有名字的', () => {
    expect(sanitizeImageSettings('壞掉')).toEqual(DEFAULT_IMAGE_SETTINGS)
    expect(sanitizeImageSettings({ route: 3, auto: 'x', writing: { ' main ': ' moss ', a: 1, '  ': 'english' }, perSource: 99, maxVersions: 1.5, storageMB: '多' }))
      .toEqual({ ...DEFAULT_IMAGE_SETTINGS, writing: { main: 'moss' } })
  })

  it('來源：陣列或「名字 → 來源」都收；名字空的、重複、服務不認得、不是物件的整筆丟掉', () => {
    expect(sanitizeImageSources(null)).toEqual({})
    expect(Object.keys(sanitizeImageSources([{ name: ' a ', provider: 'fake' }, { name: 'a', provider: 'comfyui' }, { name: '', provider: 'fake' }, { name: 'b', provider: 'nope' }, 7]))).toEqual(['a'])
    expect(sanitizeImageSources({ x: { provider: 'comfyui' }, y: { name: 'z', provider: 'novelai' }, w: 3 })).toEqual({ x: { name: 'x', provider: 'comfyui' }, z: { name: 'z', provider: 'novelai' } })
  })

  it(`來源最多 ${MAX_IMAGE_SOURCES} 個，後面的不收`, () => {
    const list = Array.from({ length: MAX_IMAGE_SOURCES + 3 }, (_, i) => ({ name: `s${i}`, provider: 'fake' }))
    expect(Object.keys(sanitizeImageSources(list))).toEqual(list.slice(0, MAX_IMAGE_SOURCES).map((x) => x.name))
  })

  it('來源：只丟壞的那一欄（網址、金鑰、模型、負面、尺寸、參數），好的照收', () => {
    const bad = { name: 'a', provider: 'comfyui', apiKey: '', baseUrl: 'ftp://x', model: ' ', negative: ' ', sizes: { portrait: { w: 0, h: 5 }, scene: { w: 1.5, h: 5 } }, params: { steps: -1, cfg: Number.NaN, sampler: '', scheduler: 5 }, options: [1], 多的: 1 }
    expect(sanitizeImageSources([bad])).toEqual({ a: { name: 'a', provider: 'comfyui' } })
    const good = { name: 'a', provider: 'comfyui', apiKey: 'k', baseUrl: ' http://127.0.0.1:8188 ', model: ' m ', negative: ' ugly ', sizes: { portrait: { w: 512, h: 768 }, scene: null }, params: { steps: 20.4, cfg: 5.5, sampler: 'euler', scheduler: 'karras' }, options: { flow: { 節點: 1 } } }
    expect(sanitizeImageSources([good]).a).toEqual({
      name: 'a', provider: 'comfyui', apiKey: 'k', baseUrl: 'http://127.0.0.1:8188', model: 'm', negative: 'ugly', sizes: { portrait: { w: 512, h: 768 } },
      params: { steps: 20, cfg: 5.5, sampler: 'euler', scheduler: 'karras' }, options: { flow: { 節點: 1 } },
    })
    expect(sanitizeImageSources([{ name: 'a', provider: 'fake', sizes: { scene: { w: 640, h: 480 } } }]).a!.sizes).toEqual({ scene: { w: 640, h: 480 } })
  })

  it('來源的 options：超過 256 KB（照 UTF-8 算）、不能寫成 JSON、不是普通物件的丟掉', () => {
    const opts = (options: unknown): unknown => sanitizeImageSources([{ name: 'a', provider: 'comfyui', options }]).a!.options
    const loop: Record<string, unknown> = {}
    loop.self = loop
    expect(opts(loop)).toBeUndefined()
    expect(opts(new Date(0))).toBeUndefined()
    expect(opts({ toJSON: () => undefined })).toBeUndefined()
    // 中文一個字 3 個位元組：字數不到上限、位元組超過
    expect(opts({ t: '圖'.repeat(IMAGE_SOURCE_OPTIONS_MAX_BYTES / 3) })).toBeUndefined()
    expect(opts({ t: 'é😀圖a' })).toEqual({ t: 'é😀圖a' })
  })

  it('能力表：什麼都沒給是最保守的；不合格的欄位不留', () => {
    expect(normalizeCaps(undefined)).toEqual({
      negative: false, seed: false, sizes: { min: 512, max: 2048, step: 8 }, img2img: false, inpaint: false, references: 0, multiChar: false, adult: false, promptMode: 'tags', maxConcurrent: 1, minIntervalMs: 0,
    })
    const got = normalizeCaps({ sizes: { fixed: [{ w: 0, h: 1 }] }, steps: { min: 5, max: 1 }, samplers: 'euler', schedulers: ['', 'karras'], references: 2.9, kindSizes: { portrait: { min: 0, max: 1, step: 1 } } } as unknown as Partial<ImageCaps>)
    expect(got).toMatchObject({ sizes: { min: 512, max: 2048, step: 8 }, references: 2, schedulers: ['karras'] })
    expect(got).not.toHaveProperty('steps')
    expect(got).not.toHaveProperty('samplers')
    expect(got).not.toHaveProperty('kindSizes')
  })
})

describe('照服務的能力夾請求（PROMPTS 10.4；不變式 1407）', () => {
  const req = { positive: 'p', params: { w: 512, h: 512 }, adult: false }

  it('寬高不是數字時用 1024；取樣器、排程不在清單裡拿掉並說是哪一個', () => {
    const { request, notes } = clampRequest({ ...req, params: { w: Number.NaN, h: Number.NaN, sampler: 'heun', scheduler: 'beta' } }, caps())
    expect(request.params).toEqual({ w: 1024, h: 1024 })
    expect(notes).toEqual(expect.arrayContaining(['這個服務不支援取樣器「heun」', '這個服務不支援排程「beta」']))
  })

  it('局部重繪：不支援、沒有底圖時拿掉並說原因；都有時照帶，強度沒寫是 0.5', () => {
    const mask = { key: 'm' }, init = { key: 'i' }
    expect(clampRequest({ ...req, init, mask }, caps({ inpaint: false }))).toMatchObject({ request: { init }, notes: ['這個服務不支援局部重繪'] })
    const none = clampRequest({ ...req, mask }, caps())
    expect(none.notes).toEqual(['局部重繪要有一張底圖。'])
    expect(none.request).not.toHaveProperty('mask')
    expect(clampRequest({ ...req, init, mask }, caps()).request).toMatchObject({ init, mask, params: { strength: 0.5 } })
    expect(clampRequest({ ...req, params: { ...req.params, strength: 7 }, init }, caps()).request.params.strength).toBe(1)
    const noInit = clampRequest({ ...req, params: { ...req.params, strength: 0.3 }, init }, caps({ img2img: false }))
    expect(noInit.notes).toEqual(['這個服務不支援圖生圖'])
    expect(noInit.request.params).not.toHaveProperty('strength')
  })

  it('參考圖：不支援拿掉；超過上限截掉並說明', () => {
    const refs = [{ key: 'a' }, { key: 'b' }, { key: 'c' }]
    expect(clampRequest({ ...req, refs }, caps({ references: 0 })).notes).toEqual(['這個服務不支援參考圖'])
    const got = clampRequest({ ...req, refs }, caps())
    expect(got.request.refs).toEqual(refs.slice(0, 2))
    expect(got.notes).toEqual(['參考圖最多 2 張，多的拿掉了。'])
  })

  it('一張多人分開描述：支援的照帶（位置有才有）；不支援的併進正向', () => {
    const chars = [{ prompt: 'A', center: { x: 0.3, y: 0.5 } }, { prompt: 'B' }]
    expect(clampRequest({ ...req, chars }, caps({ multiChar: true })).request.chars).toEqual(chars)
    const got = clampRequest({ ...req, chars }, caps())
    expect(got.request.positive).toBe('p, A, B')
    expect(got.notes).toEqual(['這個服務不支援一張多人分開描述'])
  })
})

describe('組請求（PROMPTS 10.1、10.2；0ek-E）', () => {
  const base = { prompts: P, caps: caps(), kind: 'scene' as const, adult: false }

  it('服務能分開描述每個人時：正向只有場景與畫風，每個人另外給', () => {
    const { request } = composeRequest({ ...base, caps: caps({ multiChar: true }), scene: 'S', chars: [{ prompt: 'A', fixed: 'F', center: { x: 0.3, y: 0.5 } }, { prompt: 'B', fixed: 'F' }] })
    expect(request.positive).not.toContain('A, F')
    expect(request.chars).toEqual([{ prompt: 'A, F', center: { x: 0.3, y: 0.5 } }, { prompt: 'B, F' }])
  })

  it.each([[1, [25, 75]], [2, [1, 49]], [3, [0, 34]], [4, [0.5, 24.5]]] as const)('MOSS 版面：%i 個人沒有寫位置時從左到右平均分', (n, first) => {
    const chars = Array.from({ length: n }, (_, i) => ({ prompt: `P${i}`, fixed: '' }))
    const layout = JSON.parse(composeRequest({ ...base, scene: 'S', chars, layout: {} }).request.positive) as { caption: string; items: Array<{ label: string; x: number[]; y: number[] }>; negative?: string }
    expect(layout.items).toHaveLength(n)
    expect(layout.items[0]).toMatchObject({ label: 'character', caption: 'P0', x: first, y: n >= 3 ? [15, 98] : [8, 100] })
    expect(layout).not.toHaveProperty('negative')
    for (const it of layout.items) expect(it.x[0]! >= 0 && it.x[1]! <= 100).toBe(true)
  })

  it('MOSS 版面：有位置的照位置、有框的照框；分鏡的 items 與負面照帶', () => {
    const items = [{ label: 'text' as const, caption: 'sign', x: [1, 9] as [number, number], y: [2, 8] as [number, number], text: 'BAR' }]
    const { request } = composeRequest({ ...base, scene: 'S', layout: { items, negative: 'neg' }, chars: [{ prompt: 'A', fixed: '', center: { x: 2, y: 0.5 } }, { prompt: 'B', fixed: '', box: { x: [5, 20], y: [6, 30] } }] })
    expect(JSON.parse(request.positive)).toMatchObject({ negative: 'neg', items: [{ caption: 'A', x: [52, 100] }, { caption: 'B', x: [5, 20], y: [6, 30] }, items[0]] })
  })

  it('來源自己的參數與這一張的參數：這一張的優先，沒寫的不帶', () => {
    const { request } = composeRequest({ ...base, chars: [], source: { params: { steps: 30, cfg: 4 } }, params: { steps: 12, sampler: undefined } })
    expect(request.params).toEqual({ w: 1216, h: 832, steps: 12, cfg: 4 })
  })

  it('位置的字：中間認得 middle；認不得的沒有', () => {
    expect(positionCenter('Middle')).toEqual({ x: 0.5, y: 0.5 })
    expect(positionCenter('ceiling')).toBeUndefined()
  })

  it('標籤對照：玩家關掉的題材那一條不接（PROMPTS 第 8 節）', () => {
    const p = sanitizeImagePrompts({ tags: { facts: { 'look.hair': { topic: 'romance', any: 'x' } } } })
    const sheet = { subject: 'npc:a', facts: [{ key: 'look.hair', value: 'pink' }] }
    const on = rules()
    expect(tagExcerpt(sheet as never, p, { ...on, contentOff: [] })).toEqual([{ key: 'look.hair', value: 'pink', tags: 'x' }])
    expect(tagExcerpt(sheet as never, p, { ...on, contentOff: ['romance'] })).toEqual([])
  })
})

describe('人物的描述與預處理的寫法（PROMPTS 10.2；0ek-E，dev/adr/0117）', () => {
  const sheet = (facts: Array<Record<string, unknown>>) => ({ subject: 'npc:a', name: '阿A', facts }) as never

  it('寫法：選的那一種找不到（自訂的刪掉了）時照服務的預設；none 是不預處理', () => {
    const s = (w: string) => ({ writing: { main: w } })
    expect(writingIdFor(s('gone'), P, 'main', 'comfyui', caps())).toBe('danbooru')
    expect(writingIdFor(s('gone'), P, 'main', 'comfyui', caps({ promptMode: 'sentence' }))).toBe('english')
    expect(writingIdFor(s('moss'), P, 'main', 'comfyui', caps())).toBe('moss')
    expect(writingIdFor(s('none'), P, 'main', 'comfyui', caps())).toBe('none')
    expect(defaultWritingId('openai_image', caps())).toBe('none')
    expect([writingById(P, 'none'), writingById(P, 'gone')]).toEqual([null, null])
  })

  it('提示詞組裡自訂的寫法：id 撞內建、重複、沒有指示、整理方式不對的不收', () => {
    const ok = { id: 'mine', instructions: '照這樣寫', output: 'text' }
    const p = sanitizeImagePrompts({ writings: [7, { instructions: 'x', output: 'text' }, { ...ok, id: 'moss' }, { ...ok, id: 'none' }, { ...ok, output: 'pdf' }, { ...ok, instructions: 5 }, ok, { ...ok, name: '第二個' }, { ...ok, id: 'b', name: '乙' }] })
    expect(p.writings).toEqual([{ ...ok, name: 'mine' }, { ...ok, id: 'b', name: '乙' }])
    expect(sanitizeImagePrompts({ styles: [], tags: { facts: { a: 3, b: {}, c: { topic: 't', any: 'x' } } } })).toMatchObject({ style: DEFAULT_IMAGE_PROMPTS.style, tags: { facts: { c: { topic: 't', any: 'x' } } } })
  })

  it('每一種事實寫進自己的代號；認不得的寫進「其他」', () => {
    const v = portraitValues(sheet([
      { key: 'look.gender', value: 'other' }, { key: 'occupation', value: '駭客' }, { key: 'role', value: '商人' }, { key: 'race', value: '人類' }, { key: 'level', value: '3' }, { key: 'personality', value: '冷靜' },
      { key: 'background', value: '很長'.repeat(200) }, { key: 'vacuum.legs', value: '沒穿褲子' }, { key: 'body.tattoo.1', value: '蛇', hidden: true, back: true }, { key: 'cyberware.arm', value: '機械手臂' }, { key: 'pet', value: '貓' },
    ]), P, rules())
    expect(v).toMatchObject({ gender: 'other', role: '駭客、商人', race: '人類', level: '3', personality: '冷靜', gear: '沒穿褲子', cyberware: '機械手臂', other: '貓', text: '', allure: '' })
    expect(v.background).toHaveLength(200)
    expect(v.tattoos).toContain('蛇')
    expect(v.tattoos.length).toBeGreaterThan(1)
  })

  it('構圖：看得到的事實要全身就全身；藏著的不算。自訂模板沒有 {composition} 時換掉寫死的 upper body', () => {
    expect(compositionOf([{ key: 'a', value: 'x', frame: 'full_body', hidden: true }, { key: 'b', value: 'y', frame: 'cowboy_shot' }])).toBe('cowboy shot')
    expect(compositionOf([{ key: 'a', value: 'x', frame: 'full_body' }])).toBe('full body')
    expect(fillTemplate('{name}, Upper-Body portrait\n{none}', { name: '阿A', composition: 'full body' })).toBe('阿A, full body portrait')
    expect(fillTemplate('{name}, upper body {what}', { name: '阿A' })).toBe('阿A, upper body')
  })

  it('分鏡的候選人物：義體、裝備（最多 6 件）、刺青、描述有才寫', () => {
    const gear = Array.from({ length: 8 }, (_, i) => ({ key: `gear.s${i}`, value: `衣${i}` }))
    const line = castDescription({ ...(sheet([...gear, { key: 'cyberware.eye', value: '義眼' }, { key: 'x.tattoo', value: '花' }]) as object), text: '很高' } as never, P, rules())
    expect(line).toBe('義體：義眼；裝備：衣0、衣1、衣2、衣3、衣4、衣5；刺青與印記：花；描述：很高')
    expect(castDescription(sheet([]), P, rules())).toBe('')
  })

  it('預處理的回覆照寫法整理：物件、程式碼框、版面；空的與壞掉的說是哪一種', () => {
    expect(cleanWritten(undefined, 'tags')).toEqual({ ok: false, reason: 'empty' })
    expect(cleanWritten({ positive: ' a girl ' }, 'text')).toEqual({ ok: true, text: 'a girl' })
    expect(cleanWritten('{"positive":"a, A, b"}', 'tags')).toEqual({ ok: true, text: 'a, b' })
    expect(cleanWritten('```\n```', 'layout')).toEqual({ ok: false, reason: 'empty' })
    expect(cleanWritten('一段普通的話', 'layout')).toEqual({ ok: false, reason: LAYOUT_BROKEN })
    expect(cleanWritten('{"caption": 1}', 'layout')).toEqual({ ok: false, reason: LAYOUT_BROKEN })
    expect(cleanWritten('{"caption": " ", "items": [1, [2]]}', 'layout')).toEqual({ ok: false, reason: LAYOUT_BROKEN })
    expect(cleanWritten('{"a" }', 'layout')).toEqual({ ok: false, reason: LAYOUT_BROKEN })
    const text = (raw: unknown): unknown => { const r = cleanWritten(JSON.stringify(raw), 'layout'); return r.ok ? JSON.parse(r.text) : r }
    expect(text({ caption: ' c ', items: 'x', negative: ' n ' })).toEqual({ caption: 'c', items: [], negative: 'n' })
    expect(text({ items: [{ a: 1 }, null, 'x'], negative: ['a', 3, 'b'] })).toEqual({ caption: '', items: [{ a: 1 }], negative: 'a, b' })
  })
})

describe('分鏡的讀法（PROMPTS 10.4；不變式 2971；0ek-1「讀不出來時說是哪一種」；不變式 4441）', () => {
  const cast: StoryboardInput['cast'] = [
    { ref: 'player', subject: { kind: 'player', id: 'pc' }, role: 'player', line: '主角的樣子', name: '主角' },
    { ref: 'npc_b', subject: { kind: 'npc', id: 'npc_b' }, role: 'party', line: 'B 的樣子' },
  ]
  const input = (o: Partial<StoryboardInput> = {}): StoryboardInput => ({ paragraphs: ['一', '二', '三'], cast, count: 4, pov: 'third', cap: 'general', mode: 'tags', place: '酒吧', prompts: P, ...o })
  const read = (images: unknown, o: Partial<StoryboardInput> = {}) => { const r = checkStoryboard({ images }, input(o)); return r.ok ? r.value.images : r.errors }

  it('不是物件的、沒勾的位置、畫面空的、同一段重複的略過；都沒有時不過', () => {
    const img = (after: unknown, scene: unknown = 'S') => ({ after, scene })
    expect(read([5, img(1), img('2'), img(2, '重複'), img(3, ' '), img(9), img(1.5)])).toMatchObject([{ after: 1 }, { after: 2, scene: 'S' }])
    expect(read([img(1), img(2)], { segments: { kind: 'manual', after: [2], kept: [], notes: {} } })).toMatchObject([{ after: 2 }])
    expect(checkStoryboard('不是物件', input()).ok).toBe(false)
    expect(readStoryboard({ scene: 'S', characters: 'x' }, input())).toMatchObject({ ok: true, value: { images: [{ after: 3, characters: [] }] } })
  })

  it('人物最多 4 個、照名字也認得；同一邊的兩個人拉開；框夾進 0～100、太窄的撐開、0～1 的當比例', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ...cast[1]!, ref: `n${i}` }))
    const six = read([{ after: 1, scene: 'S', characters: [7, ...many.map((m) => ({ ref: m.ref, prompt: 'x' }))] }], { cast: many }) as Array<{ characters: unknown[] }>
    expect(six[0]!.characters).toHaveLength(4)
    const two = read([{ after: 1, scene: 'S', characters: [
      { id: '主角', position: 'right', prompt: 'A', x: [0.1, 0.4], y: [90, 120] },
      { id: 'npc_b', position: '右', prompt: 'B', x: [50, 50], y: [99.9, 100] },
    ] }]) as Array<{ characters: unknown[] }>
    expect(two[0]!.characters).toEqual([
      { ref: 'player', position: 'left', prompt: 'A', x: [10, 40], y: [90, 100] },
      { ref: 'npc_b', position: 'right', prompt: 'B', x: [48.5, 51.5], y: [97, 100] },
    ])
    const bad = read([{ after: 1, scene: 'S', characters: [{ id: 'npc_b', prompt: 'B', x: ['a', 3], y: [1] }] }]) as Array<{ characters: unknown[] }>
    expect(bad[0]!.characters).toEqual([{ ref: 'npc_b', position: 'center', prompt: 'B' }])
  })

  it('版面的 items：沒有說明、沒有框的不要；文字框沒有字時當物件；負面可以是陣列', () => {
    const box = { x: [1, 20], y: [1, 20] }
    const [img] = read([{ after: 1, scene: 'S', negative: ['a', 2, 'b'], items: [3, { caption: 4 }, { caption: ' ', ...box }, { caption: '沒框' }, { caption: ' 手 ', ...box, text: 'x' }, { label: 'text', caption: '招牌', ...box, text: ' BAR ' }, { label: 'text', caption: '空', ...box, text: ' ' }] }]) as unknown as [Record<string, unknown>]
    expect(img.negative).toBe('a, b')
    expect(img.items).toEqual([{ label: 'object', caption: '手', ...box }, { label: 'text', caption: '招牌', ...box, text: 'BAR' }, { label: 'object', caption: '空', ...box }])
  })

  it('重新分鏡：固定在原本那一段，不管 AI 寫第幾段', () => {
    const plan = { after: 2, rating: 'general' as const, scene: 'S', characters: [] }
    expect(read([{ after: 9, scene: 'T' }], { revise: { plan, note: '', moment: '' } })).toMatchObject([{ after: 2, scene: 'T' }])
  })

  it('回覆不是 JSON、被截斷、有 JSON 但沒有畫面：各是自己的原因', () => {
    expect(storyboardProblemOf('')).toEqual({ problem: 'empty' })
    expect(storyboardProblemOf('x'.repeat(100))).toEqual({ problem: 'not_json', excerpt: `${'x'.repeat(80)}…` })
    expect(storyboardProblemOf('{"images": [}]')).toMatchObject({ problem: 'not_json' })
    expect(storyboardProblemOf(`{"images": [}${'x'.repeat(100)}]}`)).toMatchObject({ excerpt: `{"images": [}${'x'.repeat(67)}…` })
    expect(storyboardProblemOf('{"images": []}')).toEqual({ problem: 'no_scene' })
    expect(storyboardProblemOf('{"foo": "bar')).toEqual({ problem: 'truncated' })
    // 字串裡的括號與跳脫的引號不算
    expect(extractStoryboardJson('前言 {"scene": "a \\"}{ b"} 後語')).toEqual({ ok: true, raw: { scene: 'a "}{ b' }, truncated: false })
    // 截斷：前面一張寫完、第二張壞掉
    expect(extractStoryboardJson('{"images": [{"after": 1, "scene": "S"}, {"after" 2}, {')).toMatchObject({ ok: true, truncated: true, raw: { images: [{ after: 1 }] } })
  })

  it('給 AI 看的原本分鏡：位置沒寫是 center，框、items、負面有才寫', () => {
    const c = { ref: 'npc_b', prompt: 'B' }
    expect(JSON.parse(planJson({ after: 1, rating: 'general', scene: 'S', characters: [c] }))).toEqual({ rating: 'general', scene: 'S', characters: [{ id: 'npc_b', position: 'center', prompt: 'B' }] })
    const items = [{ label: 'object' as const, caption: 'x', x: [1, 5] as [number, number], y: [1, 5] as [number, number] }]
    expect(JSON.parse(planJson({ after: 1, rating: 'general', scene: 'S', characters: [{ ...c, position: 'left', x: [1, 5], y: [2, 6] }], items, negative: 'n' }))).toMatchObject({ characters: [{ position: 'left', x: [1, 5], y: [2, 6] }], items, negative: 'n' })
  })

  const built = (o: Partial<StoryboardInput>): Record<string, string> => Object.fromEntries((storyboardTask().build(input(o), undefined as never) as { sections: Array<[string, string]> }).sections)

  it('分鏡的請求：手動的位置、已經有的插圖、續寫從哪起、玩家寫的方向（只寫勾的位置）', () => {
    const { task } = built({ segments: { kind: 'manual', after: [2, 3], kept: [1], since: 2, notes: { 3: ' 雨中 ', 2: ' ', 9: '不在' } } })
    expect(task).toContain('玩家指定了 2 個位置：第 2 段之後、第 3 段之後')
    expect(task).toContain('第 1 段之後已經有插圖（不用畫）')
    expect(task).toContain('第 2 段起是這次續寫的段落')
    expect(task).toContain('- 第 3 段之後：雨中')
    expect(task).not.toContain('不在')
    const plain = built({ segments: { kind: 'manual', after: [2], kept: [], notes: {} } }).task!
    expect(plain).not.toContain('已經有插圖')
    expect(plain).not.toContain('補充了想畫的方向')
  })

  it('分鏡的請求：重新分鏡帶原本的分鏡與玩家的一句；成人的紀錄照成人的規則', () => {
    const plan = { after: 2, rating: 'explicit' as const, scene: 'S', characters: [] }
    const b = built({ revise: { plan, note: '換成雨夜', moment: '那一段' }, adult: true, cap: 'explicit', intent: '慢慢來', time: '第 1 天・夜晚', summary: '摘要' })
    expect(b.task).toContain('玩家要改一張已經畫好的插圖')
    expect(b.rules).toContain('成人場景照實畫')
    expect(b.rules).not.toContain('每一張分開標')
    for (const t of ['玩家想改的地方：換成雨夜', '這張插圖畫的是這一段：\n那一段', '玩家描述的做法：慢慢來', '時間：第 1 天・夜晚', '經過：摘要', '這段是成人場景']) expect(b.input).toContain(t)
    expect(built({ adult: true }).rules).toContain('每一張分開標')
  })

  it('分鏡的請求：第一人稱、能分開描述每個人的服務、只要一張、沒有寫法、MOSS 版面', () => {
    const b = built({ pov: 'first', multi: true, count: 1, writing: null })
    expect(b.rules).toContain('主角不入鏡')
    expect(b.rules).not.toContain('不能分開描述每個人')
    expect(b.task).toContain('畫一張')
    expect(b.writing).toContain('英文自然語言')
    const moss = built({ writing: writingById(P, 'moss') })
    expect(moss.task).toContain('"items"')
    expect(moss.writing).toContain('caption')
    expect(built({ writing: { id: 'mine', name: 'x', instructions: ' 照我的 ', output: 'layout' } }).writing).toContain('照我的')
  })

  it('預處理的請求：沒有寫法時照模式用內建的；玩家改的規則段落照帶；版面壞掉時告訴 AI 要什麼', () => {
    const t = imagePromptTask()
    const build = (o: Record<string, unknown>) => t.build({ mode: 'tags', prompts: P, excerpt: [], ...o } as never, undefined as never) as { rules?: unknown; sections: Array<[string, string]> }
    expect(build({}).sections[0]![1]).toBe(writingById(P, 'danbooru')!.instructions.trim())
    expect(build({ mode: 'sentence' }).sections[0]![1]).toBe(writingById(P, 'english')!.instructions.trim())
    expect(build({}).sections[1]![1]).toBe('角色形象描述：\n')
    const over = sanitizeImagePrompts({ rules: { image_prompt: { role: '我改的' }, storyboard: 5 } })
    expect(build({ prompts: over }).rules).toEqual({ role: '我改的' })
    const layout = t.check('壞掉', { writing: writingById(P, 'moss') } as never, undefined as never)
    expect(layout.ok).toBe(false)
    if (!layout.ok) expect(layout.errors[0]).toContain('caption 與 items')
    expect(t.check('a girl', { mode: 'sentence' } as never, undefined as never)).toMatchObject({ ok: true, value: { positive: 'a girl' } })
  })
})

describe('紀錄的段落與張數（PROMPTS 10.7；0ek-E）', () => {
  it('沒有正文時用摘要當一段；都沒有是空的', () => {
    const g = s4()
    const r = commit(g.game, { narration: undefined })
    expect(reportParagraphs(r)).toEqual(['測試的一幕。'])
    expect(reportParagraphs({ ...r, outcome: { result: 'ok' } } as never)).toEqual([])
  })

  it('照長度算張數：約每 400 字一張、不超過段數與 4 張；固定張數照設定', () => {
    const r = commit(s4().game)
    const len = (text: string) => autoCount({ ...DEFAULT_IMAGE_SETTINGS, auto: { ...DEFAULT_IMAGE_SETTINGS.auto, count: 'length' } }, { ...r, narration: { ...r.narration!, text } })
    expect([len('短'), len('字'.repeat(1200)), len(Array(3).fill('字'.repeat(400)).join('\n')), len(Array(9).fill('字'.repeat(400)).join('\n'))]).toEqual([1, 1, 3, 4])
    expect(autoCount({ ...DEFAULT_IMAGE_SETTINGS, auto: { ...DEFAULT_IMAGE_SETTINGS.auto, count: 2 } }, r)).toBe(2)
  })

  it('太長的段截短再給分鏡', () => {
    const text = numberedParagraphs(['字'.repeat(100_000), '短'])
    expect(text).toContain('……\n[2] 短')
    expect(text.length).toBeLessThan(100_000)
  })
})

describe('版本與存放（PROMPTS 10.6、10.9；DATA 16 節）', () => {
  const meta = (o: Partial<ImageVersionMeta>): ImageVersionMeta => ({ key: 'r:p:npc:a', version: `r:p:npc:a~${o.time ?? 1}`, subject: 'npc:a', current: false, from: 'generate', source: 's', positive: 'p', params: { w: 1, h: 1 }, adult: false, rating: 'general', time: 1, bytes: 10, w: 1, h: 1, mime: 'x', ...o }) as ImageVersionMeta

  it('鍵的形狀：背景、附件認得；帶 ! 的、沒有局的、不認得的是 null', () => {
    expect(parseImageKey('run:bg:d:b:night~5')).toEqual({ run: 'run', type: 'bg', district: 'd', block: 'b', slot: 'night' })
    expect(parseImageKey('run:x:12')).toEqual({ run: 'run', type: 'x' })
    expect([parseImageKey('run:p:npc:a!desc'), parseImageKey(':p:npc:a'), parseImageKey('run:zzz')]).toEqual([null, null, null])
  })

  it('修剪：同一時間的照鍵排；目前的不刪；大小不是數字的當 0', () => {
    const list = [meta({ version: 'k~b', current: true }), meta({ version: 'k~c' }), meta({ version: 'k~a' })]
    expect(pruneVersions(list, 2)).toEqual(['k~a'])
    expect(pruneVersions(list.map((m) => ({ ...m, current: true })), 1)).toEqual([])
    const same = [meta({ version: 'k~a' }), meta({ version: 'k~a' })]
    expect(pruneVersions(same, 1)).toEqual(['k~a'])
    expect(planStorage([meta({ time: 1, bytes: Number.NaN }), meta({ time: 2, bytes: 20 }), meta({ time: 3, bytes: 20, current: true })], 10)).toEqual({ remove: ['r:p:npc:a~1', 'r:p:npc:a~2'], bytes: 20, over: true })
  })

  it('存放沒有 setMeta 時（自己寫的存放）：讀出來改了再存；不在的不寫', async () => {
    const m = new MemoryImageStore()
    const store: ImageStore = { put: (k, d, x) => m.put(k, d, x), get: (k) => m.get(k), list: (p) => m.list(p), remove: (k) => m.remove(k) }
    const add = (time: number, current?: boolean) => addVersion(store, { key: 'r:p:npc:a', data: { time }, time, ...(current ? { current } : {}), maxVersions: 9, capBytes: 1e9, meta: meta({}) })
    const a = await add(5), b = await add(5, true)
    expect(b.meta.version).toBe('r:p:npc:a~6')
    expect((await store.get(a.meta.version))).toMatchObject({ data: { time: 5 }, meta: { current: false } })
    await updateMeta(store, meta({ version: 'gone' }))
    await m.setMeta('gone', meta({ version: 'gone' }))
    expect(m.size).toBe(2)
    expect(await setCurrentVersion(store, 'r:p:npc:a', 'nope')).toBe(false)
    expect(await setCurrentVersion(store, 'r:p:npc:a', a.meta.version)).toBe(true)
    expect(await removeCurrentVersion(store, 'r:p:npc:a')).toEqual({ removed: true, current: b.meta.version })
    expect(await removeCurrentVersion(store, 'r:p:npc:a')).toEqual({ removed: true, current: null })
    expect(await removeCurrentVersion(store, 'r:p:npc:a')).toEqual({ removed: false, current: null })
    expect(await clearCurrent(store, 'r:p:npc:a')).toBe(false)
  })
})

describe('服務的路由（PROMPTS 10.4；不變式 1407）', () => {
  const S = DEFAULT_IMAGE_SETTINGS

  it('建不起來的服務當成接不上（一般與成人都說原因）；換過來源之後照新的建', () => {
    const hub = new ImageHub({ a: { name: 'a', provider: 'fake' } })
    let broken = true
    hub.factories.fake = (source) => { if (broken) throw new Error('設定壞了'); return new FakeImageProvider({ source, caps: { adult: false } }) }
    expect(hub.caps('a')).toBeNull()
    expect(hub.resolve(S, 'general')).toMatchObject({ ok: false })
    expect(hub.any(S)).toBe(false)
    broken = false
    expect(hub.caps('a')).toMatchObject({ adult: false, promptMode: 'tags' })
    // 一般的沒選：用第一個接得上的；成人的一定要玩家選、而且要收成人內容
    expect(hub.resolve(S, 'general')).toMatchObject({ ok: true, name: 'a' })
    expect(hub.resolve(S, 'adult').ok).toBe(false)
    expect(hub.resolve({ ...S, route: { adult: 'a' } }, 'adult').ok).toBe(false)
    expect(hub.resolve({ ...S, route: { general: 'x', scene: 'a' } }, 'general', 'scene')).toMatchObject({ ok: true, name: 'a' })
    hub.setSources({ b: { name: 'b', provider: 'fake' } })
    expect([hub.caps('a'), hub.firstUsable()]).toEqual([null, 'b'])
    hub.setSources({})
    expect(hub.resolve(S, 'general')).toMatchObject({ ok: false })
  })

  it('給服務的錯誤分類照帶（假的服務；真的服務在 ui/src/ai/image）', async () => {
    const p = new FakeImageProvider({ script: [() => ({ error: { kind: 'auth' } })] })
    await expect(p.render({ positive: '', params: { w: 1, h: 1 }, adult: false }, { signal: new AbortController().signal } as never)).rejects.toBeInstanceOf(AiError)
    const ac = new AbortController()
    ac.abort()
    await expect(p.render({ positive: '', params: { w: 1, h: 1 }, adult: false }, { signal: ac.signal } as never)).rejects.toMatchObject({ kind: 'cancel' })
    expect(new FakeProvider().requests).toEqual([])
  })
})
