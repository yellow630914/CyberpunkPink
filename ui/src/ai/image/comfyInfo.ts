// ComfyUI 伺服器的資訊與錯誤（M7-image-comfy）：讀 /object_info 的下拉清單、送出前檢查節點與檔名在不在、400 與執行錯誤翻成白話。
// H5：只檢查「伺服器上有沒有這個節點、這個檔」，不看提示詞與工作流程的內容。

import type { ComfyGraph } from './comfyProfile'

type Rec = Record<string, unknown>
const isRec = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v)

export interface ComfyInfo {
  /** /object_info 的原樣（節點類型 → 說明） */
  nodes: Rec
  checkpoints: string[]
  unets: string[]
  weightDtypes: string[]
  clips: string[]
  clipTypes: string[]
  vaes: string[]
  loras: string[]
  samplers: string[]
  schedulers: string[]
  upscaleMethods: string[]
}

/** 下拉欄位的規格有兩種寫法：舊的 [[選項…], {…}]，新的 ['COMBO', { options: […] }]。不是下拉回 null。 */
export function comboOptions(spec: unknown): string[] | null {
  if (!Array.isArray(spec)) return null
  const head = spec[0]
  if (Array.isArray(head)) return head.filter((x): x is string => typeof x === 'string')
  if (head === 'COMBO' && isRec(spec[1]) && Array.isArray(spec[1].options)) return spec[1].options.filter((x): x is string => typeof x === 'string')
  return null
}

function inputSpec(nodes: Rec, cls: string, field: string): unknown {
  const node = nodes[cls]
  if (!isRec(node) || !isRec(node.input)) return undefined
  const req = isRec(node.input.required) ? node.input.required[field] : undefined
  return req ?? (isRec(node.input.optional) ? node.input.optional[field] : undefined)
}

export function parseObjectInfo(raw: unknown): ComfyInfo {
  const nodes = isRec(raw) ? raw : {}
  const list = (cls: string, field: string): string[] => comboOptions(inputSpec(nodes, cls, field)) ?? []
  return {
    nodes,
    checkpoints: list('CheckpointLoaderSimple', 'ckpt_name'),
    unets: list('UNETLoader', 'unet_name'),
    weightDtypes: list('UNETLoader', 'weight_dtype'),
    clips: list('CLIPLoader', 'clip_name'),
    clipTypes: list('CLIPLoader', 'type'),
    vaes: list('VAELoader', 'vae_name'),
    loras: list('LoraLoader', 'lora_name'),
    samplers: list('KSampler', 'sampler_name'),
    schedulers: list('KSampler', 'scheduler'),
    upscaleMethods: list('LatentUpscaleBy', 'upscale_method'),
  }
}

export interface ComfyCheck {
  /** 伺服器上沒有的節點類型 */
  missing: string[]
  /** 填了、但不在伺服器清單裡的檔名或選項 */
  badValues: Array<{ node: string; cls: string; field: string; value: string }>
}

/** 剛上傳的圖不在清單裡，所以這兩種節點的 image 欄不查。 */
const SKIP_VALUES = new Set(['LoadImage', 'LoadImageMask'])

export function checkGraph(graph: ComfyGraph, info: ComfyInfo): ComfyCheck {
  const missing: string[] = []
  const badValues: ComfyCheck['badValues'] = []
  for (const [id, n] of Object.entries(graph)) {
    if (!isRec(info.nodes[n.class_type])) {
      if (!missing.includes(n.class_type)) missing.push(n.class_type)
      continue
    }
    if (SKIP_VALUES.has(n.class_type)) continue
    for (const [field, value] of Object.entries(n.inputs)) {
      if (typeof value !== 'string') continue
      const opts = comboOptions(inputSpec(info.nodes, n.class_type, field))
      if (opts && opts.length > 0 && !opts.includes(value)) badValues.push({ node: id, cls: n.class_type, field, value })
    }
  }
  return { missing, badValues }
}

/** MOSS-Image 才用到的節點（缺的時候多說一句：ComfyUI 要更新到支援 MOSS 的版本） */
export const MOSS_NODES = ['EmptyFlux2LatentImage', 'ModelSamplingAuraFlow', 'SkipLayerGuidanceDiTSimple'] as const

/** 檢查的結果寫成一段白話；沒問題回 null。 */
export function describeCheck(c: ComfyCheck): string | null {
  const lines: string[] = []
  if (c.missing.length) lines.push(`ComfyUI 上沒有這些節點：${c.missing.join('、')}。請在 ComfyUI 裝上提供它們的自訂節點，或換一組設定。`)
  if (c.missing.some((m) => (MOSS_NODES as readonly string[]).includes(m))) lines.push('MOSS-Image 要用比較新的 ComfyUI（有 EmptyFlux2LatentImage 與 moss_image 文字編碼器類型）；先更新 ComfyUI。ModelSamplingAuraFlow、SkipLayerGuidanceDiTSimple 不想用時，在設定組裡把 shift 設成 0、關掉 Skip Layer Guidance。')
  if (c.badValues.some((b) => b.cls === 'CLIPLoader' && b.field === 'type' && b.value === 'moss_image')) lines.push('這個 ComfyUI 還不認得 moss_image 這種文字編碼器類型：先更新 ComfyUI。')
  for (const b of c.badValues.slice(0, 5)) lines.push(`節點 ${b.node}（${b.cls}）的「${b.field}」填了「${b.value}」，ComfyUI 的清單裡沒有。`)
  if (c.badValues.length > 5) lines.push(`（另外還有 ${c.badValues.length - 5} 個欄位也對不上。）`)
  return lines.length ? lines.join('\n') : null
}

// ---- 錯誤翻譯 ----

const FIELD_OF = /^([\w.]+):\s*'?(.*?)'?\s+not in\b/s

function nodeError(id: string, cls: string, e: Rec): string {
  const where = `節點 ${id}${cls ? `（${cls}）` : ''}`
  const type = typeof e.type === 'string' ? e.type : ''
  const message = typeof e.message === 'string' ? e.message : ''
  const details = typeof e.details === 'string' ? e.details : ''
  const extra = isRec(e.extra_info) ? e.extra_info : {}
  const field = typeof extra.input_name === 'string' ? extra.input_name : ''
  switch (type) {
    case 'value_not_in_list': {
      const m = FIELD_OF.exec(details)
      const f = field || m?.[1] || '某個欄位'
      const v = extra.received_value !== undefined ? String(extra.received_value) : (m?.[2] ?? '')
      return `${where}的「${f}」填了「${v}」，ComfyUI 裡沒有這個檔案或選項。`
    }
    case 'required_input_missing': return `${where}少了必填的「${field || details || '欄位'}」。`
    case 'return_type_mismatch':
    case 'bad_linked_input': return `${where}的「${field || '某個輸入'}」接到的東西型別不對。`
    case 'value_smaller_than_min':
    case 'value_bigger_than_max': return `${where}的「${field || '某個欄位'}」超出範圍（${details || message}）。`
    case 'exception_during_validation': return `${where}在檢查時出錯：${details || message}`
    default: return `${where}：${[message, details].filter(Boolean).join('；') || type || '出錯'}`
  }
}

/** 把 POST /prompt 的 400 回應（文字或已經解開的物件）翻成看得懂的句子；翻不出來的附上原話。 */
export function explainComfyError(raw: unknown): string {
  let body: unknown = raw
  if (typeof raw === 'string') { try { body = JSON.parse(raw) } catch { return raw.trim().slice(0, 300) || 'ComfyUI 拒絕了這份工作流程。' } }
  if (!isRec(body)) return 'ComfyUI 拒絕了這份工作流程。'
  const lines: string[] = []
  const err = body.error
  const type = isRec(err) && typeof err.type === 'string' ? err.type : ''
  const message = isRec(err) ? (typeof err.message === 'string' ? err.message : '') : typeof err === 'string' ? err : ''
  const extra = isRec(err) && isRec(err.extra_info) ? err.extra_info : {}
  if (type === 'missing_node_type') lines.push(`ComfyUI 沒有這個節點：${typeof extra.class_type === 'string' ? extra.class_type : message}。請裝上提供它的自訂節點，或換一組設定。`)
  else if (type === 'prompt_no_outputs') lines.push('工作流程裡沒有輸出節點（SaveImage 或 PreviewImage），ComfyUI 不知道要畫什麼。')
  else if (type === 'invalid_prompt') lines.push(`ComfyUI 看不懂這份工作流程（不是 API 格式，或缺少必要的欄位）。${message ? `原話：${message}` : ''}`.trim())
  else if (type && type !== 'prompt_outputs_failed_validation') lines.push(`ComfyUI 拒絕了這份工作流程：${message || type}`)
  const nodeErrors = isRec(body.node_errors) ? body.node_errors : {}
  const all: string[] = []
  for (const [id, ne] of Object.entries(nodeErrors)) {
    if (!isRec(ne)) continue
    const cls = typeof ne.class_type === 'string' ? ne.class_type : ''
    for (const e of Array.isArray(ne.errors) ? ne.errors : []) if (isRec(e)) all.push(nodeError(id, cls, e))
  }
  lines.push(...all.slice(0, 5))
  if (all.length > 5) lines.push(`（還有 ${all.length - 5} 個問題。）`)
  if (lines.length === 0) lines.push(message ? `ComfyUI 拒絕了這份工作流程：${message}` : 'ComfyUI 拒絕了這份工作流程。')
  return lines.join('\n')
}

/** 執行到一半出錯（/history 的 execution_error）。 */
export function explainExecutionError(e: unknown): string {
  const r = isRec(e) ? e : {}
  const msg = typeof r.exception_message === 'string' ? r.exception_message : ''
  const node = typeof r.node_type === 'string' ? r.node_type : ''
  if (/out of memory|OOM|alloc/i.test(msg)) return '顯示卡（或記憶體）不夠用：把尺寸調小、關掉高解析修復，或換小一點的模型。'
  return `ComfyUI 畫的時候出錯${node ? `（節點 ${node}）` : ''}：${msg.trim().slice(0, 300) || '沒有說明'}`
}
