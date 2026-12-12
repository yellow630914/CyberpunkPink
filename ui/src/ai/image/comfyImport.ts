// 從 ComfyUI 的工作流程（API 格式）匯入成設定組（M7-image-comfy）：找到取樣器，順著連線找出模型、LoRA、文字編碼器、VAE、高解析修復，
// 讀出步數、cfg、取樣器、排程；讀不進設定組的節點列在「略過」裡。也可以原樣存成自訂流程（自動換上佔位）。
// H5：工作流程原樣收，不看內容；提示詞文字不帶進設定組（提示詞是遊戲組的）。

import { defaultComfyProfile, MAX_COMFY_TEXT, parseWorkflow, sanitizeComfyProfile } from './comfyProfile'
import type { ComfyGraph, ComfyLora, ComfyProfile, ComfySlg } from './comfyProfile'
import { AiError } from '@engine/src'

type Rec = Record<string, unknown>
const isLink = (v: unknown): v is [string, number] => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string' && typeof v[1] === 'number'

export interface ComfySkipped { id: string; type: string; title?: string }

export interface ComfyImportResult {
  /** 轉成設定組；轉不成（找不到取樣器、模型載入的方式不認得）是 null，原因在 notes */
  profile: ComfyProfile | null
  /** 原樣存成自訂流程（已換上佔位）的設定組；解不開 JSON 時沒有 */
  custom: ComfyProfile | null
  /** 沒用上的節點 */
  skipped: ComfySkipped[]
  notes: string[]
  /** 整份讀不進來（JSON 壞了、是編輯器格式）：訊息 */
  error: string | null
}

const SAMPLERS = new Set(['KSampler', 'KSamplerAdvanced'])
/** 一定算用上的節點：解碼、輸出、空的潛空間、圖生圖的底圖（這些由設定組自己建）。 */
const OWN = new Set(['VAEDecode', 'VAEEncode', 'SaveImage', 'PreviewImage', 'EmptyLatentImage', 'EmptySD3LatentImage', 'LoadImage'])

export function importComfyWorkflow(text: string, name = '匯入的設定組'): ComfyImportResult {
  const out: ComfyImportResult = { profile: null, custom: null, skipped: [], notes: [], error: null }
  let g: ComfyGraph
  try { g = parseWorkflow(text) } catch (e) { out.error = e instanceof AiError ? e.message : String(e); return out }
  const node = (l: unknown): ComfyGraph[string] | undefined => (isLink(l) ? g[l[0]] : undefined)
  /** 負面（或正向）的 CLIPTextEncode 裡寫死的文字；文字是從別的節點接過來時，讀那個節點常見的文字欄。 */
  const literalTextOf = (l: unknown): string => {
    const n = node(l)
    if (!n) return ''
    const t = n.inputs.text
    if (typeof t === 'string') return /^%[a-z]+%$/.test(t.trim()) ? '' : t.trim()
    const src = node(t)
    const v = src && ['text', 'negative', 'positive', 'prompt', 'string', 'value', 'string_a'].map((k) => src.inputs[k]).find((x) => typeof x === 'string' && x.trim())
    return typeof v === 'string' ? v.trim() : ''
  }
  const samplers = Object.entries(g).filter(([, n]) => SAMPLERS.has(n.class_type))
  const used = new Set<string>()

  // 第一階段是不從別的取樣器接過來的那個；第二階段（高解析修復）是從它經過放大接過去的
  const upstreamOf = (id: string): string | null => {
    let l = g[id]?.inputs.latent_image
    for (let i = 0; i < 10; i++) {
      if (!isLink(l)) return null
      const n = g[l[0]]
      if (!n) return null
      if (SAMPLERS.has(n.class_type)) return l[0]
      if (n.class_type === 'LatentUpscaleBy' || n.class_type === 'LatentUpscale') { l = n.inputs.samples; continue }
      return null
    }
    return null
  }
  const first = samplers.find(([id]) => upstreamOf(id) === null)
  const second = first ? samplers.find(([id]) => upstreamOf(id) === first[0]) : undefined

  if (!first) {
    out.notes.push('找不到 KSampler，沒辦法轉成設定組。可以改存成自訂工作流程。')
  } else {
    const p = defaultComfyProfile(name)
    const s = first[1].inputs
    used.add(first[0])
    if (typeof s.steps === 'number') p.defaults.steps = s.steps
    if (typeof s.cfg === 'number') p.defaults.cfg = s.cfg
    if (typeof s.sampler_name === 'string') p.defaults.sampler = s.sampler_name
    if (typeof s.scheduler === 'string') p.defaults.scheduler = s.scheduler
    // 負面提示詞與尺寸（有讀到才帶進來；MOSS 的正向是版面，不讀）
    const negText = literalTextOf(s.negative)
    if (negText) p.negative = negText.slice(0, MAX_COMFY_TEXT)
    const lat = node(s.latent_image)
    if (lat && typeof lat.inputs.width === 'number' && typeof lat.inputs.height === 'number') {
      const fit = sanitizeComfyProfile({ name: 'x', mode: 'checkpoint', width: lat.inputs.width, height: lat.inputs.height })
      // 流程裡只有一個尺寸：立繪與插圖都先用它（和以前一樣），要分開再到設定組改
      if (fit && fit.width) { p.width = fit.width; p.height = fit.height; p.sceneWidth = fit.width; p.sceneHeight = fit.height }
    }
    // 模型：沿著 model 一路往上，LoRA 一條一條收
    const loras: ComfyLora[] = []
    let m: unknown = s.model
    let base: ComfyGraph[string] | undefined
    // MOSS 才重現得了的節點（shift 與 Skip Layer Guidance）：不是 MOSS 時留在「沒帶進設定組」裡
    let shift = 0
    let slg: ComfySlg | undefined
    const mossIds: string[] = []
    for (let i = 0; i < 40; i++) {
      const n = node(m)
      if (!n) break
      used.add((m as [string, number])[0])
      if (n.class_type === 'ModelSamplingAuraFlow' || n.class_type === 'SkipLayerGuidanceDiTSimple') {
        mossIds.push((m as [string, number])[0])
        if (n.class_type === 'ModelSamplingAuraFlow') shift = typeof n.inputs.shift === 'number' ? n.inputs.shift : 5
        else slg = { on: true, layers: typeof n.inputs.single_layers === 'string' && n.inputs.single_layers ? n.inputs.single_layers : '22', start: typeof n.inputs.start_percent === 'number' ? n.inputs.start_percent : 0, end: typeof n.inputs.end_percent === 'number' ? n.inputs.end_percent : 0.5 }
        m = n.inputs.model
        continue
      }
      if (n.class_type === 'LoraLoader' || n.class_type === 'LoraLoaderModelOnly') {
        if (typeof n.inputs.lora_name === 'string') loras.unshift({ name: n.inputs.lora_name, strength: typeof n.inputs.strength_model === 'number' ? n.inputs.strength_model : 1, on: true })
        m = n.inputs.model
        continue
      }
      base = n
      break
    }
    p.loras = loras
    // 文字編碼器：從正向的 CLIPTextEncode 的 clip 往上（穿過 LoRA）
    const clipNode = (() => {
      let c: unknown = node(s.positive)?.inputs.clip
      if (node(s.positive)) used.add((s.positive as [string, number])[0])
      if (node(s.negative)) used.add((s.negative as [string, number])[0])
      for (let i = 0; i < 40; i++) {
        const n = node(c)
        if (!n) return undefined
        used.add((c as [string, number])[0])
        if (n.class_type === 'LoraLoader') { c = n.inputs.clip; continue }
        return n
      }
      return undefined
    })()
    // VAE：找接在最後一個取樣器後面的 VAEDecode
    const last = second ?? first
    const dec = Object.entries(g).find(([, n]) => n.class_type === 'VAEDecode' && isLink(n.inputs.samples) && n.inputs.samples[0] === last[0])
    const vaeNode = dec ? node(dec[1].inputs.vae) : undefined
    if (dec && isLink(dec[1].inputs.vae)) used.add(dec[1].inputs.vae[0])

    if (base?.class_type === 'CheckpointLoaderSimple') {
      p.mode = 'checkpoint'
      p.checkpoint = String(base.inputs.ckpt_name ?? '')
      for (const id of mossIds) used.delete(id)
      out.profile = p
    } else if (base?.class_type === 'UNETLoader') {
      p.mode = 'unet'
      p.unet = String(base.inputs.unet_name ?? '')
      if (typeof base.inputs.weight_dtype === 'string') p.weightDtype = base.inputs.weight_dtype
      if (clipNode?.class_type === 'CLIPLoader') { p.clip = String(clipNode.inputs.clip_name ?? ''); if (typeof clipNode.inputs.type === 'string') p.clipType = clipNode.inputs.type }
      else if (clipNode?.class_type === 'DualCLIPLoader') { p.clip = String(clipNode.inputs.clip_name1 ?? ''); p.clip2 = String(clipNode.inputs.clip_name2 ?? ''); if (typeof clipNode.inputs.type === 'string') p.clipType = clipNode.inputs.type }
      else out.notes.push('找不到文字編碼器的載入節點，請自己在設定組裡選。')
      if (vaeNode?.class_type === 'VAELoader') p.vae = String(vaeNode.inputs.vae_name ?? '')
      else out.notes.push('找不到 VAE 的載入節點，請自己在設定組裡選。')
      // MOSS-Image：文字編碼器的類型是 moss_image，或用 Flux 2 的空白潛空間
      const latent = node(s.latent_image)
      if (p.clipType === 'moss_image' || latent?.class_type === 'EmptyFlux2LatentImage') {
        p.mode = 'moss'
        p.clip2 = ''
        p.shift = shift
        p.slg = slg ?? { ...p.slg, on: false }
        for (const id of mossIds) used.add(id)
        if (isLink(s.latent_image)) used.add(s.latent_image[0])
        out.notes.push('MOSS 的正向提示詞由遊戲依版面組出來：工作流程裡原本的提示詞不會用到。')
      } else for (const id of mossIds) used.delete(id)
      out.profile = p
    } else {
      out.notes.push(`模型是用「${base?.class_type ?? '找不到的節點'}」載入的，設定組只認 Checkpoint 與 UNet 兩種載入方式。可以改存成自訂工作流程。`)
    }
    if (second && out.profile) {
      const si = second[1].inputs
      used.add(second[0])
      const up = node(si.latent_image)
      if (up?.class_type === 'LatentUpscaleBy') {
        p.hires = { on: true, scale: typeof up.inputs.scale_by === 'number' ? up.inputs.scale_by : 1.5, steps: typeof si.steps === 'number' ? si.steps : 15, denoise: typeof si.denoise === 'number' ? si.denoise : 0.5, method: typeof up.inputs.upscale_method === 'string' ? up.inputs.upscale_method : 'nearest-exact' }
        if (isLink(si.latent_image)) used.add(si.latent_image[0])
      } else {
        out.notes.push('第二個取樣器前面不是「依倍率放大潛空間」（LatentUpscaleBy），高解析修復沒有帶進來。')
      }
    }
    for (const [id, n] of Object.entries(g)) if (OWN.has(n.class_type)) used.add(id)
    out.notes.push('提示詞與種子不帶進設定組：每一張的提示詞由遊戲決定。負面提示詞與空白潛空間的尺寸有讀到就帶進來（尺寸填了以後，這個來源的所有圖都用這個尺寸；不要的話在設定組裡清掉）。')
  }

  for (const [id, n] of Object.entries(g)) {
    if (used.has(id)) continue
    const title = typeof (n._meta as Rec | undefined)?.title === 'string' ? ((n._meta as Rec).title as string) : undefined
    out.skipped.push({ id, type: n.class_type, ...(title ? { title } : {}) })
  }
  out.custom = { ...defaultComfyProfile(`${name}（自訂）`), mode: 'custom', model: out.profile?.checkpoint ?? '', negative: first ? literalTextOf(first[1].inputs.negative).slice(0, MAX_COMFY_TEXT) : '', workflow: placeholderize(g, first ? [first[0], ...(second ? [second[0]] : [])] : []) }
  return out
}

/** 把工作流程裡寫死的值換成佔位：取樣器的種子、步數、cfg、取樣器、排程；正負向的文字；EmptyLatentImage 的寬高；Checkpoint 的檔名。連線的欄位不動。 */
export function placeholderize(g: ComfyGraph, samplerIds: string[]): string {
  const c = structuredClone(g)
  const lit = (n: ComfyGraph[string], k: string, ph: string): void => { if (k in n.inputs && !isLink(n.inputs[k])) n.inputs[k] = `%${ph}%` }
  const text = (l: unknown, ph: string): void => { if (isLink(l) && c[l[0]]?.class_type === 'CLIPTextEncode') lit(c[l[0]]!, 'text', ph) }
  samplerIds.forEach((id, i) => {
    const n = c[id]!
    lit(n, 'seed', 'seed'); lit(n, 'noise_seed', 'seed')
    if (i === 0) { lit(n, 'steps', 'steps'); lit(n, 'cfg', 'scale'); lit(n, 'sampler_name', 'sampler'); lit(n, 'scheduler', 'scheduler'); lit(n, 'denoise', 'denoise') }
    if (i === 0) { text(n.inputs.positive, 'prompt'); text(n.inputs.negative, 'negative') }
  })
  for (const n of Object.values(c)) {
    if (n.class_type === 'EmptyLatentImage' || n.class_type === 'EmptySD3LatentImage' || n.class_type === 'EmptyFlux2LatentImage') { lit(n, 'width', 'width'); lit(n, 'height', 'height') }
    if (n.class_type === 'CheckpointLoaderSimple') lit(n, 'ckpt_name', 'model')
  }
  return JSON.stringify(c, null, 1)
}
