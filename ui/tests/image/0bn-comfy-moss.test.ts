// 驗收測試：dev/work/0bn-comfy-moss.md（cpp-ui）。ComfyUI 的 MOSS-Image 模式（照 ElondiaRPG 的 moss.spec.ts 移植）：
// 相對版面的讀取與修正、換算 MOSS 座標、工作流程組裝、高解析第二遍重算、設定組合、匯入辨認、送出前檢查、整條流程與設定頁。
// 全用注入的 fetch，不連真的 ComfyUI。不變式 2852。

import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { normalizeCaps, sanitizeImageSources } from '@engine/src'
import type { ImageRequest, ImageSource } from '@engine/src'
import { composeRequest, DEFAULT_IMAGE_PROMPTS } from '@engine/src'
import {
  MOSS_LAYOUT_INSTRUCTIONS, MOSS_PROFILES, appendPrompt, buildComfyGraph, characterBox, checkGraph, comfyCaps, comfyOptionsOf, defaultComfyProfile, defaultLayout, describeCheck,
  enlargedCanvas, importComfyWorkflow, isLayout, layoutText, makeImageProviders, mossLayoutJson, mossProfileChange, parseLayout, parseObjectInfo, patchComfyProfile,
  profileProblems, sanitizeComfyProfile, switchComfyMode,
} from '../../src/ai/image'
import type { ComfyInput, ComfyProfile, RelativeLayout } from '../../src/ai/image'
import { useEngine } from '../../src/stores/engine'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const byClass = (g: Rec, c: string): Rec[] => Object.values(g).filter((n: Rec) => n.class_type === c) as Rec[]
const input = (over: Partial<ComfyInput> = {}): ComfyInput => ({ positive: 'pos', negative: 'neg', w: 1024, h: 1536, seed: 7, steps: 30, cfg: 4, sampler: 'euler', scheduler: 'simple', denoise: 0.6, ...over })
const moss = (over: Partial<ComfyProfile> = {}): ComfyProfile => ({
  ...defaultComfyProfile('m', 'moss'), unet: 'moss_image_base.safetensors', clip: 'qwen3.5_9b.safetensors', vae: 'flux2-vae.safetensors', ...over,
})
const box = (l: RelativeLayout, i = 0) => l.items[i]!

describe('相對版面：讀取與修正', () => {
  it('百分比、比例、box 三種寫法；錯的框修正：超出夾回、左右寫反對調、太小撐開、沒範圍丟掉、沒寫字的文字框當物件', () => {
    const l = parseLayout('```json\n{"caption": "a girl", "items": [' +
      '{"label": "character", "caption": "girl", "x": [70, 30], "y": [-5, 120]},' +
      '{"label": "object", "caption": "hand", "box": [0.2, 0.3, 0.4, 0.5]},' +
      '{"label": "text", "caption": "sign"},' +
      '{"label": "text", "caption": "sign", "x": "10-20%", "y": [5, 6], "text": "NEON"},' +
      '{"label": "weird", "caption": "lamp", "x": [50, 50.5], "y": [1, 2]}' +
      '], "negative": ["gloves", "twintails"]}\n```')
    expect(l.caption).toBe('a girl')
    expect(box(l)).toEqual({ label: 'character', caption: 'girl', x: [30, 70], y: [0, 100] })
    expect(box(l, 1)).toMatchObject({ x: [20, 40], y: [30, 50] })
    expect(l.items).toHaveLength(4)
    expect(box(l, 2)).toMatchObject({ label: 'text', text: 'NEON', x: [10, 20] })
    expect(box(l, 3).label).toBe('object')
    expect(box(l, 3).x[1] - box(l, 3).x[0]).toBeGreaterThanOrEqual(3)
    expect(l.negative).toBe('gloves, twintails')
  })

  it('不是 JSON、壞掉的 JSON：整段當描述、沒有框，不丟例外；也收 MOSS 原本的 summary.caption', () => {
    expect(parseLayout('1girl, solo, smile')).toEqual({ caption: '1girl, solo, smile', items: [] })
    const broken = '{"caption": "a girl", "items": [{"label": "object", "caption": "hand", "x": [26, 38, 0][0:2], "y": [52, 66]}]}'
    expect(parseLayout(broken)).toEqual({ caption: broken, items: [] })
    expect(parseLayout('{"summary": {"caption": "old style"}, "items": []}').caption).toBe('old style')
    expect(isLayout('{"items": []}')).toBe(true)
    expect(isLayout('{"x": 1}')).toBe(false)
    expect(isLayout('plain text')).toBe(false)
  })

  it('JSON 前後多出來的字（引擎接的畫風、微調）併進描述，不丟；框最多 24 個', () => {
    const l = parseLayout('cyberpunk, neon\n{"caption": "a girl", "items": []}\nsmile')
    expect(l.caption).toBe('cyberpunk, neon, a girl, smile')
    const many = JSON.stringify({ caption: 'c', items: Array.from({ length: 40 }, (_, i) => ({ caption: `i${i}`, x: [0, 10], y: [0, 10] })) })
    expect(parseLayout(many).items).toHaveLength(24)
  })

  it('微調的詞接在描述後面，不接在 JSON 後面；一般提示詞照舊接在最後；沒東西要加時原樣', () => {
    const prompt = layoutText({ caption: 'a ranger girl', items: [{ label: 'character', caption: 'girl', x: [20, 80], y: [3, 100] }] })
    const out = appendPrompt(prompt, 'smile, happy', '', 'blue cloak')
    expect(parseLayout(out)).toEqual({ caption: 'a ranger girl, smile, happy, blue cloak', items: parseLayout(prompt).items })
    expect(JSON.parse(out).caption).toBe('a ranger girl, smile, happy, blue cloak')
    expect(appendPrompt('1girl, solo', 'smile')).toBe('1girl, solo, smile')
    expect(appendPrompt(prompt)).toBe(prompt)
  })
})

describe('換算成 MOSS 座標', () => {
  const l: RelativeLayout = { caption: 'scene', items: [{ label: 'character', caption: 'girl', x: [30, 70], y: [10, 100] }, { label: 'text', caption: 'sign', text: 'NEON', x: [0, 10], y: [0, 10] }] }

  it('原點在畫面中心、單位是像素、[y1, x1, y2, x2]；固定前綴接在描述前面', () => {
    const j = JSON.parse(mossLayoutJson(l, 832, 1216, 'masterpiece, '))
    expect(j.summary).toEqual({ meta: ['illustration'], canvas: 'single', caption: 'masterpiece, scene' })
    expect(j.items[0].bbox).toEqual([Math.round(0.1 * 1216 - 608), Math.round(0.3 * 832 - 416), 608, Math.round(0.7 * 832 - 416)])
    expect(j.items[1]).toMatchObject({ label: 'text', text: 'NEON' })
    expect(j).toMatchObject({ bbox_coord_space: 'abs_centralized', bbox_format: 'yxyx' })
  })

  it('同一份版面換成兩倍的畫布：座標跟著兩倍；放大後的畫布取 16 的倍數', () => {
    const k = JSON.parse(mossLayoutJson(l, 1664, 2432))
    expect(k.items[0].bbox[3]).toBe(Math.round(0.7 * 1664 - 832))
    expect(enlargedCanvas(832, 1216, 1.5)).toEqual({ w: 1248, h: 1824 })
    expect(enlargedCanvas(1000, 1000, 1.3)).toEqual({ w: 1296, h: 1296 })
  })
})

describe('預設版面：AI 沒給框時', () => {
  it('一張多人分開描述：每人一個框，有中心點以它為中心、靠邊推回畫面；人越多框越窄', () => {
    const l = defaultLayout('city, night', [{ prompt: 'girl A', center: { x: 0.3, y: 0.5 } }, { prompt: 'girl B', center: { x: 0.7, y: 0.5 } }], 1216, 832)
    expect(l.caption).toBe('city, night')
    expect(l.items.map((i) => [i.label, i.caption])).toEqual([['character', 'girl A'], ['character', 'girl B']])
    expect(box(l).x).toEqual([6, 54])
    expect(box(l, 1).x).toEqual([46, 94])
    expect(characterBox(0, 1, { x: 0, y: 0 }).x).toEqual([0, 50])
    expect(characterBox(0, 3).x[1] - characterBox(0, 3).x[0]).toBeLessThan(characterBox(0, 2).x[1] - characterBox(0, 2).x[0])
    // 沒有中心點：從左到右平均分
    const spread = defaultLayout('s', [{ prompt: 'a' }, { prompt: 'b' }, { prompt: 'c' }], 1216, 832)
    expect(spread.items.map((i) => (i.x[0] + i.x[1]) / 2)).toEqual([16.7, 50, 83.3].map((v) => expect.closeTo(v, 0)))
  })

  it('單人立繪（直的畫布、沒有 chars）：整段描述當唯一的人物框；橫的畫布沒有人物就只有描述', () => {
    const p = defaultLayout('1girl, elf archer', undefined, 832, 1216)
    expect(p.items).toEqual([{ label: 'character', caption: '1girl, elf archer', x: [20, 80], y: [3, 100] }])
    expect(defaultLayout('empty street', undefined, 1216, 832).items).toEqual([])
  })

  it('AI 給了人物框就照它，不再補；只給了物件框時人物框補在前面', () => {
    const own = layoutText({ caption: 'c', items: [{ label: 'character', caption: 'g', x: [10, 40], y: [5, 95] }] })
    expect(defaultLayout(own, [{ prompt: 'x' }], 832, 1216).items).toHaveLength(1)
    const objOnly = layoutText({ caption: 'c', items: [{ label: 'object', caption: 'her hand', x: [40, 60], y: [50, 60] }] })
    expect(defaultLayout(objOnly, undefined, 832, 1216).items.map((i) => i.label)).toEqual(['character', 'object'])
  })
})

describe('MOSS 的工作流程', () => {
  it('UNet → LoRA（只接模型）→ shift → SLG → KSampler；CLIPLoader 是 moss_image；EmptyFlux2LatentImage；版面 JSON 照這一遍的畫布換算；負面接上版面專屬的', () => {
    const p = moss({ loras: [{ name: 'dmd2.safetensors', strength: 1, on: true }, { name: 'light.safetensors', strength: -0.8, on: true }, { name: 'off.safetensors', strength: 1, on: false }] })
    expect(p).toMatchObject({ clipType: 'moss_image', shift: 5, slg: { on: true, layers: '22', start: 0, end: 0.5 }, defaults: { steps: 30, cfg: 4, sampler: 'euler', scheduler: 'simple' } })
    const prompt = layoutText({ caption: 'a girl at a desk', items: [{ label: 'object', caption: 'her hands', x: [35, 65], y: [44, 63] }], negative: 'gloves' })
    const g = buildComfyGraph(p, input({ positive: prompt, negative: 'worst quality, ' }))
    expect(byClass(g, 'LoraLoaderModelOnly').map((n) => n.inputs.strength_model)).toEqual([1, -0.8])
    expect(byClass(g, 'LoraLoader')).toHaveLength(0)
    expect(byClass(g, 'CLIPLoader')[0]!.inputs).toEqual({ clip_name: 'qwen3.5_9b.safetensors', type: 'moss_image' })
    expect(byClass(g, 'ModelSamplingAuraFlow')[0]!.inputs.shift).toBe(5)
    expect(byClass(g, 'SkipLayerGuidanceDiTSimple')[0]!.inputs).toMatchObject({ single_layers: '22', start_percent: 0, end_percent: 0.5 })
    expect(byClass(g, 'EmptyFlux2LatentImage')[0]!.inputs).toEqual({ width: 1024, height: 1536, batch_size: 1 })
    expect(byClass(g, 'EmptyLatentImage')).toHaveLength(0)
    const [pos, neg] = byClass(g, 'CLIPTextEncode')
    const layout = JSON.parse(pos!.inputs.text)
    expect(layout.summary.caption).toBe('a girl at a desk')
    // 沒有人物框：直的畫布補一個居中的人物框（描述是整段），再接上 AI 給的框
    expect(layout.items.map((i: Rec) => i.label)).toEqual(['character', 'object'])
    expect(layout.items[1].bbox).toEqual([Math.round(0.44 * 1536 - 768), Math.round(0.35 * 1024 - 512), Math.round(0.63 * 1536 - 768), Math.round(0.65 * 1024 - 512)])
    expect(neg!.inputs.text).toBe('worst quality, gloves')
    // 取樣器吃的是最後串好的模型，不是原始的 UNet
    const ks = byClass(g, 'KSampler')[0]!
    const slgId = Object.keys(g).find((k) => g[k]!.class_type === 'SkipLayerGuidanceDiTSimple')!
    expect(ks.inputs.model).toEqual([slgId, 0])
    expect(ks.inputs).toMatchObject({ steps: 30, cfg: 4, sampler_name: 'euler', scheduler: 'simple', denoise: 1 })
    expect(byClass(g, 'PreviewImage')).toHaveLength(1)
    // 橫的畫布：照這次的尺寸換算
    const wide = buildComfyGraph(p, input({ positive: prompt, w: 1536, h: 1024 }))
    expect(JSON.parse(byClass(wide, 'CLIPTextEncode')[0]!.inputs.text).items[0].bbox[1]).toBe(Math.round(0.35 * 1536 - 768))
  })

  it('shift 是 0 不加 ModelSamplingAuraFlow；SLG 關掉不加；一般的提示詞（不是 JSON）整段當描述', () => {
    const g = buildComfyGraph(moss({ shift: 0, slg: { on: false, layers: '22', start: 0, end: 0.5 } }), input({ positive: 'cyberpunk, 1girl, smile' }))
    expect(byClass(g, 'ModelSamplingAuraFlow')).toHaveLength(0)
    expect(byClass(g, 'SkipLayerGuidanceDiTSimple')).toHaveLength(0)
    expect(JSON.parse(byClass(g, 'CLIPTextEncode')[0]!.inputs.text).summary.caption).toBe('cyberpunk, 1girl, smile')
  })

  it('一張多人分開描述（chars）：每人一個人物框，描述是那個人的提示詞', () => {
    const g = buildComfyGraph(moss(), input({ w: 1216, h: 832, positive: 'tavern, night', chars: [{ prompt: 'girl A', center: { x: 0.3, y: 0.5 } }, { prompt: 'girl B', center: { x: 0.7, y: 0.5 } }] }))
    const layout = JSON.parse(byClass(g, 'CLIPTextEncode')[0]!.inputs.text)
    expect(layout.summary.caption).toBe('tavern, night')
    expect(layout.items.map((i: Rec) => i.caption)).toEqual(['girl A', 'girl B'])
    expect(layout.items[0].bbox[1]).toBe(Math.round(0.06 * 1216 - 608))
  })

  it('高解析修復：第二遍用放大後的畫布重新換算版面；第二個取樣器用 hires 的步數與強度；圖生圖不做', () => {
    const p = moss({ shift: 0, slg: { on: false, layers: '22', start: 0, end: 0.5 }, hires: { on: true, scale: 2, steps: 30, denoise: 0.65, method: 'bilinear' } })
    const prompt = layoutText({ caption: 'x', items: [{ label: 'character', caption: 'g', x: [0, 100], y: [0, 100] }] })
    const g = buildComfyGraph(p, input({ positive: prompt }))
    const [first, second] = byClass(g, 'CLIPTextEncode').filter((n) => String(n.inputs.text).startsWith('{')).map((n) => JSON.parse(n.inputs.text))
    expect(first.items[0].bbox).toEqual([-768, -512, 768, 512])
    expect(second.items[0].bbox).toEqual([-1536, -1024, 1536, 1024])
    expect(byClass(g, 'LatentUpscaleBy')[0]!.inputs).toMatchObject({ scale_by: 2, upscale_method: 'bilinear' })
    const [k1, k2] = byClass(g, 'KSampler')
    expect(k1!.inputs.denoise).toBe(1)
    expect(k2!.inputs).toMatchObject({ denoise: 0.65, steps: 30 })
    // 圖生圖：底圖縮到這一張的尺寸，只有一個取樣器、一份版面
    const i2i = buildComfyGraph(p, input({ positive: prompt, image: 'a.png', mask: 'm.png' }))
    expect(byClass(i2i, 'KSampler')).toHaveLength(1)
    expect(byClass(i2i, 'KSampler')[0]!.inputs.denoise).toBe(0.6)
    expect(byClass(i2i, 'EmptyFlux2LatentImage')).toHaveLength(0)
    expect(byClass(i2i, 'SetLatentNoiseMask')).toHaveLength(1)
    expect(byClass(i2i, 'ImageScale')[0]!.inputs).toMatchObject({ width: 1024, height: 1536 })
  })
})

describe('設定組合', () => {
  it('新增 MOSS 設定組：moss_image、一般的一套參數、SLG 開、高解析預設 2 倍重繪 0.65；清理後還在；缺的欄位補 MOSS 的預設', () => {
    const p = defaultComfyProfile('m', 'moss')
    expect(p).toMatchObject({ mode: 'moss', clipType: 'moss_image', clip2: '', shift: 5, slg: { on: true, layers: '22', start: 0, end: 0.5 }, hires: { on: false, scale: 2, method: 'bilinear', steps: 30, denoise: 0.65 } })
    expect(sanitizeComfyProfile(JSON.parse(JSON.stringify(p)))).toEqual(p)
    const bare = sanitizeComfyProfile({ name: 'b', mode: 'moss', unet: 'u' })!
    expect(bare).toMatchObject({ clipType: 'moss_image', shift: 5, defaults: { steps: 30, cfg: 4 } })
    // 舊的設定組沒有 shift、slg：補成不加
    expect(sanitizeComfyProfile({ name: 'old', mode: 'unet' })).toMatchObject({ shift: 0, slg: { on: false } })
    // 數字夾範圍
    expect(sanitizeComfyProfile({ name: 'x', mode: 'moss', shift: 99, slg: { start: -1, end: 9, layers: ' ' } })).toMatchObject({ shift: 20, slg: { start: 0, end: 1, layers: '22' } })
  })

  it('一般與 8 步蒸餾兩套參數一鍵套用（步數、cfg、取樣器、排程、shift；高解析的步數跟著）', () => {
    const p = moss()
    expect(Object.keys(MOSS_PROFILES)).toEqual(['standard', 'turbo'])
    const t = patchComfyProfile({ profiles: [p], active: 'm' }, 'm', mossProfileChange(p, 'turbo')).profiles[0]!
    expect(t).toMatchObject({ defaults: { steps: 12, cfg: 1.5, sampler: 'euler', scheduler: 'beta' }, shift: 0, hires: { steps: 12 } })
    const back = patchComfyProfile({ profiles: [t], active: 'm' }, 'm', mossProfileChange(t, 'standard')).profiles[0]!
    expect(back).toMatchObject({ defaults: { steps: 30, cfg: 4, scheduler: 'simple' }, shift: 5 })
  })

  it('換模式：換成 MOSS 換上 MOSS 的預設；從 MOSS 換出去把 moss_image 換回一般的；已經是同一種不動', () => {
    const base = { ...defaultComfyProfile('p'), unet: 'u.safetensors', clip: 'c.safetensors', clipType: 'flux' }
    expect(switchComfyMode(base, 'checkpoint')).toEqual({})
    const toMoss = switchComfyMode({ ...base, mode: 'unet' }, 'moss')
    expect(toMoss).toMatchObject({ mode: 'moss', clipType: 'moss_image', shift: 5 })
    const m = sanitizeComfyProfile({ ...base, mode: 'unet', ...toMoss })!
    expect(m.unet).toBe('u.safetensors')
    const away = switchComfyMode(m, 'unet')
    expect(away).toMatchObject({ mode: 'unet', clipType: 'stable_diffusion', shift: 0, slg: { on: false }, defaults: { steps: 28 } })
    // 自己改過的類型（不是 moss_image）不動
    expect(switchComfyMode({ ...m, clipType: 'qwen_image' }, 'unet').clipType).toBe('qwen_image')
  })

  it('缺什麼提醒：UNet、文字編碼器、VAE；能力表：標籤改英文句子、一張多人分開描述、尺寸 16 的倍數、成人可以', () => {
    expect(profileProblems(defaultComfyProfile('m', 'moss'))).toEqual(['還沒選 UNet 模型。', '還沒選文字編碼器。', '還沒選 VAE。'])
    expect(profileProblems(moss())).toEqual([])
    const caps = comfyCaps(moss())
    expect(caps).toMatchObject({ promptMode: 'sentence', multiChar: true, adult: true, negative: true, seed: true, img2img: true, inpaint: true, sizes: { min: 64, max: 4096, step: 16 } })
    // 別的模式不變
    expect(comfyCaps(defaultComfyProfile('p'))).toMatchObject({ promptMode: 'tags', multiChar: false, sizes: { step: 8 } })
    // 過了引擎的 normalizeCaps、options 過 sanitizeImageSources 之後還在
    expect(normalizeCaps(caps).multiChar).toBe(true)
    const src: ImageSource = { name: 'c', provider: 'comfyui', options: { profiles: [moss()], active: 'm' } }
    expect(comfyOptionsOf(sanitizeImageSources([src]).c!).profiles[0]).toMatchObject({ mode: 'moss', shift: 5, slg: { on: true } })
  })

  it('引擎組請求時：MOSS 的多人場景分開送（chars）、單人立繪併成一段英文句子，座標在送出時才換算', () => {
    const caps = comfyCaps(moss())
    const { request } = composeRequest({
      prompts: DEFAULT_IMAGE_PROMPTS, caps, kind: 'scene', adult: false,
      scene: 'a tavern', chars: [{ prompt: 'girl A', fixed: '', center: { x: 0.3, y: 0.5 } }, { prompt: 'girl B', fixed: '' }],
    })
    expect(request.chars).toHaveLength(2)
    expect(request.chars![0]!.center).toEqual({ x: 0.3, y: 0.5 })
    expect(request.params).toMatchObject({ w: 1216, h: 832 })
    const portrait = composeRequest({ prompts: DEFAULT_IMAGE_PROMPTS, caps, kind: 'portrait', adult: false, chars: [{ prompt: 'an elf', fixed: '' }] }).request
    expect(portrait.chars).toBeUndefined()
    expect(portrait.positive).toContain('an elf')
  })
})

describe('匯入工作流程：辨認 MOSS', () => {
  const wf = {
    1: { class_type: 'UNETLoader', inputs: { unet_name: 'moss_image_base_int8.safetensors', weight_dtype: 'default' } },
    2: { class_type: 'CLIPLoader', inputs: { clip_name: 'qwen3.5_9b.safetensors', type: 'moss_image' } },
    3: { class_type: 'VAELoader', inputs: { vae_name: 'flux2-vae.safetensors' } },
    10: { class_type: 'LoraLoaderModelOnly', inputs: { model: ['1', 0], lora_name: 'MOSS\\Munji.safetensors', strength_model: 0.8 } },
    14: { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['10', 0], shift: 3 } },
    15: { class_type: 'SkipLayerGuidanceDiTSimple', inputs: { model: ['14', 0], double_layers: '', single_layers: '20,22', start_percent: 0.1, end_percent: 0.6 } },
    4: { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: '{}' } },
    5: { class_type: 'CLIPTextEncode', inputs: { clip: ['2', 0], text: 'worst quality' } },
    6: { class_type: 'EmptyFlux2LatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } },
    7: { class_type: 'KSampler', inputs: { model: ['15', 0], positive: ['4', 0], negative: ['5', 0], latent_image: ['6', 0], seed: 1, steps: 35, cfg: 3, sampler_name: 'er_sde', scheduler: 'simple', denoise: 1 } },
    8: { class_type: 'VAEDecode', inputs: { samples: ['7', 0], vae: ['3', 0] } },
    9: { class_type: 'SaveImage', inputs: { images: ['8', 0], filename_prefix: 'x' } },
  }

  it('moss_image 或 EmptyFlux2LatentImage 的工作流程讀成 MOSS：shift、SLG、LoRA（只有模型權重）、取樣設定都讀進來，沒有節點被略過', () => {
    const r = importComfyWorkflow(JSON.stringify(wf))
    expect(r.error).toBeNull()
    expect(r.profile).toMatchObject({
      mode: 'moss', unet: 'moss_image_base_int8.safetensors', clip: 'qwen3.5_9b.safetensors', clipType: 'moss_image', vae: 'flux2-vae.safetensors',
      defaults: { steps: 35, cfg: 3, sampler: 'er_sde', scheduler: 'simple' }, shift: 3, slg: { on: true, layers: '20,22', start: 0.1, end: 0.6 },
    })
    expect(r.profile!.loras).toEqual([{ name: 'MOSS\\Munji.safetensors', strength: 0.8, on: true }])
    expect(r.skipped).toEqual([])
    expect(r.notes.join('')).toContain('MOSS')
    // 匯入的設定組照樣組得出圖：節點齊全、提示詞用遊戲給的
    const g = buildComfyGraph(r.profile!, input({ positive: 'a girl' }))
    expect(byClass(g, 'SkipLayerGuidanceDiTSimple')[0]!.inputs.single_layers).toBe('20,22')
    // 自訂流程也有：尺寸換成佔位
    expect(JSON.parse(r.custom!.workflow)['6'].inputs.width).toBe('%width%')
  })

  it('只有 Flux 2 的空白潛空間、文字編碼器類型不是 moss_image：也算 MOSS，類型補成 moss_image 前先保留原值', () => {
    const alt = structuredClone(wf) as Rec
    alt[2].inputs.type = 'flux2'
    const r = importComfyWorkflow(JSON.stringify(alt))
    expect(r.profile).toMatchObject({ mode: 'moss', clipType: 'flux2' })
  })

  it('不是 MOSS 的 UNet 流程：shift 與 SLG 列在沒帶進設定組的節點裡，空白潛空間也是；設定組不帶這兩個', () => {
    const plain = structuredClone(wf) as Rec
    plain[2].inputs.type = 'flux'
    plain[6] = { class_type: 'EmptyLatentImage', inputs: { width: 1024, height: 1024, batch_size: 1 } }
    const r = importComfyWorkflow(JSON.stringify(plain))
    expect(r.profile).toMatchObject({ mode: 'unet', shift: 0, slg: { on: false } })
    expect(r.skipped.map((s) => s.type).sort()).toEqual(['ModelSamplingAuraFlow', 'SkipLayerGuidanceDiTSimple'])
  })

  it('沒有 shift 與 SLG 的 MOSS 流程：匯入的設定組也沒有（不加預設的）', () => {
    const lean = structuredClone(wf) as Rec
    delete lean[14]; delete lean[15]
    lean[7].inputs.model = ['10', 0]
    expect(importComfyWorkflow(JSON.stringify(lean)).profile).toMatchObject({ mode: 'moss', shift: 0, slg: { on: false } })
  })
})

describe('送出前檢查', () => {
  const info = parseObjectInfo({
    UNETLoader: { input: { required: { unet_name: [['moss.safetensors']], weight_dtype: [['default']] } } },
    CLIPLoader: { input: { required: { clip_name: [['qwen.safetensors']], type: [['stable_diffusion', 'flux']] } } },
    VAELoader: { input: { required: { vae_name: [['ae.safetensors']] } } },
    CLIPTextEncode: {}, KSampler: {}, VAEDecode: {}, PreviewImage: {},
  })

  it('缺 MOSS 要的節點、文字編碼器類型 ComfyUI 不認得：各多說一句「更新 ComfyUI」', () => {
    const g = buildComfyGraph(moss({ unet: 'moss.safetensors', clip: 'qwen.safetensors', vae: 'ae.safetensors' }), input({ positive: 'x' }))
    const c = checkGraph(g, info)
    expect(c.missing).toEqual(expect.arrayContaining(['EmptyFlux2LatentImage', 'ModelSamplingAuraFlow', 'SkipLayerGuidanceDiTSimple']))
    expect(c.badValues.find((b) => b.field === 'type')).toMatchObject({ value: 'moss_image' })
    const text = describeCheck(c)!
    expect(text).toContain('比較新的 ComfyUI')
    expect(text).toContain('moss_image')
  })
})

describe('整條流程：object_info → prompt → history → view', () => {
  const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  it('MOSS 的請求送出：版面換算過、負面接上版面的、chars 轉成人物框；回報的尺寸是請求的', async () => {
    const posted: Rec[] = []
    const routes: Record<string, () => Response> = {
      'GET /object_info': ok({}),
      'POST /prompt': ok({ prompt_id: 'abc' }),
      'GET /history/abc': ok({ abc: { status: { status_str: 'success', completed: true, messages: [] }, outputs: { 9: { images: [{ filename: 'o.png', subfolder: '', type: 'temp' }] } } } }),
      'GET /view': () => new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } }),
    }
    const f = (async (u: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(typeof u === 'string' ? u : u instanceof URL ? u.href : u.url)
      const key = `${init?.method ?? 'GET'} ${url.pathname}`
      if (key === 'POST /prompt') posted.push(JSON.parse(String(init!.body)))
      return (routes[key] ?? (() => new Response('no', { status: 404 })))()
    }) as typeof fetch
    const source: ImageSource = { name: 'local', provider: 'comfyui', options: { profiles: [moss()], active: 'm' } }
    const provider = makeImageProviders({ fetch: f, sleep: async () => {}, pollMs: 1 }).comfyui!(source)
    const layout = layoutText({ caption: 'tavern', items: [{ label: 'object', caption: 'a mug', x: [40, 50], y: [60, 70] }], negative: 'gloves' })
    const req: ImageRequest = {
      positive: layout, negative: 'lowres', adult: false, params: { w: 1216, h: 832, seed: 5, steps: 30, cfg: 4, sampler: 'euler', scheduler: 'simple' },
      chars: [{ prompt: 'girl A', center: { x: 0.3, y: 0.5 } }],
    }
    const r = await provider.render(req, { signal: new AbortController().signal })
    expect(r).toMatchObject({ w: 1216, h: 832, seed: 5 })
    const g = posted[0]!.prompt as Rec
    const [pos, neg] = byClass(g, 'CLIPTextEncode')
    const l = JSON.parse(pos!.inputs.text)
    expect(l.items.map((i: Rec) => i.caption)).toEqual(['girl A', 'a mug'])
    expect(neg!.inputs.text).toBe('lowres, gloves')
    expect(byClass(g, 'EmptyFlux2LatentImage')[0]!.inputs).toMatchObject({ width: 1216, height: 832 })
  })
})

describe('設定頁', () => {
  async function page(sources: ImageSource[]): Promise<string> {
    const pinia = createPinia(); setActivePinia(pinia)
    useEngine().setImageSources(sources)
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await r.push('/'); await r.isReady()
    const app = createSSRApp(SettingsDialog, { tab: 'img' })
    app.use(pinia); app.use(r)
    return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
  }

  it('MOSS 的設定組：有 MOSS-Image 模式鈕、兩套參數、shift、SLG、給 AI 的版面寫法；沒有第二個文字編碼器欄與 LoRA 以外的 CLIP 權重', async () => {
    const h = await page([{ name: 'my-comfy', provider: 'comfyui', options: { profiles: [moss({ name: 'p' })], active: 'p' } }])
    expect(h).toContain('data-mode-opt="moss"')
    expect(h).toContain('MOSS-Image')
    for (const k of ['data-mode-fields="moss"', 'data-moss-profiles', 'data-moss-profile="standard"', 'data-moss-profile="turbo"', 'data-moss-shift', 'data-moss-slg', 'data-moss-rules', 'data-moss-copy']) expect(h).toContain(k)
    expect(h).toContain('一般（30 步）')
    expect(h).toContain('8 步蒸餾 LoRA')
    expect(h).toContain('items（框）的寫法')
    expect(h).not.toContain('第二個文字編碼器')
    // 能力表那一行：用英文句子、一張多人分開描述
    const card = h.slice(h.indexOf('data-image-source="my-comfy"'))
    expect(card).toContain('用英文句子')
  })

  it('不是 MOSS 的設定組沒有 MOSS 專用的區塊', async () => {
    const h = await page([{ name: 'c2', provider: 'comfyui', options: { profiles: [{ ...defaultComfyProfile('q'), checkpoint: 'x' }], active: 'q' } }])
    expect(h).toContain('data-mode-opt="moss"')
    expect(h).not.toContain('data-moss-profiles')
  })

  it('給 AI 的寫法是中性的文字：沒有遊戲特有的角色與場景名，有格式、框、負面三件事', () => {
    for (const k of ['"caption"', '"items"', '"negative"', 'x 是 [左, 右]', 'character', 'text']) expect(MOSS_LAYOUT_INSTRUCTIONS).toContain(k)
    expect(parseLayout('{"caption": "c", "items": [{"label": "character", "caption": "g", "x": [20, 80], "y": [4, 100]}], "negative": "n"}').items).toHaveLength(1)
  })
})
