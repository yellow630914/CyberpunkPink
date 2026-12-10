// 驗收測試：dev/work/0df-style-recalc.md。走一步剩下的卡頓（瀏覽器那一側）：
//   (1) GridMap 視窗模式：格子的位置固定在整張地圖的座標上，捲動只改一層的 transform（不再每個格子各自 transition left／top，
//       主角走一步、捲動那 120 ms 每一幀都重算上百個元素的樣式）。
//   (2) 主畫面每步都問的幾個查詢，只在依賴真的變時才算：
//       只要「在不在車上」不再把每一站的計程車車資算一遍（transit.ride）、住處的規則表照內容快取（homeRules）、
//       聲音清單只看內容（audio.manifest）、住處的房間／儲藏／住戶同一份狀態同一處只算一次。
//   (3) 音效解鎖只做一次：按很多次鍵、點很多次，後端只解鎖一次。
// 不變式：2891。內容用示意局。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, Game } from '@engine/src'
import { homeRules } from '@engine/src/features/home'
import { allFeatures } from '@engine/src/features'
import { CORE_PACK } from '@engine/data'
import { useEngine } from '../../src/stores/engine'
import GridMap from '../../src/components/GridMap.vue'
import gridSrc from '../../src/components/GridMap.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import audioSrc from '../../src/stores/audio.ts?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: { currentRoute: { value: { path: '/' } } } }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const mapHtml = (props: Record<string, unknown>) => {
  const app = createSSRApp(GridMap, { cell: () => ({ kind: 'street' }), label: '測', pad: false, ...props })
  app.use(createPinia())
  return renderToString(app).then(clean)
}
const BIG = { w: 40, h: 30, viewport: { w: 15, h: 11 } }
/** 第 x,y 格的 style 屬性 */
const cellStyle = (h: string, x: number, y: number): string => h.match(new RegExp(`<div role="gridcell" class="[^"]*" style="([^"]*)" data-x="${x}" data-y="${y}"`))?.[1] ?? ''
const panStyle = (h: string): string => h.match(/<div class="[^"]*\bpan\b[^"]*" style="([^"]*)"/)?.[1] ?? ''

beforeEach(() => setActivePinia(createPinia()))

describe('0df GridMap：捲動只動一層，格子不動', () => {
  it('視窗往右捲：同一格的 style 不變，只有那一層的 transform 變', async () => {
    const a = await mapHtml({ ...BIG, center: { x: 20, y: 15 } })
    const b = await mapHtml({ ...BIG, center: { x: 21, y: 15 } })
    expect(cellStyle(a, 20, 15)).not.toBe('')
    expect(cellStyle(a, 20, 15)).toBe(cellStyle(b, 20, 15))
    expect(cellStyle(a, 14, 12)).toBe(cellStyle(b, 14, 12))
    expect(panStyle(a)).not.toBe(panStyle(b))
    // 原點 13 → 14：往左平移 14 / 40（這一層自己寬度的 35%）
    expect(panStyle(b)).toContain('translate(-35%')
    expect(panStyle(a)).toContain(`translate(${(-13 / 40) * 100}%`)
  })

  it('這一層的寬高是整張地圖占視窗的幾倍；格子的位置是整張地圖的百分比', async () => {
    const h = await mapHtml({ ...BIG, center: { x: 20, y: 15 } })
    expect(panStyle(h)).toContain(`width:${(40 / 15) * 100}%`)
    expect(panStyle(h)).toContain(`height:${(30 / 11) * 100}%`)
    expect(cellStyle(h, 20, 15)).toContain(`left:calc(${(20 / 40) * 100}% + var(--space-1) / 2)`)
    expect(cellStyle(h, 20, 15)).toContain(`top:calc(${(15 / 30) * 100}% + var(--space-1) / 2)`)
  })

  it('沒給 viewport：不是一層（display: contents），格子照舊是 .gm 的格線子項、沒有 style 的位置', async () => {
    const h = await mapHtml({ w: 6, h: 4 })
    expect(h).toMatch(/class="flat pan"/)
    expect(panStyle(h)).toBe('')
    expect(cellStyle(h, 2, 2)).not.toContain('left')
    expect(gridSrc).toContain('.pan.flat { display: contents; }')
  })

  it('動畫在那一層（transform、交給合成器），格子本身沒有 transition', () => {
    expect(gridSrc).toContain('.gm.vp .pan { position: absolute; left: 0; top: 0; transition: transform var(--dur-fast) linear; will-change: transform; }')
    expect(gridSrc).toContain('.gm.vp .c { position: absolute; }')
    expect(gridSrc).not.toMatch(/\.c\s*\{[^}]*transition/)
  })
})

describe('0df 主畫面每步都問的查詢：只在依賴變了才算', () => {
  function start(seed = 5) {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed, draft: DRAFT, demo: { on: true } })).toEqual([])
    e.setAi({ useAi: false })
    return e
  }
  const ORDER = ['east', 'south', 'west', 'north'] as const

  it('transit.ride：和 transit.view().ride 一樣；同一份狀態只算一次；主畫面問的是它', () => {
    const e = start()
    expect(mainSrc).toContain('const ride = computed(() => e.transit.ride())')
    expect(mainSrc).not.toContain('e.transit.view().ride')
    expect(e.transit.ride()).toEqual(e.transit.view().ride)
    expect(e.transit.ride()).toBe(e.transit.ride())
    const before = e.transit.ride()
    let walked = 0
    for (let i = 0; i < 8; i++) {
      const g = e.world.grid()!
      const d = ORDER.find((x) => g.moves[x] === null)
      if (!d || !e.world.walk(d).ok) break
      walked++
      expect(e.transit.ride()).toEqual(e.transit.view().ride)
    }
    expect(walked).toBeGreaterThan(0)
    // 走路不會上車
    expect(before).toBeNull()
    expect(e.transit.ride()).toBeNull()
  })

  it('audio.manifest：同一個核心問到同一份，換世界（新遊戲）才換；走一步不重算', () => {
    const e = start()
    const m = e.audio.manifest()
    expect(e.audio.manifest()).toBe(m)
    const g = e.world.grid()!
    const d = ORDER.find((x) => g.moves[x] === null)!
    expect(e.world.walk(d).ok).toBe(true)
    expect(e.audio.manifest()).toBe(m)
    // 內容和直接問引擎的一樣
    expect(m.slots.length).toBeGreaterThan(0)
    const e2 = start(6)
    expect(e2.audio.manifest()).not.toBe(m)
    expect(e2.audio.manifest()).toEqual(m)
  })

  it('音效清單的重設：同一份不重設（audio store 只在清單換了才叫播放層的 setManifest）', () => {
    expect(audioSrc).toMatch(/if \(m === manifestSet\) return/)
  })

  it('住處的房間、儲藏、住戶：同一份狀態同一處只算一次，狀態換了重算', () => {
    const e = start()
    const rooms = e.home.rooms()
    expect(e.home.rooms()).toBe(rooms)
    expect(e.home.stash()).toBe(e.home.stash())
    expect(e.home.people()).toBe(e.home.people())
    // 不同的 id 各算各的（不互相頂替）
    expect(e.home.rooms('沒有這一處')).toEqual(e.home.rooms('沒有這一處'))
    const g = e.world.grid()!
    const d = ORDER.find((x) => g.moves[x] === null)!
    expect(e.world.walk(d).ok).toBe(true)
    expect(e.home.rooms()).not.toBe(rooms)
    expect(e.home.rooms()).toEqual(rooms)
  })

  it('homeRules：同一份內容問到同一個物件、唯讀；換內容換一個；沒有那一筆也是共用的預設', () => {
    const k = new Game({ features: allFeatures(), content: [CORE_PACK], fakeProvider: new FakeProvider() }).k
    const r = homeRules(k)
    expect(homeRules(k)).toBe(r)
    expect(Object.isFrozen(r)).toBe(true)
    expect(Object.isFrozen(r.people)).toBe(true)
    const k2 = new Game({ features: allFeatures(), content: [CORE_PACK, { id: 'x', name: 'x', version: '1', content: { home_rule: [{ id: 'default', buy_weeks: 999 }] } } as never], fakeProvider: new FakeProvider() }).k
    const r2 = homeRules(k2)
    expect(r2).not.toBe(r)
    expect(r2.buy_weeks).toBe(999)
    expect(r.buy_weeks).not.toBe(999)
    expect(homeRules(k2)).toBe(r2)
  })
})

describe('0df 音效解鎖只做一次', () => {
  it('按很多次鍵、點很多次：後端的解鎖（AudioContext.resume）只叫一次', async () => {
    vi.resetModules()
    const calls = { ctor: 0, resume: 0 }
    class FakeCtx {
      state = 'suspended'
      destination = {}
      currentTime = 0
      constructor() { calls.ctor++ }
      createGain() { return { connect() { /* */ }, disconnect() { /* */ }, gain: { value: 1, setValueAtTime() { /* */ }, cancelScheduledValues() { /* */ }, linearRampToValueAtTime() { /* */ } } } }
      async resume() { calls.resume++; this.state = 'running' }
      async suspend() { /* */ }
    }
    const win = new EventTarget() as EventTarget & Record<string, unknown>
    win.AudioContext = FakeCtx
    win.setTimeout = setTimeout
    const doc = new EventTarget() as EventTarget & Record<string, unknown>
    doc.visibilityState = 'visible'
    const store = new Map<string, string>()
    vi.stubGlobal('window', win)
    vi.stubGlobal('document', doc)
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } })
    try {
      setActivePinia(createPinia())
      const { useAudio } = await import('../../src/stores/audio')
      const { useEngine: useEng } = await import('../../src/stores/engine')
      const eng = useEng()
      eng.newGame({ seed: 5, draft: DRAFT, demo: { on: true } })
      const a = useAudio()
      expect(a.unlocked).toBe(false)
      for (let i = 0; i < 12; i++) { win.dispatchEvent(new Event('keydown')); win.dispatchEvent(new Event('pointerdown')) }
      await Promise.resolve()
      await new Promise((r) => setTimeout(r, 20))
      expect(a.unlocked).toBe(true)
      expect(calls.resume).toBe(1)
      expect(calls.ctor).toBe(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
