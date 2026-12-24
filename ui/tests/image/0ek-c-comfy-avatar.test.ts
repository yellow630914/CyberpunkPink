// 驗收測試：dev/work/0ek-c.md（cpp-ui）。0ek-12：ComfyUI 設定組補固定前綴、負面、寬高、LoRA 觸發詞、輸出節點（J4）；
// 0ek-13：小頭像 PortraitAvatar（G1，用在隊伍、人物、關係、名冊清單；隊員的角色卡也有立繪框）。
// ComfyUI 全用注入的 fetch；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查。不變式（待編號）見 dev/work/0ek-c.md 第三節。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ImageRequest, ImageSource } from '@engine/src'
import {
  buildComfyGraph, comfyCaps, defaultComfyProfile, fullNegative, fullPrompt, importComfyWorkflow, makeImageProviders, patchComfyProfile, pickOutput, profileProblems,
  promptPrefix, sanitizeComfyProfile, sanitizeComfyOptions, comfyOptionsOf,
} from '../../src/ai/image'
import type { ComfyInput, ComfyProfile } from '../../src/ai/image'
import { avatarGlyph, avatarSubject } from '../../src/lib/avatarView'
import PortraitAvatar from '../../src/components/image/PortraitAvatar.vue'
import PartyRow from '../../src/components/PartyRow.vue'
import ComfyPanel from '../../src/components/image/ComfyPanel.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const prof = (over: Partial<ComfyProfile> = {}): ComfyProfile => ({ ...defaultComfyProfile('p'), checkpoint: 'sd15.safetensors', ...over })
const input = (over: Partial<ComfyInput> = {}): ComfyInput => ({ positive: 'a girl', negative: 'bad', w: 512, h: 768, seed: 7, steps: 20, cfg: 6, sampler: 'euler', scheduler: 'karras', denoise: 0.6, ...over })
const byClass = (g: Rec, c: string): Rec[] => Object.values(g).filter((n: Rec) => n.class_type === c) as Rec[]
const texts = (g: Rec): string[] => byClass(g, 'CLIPTextEncode').map((n) => n.inputs.text as string)

describe('J4：設定組的新欄位（清理）', () => {
  it('前綴、負面、觸發詞去頭尾空白並限長；沒填是空字串；舊的設定組讀回來補預設', () => {
    const p = sanitizeComfyProfile({ name: 'a', prefix: '  masterpiece  ', negative: ` ${'x'.repeat(5000)} `, loras: [{ name: 'l', strength: 1, on: true, trigger: ` @sky ${'t'.repeat(400)} ` }, { name: 'm', strength: 1, on: true }] })!
    expect(p.prefix).toBe('masterpiece')
    expect(p.negative.length).toBe(2000)
    expect(p.loras[0]!.trigger!.length).toBe(300)
    expect(p.loras[0]!.trigger!.startsWith('@sky')).toBe(true)
    expect('trigger' in p.loras[1]!).toBe(false)
    const old = sanitizeComfyProfile({ name: 'old', checkpoint: 'x' })!
    expect([old.prefix, old.negative, old.width, old.height, old.sceneWidth, old.sceneHeight, old.outputNode]).toEqual(['', '', 0, 0, 0, 0, ''])
  })

  it('寬高：兩個都有才收、夾進 64～4096、取 8 的倍數（MOSS 取 16）；缺一邊或亂填是沒設', () => {
    expect(sanitizeComfyProfile({ name: 'a', width: 830, height: 1210 })).toMatchObject({ width: 832, height: 1208 })
    expect(sanitizeComfyProfile({ name: 'a', width: 10, height: 99999 })).toMatchObject({ width: 64, height: 4096 })
    expect(sanitizeComfyProfile({ name: 'a', mode: 'moss', width: 1000, height: 1530 })).toMatchObject({ width: 1008, height: 1536 })
    for (const bad of [{ width: 800 }, { height: 800 }, { width: 'a', height: 'b' }, { width: -1, height: 800 }, { width: NaN, height: 800 }]) expect(sanitizeComfyProfile({ name: 'a', ...bad })).toMatchObject({ width: 0, height: 0 })
  })

  it('輸出節點去空白、限長；整份 options 的存取不丟欄位', () => {
    const o = sanitizeComfyOptions({ profiles: [{ name: 'a', mode: 'custom', outputNode: ' 57 ', prefix: 'p', negative: 'n', width: 832, height: 1216 }], active: 'a' })
    expect(o.profiles[0]).toMatchObject({ outputNode: '57', prefix: 'p', negative: 'n', width: 832, height: 1216 })
    expect(comfyOptionsOf({ options: JSON.parse(JSON.stringify(o)) }).profiles[0]).toEqual(o.profiles[0])
    expect(patchComfyProfile(o, 'a', { prefix: ' q ' }).profiles[0]!.prefix).toBe('q')
  })
})

describe('J4：固定前綴與觸發詞接進提示詞', () => {
  it('前綴＋開著的 LoRA 的觸發詞；關掉的、沒名字的不加；逗號不重複', () => {
    const p = prof({ prefix: 'masterpiece, ', loras: [{ name: 'a', strength: 1, on: true, trigger: '@sky, ' }, { name: 'b', strength: 1, on: false, trigger: 'off' }, { name: '', strength: 1, on: true, trigger: 'noname' }] })
    expect(promptPrefix(p)).toBe('masterpiece, @sky')
    expect(fullPrompt(p, 'a girl')).toBe('masterpiece, @sky, a girl')
    expect(fullPrompt(prof(), 'a girl')).toBe('a girl')
  })

  it('Checkpoint 與自訂流程的正向提示詞都是前綴＋遊戲的（原樣，不改寫）', () => {
    const p = prof({ prefix: 'best quality' })
    expect(texts(buildComfyGraph(p, input()))[0]).toBe('best quality, a girl')
    const wf = JSON.stringify({ 1: { class_type: 'CLIPTextEncode', inputs: { text: '%prompt%' } }, 2: { class_type: 'CLIPTextEncode', inputs: { text: '%negative%' } } })
    const g = buildComfyGraph(prof({ mode: 'custom', workflow: wf, prefix: 'best quality', negative: 'blurry' }), input())
    expect(texts(g)).toEqual(['best quality, a girl', 'blurry, bad'])
  })

  it('MOSS：前綴接在版面的描述前面，不接在 JSON 前面；高解析的第二遍也有', () => {
    const p = prof({ mode: 'moss', unet: 'u', clip: 'c', vae: 'v', prefix: 'best quality', loras: [{ name: 'l', strength: 1, on: true, trigger: '@sky' }], hires: { on: true, scale: 2, steps: 10, denoise: 0.5, method: 'bilinear' } })
    const g = buildComfyGraph(p, input({ positive: 'a girl standing', w: 1024, h: 1536 }))
    const positives = texts(g).filter((t) => t.startsWith('{'))
    expect(positives.length).toBe(2)
    for (const t of positives) expect(JSON.parse(t).summary.caption.startsWith('best quality, @sky, ')).toBe(true)
  })
})

describe('J4：負面提示詞', () => {
  it('這一組的負面在前、遊戲的在後；一樣的只留一段；兩邊都空是空字串', () => {
    expect(fullNegative(prof({ negative: 'worst quality' }), 'bad hands')).toBe('worst quality, bad hands')
    expect(fullNegative(prof({ negative: 'same' }), 'same')).toBe('same')
    expect(fullNegative(prof(), 'bad hands')).toBe('bad hands')
    expect(fullNegative(prof({ negative: 'x,' }), undefined)).toBe('x')
    expect(fullNegative(prof(), undefined)).toBe('')
  })

  it('送進圖裡的負面編碼節點；MOSS 再接上版面專屬的負面', () => {
    expect(texts(buildComfyGraph(prof({ negative: 'blurry' }), input()))[1]).toBe('blurry, bad')
    const m = prof({ mode: 'moss', unet: 'u', clip: 'c', vae: 'v', negative: 'blurry' })
    const g = buildComfyGraph(m, input({ positive: JSON.stringify({ caption: 'a girl', items: [], negative: 'gloves' }), w: 1024, h: 1536 }))
    expect(texts(g).find((t) => !t.startsWith('{'))).toBe('blurry, bad, gloves')
  })
})

// 0ek-U（使用者 2026-12-12）：設定組的寬高分立繪（width、height）與插圖（sceneWidth、sceneHeight）兩組；能力表照圖的種類給尺寸（kindSizes）
describe('J4：寬高變成能力表的固定尺寸（立繪、插圖各一組）', () => {
  it('設了寬高：Checkpoint、UNet、MOSS 設了的那一種只有這一個尺寸；沒設照原本的範圍', () => {
    expect(comfyCaps(prof()).sizes).toEqual({ min: 64, max: 4096, step: 8 })
    expect(comfyCaps(prof()).kindSizes).toBeUndefined()
    const both = comfyCaps(prof({ width: 832, height: 1216, sceneWidth: 1216, sceneHeight: 832 }))
    expect(both.sizes).toEqual({ min: 64, max: 4096, step: 8 })
    expect(both.kindSizes).toEqual({ portrait: { fixed: [{ w: 832, h: 1216 }] }, scene: { fixed: [{ w: 1216, h: 832 }] } })
    // 只設立繪：插圖那一種沒有 kindSizes（照範圍）
    expect(comfyCaps(prof({ width: 832, height: 1216 })).kindSizes).toEqual({ portrait: { fixed: [{ w: 832, h: 1216 }] } })
    expect(comfyCaps(prof({ sceneWidth: 1216, sceneHeight: 832 })).kindSizes).toEqual({ scene: { fixed: [{ w: 1216, h: 832 }] } })
    expect(comfyCaps(prof({ mode: 'moss', width: 1024, height: 1536 })).kindSizes).toEqual({ portrait: { fixed: [{ w: 1024, h: 1536 }] } })
    expect(comfyCaps(prof({ mode: 'moss' })).sizes).toEqual({ min: 64, max: 4096, step: 16 })
  })

  it('自訂流程：有 %width% 與 %height% 才用設定組的尺寸；寫死尺寸的流程照它的；兩邊都沒有就是範圍', () => {
    const ph = JSON.stringify({ 1: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } } })
    const lit = JSON.stringify({ 1: { class_type: 'EmptyLatentImage', inputs: { width: 640, height: 960, batch_size: 1 } } })
    expect(comfyCaps(prof({ mode: 'custom', workflow: ph, width: 832, height: 1216, sceneWidth: 1216, sceneHeight: 832 })).kindSizes).toEqual({ portrait: { fixed: [{ w: 832, h: 1216 }] }, scene: { fixed: [{ w: 1216, h: 832 }] } })
    expect(comfyCaps(prof({ mode: 'custom', workflow: ph })).sizes).toEqual({ min: 64, max: 4096, step: 8 })
    expect(comfyCaps(prof({ mode: 'custom', workflow: ph })).kindSizes).toBeUndefined()
    // 寫死尺寸的流程：兩種圖都照它（不分立繪、插圖）
    const fixed = comfyCaps(prof({ mode: 'custom', workflow: lit, width: 832, height: 1216 }))
    expect(fixed.sizes).toEqual({ fixed: [{ w: 640, h: 960 }] })
    expect(fixed.kindSizes).toBeUndefined()
  })
})

describe('J4：輸出節點與挑成品圖', () => {
  const out = (f: string, type = 'output') => ({ images: [{ filename: f, subfolder: '', type }] })
  it('指定的節點有圖就用它；沒指定拿有存檔的最後一個，不是第一個', () => {
    const outputs = { 10: out('before-face.png'), 57: out('mid.png'), 154: out('done.png'), 200: out('preview.png', 'temp') }
    expect(pickOutput(outputs, '10')!.filename).toBe('before-face.png')
    expect(pickOutput(outputs)!.filename).toBe('done.png')
    expect(pickOutput(outputs, '999')!.filename).toBe('done.png')
    expect(pickOutput(outputs, '200')!.filename).toBe('preview.png')
  })
  it('只有暫存（PreviewImage）時拿最後一個有圖的；什麼都沒有是 null', () => {
    expect(pickOutput({ 1: out('a.png', 'temp'), 2: out('b.png', 'temp') })!.filename).toBe('b.png')
    expect(pickOutput({ 1: {} })).toBeNull()
    expect(pickOutput(undefined)).toBeNull()
  })

  it('整條流程：自訂流程的設定組指定了輸出節點，送出後拿那個節點的圖', async () => {
    const wf = JSON.stringify({ 1: { class_type: 'SaveImage', inputs: { images: ['2', 0], filename_prefix: 'a' } }, 2: { class_type: 'SaveImage', inputs: { images: ['3', 0], filename_prefix: 'b' } } })
    const viewed: string[] = []
    const f = (async (u: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(typeof u === 'string' ? u : u instanceof URL ? u.href : u.url)
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } })
      if (url.pathname === '/object_info') return json({})
      if (url.pathname === '/prompt' && init?.method === 'POST') return json({ prompt_id: 'pid' })
      if (url.pathname === '/history/pid') return json({ pid: { status: { status_str: 'success', completed: true }, outputs: { 1: { images: [{ filename: 'first.png', subfolder: '', type: 'output' }] }, 2: { images: [{ filename: 'second.png', subfolder: '', type: 'output' }] } } } })
      if (url.pathname === '/view') { viewed.push(url.searchParams.get('filename')!); return new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } }) }
      return new Response('no', { status: 404 })
    }) as typeof fetch
    const mk = (outputNode: string): ImageSource => ({ name: 'l', provider: 'comfyui', options: { profiles: [prof({ mode: 'custom', workflow: wf, outputNode })], active: 'p' } })
    const req: ImageRequest = { positive: 'x', params: { w: 512, h: 512 }, adult: false }
    for (const [node, want] of [['1', 'first.png'], ['', 'second.png']] as const) {
      viewed.length = 0
      await makeImageProviders({ fetch: f, sleep: async () => {}, pollMs: 1 }).comfyui!(mk(node)).render(req, { signal: new AbortController().signal })
      expect(viewed).toEqual([want])
    }
  })

  it('設定頁的提醒：指定的節點不在工作流程裡', () => {
    const wf = JSON.stringify({ 1: { class_type: 'SaveImage', inputs: {} } })
    expect(profileProblems(prof({ mode: 'custom', workflow: wf, outputNode: '1' }))).toEqual([])
    expect(profileProblems(prof({ mode: 'custom', workflow: wf, outputNode: '9' })).join()).toContain('9')
  })
})

describe('J4：匯入帶進負面與尺寸', () => {
  const WF = {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'x.safetensors' } },
    2: { class_type: 'CLIPTextEncode', inputs: { text: 'a cat', clip: ['1', 1] } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: 'lowres, bad anatomy', clip: ['1', 1] } },
    4: { class_type: 'EmptyLatentImage', inputs: { width: 832, height: 1216, batch_size: 1 } },
    5: { class_type: 'KSampler', inputs: { model: ['1', 0], seed: 1, steps: 20, cfg: 6, sampler_name: 'euler', scheduler: 'normal', positive: ['2', 0], negative: ['3', 0], latent_image: ['4', 0], denoise: 1 } },
    6: { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    7: { class_type: 'SaveImage', inputs: { images: ['6', 0] } },
  }
  it('轉成設定組：負面與尺寸帶進來；提示詞不帶', () => {
    const r = importComfyWorkflow(JSON.stringify(WF))
    expect(r.profile).toMatchObject({ negative: 'lowres, bad anatomy', width: 832, height: 1216, prefix: '' })
    expect(JSON.stringify(r.profile)).not.toContain('a cat')
  })
  it('存成自訂流程：負面文字換成佔位之後要留在設定組的負面欄；尺寸不固定', () => {
    const r = importComfyWorkflow(JSON.stringify(WF))
    expect(r.custom).toMatchObject({ mode: 'custom', negative: 'lowres, bad anatomy', width: 0, height: 0 })
    expect(r.custom!.workflow).toContain('%negative%')
  })
  it('負面已經是佔位時不當成文字', () => {
    const wf = { ...WF, 3: { class_type: 'CLIPTextEncode', inputs: { text: '%negative%', clip: ['1', 1] } } }
    expect(importComfyWorkflow(JSON.stringify(wf)).profile!.negative).toBe('')
  })
})

describe('J4：設定頁', () => {
  it('舊的設定組只有一組寬高（兩種圖共用）：讀進來插圖那一組照它補；新的有自己的欄位就照它的（0 是沒設）', () => {
    expect(sanitizeComfyProfile({ name: 'a', width: 832, height: 1216 })).toMatchObject({ width: 832, height: 1216, sceneWidth: 832, sceneHeight: 1216 })
    expect(sanitizeComfyProfile({ name: 'a', width: 832, height: 1216, sceneWidth: 0, sceneHeight: 0 })).toMatchObject({ width: 832, height: 1216, sceneWidth: 0, sceneHeight: 0 })
    expect(sanitizeComfyProfile({ name: 'a', width: 832, height: 1216, sceneWidth: 1210, sceneHeight: 830 })).toMatchObject({ sceneWidth: 1208, sceneHeight: 832 })
    expect(sanitizeComfyProfile({ name: 'a', mode: 'moss', sceneWidth: 1000, sceneHeight: 1530 })).toMatchObject({ width: 0, sceneWidth: 1008, sceneHeight: 1536 })
    // 缺一邊算沒設
    expect(sanitizeComfyProfile({ name: 'a', sceneWidth: 800 })).toMatchObject({ sceneWidth: 0, sceneHeight: 0 })
  })

  it('畫出前綴、負面、寬高、尺寸預設、LoRA 的觸發詞；自訂流程才有輸出節點', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await router.push('/'); await router.isReady()
    const html = async (p: Partial<ComfyProfile>) => {
      const app = createSSRApp(ComfyPanel as Component, { source: { name: 'l', provider: 'comfyui', options: { profiles: [prof({ prefix: 'PFX', negative: 'NEG', width: 832, height: 1216, loras: [{ name: 'lo', strength: 1, on: true, trigger: 'TRG' }], ...p })], active: 'p' } } satisfies ImageSource })
      app.use(pinia); app.use(router)
      return renderToString(app)
    }
    const h = await html({})
    for (const k of ['data-comfy-prefix', 'data-comfy-negative', 'data-comfy-width', 'data-comfy-height', 'data-comfy-scene-width', 'data-comfy-scene-height', 'data-comfy-sizes', 'data-comfy-trigger']) expect(h).toContain(k)
    expect(h).toContain('data-comfy-size-kind="portrait"')
    expect(h).toContain('data-comfy-size-kind="scene"')
    for (const v of ['PFX', 'NEG', 'TRG', 'value="832"', 'value="1216"']) expect(h).toContain(v)
    expect(h).not.toContain('data-comfy-output-node')
    expect(await html({ mode: 'custom', workflow: '{}', outputNode: '57', loras: [] })).toContain('data-comfy-output-node')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------------------------

describe('G1：小頭像的整理', () => {
  it('沒有圖時用名字的第一個字（照碼位取）；空名字是「？」；主體：主角是 player，其他都是 npc', () => {
    expect(avatarGlyph('阿梅')).toBe('阿')
    expect(avatarGlyph('  Rin ')).toBe('R')
    expect(avatarGlyph('𠮷野')).toBe('𠮷')
    expect(avatarGlyph('')).toBe('？')
    expect(avatarGlyph(undefined)).toBe('？')
    expect(avatarSubject('a')).toEqual({ kind: 'npc', id: 'a' })
    expect(avatarSubject('pc1', true)).toEqual({ kind: 'player', id: 'pc1' })
  })
})

describe('G1：小頭像元件與用到它的清單', () => {
  const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } }
  let pinia: ReturnType<typeof createPinia>
  beforeEach(() => { vi.stubGlobal('localStorage', mem()); vi.stubGlobal('document', { documentElement: { dataset: {} } }); pinia = createPinia(); setActivePinia(pinia) })
  const render = async (comp: Component, props: Rec) => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await router.push('/'); await router.isReady()
    const app = createSSRApp(comp, props)
    app.use(pinia); app.use(router)
    return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
  }

  it('還沒有立繪：顯示名字第一個字，不生圖（不排任何工作）', async () => {
    const { useEngine } = await import('../../src/stores/engine')
    const e = useEngine()
    const h = await render(PortraitAvatar, { subject: { kind: 'npc', id: 'npc_x' }, name: '小麥', size: 'lg' })
    expect(h).toContain('data-avatar="npc_x"')
    expect(h).toContain('pav-lg')
    expect(h).toContain('>小<')
    expect(h).not.toContain('<img')
    expect(h).not.toContain('data-has-image')
    expect(e.images.jobsFor({ key: e.images.portraitKey({ kind: 'npc', id: 'npc_x' }) })).toEqual([])
  })

  it('隊伍的一列：用小頭像（主角是 player 的主體）', async () => {
    const m = { id: 'pc1', name: '雨', role: '', sink: 0, hp: [10, 10] as [number, number], load: [0, 10] as [number, number], afterglow: 0, me: true }
    const h = await render(PartyRow, { m })
    expect(h).toContain('data-avatar="pc1"')
    expect(h).toContain('>雨<')
  })

  it('清單與詳情、名冊都改用小頭像，不再有手寫的名字第一個字；名冊的隊員卡有立繪框的開關（原始碼）', async () => {
    const files = import.meta.glob(['../../src/dialogs/RelationsDialog.vue', '../../src/dialogs/RosterDialog.vue', '../../src/components/people/PersonRow.vue', '../../src/components/PartyRow.vue'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    expect(Object.keys(files).length).toBe(4)
    for (const [f, src] of Object.entries(files)) {
      expect(src, f).toContain('PortraitAvatar')
      expect(src, f).not.toMatch(/\.name\.slice\(0, 1\)/)
    }
    const roster = Object.entries(files).find(([f]) => f.endsWith('RosterDialog.vue'))![1]
    expect(roster).toContain('data-portrait')
    expect(roster).toContain('PortraitFrame')
  })

  it('小頭像沒有任何規則：不碰引擎的規則、不寫死色碼', async () => {
    const files = import.meta.glob(['../../src/components/image/PortraitAvatar.vue', '../../src/lib/avatarView.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    for (const [f, src] of Object.entries(files)) {
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(src, f).not.toMatch(/\.portrait\(|\.illustrate\(|\.redraw\(/)
    }
  })
})
