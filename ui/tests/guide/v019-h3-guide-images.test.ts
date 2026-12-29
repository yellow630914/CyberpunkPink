// v0.1.9 H3 指南的示意圖（接圖）。不變式 5118～5120：①沒有圖的頁不畫圖、不畫框；②內建的圖只配描述沒被改寫的那一頁，玩家自己寫的圖檔位址優先；
// ③網址從 BASE_URL 開頭；④清單和 public/guide/ 一致，檢查腳本抓得到對不上的檔名、太寬、太大。
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { GUIDE_IMAGES } from '../../src/data/guideImages.generated'
import { guidePicture } from '../../src/lib/guideImage'
import GuideDialog from '../../src/dialogs/GuideDialog.vue'
import { useEngine } from '../../src/stores/engine'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
interface Scan { total: number; images: Array<{ key: string; w: number; h: number; bytes: number; for: string }>; errors: string[]; missing: Array<{ key: string }> }
interface Tool { IMAGE_DIR: string; MANIFEST: string; readGuides(): unknown[]; scanGuideImages(dir: string, guides: unknown[]): Scan; manifestText(images: Scan['images']): string }
const tool = (await import(/* @vite-ignore */ new URL('../../scripts/guide-images.mjs', import.meta.url).href)) as Tool

const IMG = '圖：主畫面全景。'
const LIST = { 'g_main-2': { w: 1280, h: 720, for: IMG } }

describe('不變式 5118：哪一頁畫哪一張', () => {
  it('清單上有、描述一樣：網址從 BASE_URL 開頭，替代文字去掉「圖：」', () => {
    expect(guidePicture('g_main', 1, IMG, LIST)).toEqual({ src: `${import.meta.env.BASE_URL}guide/g_main-2.webp`, alt: '主畫面全景。', w: 1280, h: 720 })
  })
  it('清單上沒有、頁對不上、描述被玩家改寫或清空：沒有圖', () => {
    expect(guidePicture('g_main', 0, IMG, LIST)).toBeNull()
    expect(guidePicture('constructor', 0, IMG, LIST)).toBeNull()
    expect(guidePicture('g_main', 1, '圖：我自己的主畫面。', LIST)).toBeNull()
    expect(guidePicture('g_main', 1, '', LIST)).toBeNull()
  })
  it('玩家自己寫的圖檔位址優先', () => {
    expect(guidePicture('g_main', 1, 'https://example.com/a.png', LIST)).toEqual({ src: 'https://example.com/a.png', alt: '' })
  })
})

describe('不變式 5119：指南視窗', () => {
  it('每一頁：清單上有才有圖框，描述不當字印出來', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const g = useEngine().guides.of('g_main')!
    const app = createSSRApp(GuideDialog, { entryId: 1, guideId: 'g_main' })
    app.use(pinia)
    const h = await renderToString(app)
    expect(h).toContain(g.pages[0]!.text)
    expect(h.includes('data-guide-figure')).toBe('g_main-1' in GUIDE_IMAGES)
    expect(h.replace(/<[^>]+>/g, '')).not.toContain('圖：')
  })
})

describe('不變式 5120：清單與檢查腳本', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guide-images-'))
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  /** 只有檔頭的 webp（VP8X） */
  function webp(name: string, w: number, h: number, bytes = 64) {
    const b = Buffer.alloc(bytes)
    b.write('RIFF', 0, 'latin1'); b.write('WEBPVP8X', 8, 'latin1')
    b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3)
    writeFileSync(join(dir, name), b)
  }
  const guides = [{ id: 'g_main', title: '主畫面', pages: [{ image: IMG }, { image: '圖：地圖。' }] }, { id: 'g_time', title: '時間', pages: [{ image: '圖：時段。' }] }]

  it('清單和 public/guide/ 現在的圖一致，圖都合規格', () => {
    const r = tool.scanGuideImages(tool.IMAGE_DIR, tool.readGuides())
    expect(r.errors).toEqual([])
    expect(readFileSync(tool.MANIFEST, 'utf8')).toBe(tool.manifestText(r.images))
  })
  it('沒有資料夾就是零張、全部列為還缺', () => {
    const r = tool.scanGuideImages(join(dir, 'none'), guides)
    expect([r.images, r.errors, r.missing.map(m => m.key)]).toEqual([[], [], ['g_main-1', 'g_main-2', 'g_time-1']])
  })
  it('抓得到對不上的檔名、不是 webp、太寬、太大；其餘列為還缺', () => {
    webp('g_main-1.webp', 1280, 720)
    webp('g_main-3.webp', 10, 10); webp('g_main-01.webp', 10, 10); webp('g_nope-1.webp', 10, 10)
    webp('g_time-1.webp', 1601, 10, 120 * 1024 + 1)
    writeFileSync(join(dir, 'g_main-2.webp'), 'not an image')
    writeFileSync(join(dir, 'g_main-2.png'), '')
    const r = tool.scanGuideImages(dir, guides)
    expect(r.images.map(x => [x.key, x.w, x.h])).toEqual([['g_main-1', 1280, 720], ['g_time-1', 1601, 10]])
    expect(r.errors.map(e => e.split('：')[0])).toEqual(['g_main-01.webp', 'g_main-2.png', 'g_main-2.webp', 'g_main-3.webp', 'g_nope-1.webp', 'g_time-1.webp', 'g_time-1.webp'])
    expect(r.missing.map(m => m.key)).toEqual(['g_main-2'])
    expect(tool.manifestText(r.images)).toContain(`"g_main-1": { w: 1280, h: 720, for: "${IMG}" },`)
  })
})
