#!/usr/bin/env node
// 測試用的本機「AI 服務」：遊戲（或任何相容 OpenAI 格式的程式）把請求送來，存成檔案，等人（子代理）把回覆寫成檔案再送回去。
// 不連外、不讀任何金鑰或登入憑證；收到的 Authorization 不記錄。
//   node tools/tests/ai-bridge.mjs serve <資料夾> [埠=5460]   開服務；遊戲的來源選「相容 OpenAI」，網址 http://127.0.0.1:<埠>/v1，金鑰隨便填
//   node tools/tests/ai-bridge.mjs next <資料夾> [等幾秒=540] [已看過的編號,逗號隔開]
//       等下一份還沒回的請求並印出來（和已看過的某一份完全相同的段落只寫「同第 N 份」）；沒等到印 NONE
//   回覆：把整段回答寫進 <資料夾>/<編號>.res.tmp，再 mv 成 <編號>.res.txt（先寫好再改名，才不會讀到一半）
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [mode, dir, a, b] = process.argv.slice(2)
if (!['serve', 'next'].includes(mode) || !dir) { console.error('用法：serve <資料夾> [埠] ｜ next <資料夾> [秒] [看過的編號]'); process.exit(2) }
mkdirSync(dir, { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ids = () => readdirSync(dir).filter((f) => /^\d{4}\.req\.json$/.test(f)).map((f) => f.slice(0, 4)).sort()
const resOf = (id) => join(dir, `${id}.res.txt`)
const goneOf = (id) => join(dir, `${id}.gone`)
const textOf = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text ?? '').join('\n') : '')

if (mode === 'next') {
  const end = Date.now() + (Number(a) || 540) * 1000
  const seen = new Map()
  for (const id of (b ?? '').split(',').filter(Boolean)) {
    const f = join(dir, `${id}.req.json`)
    if (existsSync(f)) for (const m of JSON.parse(readFileSync(f, 'utf8')).messages) if (!seen.has(textOf(m.content))) seen.set(textOf(m.content), id)
  }
  for (;;) {
    const id = ids().find((i) => !existsSync(resOf(i)) && !existsSync(goneOf(i)))
    if (id) {
      const r = JSON.parse(readFileSync(join(dir, `${id}.req.json`), 'utf8'))
      console.log(`===== 第 ${id} 份請求（回覆寫到 ${resOf(id)}）=====`)
      for (const m of r.messages) { const t = textOf(m.content); console.log(`\n----- ${m.role} -----\n${seen.has(t) && t.length > 400 ? `（同第 ${seen.get(t)} 份的這一段）` : t}`) }
      if (r.schema) console.log(`\n----- 只回一份符合這個格式的 JSON，前後不加任何字 -----\n${JSON.stringify(r.schema)}`)
      break
    }
    if (Date.now() > end) { console.log('NONE'); break }
    await sleep(500)
  }
} else {
  const port = Number(a) || 5460
  let n = Number(ids().at(-1) ?? 0)
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-private-network': 'true' }
  createServer(async (req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end() }
    if (req.url?.endsWith('/models')) { res.writeHead(200, { ...cors, 'content-type': 'application/json' }); return res.end(JSON.stringify({ object: 'list', data: [{ id: 'bridge', object: 'model' }] })) }
    if (req.method !== 'POST' || !req.url?.endsWith('/chat/completions')) { res.writeHead(404, cors); return res.end() }
    let raw = ''
    for await (const c of req) raw += c.toString('utf8')
    let body
    try { body = JSON.parse(raw) } catch { res.writeHead(400, cors); return res.end('{"error":{"message":"bad json"}}') }
    const id = String(++n).padStart(4, '0')
    const f = join(dir, `${id}.req.json`)
    writeFileSync(`${f}.tmp`, JSON.stringify({ at: new Date().toISOString(), messages: body.messages ?? [], ...(body.response_format?.json_schema ? { schema: body.response_format.json_schema.schema } : {}), ...(body.tools ? { tools: body.tools } : {}) }, null, 1))
    renameSync(`${f}.tmp`, f)
    let open = true
    res.on('close', () => { if (open) { open = false; writeFileSync(goneOf(id), '') } })   // 遊戲取消了：不用回
    const chunk = (delta, finish = null) => `data: ${JSON.stringify({ id, object: 'chat.completion.chunk', model: 'bridge', choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`
    if (body.stream) res.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
    let beat = Date.now()
    while (open && !existsSync(resOf(id))) {
      await sleep(300)
      if (open && body.stream && Date.now() - beat > 30_000) { beat = Date.now(); res.write(chunk({ reasoning_content: '…' })) }   // 遊戲閒置 180 秒算逾時
    }
    if (!open) return
    open = false
    const text = readFileSync(resOf(id), 'utf8').trim()
    const usage = { prompt_tokens: 0, completion_tokens: 0 }
    if (body.stream) { res.write(chunk({ content: text })); res.write(chunk({}, 'stop')); res.end('data: [DONE]\n\n') } else {
      res.writeHead(200, { ...cors, 'content-type': 'application/json' })
      res.end(JSON.stringify({ id, object: 'chat.completion', model: 'bridge', choices: [{ index: 0, message: { role: 'assistant', content: text }, finish_reason: 'stop' }], usage }))
    }
  }).listen(port, '127.0.0.1', () => console.log(`AI 轉接：http://127.0.0.1:${port}/v1　資料夾：${dir}`))
}
