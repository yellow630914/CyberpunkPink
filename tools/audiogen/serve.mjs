// 緋夜城的聲音生成工具：本機伺服器（網頁、轉 ComfyUI、存檔、後製、寫世界包）。
// 只用 Node 內建模組（Node 18 以上），不必 npm install：
//     node serve.mjs
// 然後打開 http://127.0.0.1:8191
// 參數：
//     --comfy http://127.0.0.1:8188              ComfyUI 的網址（也可以設 COMFY_URL）
//     --port 8191                                這個工具的連接埠
//     --music-workflow workflows/music-ace-step-1.5.json    音樂的工作流（ACE-Step 1.5）
//     --sfx-workflow workflows/sfx-stable-audio-open.json   音效與環境音的工作流（Stable Audio Open 1.0）
//     --export ../../ui/public/audio             選定的檔匯出到哪裡（遊戲讀 ui/public/audio/）
//     --ffmpeg ffmpeg                            ffmpeg 的路徑（沒有也能用，只是不做後製）
// 端點：
//     GET  /api/slots                       全部的槽、提示詞（手改的優先）、每一槽有幾個成品、匯出了沒
//     GET  /api/defaults                    兩份工作流原本的設定
//     GET  /api/status                      ComfyUI 的網址、ffmpeg、匯出資料夾
//     GET  /api/slot?id=                    一槽的提示詞、成品、匯出
//     POST /api/prompt      {id, prompt}           存手改的提示詞（out/<id>/prompt.json）
//     POST /api/resetPrompt {id}                   丟掉手改的提示詞
//     POST /api/preview     {id, settings}         看要送出的工作流（不送）
//     POST /api/generate    {id, settings}         生成一個，存到 out/<id>/
//     POST /api/export      {id, file, post}       選這個：後製後寫到匯出資料夾，並記進 audiogen.json
//     POST /api/unexport    {id}                   取消匯出
//     POST /api/delete      {id, file}             刪掉一個成品（連同 .json）
//     POST /api/pack                               把匯出紀錄寫成世界包 audiogen-pack.json
//     GET  /out/<id>/<檔>、/export/<頻道>/<檔>     聽

import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SAFE_ID, SAFE_FILE, AUDIO_EXT, readJson, writeJson, isFile, loadSlots, seedOf, uiToApi, findNodes, workflowDefaults,
  buildPrompt, runComfy, ffmpegInfo, postProcess, buildPack,
} from './lib.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const OUT = path.join(HERE, 'out')

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def
}
const COMFY = arg('comfy', process.env.COMFY_URL || 'http://127.0.0.1:8188').replace(/\/+$/, '')
const HOST = arg('host', '127.0.0.1')
const PORT = Number(arg('port', '8191'))
const EXPORT = path.resolve(HERE, arg('export', '../../ui/public/audio'))
const FFMPEG = arg('ffmpeg', process.env.FFMPEG || 'ffmpeg')
const RECORD = path.join(EXPORT, 'audiogen.json')
const PACK = path.join(EXPORT, 'audiogen-pack.json')

class BadRequest extends Error {}

const WF = {}
for (const [kind, file] of [['music', arg('music-workflow', 'workflows/music-ace-step-1.5.json')], ['sfx', arg('sfx-workflow', 'workflows/sfx-stable-audio-open.json')]]) {
  const p = path.resolve(HERE, file)
  const api = uiToApi(readJson(p))
  const ids = findNodes(api, kind)
  WF[kind] = { file: p, api, ids, defaults: workflowDefaults(api, ids, kind) }
}

// 每次都重讀，改了 prompts/ 不用重開伺服器
const slotList = () => loadSlots(HERE)
function slotOf(id) {
  if (!SAFE_ID.test(id || '')) throw new BadRequest('id 不正確')
  const s = slotList().find((x) => x.id === id)
  if (!s) throw new BadRequest(`清單裡沒有 ${id}`)
  return s
}
const slotDir = (id) => path.join(OUT, id)
const promptPath = (id) => path.join(slotDir(id), 'prompt.json')
/** 這一槽現在的提示詞：手改過的（out/<id>/prompt.json）蓋在 prompts/ 的上面 */
function promptOf(s) {
  const own = isFile(promptPath(s.id)) ? readJson(promptPath(s.id)) : null
  return { ...s, ...(own || {}), id: s.id, label: s.label, edited: !!own }
}
const extOf = (f) => path.extname(f).toLowerCase()
function checkFile(name) {
  if (!SAFE_FILE.test(name || '') || name.startsWith('.')) throw new BadRequest('檔名不正確')
  return name
}
const record = () => (isFile(RECORD) ? readJson(RECORD) : { slots: {} })

function takes(id) {
  const d = slotDir(id)
  if (!fs.existsSync(d)) return []
  return fs.readdirSync(d).sort().reverse().filter((f) => AUDIO_EXT[extOf(f)]).map((f) => {
    const meta = path.join(d, f.slice(0, -extOf(f).length) + '.json')
    return { file: f, url: `/out/${id}/${f}`, meta: isFile(meta) ? readJson(meta) : {} }
  })
}

const num = (v, lo, hi, name) => {
  const n = Number(v)
  if (!(n >= lo && n <= hi)) throw new BadRequest(`${name}要在 ${lo}～${hi} 之間`)
  return n
}

/** 網頁的設定蓋在工作流的預設上，再加上這一槽的提示詞 */
function paramsOf(s, body) {
  const kind = s.engine
  const st = { ...WF[kind].defaults, ...(body.settings || {}) }
  const p = promptOf(s)
  num(st.steps, 1, 500, '步數')
  num(st.cfg, 0, 30, 'CFG')
  const seed = st.seedMode === 'random' ? Math.floor(Math.random() * 2 ** 48)
    : st.seedMode === 'manual' && Number.isSafeInteger(Number(st.seed)) ? Number(st.seed)
      : seedOf(s.id) + Number(st.seedOffset || 0)
  const join = (a, b) => [a, b].map((x) => String(x || '').trim()).filter(Boolean).join(kind === 'music' ? ' ' : ', ')
  const out = { ...st, seed, prefix: `cyberpunkpink/${s.id}` }
  if (kind === 'music') {
    Object.assign(out, {
      tags: join(p.tags, st.tagSuffix), lyrics: p.lyrics || '[Instrumental]', bpm: num(p.bpm, 10, 300, 'BPM'),
      keyscale: p.keyscale, timesignature: p.timesignature || '4', seconds: num(p.duration, 5, 600, '長度'),
    })
  } else {
    Object.assign(out, { prompt: join(p.prompt, s.channel === 'amb' ? st.ambSuffix : st.sfxSuffix), negative: join(st.negative, p.negative), seconds: num(p.seconds, 1, 47, '長度') })
  }
  return out
}

const api = {
  async prompt(b) {
    const s = slotOf(b.id)
    const keep = s.engine === 'music' ? ['tags', 'lyrics', 'bpm', 'keyscale', 'timesignature', 'duration', 'loop_crossfade', 'note'] : ['prompt', 'negative', 'seconds', 'loop_crossfade', 'gain', 'note']
    const own = {}
    for (const k of keep) if (b.prompt && b.prompt[k] !== undefined && b.prompt[k] !== '') own[k] = b.prompt[k]
    writeJson(promptPath(s.id), own)
    return { prompt: promptOf(s) }
  },
  async resetPrompt(b) {
    const s = slotOf(b.id)
    fs.rmSync(promptPath(s.id), { force: true })
    return { prompt: promptOf(s) }
  },
  async preview(b) {
    const s = slotOf(b.id)
    const p = paramsOf(s, b)
    return { params: p, workflow: buildPrompt(WF[s.engine].api, WF[s.engine].ids, s.engine, p) }
  },
  async generate(b) {
    const s = slotOf(b.id)
    const p = paramsOf(s, b)
    const prompt = buildPrompt(WF[s.engine].api, WF[s.engine].ids, s.engine, p)
    const dir = slotDir(s.id)
    fs.mkdirSync(dir, { recursive: true })
    const d = new Date()
    const z = (n) => String(n).padStart(2, '0')
    const stem = `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}-${p.seed}`
    const saved = await runComfy(COMFY, prompt, dir, stem)
    const out = []
    for (const x of saved) {
      const meta = { slot: s.id, engine: s.engine, workflow: path.basename(WF[s.engine].file), seed: p.seed, seconds: p.seconds, steps: Number(p.steps), cfg: Number(p.cfg), sampler: p.sampler, scheduler: p.scheduler, saved_at: d.toISOString(), comfy_audio: x.comfy_audio }
      if (s.engine === 'music') Object.assign(meta, { tags: p.tags, lyrics: p.lyrics, bpm: p.bpm, keyscale: p.keyscale, timesignature: p.timesignature, shift: p.shift, lm_cfg: p.lm_cfg, temperature: p.temperature, generate_audio_codes: p.generate_audio_codes })
      else Object.assign(meta, { prompt: p.prompt, negative: p.negative })
      writeJson(x.file.replace(/\.[^.]+$/, '.json'), meta)
      const f = path.basename(x.file)
      out.push({ file: f, url: `/out/${s.id}/${f}` })
    }
    console.log(`生成 ${s.id} 種子 ${p.seed} → ${out.map((x) => x.file).join(', ')}`)
    return { seed: p.seed, takes: out }
  },
  async export(b) {
    const s = slotOf(b.id)
    const src = path.join(slotDir(s.id), checkFile(b.file))
    if (!AUDIO_EXT[extOf(src)] || !isFile(src)) throw new BadRequest('找不到這個成品')
    const post = b.post || {}
    const p = promptOf(s)
    const dir = path.join(EXPORT, s.channel)
    fs.mkdirSync(dir, { recursive: true })
    for (const f of fs.readdirSync(dir)) if (f.slice(0, -extOf(f).length) === s.id) fs.unlinkSync(path.join(dir, f))
    const base = path.join(dir, s.id)
    let files
    let note = null
    if (post.process !== false && ffmpegInfo(FFMPEG).ok) {
      const short = s.channel === 'sfx' || s.channel === 'ui'
      files = postProcess(src, base, {
        bin: FFMPEG, short,
        loopCrossfade: short ? 0 : Number(post.loopCrossfade ?? p.loop_crossfade ?? 0),
        peak: Number(post.peak ?? -1),
        lufs: Number(post.lufs ?? (s.channel === 'amb' ? -26 : -18)),
      })
    } else {
      files = [`${base}${extOf(src)}`]
      fs.copyFileSync(src, files[0])
      note = ffmpegInfo(FFMPEG).ok ? '沒有後製（照原檔複製）' : '沒有 ffmpeg：照原檔複製，沒有做循環接縫與音量'
    }
    const rec = record()
    rec.slots[s.id] = {
      files: files.map((f) => path.relative(EXPORT, f).split(path.sep).join('/')),
      from: path.basename(src), gain: p.gain ?? 1, post, at: new Date().toISOString(),
    }
    writeJson(RECORD, rec)
    return { files: rec.slots[s.id].files, note }
  },
  async unexport(b) {
    const s = slotOf(b.id)
    const rec = record()
    for (const f of rec.slots[s.id]?.files || []) fs.rmSync(path.join(EXPORT, f), { force: true })
    delete rec.slots[s.id]
    writeJson(RECORD, rec)
    return { ok: true }
  },
  async delete(b) {
    const s = slotOf(b.id)
    const f = path.join(slotDir(s.id), checkFile(b.file))
    if (!AUDIO_EXT[extOf(f)] || !isFile(f)) throw new BadRequest('找不到這個成品')
    fs.unlinkSync(f)
    fs.rmSync(f.slice(0, -extOf(f).length) + '.json', { force: true })
    return { ok: true }
  },
  async pack() {
    const old = isFile(PACK) ? readJson(PACK) : null
    const pack = buildPack(record(), slotList(), (Number(old?.version) || 0) + 1)
    writeJson(PACK, pack)
    return { file: PACK, count: pack.content.audio_asset.length, version: pack.version }
  },
}

function slotsView() {
  const rec = record()
  return slotList().map((s) => {
    const p = promptOf(s)
    return { ...p, takes: takes(s.id).length, exported: rec.slots[s.id] ?? null, fixedSeed: seedOf(s.id) }
  })
}

async function comfyProxy(p) {
  try {
    const res = await fetch(COMFY + p)
    return [res.status, Buffer.from(await res.arrayBuffer()), res.headers.get('content-type') || 'application/octet-stream']
  } catch (e) {
    return [502, JSON.stringify({ error: `連不上 ComfyUI（${COMFY}）：${e.cause?.code || e.message}` }), 'application/json']
  }
}

function send(res, code, data, ctype = 'application/json; charset=utf-8') {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(typeof data === 'string' ? data : JSON.stringify(data))
  res.writeHead(code, { 'Content-Type': ctype, 'Content-Length': buf.length, 'Cache-Control': 'no-store' })
  res.end(buf)
}
function sendFile(res, p) {
  if (!isFile(p)) return send(res, 404, { error: '找不到檔案' })
  const e = extOf(p)
  send(res, 200, fs.readFileSync(p), AUDIO_EXT[e] || (e === '.html' ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8'))
}
const readBody = (req) => new Promise((ok, fail) => {
  const parts = []
  req.on('data', (c) => parts.push(c))
  req.on('end', () => ok(Buffer.concat(parts)))
  req.on('error', fail)
})

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x')
  const p = decodeURIComponent(u.pathname)
  try {
    if (req.method === 'GET') {
      if (p === '/' || p === '/index.html') return sendFile(res, path.join(HERE, 'index.html'))
      if (p.startsWith('/comfy/')) return send(res, ...(await comfyProxy(req.url.slice('/comfy'.length))))
      if (p === '/api/slots') return send(res, 200, { slots: slotsView() })
      if (p === '/api/defaults') return send(res, 200, { music: WF.music.defaults, sfx: WF.sfx.defaults, workflows: { music: path.basename(WF.music.file), sfx: path.basename(WF.sfx.file) } })
      if (p === '/api/status') return send(res, 200, { comfy: COMFY, ffmpeg: ffmpegInfo(FFMPEG), export: EXPORT, pack: isFile(PACK) ? PACK : null })
      if (p === '/api/slot') {
        const s = slotOf(u.searchParams.get('id'))
        return send(res, 200, { slot: promptOf(s), takes: takes(s.id), exported: record().slots[s.id] ?? null, fixedSeed: seedOf(s.id) })
      }
      let m = p.match(/^\/out\/([^/]+)\/([^/]+)$/)
      if (m) { slotOf(m[1]); return sendFile(res, path.join(slotDir(m[1]), checkFile(m[2]))) }
      m = p.match(/^\/export\/(bgm|sfx|ui|amb)\/([^/]+)$/)
      if (m) return sendFile(res, path.join(EXPORT, m[1], checkFile(m[2])))
      return send(res, 404, { error: '找不到' })
    }
    if (req.method === 'POST') {
      const m = p.match(/^\/api\/(\w+)$/)
      const fn = m && Object.hasOwn(api, m[1]) ? api[m[1]] : null
      if (!fn) return send(res, 404, { error: '找不到' })
      const raw = await readBody(req)
      const body = JSON.parse(raw.length ? raw.toString('utf8') : '{}')
      return send(res, 200, await fn(body))
    }
    send(res, 405, { error: '不支援的方法' })
  } catch (e) {
    console.log(`${req.method} ${p} 失敗：${e.message}`)
    send(res, e instanceof BadRequest ? 400 : 500, { error: e.message })
  }
})
server.requestTimeout = 0 // 一首歌可能要好幾分鐘
server.headersTimeout = 0
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `連接埠 ${PORT} 已經被占用：換一個，例如 --port 8192` : e.message)
  process.exit(1)
})
server.listen(PORT, HOST, () => {
  const ff = ffmpegInfo(FFMPEG)
  console.log(`緋夜城聲音生成工具：http://${HOST}:${PORT}　（ComfyUI：${COMFY}，Ctrl+C 結束）`)
  console.log(`工作流：音樂 ${path.basename(WF.music.file)}、音效 ${path.basename(WF.sfx.file)}；匯出到 ${EXPORT}`)
  console.log(ff.ok ? `ffmpeg：有（ogg ${ff.vorbis ? '可' : '不可'}、mp3 ${ff.mp3 ? '可' : '不可'}）` : 'ffmpeg：沒有（匯出時照原檔複製，不做循環接縫與音量）')
  const all = slotList()
  console.log(`槽：音樂 ${all.filter((s) => s.channel === 'bgm').length}、音效 ${all.filter((s) => s.channel === 'sfx').length}、介面 ${all.filter((s) => s.channel === 'ui').length}、環境 ${all.filter((s) => s.channel === 'amb').length}`)
})
