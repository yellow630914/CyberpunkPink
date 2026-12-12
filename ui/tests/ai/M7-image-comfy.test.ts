// 驗收測試：dev/work/M7-image-comfy.md（第 39 張；cpp-ui）。ComfyUI 的設定組、能力表、工作流程圖、佔位、送出前檢查、錯誤翻譯、匯入、
// 完整流程（upload → prompt → history → view）與設定頁。全用注入的 fetch，不連真的 ComfyUI；畫面用伺服器端渲染轉成 HTML 檢查。
// 已搬到 ui/tests/ai/（工單完成）。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { AiError, normalizeCaps, sanitizeImageSources } from '@engine/src'
import type { ImageRequest, ImageSource } from '@engine/src'
import {
  COMFY_PLACEHOLDERS, IMAGE_PROVIDERS, addComfyProfile, buildComfyGraph, checkGraph, comfyCaps, comfyOptionsOf, defaultComfyProfile, describeCheck, duplicateComfyProfile,
  explainComfyError, importComfyWorkflow, loadComfyInfo, makeImageProviders, parseObjectInfo, patchComfyProfile, placeholdersIn, profileProblems, removeComfyProfile,
  renameComfyProfile, sanitizeComfyOptions, selectComfyProfile,
} from '../../src/ai/image'
import type { ComfyInput, ComfyProfile } from '../../src/ai/image'
import { useEngine } from '../../src/stores/engine'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const prof = (over: Partial<ComfyProfile> = {}): ComfyProfile => ({ ...defaultComfyProfile('p'), checkpoint: 'sd15.safetensors', ...over })
const input = (over: Partial<ComfyInput> = {}): ComfyInput => ({ positive: 'pos', negative: 'neg', w: 512, h: 768, seed: 7, steps: 20, cfg: 6, sampler: 'euler', scheduler: 'karras', denoise: 0.6, ...over })
const classes = (g: Rec): string[] => Object.values(g).map((n: Rec) => n.class_type)
const byClass = (g: Rec, c: string): Rec[] => Object.values(g).filter((n: Rec) => n.class_type === c) as Rec[]

// ---- 假的 fetch ----
interface Call { url: string; path: string; method: string; body: Rec; form: FormData | null; headers: Headers }
type Reply = (() => Response) | Error
const ok = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const png = () => new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6]), { status: 200, headers: { 'content-type': 'image/png' } })

/** 照路徑回答（同一條路徑可以給多個回答，依序用，最後一個重複）。 */
function server(routes: Record<string, Reply[]>) {
  const calls: Call[] = []
  const seen: Record<string, number> = {}
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const u = new URL(url)
    const key = `${init?.method ?? 'GET'} ${u.pathname}`
    const body = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : {}
    const form = init?.body instanceof FormData ? init.body : null
    const headers = new Headers()
    for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, string>)) headers.set(k, String(v))
    calls.push({ url, path: key, method: init?.method ?? 'GET', body, form, headers })
    if (init?.signal?.aborted) throw new DOMException('aborted', 'AbortError')
    const list = Object.entries(routes).find(([k]) => key === k || key.startsWith(`${k}/`))?.[1]
    if (!list) return new Response('no route', { status: 404 })
    const n = (seen[key] = (seen[key] ?? 0) + 1)
    const r = list[Math.min(n - 1, list.length - 1)]!
    if (r instanceof Error) throw r
    return r()
  }
  return { fetch: f as typeof fetch, calls, paths: () => calls.map((c) => c.path) }
}

const INFO = {
  CheckpointLoaderSimple: { input: { required: { ckpt_name: [['sd15.safetensors', 'xl.safetensors']] } } },
  UNETLoader: { input: { required: { unet_name: [['flux.safetensors']], weight_dtype: [['default', 'fp8_e4m3fn']] } } },
  CLIPLoader: { input: { required: { clip_name: [['t5.safetensors']], type: [['stable_diffusion', 'flux']] } } },
  DualCLIPLoader: { input: { required: { clip_name1: [['clip_l.safetensors']], clip_name2: [['t5.safetensors']], type: [['flux']] } } },
  VAELoader: { input: { required: { vae_name: [['ae.safetensors']] } } },
  LoraLoader: { input: { required: { lora_name: ['COMBO', { options: ['a.safetensors', 'b.safetensors'] }] } } },
  KSampler: { input: { required: { sampler_name: [['euler', 'euler_ancestral', 'dpmpp_2m']], scheduler: [['normal', 'karras', 'simple']] } } },
  LatentUpscaleBy: { input: { required: { upscale_method: [['nearest-exact', 'bicubic']] } } },
  CLIPTextEncode: {}, EmptyLatentImage: {}, VAEDecode: {}, VAEEncode: {}, PreviewImage: {}, SaveImage: {}, LoadImage: { input: { required: { image: [['old.png']] } } }, ImageScale: {}, ImageToMask: {}, SetLatentNoiseMask: {},
}
const HIST_DONE = (id: string) => ok({ [id]: { status: { status_str: 'success', completed: true, messages: [] }, outputs: { 9: { images: [{ filename: 'out_00001_.png', subfolder: '', type: 'temp' }] } } } })

const baseSource = (over: Partial<ImageSource> = {}, p: Partial<ComfyProfile> = {}): ImageSource => ({ name: 'local', provider: 'comfyui', options: { profiles: [prof(p)], active: 'p' }, ...over })
const REQ = (over: Partial<ImageRequest> = {}): ImageRequest => ({ positive: 'a girl', negative: 'bad', params: { w: 512, h: 768, steps: 20, cfg: 6, sampler: 'euler', scheduler: 'karras' }, adult: false, ...over })
const run = (source: ImageSource, fx: ReturnType<typeof server>, req: ImageRequest, extra: Rec = {}) => {
  const provider = makeImageProviders({ fetch: fx.fetch, sleep: async () => {}, pollMs: 1, timeoutMs: 20, ...extra }).comfyui!(source)
  const ac = new AbortController()
  return { provider, ac, promise: provider.render(req, { signal: ac.signal, load: async (ref) => ({ data: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), mime: `image/png${ref.key ? '' : ''}` }), ...(extra.o ?? {}) }) }
}
const failsWith = async (p: Promise<unknown>) => { try { await p } catch (e) { return e as AiError } throw new Error('應該要失敗') }

// ================= 設定組 =================

describe('設定組：清理與清單操作', () => {
  it('壞的、缺的欄位補預設，數字夾範圍，名字重複的丟掉，最多 12 組，沒有任何一組時給一組預設', () => {
    expect(sanitizeComfyOptions(null).profiles).toHaveLength(1)
    const o = sanitizeComfyOptions({ active: '不存在', profiles: [{ name: ' a ', mode: 'xx', defaults: { steps: 9999, cfg: -5 }, hires: { on: true, scale: 99 }, loras: [{ name: 'l', strength: 99 }, { name: '' }, { name: 'm', on: false }] }, { name: 'a' }, { name: '' }, 5] })
    expect(o.profiles.map((p) => p.name)).toEqual(['a'])
    expect(o.active).toBe('a')
    const p = o.profiles[0]!
    expect(p.mode).toBe('checkpoint')
    expect(p.defaults.steps).toBe(150)
    expect(p.defaults.cfg).toBe(0)
    expect(p.hires.scale).toBe(4)
    expect(p.loras).toEqual([{ name: 'l', strength: 4, on: true }, { name: 'm', strength: 1, on: false }])
    const many = sanitizeComfyOptions({ profiles: Array.from({ length: 20 }, (_, i) => ({ name: `n${i}` })) })
    expect(many.profiles).toHaveLength(12)
  })

  it('新增、複製、改名、刪除、切換；至少留一組；撞名不改', () => {
    let o = comfyOptionsOf({})
    const first = o.profiles[0]!.name
    let r = addComfyProfile(o)
    expect(r.error).toBeNull()
    o = r.options
    expect(o.profiles).toHaveLength(2)
    expect(o.active).toBe(o.profiles[1]!.name)
    r = duplicateComfyProfile(o, first)
    o = r.options
    expect(o.profiles).toHaveLength(3)
    expect(o.profiles[2]!.name).toContain('複本')
    expect(renameComfyProfile(o, first, o.profiles[1]!.name).error).toContain('已經有')
    expect(renameComfyProfile(o, first, ' ').error).toBeTruthy()
    o = renameComfyProfile(o, o.active, '寫實').options
    expect(o.active).toBe('寫實')
    o = selectComfyProfile(o, first)
    expect(o.active).toBe(first)
    o = removeComfyProfile(o, first).options
    expect(o.profiles.some((p) => p.name === first)).toBe(false)
    expect(o.profiles.some((p) => p.name === o.active)).toBe(true)
    let one = comfyOptionsOf({})
    expect(removeComfyProfile(one, one.profiles[0]!.name).error).toContain('至少')
    for (let i = 0; i < 11; i++) one = addComfyProfile(one).options
    expect(addComfyProfile(one).error).toContain('12')
  })

  it('patch：清理過再存；選項過 sanitizeImageSources 之後還在（引擎不丟 options）', () => {
    const o = patchComfyProfile(comfyOptionsOf({}), comfyOptionsOf({}).profiles[0]!.name, { checkpoint: ' x.safetensors ', hires: { on: true, scale: 2, steps: 10, denoise: 0.4, method: 'bicubic' } })
    expect(o.profiles[0]!.checkpoint).toBe('x.safetensors')
    const back = sanitizeImageSources([{ name: 'c', provider: 'comfyui', options: o }])
    expect(comfyOptionsOf(back.c!).profiles[0]!.hires.on).toBe(true)
  })

  it('profileProblems：沒選模型、自訂流程壞掉都提醒', () => {
    expect(profileProblems(defaultComfyProfile())).toContain('還沒選 checkpoint。')
    expect(profileProblems(prof({ mode: 'unet' }))).toHaveLength(3)
    expect(profileProblems(prof({ mode: 'custom', workflow: '' }))).toEqual(['還沒貼上工作流程。'])
    expect(profileProblems(prof({ mode: 'custom', workflow: '{壞的' }))[0]).toContain('JSON')
    expect(profileProblems(prof())).toEqual([])
  })
})

// ================= 能力表 =================

describe('能力表照設定組算', () => {
  it('Checkpoint 與 UNet：全開、成人可以、同時 1 張、標籤；預設的取樣器不在內建清單也會補進去', () => {
    for (const mode of ['checkpoint', 'unet'] as const) {
      const c = normalizeCaps(comfyCaps(prof({ mode, defaults: { steps: 20, cfg: 5, sampler: 'new_sampler', scheduler: 'karras' } })))
      expect(c).toMatchObject({ negative: true, seed: true, img2img: true, inpaint: true, adult: true, maxConcurrent: 1, promptMode: 'tags', references: 0, multiChar: false })
      expect(c.samplers).toContain('new_sampler')
      expect(c.sizes).toEqual({ min: 64, max: 4096, step: 8 })
    }
  })

  it('自訂流程：有 %image% 才算圖生圖、有 %mask% 才算局部重繪；沒有的欄位不支援', () => {
    const none = comfyCaps(prof({ mode: 'custom', workflow: '{"1":{"class_type":"X","inputs":{"t":"%prompt%"}}}' }))
    expect(none).toMatchObject({ negative: false, seed: false, img2img: false, inpaint: false })
    expect(none.steps).toBeUndefined()
    expect(none.samplers).toBeUndefined()
    const all = comfyCaps(prof({ mode: 'custom', workflow: JSON.stringify({ 1: { class_type: 'X', inputs: { a: '%negative%', b: '%seed%', c: '%steps%', d: '%scale%', e: '%sampler%', f: '%scheduler%', g: '%image%', h: '%mask%', w: '%width%', hh: '%height%' } } }) }))
    expect(all).toMatchObject({ negative: true, seed: true, img2img: true, inpaint: true })
    expect(all.steps).toBeTruthy(); expect(all.cfg).toBeTruthy(); expect(all.samplers).toBeTruthy(); expect(all.schedulers).toBeTruthy()
    expect(all.sizes).toEqual({ min: 64, max: 4096, step: 8 })
  })

  it('自訂流程沒有 %width%／%height%：照流程裡寫死的尺寸（找得到才算）', () => {
    const wf = JSON.stringify({ 1: { class_type: 'EmptyLatentImage', inputs: { width: 832, height: 1216, batch_size: 1 } } })
    expect(comfyCaps(prof({ mode: 'custom', workflow: wf })).sizes).toEqual({ fixed: [{ w: 832, h: 1216 }] })
    expect(comfyCaps(prof({ mode: 'custom', workflow: '{"1":{"class_type":"X","inputs":{}}}' })).sizes).toEqual({ min: 64, max: 4096, step: 8 })
  })

  it('服務註冊：comfyui 在 IMAGE_PROVIDERS 裡，能力表照 source 的設定組', () => {
    expect(IMAGE_PROVIDERS.comfyui).toBeTypeOf('function')
    const s = baseSource({}, { mode: 'custom', workflow: '{"1":{"class_type":"X","inputs":{"i":"%image%"}}}' })
    expect(IMAGE_PROVIDERS.comfyui!(s).caps.img2img).toBe(true)
    expect(IMAGE_PROVIDERS.comfyui!(baseSource({}, { mode: 'custom', workflow: '{}' })).caps.img2img).toBe(false)
  })
})

// ================= 組圖 =================

describe('內建模式的圖', () => {
  it('Checkpoint 文生圖：載入→兩個文字編碼→空的潛空間→取樣→解碼→預覽；提示詞原樣', () => {
    const odd = '  <<任何東西>> (masterpiece:1.2), 日本語, \\n "引號" '
    const g = buildComfyGraph(prof(), input({ positive: odd, negative: '' }))
    expect(classes(g)).toEqual(['CheckpointLoaderSimple', 'CLIPTextEncode', 'CLIPTextEncode', 'EmptyLatentImage', 'KSampler', 'VAEDecode', 'PreviewImage'])
    expect(byClass(g, 'CLIPTextEncode')[0]!.inputs.text).toBe(odd)
    expect(byClass(g, 'CLIPTextEncode')[1]!.inputs.text).toBe('')
    expect(byClass(g, 'CheckpointLoaderSimple')[0]!.inputs.ckpt_name).toBe('sd15.safetensors')
    expect(byClass(g, 'EmptyLatentImage')[0]!.inputs).toMatchObject({ width: 512, height: 768 })
    expect(byClass(g, 'KSampler')[0]!.inputs).toMatchObject({ seed: 7, steps: 20, cfg: 6, sampler_name: 'euler', scheduler: 'karras', denoise: 1 })
  })

  it('UNet 分開載入：一個文字編碼器用 CLIPLoader，兩個用 DualCLIPLoader；VAE 另外載入', () => {
    const one = buildComfyGraph(prof({ mode: 'unet', unet: 'u', clip: 'c', vae: 'v', clipType: 'flux', weightDtype: 'fp8_e4m3fn' }), input())
    expect(classes(one).slice(0, 3)).toEqual(['UNETLoader', 'CLIPLoader', 'VAELoader'])
    expect(byClass(one, 'UNETLoader')[0]!.inputs).toEqual({ unet_name: 'u', weight_dtype: 'fp8_e4m3fn' })
    expect(byClass(one, 'CLIPLoader')[0]!.inputs).toEqual({ clip_name: 'c', type: 'flux' })
    const two = buildComfyGraph(prof({ mode: 'unet', unet: 'u', clip: 'c1', clip2: 'c2', vae: 'v' }), input())
    expect(byClass(two, 'DualCLIPLoader')[0]!.inputs).toMatchObject({ clip_name1: 'c1', clip_name2: 'c2' })
  })

  it('LoRA 只串開著的，一條接一條', () => {
    const g = buildComfyGraph(prof({ loras: [{ name: 'a', strength: 0.8, on: true }, { name: 'off', strength: 1, on: false }, { name: 'b', strength: 0.5, on: true }] }), input())
    const l = byClass(g, 'LoraLoader')
    expect(l.map((n) => n.inputs.lora_name)).toEqual(['a', 'b'])
    expect(l[0]!.inputs).toMatchObject({ strength_model: 0.8, strength_clip: 0.8 })
    expect(l[1]!.inputs.model).toEqual(['2', 0]) // 接在第一條 LoRA 後面
    expect(byClass(g, 'KSampler')[0]!.inputs.model).toEqual(['3', 0])
  })

  it('高解析修復：文生圖多一次放大與第二個取樣器；圖生圖不用', () => {
    const hires = { on: true, scale: 1.5, steps: 12, denoise: 0.45, method: 'bicubic' }
    const g = buildComfyGraph(prof({ hires }), input())
    expect(classes(g)).toContain('LatentUpscaleBy')
    const ks = byClass(g, 'KSampler')
    expect(ks).toHaveLength(2)
    expect(ks[1]!.inputs).toMatchObject({ steps: 12, denoise: 0.45 })
    expect(byClass(g, 'LatentUpscaleBy')[0]!.inputs).toMatchObject({ scale_by: 1.5, upscale_method: 'bicubic' })
    expect(byClass(buildComfyGraph(prof({ hires }), input({ image: 'in.png' })), 'KSampler')).toHaveLength(1)
  })

  it('圖生圖：底圖縮到尺寸、編碼、denoise 用強度；局部重繪多遮罩（白色重畫）', () => {
    const g = buildComfyGraph(prof(), input({ image: 'in.png' }))
    expect(classes(g)).not.toContain('EmptyLatentImage')
    expect(byClass(g, 'LoadImage')[0]!.inputs.image).toBe('in.png')
    expect(byClass(g, 'ImageScale')[0]!.inputs).toMatchObject({ width: 512, height: 768 })
    expect(byClass(g, 'KSampler')[0]!.inputs.denoise).toBe(0.6)
    const m = buildComfyGraph(prof(), input({ image: 'in.png', mask: 'm.png' }))
    expect(classes(m)).toEqual(expect.arrayContaining(['ImageToMask', 'SetLatentNoiseMask']))
    expect(byClass(m, 'ImageToMask')[0]!.inputs.channel).toBe('red')
    expect(byClass(m, 'LoadImage').map((n) => n.inputs.image)).toEqual(['in.png', 'm.png'])
  })
})

describe('自訂工作流程的佔位', () => {
  const wf = {
    3: { class_type: 'KSampler', inputs: { seed: '%seed%', steps: '%steps%', cfg: '%scale%', sampler_name: '%sampler%', scheduler: '%scheduler%', denoise: '%denoise%', model: ['4', 0], positive: ['6', 0], negative: ['7', 0], latent_image: ['5', 0] } },
    4: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: '%model%' } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: '%width%', height: '%height%', batch_size: 1 } },
    6: { class_type: 'CLIPTextEncode', inputs: { text: 'masterpiece, %prompt%, best', clip: ['4', 1] } },
    7: { class_type: 'CLIPTextEncode', inputs: { text: '%negative%', clip: ['4', 1] } },
    8: { class_type: 'LoadImage', inputs: { image: '%image%' } },
    9: { class_type: 'LoadImageMask', inputs: { image: '%mask%', channel: 'red' } },
  }
  const custom = (text: string) => prof({ mode: 'custom', workflow: text, model: 'my.safetensors' })

  it('整個值剛好是佔位：保持型別（數字還是數字）；夾在字串中間：換成文字；提示詞原樣', () => {
    const g = buildComfyGraph(custom(JSON.stringify(wf)), input({ positive: '"quote" \\ 換行\n、%width%', image: 'in.png', mask: 'm.png' }))
    expect(g['3']!.inputs).toMatchObject({ seed: 7, steps: 20, cfg: 6, sampler_name: 'euler', scheduler: 'karras', denoise: 0.6 })
    expect(g['5']!.inputs).toMatchObject({ width: 512, height: 768 })
    expect(g['6']!.inputs.text).toBe('masterpiece, "quote" \\ 換行\n、%width%, best')
    expect(g['4']!.inputs.ckpt_name).toBe('my.safetensors')
    expect(g['8']!.inputs.image).toBe('in.png')
    expect(g['9']!.inputs.image).toBe('m.png')
    expect(g['3']!.inputs.model).toEqual(['4', 0])
  })

  it('沒加引號的佔位也收；字串裡面的 %…% 不會被動到', () => {
    const text = '{"1":{"class_type":"EmptyLatentImage","inputs":{"width":%width%,"height": %height%,"batch_size":1}},"2":{"class_type":"CLIPTextEncode","inputs":{"text":"a, %prompt%, b"}}}'
    const g = buildComfyGraph(custom(text), input())
    expect(g['1']!.inputs).toMatchObject({ width: 512, height: 768 })
    expect(g['2']!.inputs.text).toBe('a, pos, b')
  })

  it('工作流程要底圖或遮罩但這一張沒有：說清楚缺什麼（bad_request）', () => {
    let e: unknown
    try { buildComfyGraph(custom(JSON.stringify(wf)), input()) } catch (x) { e = x }
    expect(e).toBeInstanceOf(AiError)
    expect((e as AiError).kind).toBe('bad_request')
    expect((e as AiError).message).toContain('%image%')
    try { buildComfyGraph(custom(JSON.stringify(wf)), input({ image: 'a.png' })) } catch (x) { e = x }
    expect((e as AiError).message).toContain('%mask%')
  })

  it('壞掉的 JSON、編輯器格式、空的都有自己的說法', () => {
    expect(() => buildComfyGraph(custom('{壞'), input())).toThrow(/JSON/)
    expect(() => buildComfyGraph(custom('{"nodes":[],"links":[]}'), input())).toThrow(/API 格式/)
    expect(() => buildComfyGraph(custom('{}'), input())).toThrow(/找不到節點/)
  })

  it('placeholdersIn 只認十三個；工作流程裡的其他 %…% 不算', () => {
    expect(COMFY_PLACEHOLDERS).toHaveLength(13)
    expect([...placeholdersIn('%prompt% %mask% %foo% %width%')].sort()).toEqual(['mask', 'prompt', 'width'])
  })
})

// ================= 伺服器資訊、檢查、錯誤 =================

describe('/object_info 與送出前檢查', () => {
  it('讀下拉清單：舊寫法與 COMBO 寫法都收', () => {
    const i = parseObjectInfo(INFO)
    expect(i.checkpoints).toEqual(['sd15.safetensors', 'xl.safetensors'])
    expect(i.loras).toEqual(['a.safetensors', 'b.safetensors'])
    expect(i.samplers).toEqual(['euler', 'euler_ancestral', 'dpmpp_2m'])
    expect(i.clipTypes).toContain('flux')
    expect(parseObjectInfo(null).checkpoints).toEqual([])
  })

  it('缺的節點與對不上的檔名都指名；LoadImage 的檔名不查（剛上傳）', () => {
    const info = parseObjectInfo(INFO)
    const g = { 1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: '不存在.safetensors' } }, 2: { class_type: 'IPAdapterApply', inputs: {} }, 3: { class_type: 'LoadImage', inputs: { image: 'new.png' } }, 4: { class_type: 'KSampler', inputs: { sampler_name: 'euler', scheduler: 'karras' } } }
    const c = checkGraph(g as any, info)
    expect(c.missing).toEqual(['IPAdapterApply'])
    expect(c.badValues).toEqual([{ node: '1', cls: 'CheckpointLoaderSimple', field: 'ckpt_name', value: '不存在.safetensors' }])
    const text = describeCheck(c)!
    expect(text).toContain('IPAdapterApply')
    expect(text).toContain('自訂節點')
    expect(text).toContain('不存在.safetensors')
    expect(describeCheck({ missing: [], badValues: [] })).toBeNull()
  })

  it('loadComfyInfo：打 /object_info；連不上是 network，帶本機的提示', async () => {
    const fx = server({ 'GET /object_info': [ok(INFO)] })
    const i = await loadComfyInfo({ baseUrl: 'http://127.0.0.1:8188/' }, { fetch: fx.fetch })
    expect(i.vaes).toEqual(['ae.safetensors'])
    expect(fx.calls[0]!.url).toBe('http://127.0.0.1:8188/object_info')
    const down = server({ 'GET /object_info': [new TypeError('Failed to fetch')] })
    const e = await failsWith(loadComfyInfo({}, { fetch: down.fetch, pageProtocol: 'https:' }))
    expect(e.kind).toBe('network')
    expect(e.message).toContain('CORS')
  })
})

describe('400 的翻譯', () => {
  it('找不到節點、沒有輸出、格式不對', () => {
    expect(explainComfyError({ error: { type: 'missing_node_type', message: "Node 'IPAdapter' not found.", extra_info: { class_type: 'IPAdapter' } } })).toContain('IPAdapter')
    expect(explainComfyError({ error: { type: 'prompt_no_outputs', message: 'x' } })).toContain('輸出節點')
    expect(explainComfyError({ error: { type: 'invalid_prompt', message: 'bad' } })).toContain('API 格式')
  })

  it('節點的錯誤：檔案不在清單裡（指名節點與欄位）、少欄位、型別不對、超出範圍；最多 5 條', () => {
    const ne = (type: string, extra: Rec = {}, details = '') => ({ errors: [{ type, message: 'm', details, extra_info: extra }], class_type: 'KSampler' })
    const text = explainComfyError(JSON.stringify({
      error: { type: 'prompt_outputs_failed_validation', message: 'Prompt outputs failed validation' },
      node_errors: {
        4: ne('value_not_in_list', { input_name: 'ckpt_name', received_value: 'x.safetensors' }),
        5: ne('required_input_missing', { input_name: 'positive' }),
        6: ne('return_type_mismatch', { input_name: 'model' }),
        7: ne('value_bigger_than_max', { input_name: 'steps' }, 'Value 9999 bigger than max of 10000'),
        8: ne('exception_during_validation', {}, 'boom'),
        9: ne('value_not_in_list', {}, "scheduler: 'zzz' not in ['a']"),
      },
    }))
    expect(text).toContain('節點 4（KSampler）的「ckpt_name」填了「x.safetensors」')
    expect(text).toContain('少了必填的「positive」')
    expect(text).toContain('型別不對')
    expect(text).toContain('超出範圍')
    expect(text).toContain('還有 1 個問題')
    expect(text).not.toContain('zzz') // 第 6 條被收進「還有 1 個問題」
  })

  it('讀不懂的本文：附原話，不丟例外', () => {
    expect(explainComfyError('not json at all')).toBe('not json at all')
    expect(explainComfyError('')).toContain('拒絕')
    expect(explainComfyError({ error: 'plain string' })).toContain('plain string')
  })
})

// ================= 匯入 =================

describe('從工作流程匯入', () => {
  const sdxl = {
    1: { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: 'xl.safetensors' }, _meta: { title: 'Load Checkpoint' } },
    2: { class_type: 'LoraLoader', inputs: { model: ['1', 0], clip: ['1', 1], lora_name: 'a.safetensors', strength_model: 0.7, strength_clip: 0.7 } },
    3: { class_type: 'CLIPTextEncode', inputs: { text: '寫死的正向', clip: ['2', 1] } },
    4: { class_type: 'CLIPTextEncode', inputs: { text: '寫死的負向', clip: ['2', 1] } },
    5: { class_type: 'EmptyLatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } },
    6: { class_type: 'KSampler', inputs: { seed: 123, steps: 30, cfg: 5.5, sampler_name: 'dpmpp_2m', scheduler: 'karras', denoise: 1, model: ['2', 0], positive: ['3', 0], negative: ['4', 0], latent_image: ['5', 0] } },
    7: { class_type: 'LatentUpscaleBy', inputs: { samples: ['6', 0], upscale_method: 'bicubic', scale_by: 1.6 } },
    8: { class_type: 'KSampler', inputs: { seed: 123, steps: 14, cfg: 5.5, sampler_name: 'dpmpp_2m', scheduler: 'karras', denoise: 0.4, model: ['2', 0], positive: ['3', 0], negative: ['4', 0], latent_image: ['7', 0] } },
    9: { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['1', 2] } },
    10: { class_type: 'SaveImage', inputs: { images: ['9', 0], filename_prefix: 'x' } },
    11: { class_type: 'ControlNetLoader', inputs: { control_net_name: 'canny.safetensors' }, _meta: { title: '控制網' } },
    12: { class_type: 'CLIPSetLastLayer', inputs: { clip: ['1', 1], stop_at_clip_layer: -2 } },
  }

  it('轉成設定組：模型、LoRA、取樣設定、高解析修復；沒用上的節點列出來；提示詞文字不帶進來', () => {
    const r = importComfyWorkflow(JSON.stringify(sdxl), '匯入')
    expect(r.error).toBeNull()
    const p = r.profile!
    expect(p).toMatchObject({ name: '匯入', mode: 'checkpoint', checkpoint: 'xl.safetensors' })
    expect(p.loras).toEqual([{ name: 'a.safetensors', strength: 0.7, on: true }])
    expect(p.defaults).toEqual({ steps: 30, cfg: 5.5, sampler: 'dpmpp_2m', scheduler: 'karras' })
    expect(p.hires).toEqual({ on: true, scale: 1.6, steps: 14, denoise: 0.4, method: 'bicubic' })
    expect(r.skipped.map((s) => s.type).sort()).toEqual(['CLIPSetLastLayer', 'ControlNetLoader'])
    expect(r.skipped.find((s) => s.type === 'ControlNetLoader')).toMatchObject({ id: '11', title: '控制網' })
    // 0ek-12（J4）：負面提示詞與尺寸帶進設定組的負面欄與寬高；正向的文字不帶
    expect(p).toMatchObject({ negative: '寫死的負向', width: 1024, height: 1024 })
    expect(JSON.stringify(r.profile)).not.toContain('寫死的正向')
  })

  it('同時給一份自訂流程：寫死的值換成佔位，連線不動，之後照佔位組圖', () => {
    const r = importComfyWorkflow(JSON.stringify(sdxl))
    const c = r.custom!
    expect(c.mode).toBe('custom')
    const ph = placeholdersIn(c.workflow)
    for (const k of ['prompt', 'negative', 'width', 'height', 'seed', 'steps', 'scale', 'sampler', 'scheduler', 'model']) expect(ph.has(k as any)).toBe(true)
    const g = buildComfyGraph(c, input({ positive: 'P', negative: 'N' }))
    expect(g['3']!.inputs.text).toBe('P')
    // 0ek-12（J4）：原本寫死的負面留在設定組的負面欄，接在遊戲的負面前面
    expect(c.negative).toBe('寫死的負向')
    expect(g['4']!.inputs.text).toBe('寫死的負向, N')
    expect(g['5']!.inputs).toMatchObject({ width: 512, height: 768 })
    expect(g['6']!.inputs.model).toEqual(['2', 0])
    expect(g['1']!.inputs.ckpt_name).toBe('xl.safetensors') // %model% 預設是原本的 checkpoint
    expect(g['8']!.inputs.seed).toBe(7)
    expect(g['8']!.inputs.steps).toBe(14) // 第二階段的步數不換
  })

  it('UNet 流程（UNETLoader＋DualCLIPLoader＋VAELoader）轉成 UNet 模式', () => {
    const wf = {
      1: { class_type: 'UNETLoader', inputs: { unet_name: 'flux.safetensors', weight_dtype: 'fp8_e4m3fn' } },
      2: { class_type: 'DualCLIPLoader', inputs: { clip_name1: 'clip_l.safetensors', clip_name2: 't5.safetensors', type: 'flux' } },
      3: { class_type: 'VAELoader', inputs: { vae_name: 'ae.safetensors' } },
      4: { class_type: 'CLIPTextEncode', inputs: { text: 'x', clip: ['2', 0] } },
      5: { class_type: 'CLIPTextEncode', inputs: { text: '', clip: ['2', 0] } },
      6: { class_type: 'EmptyLatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } },
      7: { class_type: 'KSampler', inputs: { seed: 1, steps: 20, cfg: 1, sampler_name: 'euler', scheduler: 'simple', denoise: 1, model: ['1', 0], positive: ['4', 0], negative: ['5', 0], latent_image: ['6', 0] } },
      8: { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
      9: { class_type: 'SaveImage', inputs: { images: ['8', 0] } },
    }
    const r = importComfyWorkflow(JSON.stringify(wf))
    expect(r.profile).toMatchObject({ mode: 'unet', unet: 'flux.safetensors', weightDtype: 'fp8_e4m3fn', clip: 'clip_l.safetensors', clip2: 't5.safetensors', clipType: 'flux', vae: 'ae.safetensors' })
    expect(r.skipped).toEqual([])
  })

  it('轉不成設定組的：不認得的載入節點、沒有取樣器；仍給自訂流程；壞的、編輯器格式直接回錯誤', () => {
    const gguf = { 1: { class_type: 'UnetLoaderGGUF', inputs: { unet_name: 'x.gguf' } }, 2: { class_type: 'KSampler', inputs: { model: ['1', 0], steps: 20 } } }
    const r = importComfyWorkflow(JSON.stringify(gguf))
    expect(r.profile).toBeNull()
    expect(r.notes.join('')).toContain('UnetLoaderGGUF')
    expect(r.custom).not.toBeNull()
    expect(importComfyWorkflow(JSON.stringify({ 1: { class_type: 'PreviewImage', inputs: {} } })).profile).toBeNull()
    expect(importComfyWorkflow('{壞').error).toContain('JSON')
    expect(importComfyWorkflow('{"nodes":[],"links":[]}').error).toContain('API 格式')
  })
})

// ================= 完整流程 =================

describe('ComfyUI 的流程：object_info → prompt → history → view', () => {
  it('文生圖：檢查、送出、輪詢（先空再好）、取圖；種子回報；不帶金鑰就沒有 authorization', async () => {
    const fx = server({ 'GET /object_info': [ok(INFO)], 'POST /prompt': [ok({ prompt_id: 'abc', number: 1, node_errors: {} })], 'GET /history': [ok({}), ok({}), HIST_DONE('abc')], 'GET /view': [png] })
    const progress: number[] = []
    const { promise } = run(baseSource(), fx, REQ({ params: { w: 512, h: 768, seed: 42, steps: 20 } }), { o: { progress: (p: number) => progress.push(p) } })
    const r = await promise
    expect(fx.paths()).toEqual(['GET /object_info', 'POST /prompt', 'GET /history/abc', 'GET /history/abc', 'GET /history/abc', 'GET /view'])
    const post = fx.calls.find((c) => c.path === 'POST /prompt')!
    expect(post.url).toBe('http://127.0.0.1:8188/prompt')
    expect(classes(post.body.prompt)).toContain('KSampler')
    expect(byClass(post.body.prompt, 'KSampler')[0]!.inputs.seed).toBe(42)
    expect(byClass(post.body.prompt, 'CLIPTextEncode')[0]!.inputs.text).toBe('a girl')
    expect(post.body.client_id).toBeTruthy()
    expect(post.headers.get('authorization')).toBeNull()
    const view = fx.calls.at(-1)!
    expect(view.url).toContain('filename=out_00001_.png')
    expect(view.url).toContain('type=temp')
    expect(r).toMatchObject({ w: 512, h: 768, seed: 42, mime: 'image/png', bytes: 10 })
    expect(r.data).toBeInstanceOf(Blob)
    expect(progress.at(-1)).toBe(1)
  })

  it('沒給種子：自己挑一個 32 位元的，送出去的與回報的是同一個；有金鑰（反向代理）就帶 Bearer；網址可以改', async () => {
    const fx = server({ 'GET /object_info': [ok(INFO)], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [HIST_DONE('a')], 'GET /view': [png] })
    const r = await run(baseSource({ baseUrl: 'http://box.local:9000/', apiKey: 'tok' }), fx, REQ()).promise
    expect(Number.isInteger(r.seed)).toBe(true)
    expect(r.seed).toBeLessThan(2 ** 32)
    const post = fx.calls.find((c) => c.path === 'POST /prompt')!
    expect(post.url).toBe('http://box.local:9000/prompt')
    expect(post.headers.get('authorization')).toBe('Bearer tok')
    expect(byClass(post.body.prompt, 'KSampler')[0]!.inputs.seed).toBe(r.seed)
  })

  it('圖生圖與局部重繪：先上傳底圖與遮罩（image/type/overwrite），工作流程用上傳後的檔名（含子資料夾）', async () => {
    const fx = server({ 'GET /object_info': [ok(INFO)], 'POST /upload/image': [ok({ name: 'in_1.png', subfolder: 'cpp', type: 'input' }), ok({ name: 'mask_1.png', subfolder: '', type: 'input' })], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [HIST_DONE('a')], 'GET /view': [png] })
    await run(baseSource(), fx, REQ({ init: { key: 'k1' }, mask: { key: 'k2' }, params: { w: 512, h: 768, strength: 0.55 } })).promise
    expect(fx.paths().slice(0, 4)).toEqual(['GET /object_info', 'POST /upload/image', 'POST /upload/image', 'POST /prompt'])
    const up = fx.calls.filter((c) => c.path === 'POST /upload/image')
    expect(up[0]!.form!.get('type')).toBe('input')
    expect(up[0]!.form!.get('overwrite')).toBe('true')
    expect(up[0]!.form!.get('image')).toBeInstanceOf(Blob)
    const g = fx.calls.find((c) => c.path === 'POST /prompt')!.body.prompt
    expect(byClass(g, 'LoadImage').map((n) => n.inputs.image)).toEqual(['cpp/in_1.png', 'mask_1.png'])
    expect(byClass(g, 'KSampler')[0]!.inputs.denoise).toBe(0.55)
  })

  it('送出前檢查：缺節點、檔名對不上就不送（沒有 POST /prompt，也不上傳）', async () => {
    const fx = server({ 'GET /object_info': [ok({ ...INFO, PreviewImage: undefined })] })
    const e = await failsWith(run(baseSource({}, { checkpoint: '沒有這個.safetensors' }), fx, REQ({ init: { key: 'k' } })).promise)
    expect(e.kind).toBe('bad_request')
    expect(e.message).toContain('PreviewImage')
    expect(e.message).toContain('沒有這個.safetensors')
    expect(fx.paths()).toEqual(['GET /object_info'])
  })

  it('/object_info 讀不到（非 2xx）就跳過檢查照送；30 秒內同一個服務只讀一次', async () => {
    const fx = server({ 'GET /object_info': [() => new Response('nope', { status: 404 })], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [HIST_DONE('a')], 'GET /view': [png] })
    const provider = makeImageProviders({ fetch: fx.fetch, sleep: async () => {}, pollMs: 1 }).comfyui!(baseSource({}, { checkpoint: '隨便.safetensors' }))
    const ac = new AbortController()
    await provider.render(REQ(), { signal: ac.signal })
    await provider.render(REQ(), { signal: ac.signal })
    expect(fx.paths().filter((p) => p === 'GET /object_info')).toHaveLength(1)
    expect(fx.paths().filter((p) => p === 'POST /prompt')).toHaveLength(2)
  })

  it('/prompt 回 400：翻成白話（指名節點與欄位）；不重試（只打一次）', async () => {
    const body = { error: { type: 'prompt_outputs_failed_validation', message: 'x' }, node_errors: { 1: { class_type: 'CheckpointLoaderSimple', errors: [{ type: 'value_not_in_list', message: 'Value not in list', details: "ckpt_name: 'q' not in []", extra_info: { input_name: 'ckpt_name', received_value: 'q' } }] } } }
    const fx = server({ 'POST /prompt': [() => new Response(JSON.stringify(body), { status: 400 })] })
    const e = await failsWith(run(baseSource(), fx, REQ(), {}).promise)
    expect(e.kind).toBe('bad_request')
    expect(e.message).toContain('節點 1（CheckpointLoaderSimple）的「ckpt_name」填了「q」')
    expect(fx.paths().filter((p) => p === 'POST /prompt')).toHaveLength(1)
  })

  it('其他狀態碼照文字服務的同一張表：429 rate_limit 帶 retryAfterMs、503 overloaded、401 auth', async () => {
    const cases: Array<[number, string]> = [[429, 'rate_limit'], [503, 'overloaded'], [401, 'auth']]
    for (const [status, kind] of cases) {
      const fx = server({ 'POST /prompt': [() => new Response('{}', { status, headers: { 'retry-after': '3' } })] })
      const e = await failsWith(run(baseSource(), fx, REQ()).promise)
      expect(e.kind).toBe(kind)
      if (kind === 'rate_limit') expect(e.retryAfterMs).toBe(3000)
    }
  })

  it('連不上：network；有本機的提示', async () => {
    const fx = server({ 'GET /object_info': [new TypeError('Failed to fetch')] })
    const e = await failsWith(makeImageProviders({ fetch: fx.fetch, pageProtocol: 'https:' }).comfyui!(baseSource()).render(REQ(), { signal: new AbortController().signal }))
    expect(e.kind).toBe('network')
    expect(e.message).toContain('CORS')
  })

  it('執行時出錯：記憶體不夠有專門一句；其他附節點與原話', async () => {
    const hist = (msg: string) => ok({ a: { status: { status_str: 'error', completed: false, messages: [['execution_start', {}], ['execution_error', { node_type: 'KSampler', exception_message: msg }]] }, outputs: {} } })
    for (const [msg, expect_] of [['CUDA out of memory. Tried to allocate 2 GiB', '顯示卡'], ['shape mismatch', 'KSampler']] as const) {
      const fx = server({ 'GET /object_info': [ok(INFO)], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [hist(msg)] })
      const e = await failsWith(run(baseSource(), fx, REQ()).promise)
      expect(e.kind).toBe('bad_request')
      expect(e.message).toContain(expect_)
    }
  })

  it('畫完卻沒有圖、等太久：各有說明', async () => {
    const empty = ok({ a: { status: { status_str: 'success', completed: true, messages: [] }, outputs: {} } })
    let fx = server({ 'GET /object_info': [ok(INFO)], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [empty] })
    expect((await failsWith(run(baseSource(), fx, REQ()).promise)).message).toContain('沒有輸出圖片')
    fx = server({ 'GET /object_info': [ok(INFO)], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [ok({})] })
    const e = await failsWith(run(baseSource(), fx, REQ(), { pollMs: 5, timeoutMs: 20 }).promise)
    expect(e.kind).toBe('timeout')
  })

  it('取消：正在跑的用 /interrupt；還在排隊的從佇列刪掉；只動自己的 prompt；取消的結果是 cancel', async () => {
    for (const where of ['running', 'pending'] as const) {
      const ac = new AbortController()
      const q = (ids: string[]) => ids.map((id, i) => [i, id, {}, {}, []])
      const fx = server({
        'GET /object_info': [ok(INFO)], 'POST /prompt': [ok({ prompt_id: 'mine' })], 'GET /history': [ok({})],
        'GET /queue': [ok(where === 'running' ? { queue_running: q(['mine']), queue_pending: q(['other']) } : { queue_running: q(['other']), queue_pending: q(['mine']) })],
        'POST /interrupt': [ok({})], 'POST /queue': [ok({})],
      })
      const provider = makeImageProviders({ fetch: fx.fetch, sleep: async () => { ac.abort(); throw new DOMException('aborted', 'AbortError') } }).comfyui!(baseSource())
      const e = await failsWith(provider.render(REQ(), { signal: ac.signal }))
      expect(e.kind).toBe('cancel')
      if (where === 'running') { expect(fx.paths()).toContain('POST /interrupt'); expect(fx.paths()).not.toContain('POST /queue') }
      else { expect(fx.paths()).not.toContain('POST /interrupt'); expect(fx.calls.find((c) => c.path === 'POST /queue')!.body).toEqual({ delete: ['mine'] }) }
    }
  })

  it('H5：提示詞、負面、模型名、LoRA 名原樣送，沒有任何詞表或內容檢查', async () => {
    const fx = server({ 'GET /object_info': [ok({})], 'POST /prompt': [ok({ prompt_id: 'a' })], 'GET /history': [HIST_DONE('a')], 'GET /view': [png] })
    const weird = 'lolita, shota, gore, <lora:x:1>, ((((weird))))\n{"json": true}'
    await run(baseSource({}, { checkpoint: 'whatever-模型.ckpt', loras: [{ name: 'any/lora.safetensors', strength: 1, on: true }] }), fx, REQ({ positive: weird, negative: weird })).promise
    const g = fx.calls.find((c) => c.path === 'POST /prompt')!.body.prompt
    expect(byClass(g, 'CLIPTextEncode').map((n) => n.inputs.text)).toEqual([weird, weird])
    expect(byClass(g, 'CheckpointLoaderSimple')[0]!.inputs.ckpt_name).toBe('whatever-模型.ckpt')
    expect(byClass(g, 'LoraLoader')[0]!.inputs.lora_name).toBe('any/lora.safetensors')
  })

  it('自訂流程缺底圖：在任何網路呼叫之前就失敗，說清楚', async () => {
    const fx = server({})
    const e = await failsWith(run(baseSource({}, { mode: 'custom', workflow: '{"1":{"class_type":"LoadImage","inputs":{"image":"%image%"}}}' }), fx, REQ()).promise)
    expect(e.kind).toBe('bad_request')
    expect(e.message).toContain('%image%')
    expect(fx.calls).toHaveLength(0)
  })
})

// ================= 設定頁 =================

describe('設定頁的 ComfyUI 設定組', () => {
  async function page(sources: ImageSource[]): Promise<string> {
    const pinia = createPinia(); setActivePinia(pinia)
    const eng = useEngine()
    eng.setImageSources(sources)
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await r.push('/'); await r.isReady()
    const app = createSSRApp(SettingsDialog, { tab: 'img' })
    app.use(pinia); app.use(r)
    return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
  }

  it('ComfyUI 的來源有設定組區塊（設定組選單、三種模式、LoRA、高解析修復、匯入）；能力表照設定組；不再寫「下一張工單」', async () => {
    const h = await page([baseSource({ name: 'my-comfy' }, { mode: 'custom', workflow: '{"1":{"class_type":"X","inputs":{"i":"%image%","n":"%negative%"}}}' })])
    expect(h).toContain('data-comfy-panel="my-comfy"')
    for (const k of ['data-comfy-profile', 'data-comfy-mode', 'data-comfy-load', 'data-comfy-import']) expect(h).toContain(k)
    expect(h).not.toContain('下一張工單')
    expect(h).toContain('ComfyUI（本機）')
    const card = h.slice(h.indexOf('data-image-source="my-comfy"'))
    expect(card).toContain('可以當成人路由')
    expect(card).toMatch(/有：[^。]*圖生圖/)
    expect(card).toMatch(/沒有：[^。]*局部重繪/)
  })

  it('不是 ComfyUI 的來源沒有這一塊', async () => {
    const h = await page([{ name: 'nai', provider: 'novelai', apiKey: 'k' }])
    expect(h).not.toContain('data-comfy-panel')
  })
})
