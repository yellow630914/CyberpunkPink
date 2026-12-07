// 緋夜城的聲音生成工具：共用的程式（工作流轉換、送 ComfyUI、後製、清單、世界包）。
// 只用 Node 內建模組（Node 18 以上）。伺服器在 serve.mjs；用法見 README.md。

import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawnSync } from 'node:child_process'

export const SAFE_ID = /^[a-z0-9_.:-]+$/
export const SAFE_FILE = /^[A-Za-z0-9_\-.]+$/
export const AUDIO_EXT = { '.flac': 'audio/flac', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.wav': 'audio/wav' }
const UI_ONLY_WIDGETS = new Set(['control_after_generate', 'control_before_generate'])
/** 只在網頁上存在、不送給 ComfyUI 的節點 */
const VIRTUAL = new Set(['Note', 'MarkdownNote', 'PrimitiveNode', 'Reroute'])

export const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'))
export const writeJson = (p, data) => {
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify(data, null, 1) + '\n')
}
export const isFile = (p) => { try { return fs.statSync(p).isFile() } catch { return false } }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---------------------------------------------------------------- 槽與提示詞

/** 頻道照 id 的前綴 */
export const channelOf = (id) => id.split('_')[0]
/** 哪一個模型：音樂給 ACE-Step，其餘給 Stable Audio Open */
export const engineOf = (id) => (channelOf(id) === 'bgm' ? 'music' : 'sfx')

/** 讀 prompts/ 底下的三份清單，合成一張：每一槽帶 channel、engine 與內建的提示詞 */
export function loadSlots(dir) {
  const out = []
  for (const f of ['music.json', 'sfx.json', 'amb.json']) {
    const p = path.join(dir, 'prompts', f)
    if (!isFile(p)) continue
    for (const s of readJson(p).slots) out.push({ ...s, channel: channelOf(s.id), engine: engineOf(s.id), source: f })
  }
  return out
}

/** 由槽的 id 算出固定的種子（同一槽每次一樣） */
export function seedOf(id) {
  return crypto.createHash('sha256').update(id).digest().readUIntBE(0, 6)
}

// ---------------------------------------------------------------- 工作流（一般格式 → API 格式）

/**
 * ComfyUI 存的一般工作流（ui）轉成 /prompt 要的 API 格式。
 * 停用（mode 2）的節點拿掉；bypass（mode 4）的節點照同型別的輸入接過去；
 * Reroute 跟著接過去；PrimitiveNode（網頁上的共用數值，例如共用的種子與長度）換成它的值；Note 不送。
 * 需要新版 ComfyUI 存出來的 widgets_values_named。
 */
export function uiToApi(ui) {
  const nodes = new Map(ui.nodes.map((n) => [n.id, n]))
  const links = new Map(ui.links.map((l) => [l[0], l])) // [id, from_node, from_slot, to_node, to_slot, type]

  /** 一個輸入接到哪裡：['節點', 輸出] 或 { value }（PrimitiveNode）或 null */
  function source(node, inp, depth = 0) {
    if (inp?.link == null || depth > 50) return null
    const lk = links.get(inp.link)
    if (!lk) return null
    const src = nodes.get(lk[1])
    if (!src || src.mode === 2) return null
    if (src.type === 'PrimitiveNode') {
      const named = src.widgets_values_named
      return { value: named && 'value' in named ? named.value : src.widgets_values?.[0] }
    }
    if (src.type === 'Reroute') return source(src, (src.inputs || [])[0], depth + 1)
    if (src.mode === 4) {
      const pass = (src.inputs || []).find((x) => x.type === inp.type && x.link != null)
      return pass ? source(src, pass, depth + 1) : null
    }
    return [String(lk[1]), lk[2]]
  }

  const api = {}
  for (const n of ui.nodes) {
    if (n.mode === 2 || n.mode === 4 || VIRTUAL.has(n.type)) continue
    const named = n.widgets_values_named
    if (!named && n.widgets_values?.length) throw new Error(`節點 ${n.id}（${n.type}）沒有 widgets_values_named，請用新版 ComfyUI 存工作流`)
    const inputs = {}
    for (const [k, v] of Object.entries(named || {})) if (!UI_ONLY_WIDGETS.has(k)) inputs[k] = v
    for (const inp of n.inputs || []) {
      const src = source(n, inp)
      if (Array.isArray(src)) inputs[inp.name] = src
      else if (src && src.value !== undefined) inputs[inp.name] = src.value
    }
    api[String(n.id)] = { class_type: n.type, inputs, _meta: { title: n.title || n.type } }
  }
  return api
}

const isRef = (v) => Array.isArray(v) && v.length === 2 && typeof v[0] === 'string'

/** 從取樣器的 positive／negative 往上找到寫字的節點（ConditioningStableAudio、ConditioningZeroOut 這類照輸入接過去） */
function traceText(api, ref, side) {
  for (let i = 0; ref && i < 20; i++) {
    const node = api[ref[0]]
    if (!node) return null
    const inp = node.inputs
    if ('tags' in inp || 'text' in inp) return ref[0]
    const next = isRef(inp[side]) ? inp[side] : isRef(inp.conditioning) ? inp.conditioning : Object.values(inp).find((v) => isRef(v) && api[v[0]] && /Conditioning|TextEncode|CLIPText/.test(api[v[0]].class_type))
    ref = next ?? null
  }
  return null
}

/** 找出工作流裡要改的節點；kind 是 music（ACE-Step）或 sfx（Stable Audio Open） */
export function findNodes(api, kind) {
  const keys = Object.keys(api)
  const sampler = keys.find((k) => 'positive' in api[k].inputs && ('seed' in api[k].inputs || 'noise_seed' in api[k].inputs))
  if (!sampler) throw new Error('工作流裡找不到取樣器（要有 seed 與 positive 輸入）')
  const ks = api[sampler].inputs
  const ids = {
    sampler,
    latent: isRef(ks.latent_image) ? ks.latent_image[0] : null,
    save: keys.filter((k) => /^SaveAudio/.test(api[k].class_type) || api[k].class_type === 'PreviewAudio'),
    seconds: keys.filter((k) => 'seconds_total' in api[k].inputs),
    auraflow: keys.find((k) => api[k].class_type === 'ModelSamplingAuraFlow') ?? null,
  }
  if (!ids.save.length) throw new Error('工作流裡找不到存音檔的節點（SaveAudio、SaveAudioAdvanced……）')
  if (kind === 'music') {
    ids.encoder = keys.find((k) => 'tags' in api[k].inputs && 'lyrics' in api[k].inputs) ?? null
    if (!ids.encoder) throw new Error('音樂的工作流裡找不到 TextEncodeAceStepAudio1.5（要有 tags 與 lyrics）')
  } else {
    ids.positive = traceText(api, ks.positive, 'positive')
    ids.negative = traceText(api, ks.negative, 'negative')
    if (!ids.positive || !('text' in api[ids.positive].inputs)) throw new Error('音效的工作流裡找不到正向提示詞的節點（要有 text 欄位）')
  }
  return ids
}

/** 工作流原本的設定（網頁的「恢復預設」） */
export function workflowDefaults(api, ids, kind) {
  const ks = api[ids.sampler].inputs
  const d = { sampler: ks.sampler_name, scheduler: ks.scheduler, steps: ks.steps, cfg: ks.cfg }
  if (ids.auraflow) d.shift = api[ids.auraflow].inputs.shift
  if (kind === 'music') {
    const e = api[ids.encoder].inputs
    Object.assign(d, { generate_audio_codes: e.generate_audio_codes ?? true, lm_cfg: e.cfg_scale ?? 2, temperature: e.temperature ?? 0.85, language: e.language ?? 'en' })
  } else {
    d.negative = ids.negative && 'text' in api[ids.negative].inputs ? api[ids.negative].inputs.text : ''
  }
  return d
}

/**
 * 照一槽的提示詞與設定改一份工作流（不動原本的）。
 * p：{ seed, prefix, seconds, steps, cfg, sampler, scheduler, shift,
 *      音樂：tags, lyrics, bpm, keyscale, timesignature, language, generate_audio_codes, lm_cfg, temperature；
 *      音效：prompt, negative }
 */
export function buildPrompt(base, ids, kind, p) {
  const api = structuredClone(base)
  const ks = api[ids.sampler].inputs
  if ('seed' in ks) ks.seed = p.seed; else ks.noise_seed = p.seed
  for (const [k, v] of [['steps', p.steps], ['cfg', p.cfg], ['sampler_name', p.sampler], ['scheduler', p.scheduler]]) if (v != null && v !== '') ks[k] = k === 'steps' || k === 'cfg' ? Number(v) : v
  if (ids.auraflow && p.shift != null && p.shift !== '') api[ids.auraflow].inputs.shift = Number(p.shift)
  if (ids.latent && 'seconds' in api[ids.latent].inputs) Object.assign(api[ids.latent].inputs, { seconds: Number(p.seconds), batch_size: 1 })
  for (const k of ids.seconds) Object.assign(api[k].inputs, { seconds_start: 0, seconds_total: Number(p.seconds) })
  for (const k of ids.save) if ('filename_prefix' in api[k].inputs) api[k].inputs.filename_prefix = p.prefix
  if (kind === 'music') {
    const e = api[ids.encoder].inputs
    Object.assign(e, { tags: p.tags, lyrics: p.lyrics ?? '[Instrumental]' })
    if ('seed' in e) e.seed = p.seed
    if ('duration' in e) e.duration = Number(p.seconds)
    if ('bpm' in e && p.bpm) e.bpm = Number(p.bpm)
    if ('keyscale' in e && p.keyscale) e.keyscale = p.keyscale
    if ('timesignature' in e && p.timesignature) e.timesignature = String(p.timesignature)
    if ('language' in e && p.language) e.language = p.language
    if ('generate_audio_codes' in e && p.generate_audio_codes != null) e.generate_audio_codes = !!p.generate_audio_codes
    if ('cfg_scale' in e && p.lm_cfg != null && p.lm_cfg !== '') e.cfg_scale = Number(p.lm_cfg)
    if ('temperature' in e && p.temperature != null && p.temperature !== '') e.temperature = Number(p.temperature)
  } else {
    api[ids.positive].inputs.text = p.prompt
    if (ids.negative && 'text' in api[ids.negative].inputs) api[ids.negative].inputs.text = p.negative ?? ''
  }
  return api
}

// ---------------------------------------------------------------- ComfyUI

async function comfyJson(url, payload) {
  let res
  try {
    res = await fetch(url, payload ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : undefined)
  } catch (e) {
    throw new Error(`連不上 ComfyUI（${url}）：${e.cause?.code || e.message}。請確認 ComfyUI 已經啟動，或用 --comfy 指定網址`)
  }
  const text = await res.text()
  if (!res.ok) throw new Error(`${url} 回 ${res.status}：${text.slice(0, 800)}`)
  return JSON.parse(text)
}

/** 送一份工作流，等它跑完，把輸出的音檔下載到 dir/<stem>.<副檔名> */
export async function runComfy(server, prompt, dir, stem, limitMs = 1_800_000) {
  const res = await comfyJson(`${server}/prompt`, { prompt, client_id: crypto.randomUUID() })
  if (res.node_errors && Object.keys(res.node_errors).length) throw new Error(`ComfyUI 拒絕這份工作流：${JSON.stringify(res.node_errors).slice(0, 800)}`)
  const pid = res.prompt_id
  const started = Date.now()
  let entry
  for (;;) {
    const hist = await comfyJson(`${server}/history/${pid}`)
    if (hist[pid]) {
      entry = hist[pid]
      const st = entry.status || {}
      if (st.status_str === 'error') throw new Error(`ComfyUI 執行失敗：${JSON.stringify(st.messages || []).slice(0, 800)}`)
      if (st.completed !== false) break
    }
    if (Date.now() - started > limitMs) throw new Error(`等了 ${limitMs / 1000} 秒還沒做完（prompt_id ${pid}）`)
    await sleep(1500)
  }
  const saved = []
  for (const out of Object.values(entry.outputs || {})) {
    for (const a of out.audio || []) {
      if (a.type && a.type !== 'output') continue
      const q = new URLSearchParams({ filename: a.filename, subfolder: a.subfolder || '', type: a.type || 'output' })
      const r = await fetch(`${server}/view?${q}`)
      if (!r.ok) throw new Error(`從 ComfyUI 下載音檔失敗（${r.status}）`)
      const ext = path.extname(a.filename) || '.flac'
      const file = path.join(dir, `${stem}${saved.length ? `_${saved.length}` : ''}${ext}`)
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()))
      saved.push({ file, comfy_audio: a })
    }
  }
  if (!saved.length) throw new Error('做完了但沒有輸出音檔（工作流要有 SaveAudio 或 SaveAudioAdvanced）')
  return saved
}

// ---------------------------------------------------------------- 後製（ffmpeg，選用）

let ffmpegCache
/** 這台機器有沒有 ffmpeg，與它能編哪些格式 */
export function ffmpegInfo(bin = 'ffmpeg') {
  if (ffmpegCache) return ffmpegCache
  const v = spawnSync(bin, ['-hide_banner', '-encoders'], { encoding: 'utf8' })
  if (v.error || v.status !== 0) return (ffmpegCache = { ok: false, bin })
  const enc = v.stdout
  return (ffmpegCache = { ok: true, bin, vorbis: /\blibvorbis\b/.test(enc), mp3: /\blibmp3lame\b/.test(enc), opus: /\blibopus\b/.test(enc) })
}

function ff(bin, args) {
  const r = spawnSync(bin, ['-hide_banner', '-nostdin', '-y', ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.error) throw new Error(`ffmpeg 執行不了：${r.error.message}`)
  if (r.status !== 0) throw new Error(`ffmpeg 失敗：${(r.stderr || '').split('\n').slice(-6).join(' ')}`)
  return r.stderr || ''
}

/** 音檔的長度（秒） */
export function durationOf(bin, file) {
  const err = spawnSync(bin, ['-hide_banner', '-i', file], { encoding: 'utf8' }).stderr || ''
  const m = err.match(/Duration:\s*(\d+):(\d+):([\d.]+)/)
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null
}

/**
 * 把選定的一個音檔做成遊戲用的檔：
 * - 音效、介面音：去掉頭尾的靜音、結尾淡出 30 毫秒、峰值拉到 peak（dBFS）。
 * - 音樂、環境音：loopCrossfade 秒大於 0 時，把結尾和開頭疊起來做成無縫循環（長度少掉那幾秒）；響度用 loudnorm 拉到 lufs。
 * 輸出 <dstBase>.ogg（Vorbis）與 <dstBase>.mp3（播放層先試 ogg，播不了換 mp3）；回傳寫出的檔。
 */
export function postProcess(src, dstBase, o) {
  const info = ffmpegInfo(o.bin)
  if (!info.ok) throw new Error('沒有 ffmpeg')
  const tmp = `${dstBase}.tmp.wav`
  const filters = []
  let inputArgs = ['-i', src]
  let complex = null
  if (o.short) {
    filters.push('silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.01', 'areverse', 'silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.02', 'afade=t=in:d=0.03', 'areverse')
  } else if (o.loopCrossfade > 0) {
    const dur = durationOf(info.bin, src)
    const F = Number(o.loopCrossfade)
    if (!dur || dur < F * 3) throw new Error(`音檔太短（${dur ?? '?'} 秒），做不了 ${F} 秒的循環接縫`)
    // 同一個檔讀兩次（用 asplit 分成兩路時 acrossfade 會卡住、輸出空的）
    inputArgs = ['-i', src, '-i', src]
    complex = `[0:a]atrim=start=${F},asetpts=PTS-STARTPTS[a];[1:a]atrim=end=${F},asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d=${F}:c1=qsin:c2=qsin[o]`
  }
  // 第一步：剪接（輸出無損的暫存檔）
  if (complex) ff(info.bin, [...inputArgs, '-filter_complex', complex, '-map', '[o]', '-c:a', 'pcm_s16le', tmp])
  else ff(info.bin, [...inputArgs, ...(filters.length ? ['-af', filters.join(',')] : []), '-c:a', 'pcm_s16le', tmp])
  const cut = durationOf(info.bin, tmp)
  if (!cut || cut < 0.05) { fs.rmSync(tmp, { force: true }); throw new Error('剪接之後沒有聲音（整段被當成靜音剪掉，或檔讀不出來）') }
  // 第二步：音量
  let gainFilter
  if (o.short) {
    const err = ff(info.bin, ['-i', tmp, '-af', 'volumedetect', '-f', 'null', '-'])
    const m = err.match(/max_volume:\s*(-?[\d.]+) dB/)
    const max = m ? Number(m[1]) : 0
    gainFilter = `volume=${(Number(o.peak ?? -1) - max).toFixed(2)}dB`
  } else {
    gainFilter = `loudnorm=I=${Number(o.lufs ?? -18)}:TP=-1.5:LRA=11`
  }
  const out = []
  const rate = ['-ar', '44100']
  if (info.vorbis) { ff(info.bin, ['-i', tmp, '-af', gainFilter, ...rate, '-c:a', 'libvorbis', '-q:a', '5', `${dstBase}.ogg`]); out.push(`${dstBase}.ogg`) }
  if (info.mp3) { ff(info.bin, ['-i', tmp, '-af', gainFilter, ...rate, '-c:a', 'libmp3lame', '-q:a', '2', `${dstBase}.mp3`]); out.push(`${dstBase}.mp3`) }
  if (!out.length) { ff(info.bin, ['-i', tmp, '-af', gainFilter, ...rate, '-c:a', 'flac', `${dstBase}.flac`]); out.push(`${dstBase}.flac`) }
  fs.rmSync(tmp, { force: true })
  return out
}

// ---------------------------------------------------------------- 世界包

/** 兩種模型的授權欄（暫定；見 README「授權」） */
export const LICENSES = {
  music: { name: 'AI 生成（ACE-Step 1.5）', author: '本機生成', url: 'https://huggingface.co/ACE-Step/Ace-Step1.5' },
  sfx: { name: 'AI 生成（Stable Audio Open 1.0；Stability AI Community License）', author: '本機生成', url: 'https://huggingface.co/stabilityai/stable-audio-open-1.0' },
}

/**
 * 把匯出紀錄（export 資料夾的 audiogen.json）寫成一個玩家的世界包：只有 audio_asset，同一槽整筆取代內建的。
 * src 是相對 ui/public/audio/ 的路徑；音效與介面音在最後接上原本的合成音，檔讀不到時退回合成音。
 */
export function buildPack(record, slots, version) {
  const byId = new Map(slots.map((s) => [s.id, s]))
  const assets = []
  for (const [id, r] of Object.entries(record.slots || {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const s = byId.get(id)
    if (!s) continue
    const src = [...r.files]
    if (s.synth) src.push(s.synth)
    const a = { id, name: s.label, src: src.slice(0, 4), license: LICENSES[s.engine] }
    if (s.channel === 'bgm' || s.channel === 'amb') a.loop = true
    if (r.gain != null && Number(r.gain) !== 1) a.gain = Number(r.gain)
    assets.push(a)
  }
  return {
    format: 'cpp-worldpack', id: 'audiogen', name: '本機生成的聲音', version, role: 'player',
    author: '聲音生成工具（tools/audiogen）',
    needs: { format: 1, packs: ['rules'] },
    content: { audio_asset: assets },
  }
}
