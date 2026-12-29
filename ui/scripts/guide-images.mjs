// 指南的示意圖：ui/public/guide/<指南 id>-<第幾頁，從 1>.webp。
// 用法（在 ui/ 裡）：
//   npm run guide-images                    產生清單 src/data/guideImages.generated.ts（npm run dev、npm run build 會先跑；不讓建置失敗，有問題的只警告）
//   npm run guide-images:check              只檢查、不寫檔：檔名對得上指南與頁、寬度、檔案大小、清單有沒有過期，並列出還缺哪幾頁；有錯結束碼 1（缺圖不算錯）
//   npm run guide-images:check -- --dir <資料夾>   檢查別的資料夾裡的圖（還沒搬進 public/guide 之前），不看清單有沒有過期
// 指南與頁讀正式基本世界（engine/packs/base/pack.json）。清單記每張圖的寬高與那一頁當時的「圖：」描述：玩家的世界包改掉那一頁的描述時不拿原本的圖來配。
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
export const IMAGE_DIR = join(here, '../public/guide')
export const MANIFEST = join(here, '../src/data/guideImages.generated.ts')
const PACK = join(here, '../../engine/packs/base/pack.json')
/** 對話框裡最寬約 720，放大看最寬是整個視窗 */
export const MAX_WIDTH = 1600
export const MAX_BYTES = 120 * 1024

export const readGuides = () => JSON.parse(readFileSync(PACK, 'utf8')).content.guide

/** webp 的寬高（有損 VP8、無損 VP8L、延伸 VP8X 三種檔頭）；不是 webp 是 null */
export function webpSize(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null
  const kind = b.toString('latin1', 12, 16)
  if (kind === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 }
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 } }
  if (kind === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff }
  return null
}

/**
 * 看一個資料夾。images：用得上的圖（檔名對得上、讀得出寬高）；errors：要改的（太寬、太大的圖仍在 images 裡）；missing：還沒有圖的頁。
 * @param dir 圖的資料夾；沒有這個資料夾就是零張
 * @param guides 指南（id、title、pages）
 */
export function scanGuideImages(dir, guides) {
  const pages = new Map(guides.flatMap(g => g.pages.map((p, i) => [`${g.id}-${i + 1}`, { title: g.title, image: p.image }])))
  const files = existsSync(dir) ? readdirSync(dir).filter(f => !f.startsWith('.')).sort() : []
  const images = [], errors = []
  for (const f of files) {
    const key = f.replace(/\.webp$/, '')
    if (key === f) { errors.push(`${f}：不是 .webp`); continue }
    const page = pages.get(key)
    if (!page) { errors.push(`${f}：對不上任何一頁（檔名是 <指南 id>-<第幾頁，從 1>.webp）`); continue }
    const buf = readFileSync(join(dir, f))
    const size = webpSize(buf)
    if (!size) { errors.push(`${f}：內容不是 webp`); continue }
    if (size.w > MAX_WIDTH) errors.push(`${f}：寬 ${size.w}，上限 ${MAX_WIDTH}`)
    if (buf.length > MAX_BYTES) errors.push(`${f}：${(buf.length / 1024).toFixed(1)} KB，上限 ${MAX_BYTES / 1024} KB`)
    images.push({ key, ...size, bytes: buf.length, for: page.image })
  }
  const have = new Set(images.map(x => x.key))
  return { total: pages.size, images, errors, missing: [...pages].filter(([k]) => !have.has(k)).map(([key, p]) => ({ key, ...p })) }
}

export function manifestText(images) {
  const rows = images.map(x => `  ${JSON.stringify(x.key)}: { w: ${x.w}, h: ${x.h}, for: ${JSON.stringify(x.for)} },\n`)
  return `// 由 scripts/guide-images.mjs 產生，不要手改：public/guide/ 裡有哪幾張示意圖（鍵是「指南 id-第幾頁」；for 是那一頁的「圖：」描述）。\nexport const GUIDE_IMAGES: Readonly<Record<string, { w: number; h: number; for: string }>> = {\n${rows.join('')}}\n`
}

function main(args) {
  const at = args.indexOf('--dir')
  if (at >= 0 && !args[at + 1]) { console.error('--dir 後面要寫資料夾'); return 1 }
  const dir = at >= 0 ? resolve(args[at + 1]) : IMAGE_DIR
  if (at >= 0 && !existsSync(dir)) { console.error(`沒有這個資料夾：${dir}`); return 1 }
  const r = scanGuideImages(dir, readGuides())
  const text = manifestText(r.images)
  const old = existsSync(MANIFEST) ? readFileSync(MANIFEST, 'utf8') : ''
  if (at < 0 && !args.includes('--check')) {
    if (old !== text) writeFileSync(MANIFEST, text)
    for (const e of r.errors) console.warn(`guide-images：${e}`)
    console.log(`guide-images：${r.images.length}／${r.total} 頁有圖 → src/data/guideImages.generated.ts`)
    return 0
  }
  if (at < 0 && old !== text) r.errors.push('清單過期了：跑 npm run guide-images')
  if (r.missing.length) console.log(`還缺 ${r.missing.length} 頁：\n${r.missing.map(m => `  ${m.key}　${m.title}　${m.image}`).join('\n')}`)
  if (r.errors.length) console.log(`要改 ${r.errors.length} 處：\n${r.errors.map(e => `  ${e}`).join('\n')}`)
  console.log(`指南示意圖：${r.images.length}／${r.total} 頁有圖，缺 ${r.missing.length} 頁，要改 ${r.errors.length} 處`)
  return r.errors.length ? 1 : 0
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2))
