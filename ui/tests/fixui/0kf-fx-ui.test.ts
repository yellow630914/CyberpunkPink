// 工單 0kf：特效檢查（dev/reports/fx/fx-check.md）的介面這一半。引擎這一半在 engine/tests/features/0kf-fx.test.ts。
// 播放器與畫法用記錄呼叫的假 Stage 驗；DOM 的 Stage（疊字錯開、殘影、清字）用一個很小的假 Document 驗（ui 的測試環境是 node，沒有 jsdom）。
// 跑法：在 ui/ 跑 npx vitest run tests/fixui/0kf-fx-ui.test.ts
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { FxBattleCue, FxCue, FxMoneyCue, FxTransitionCue } from '@engine/src/shell/fx'
import { createFxPlayer } from '../../src/fx/player'
import { createDomStage } from '../../src/fx/domStage'
import type { Box, FxNames, Stage } from '../../src/fx/types'
import { cellSel, unitSel } from '../../src/fx/types'

// ---- 假的 Stage（和 fx-2-layer 同一種）----
type Op = [name: string, ...args: unknown[]]
function fakeStage(boxes: Record<string, Box> = {}) {
  const ops: Op[] = []
  const rec = (name: string) => (...args: unknown[]): void => { ops.push([name, ...args]) }
  const stage: Stage = {
    find: (sel) => boxes[sel] ?? null, view: () => ({ x: 0, y: 0, w: 1000, h: 600 }), color: (t) => t, later: (_ms, fn) => { fn() },
    burst: rec('burst'), particle: rec('particle'), ring: rec('ring'), draw: rec('draw'), float: rec('float'), cap: rec('cap'), veil: rec('veil'),
    flash: rec('flash'), shake: rec('shake'), lunge: rec('lunge'), dodge: rec('dodge'), fade: rec('fade'), glow: rec('glow'), tint: rec('tint'),
    title: rec('title'), banner: rec('banner'), clear: rec('clear'), sweepText: rec('sweepText'), hold: rec('hold'), snapshot: rec('snapshot'),
  }
  return { stage, ops, of: (name: string): Op[] => ops.filter((o) => o[0] === name) }
}
const box = (x: number, y = 100): Box => ({ x, y, w: 100, h: 120 })
const NAMES: FxNames = { block: () => undefined, district: () => undefined, quest: () => undefined, item: () => undefined, skill: () => undefined, perk: () => undefined }
const player = (st: Stage) => createFxPlayer({ stage: st, reduced: () => false, names: NAMES })
const base = { report: 'r1', beat: 0, slot: null, why: 't' }
const battle = (o: Partial<FxBattleCue>): FxBattleCue => ({ ...base, family: 'battle', elem: 'physical', act: 'shoot', result: 'hit', actor: 'a1', targets: ['f1'], beats: [0], ...o })
const UNITS: Record<string, Box> = { [unitSel('a1')]: box(0), [unitSel('f1')]: box(300), [unitSel('f2')]: box(420) }

describe('0kf 不變式 3780：倒下與最後一擊有特效（卡片還在殘影上播完才消失）', () => {
  it('播放器：戰鬥的提示一開播先請舞台在原位留殘影（hold）；只有戰鬥才留', () => {
    const { stage, of } = fakeStage(UNITS)
    player(stage).play([{ ...base, family: 'check', act: 'critical', actor: null } as FxCue])
    expect(of('hold')).toEqual([])
    player(stage).play([battle({})])
    expect(of('hold')).toHaveLength(1)
  })
  it('倒下：白閃、震動、淡出、碎成碼；最後一擊（命中）的數字與白閃也照落在殘影上', () => {
    const { stage, of } = fakeStage(UNITS)
    player(stage).play([battle({ result: 'down', targets: ['f1'] })])
    expect(of('flash').map((o) => o[1])).toEqual([unitSel('f1')])
    expect(of('shake').map((o) => o[1])).toEqual([unitSel('f1')])
    expect(of('fade').map((o) => o[1])).toEqual([unitSel('f1')])
    expect(of('burst').length).toBeGreaterThan(0)
    const hit = fakeStage(UNITS)
    player(hit.stage).play([battle({ amount: 18 })])
    expect(hit.of('float').map((o) => o[2])).toContain('-18')
    expect(hit.of('flash').map((o) => o[1])).toEqual([unitSel('f1')])
  })
})

describe('0kf 不變式 3781：感載上升冒正數、用感載的顏色，不當成扣血', () => {
  it('命中帶感載：傷害冒負數、感載另外冒「感載 +N」（--load）；只有感載沒有傷害就沒有負數', () => {
    const { stage, of } = fakeStage(UNITS)
    player(stage).play([battle({ amount: 5, load: 11 })])
    expect(of('float').map((o) => [o[2], o[3]])).toEqual(expect.arrayContaining([['-5', '--fx-phys'], ['感載 +11', '--load']]))
    const only = fakeStage(UNITS)
    player(only.stage).play([battle({ amount: 0, load: 24 })])
    expect(only.of('float').map((o) => o[2])).toEqual(['感載 +24'])
    expect(only.of('float')[0]![3]).toBe('--load')
  })
  it('範圍的一擊、擦傷、要害都一樣；要害沒有傷害時不再多冒一個「要害」（大字「要害！」已經有了）', () => {
    const { stage, of } = fakeStage(UNITS)
    player(stage).play([battle({ act: 'area', targets: ['f1', 'f2'], hits: [{ unit: 'f1', result: 'hit', amount: 3, load: 7 }, { unit: 'f2', result: 'graze', load: 2 }] })])
    expect(of('float').map((o) => o[2])).toEqual(expect.arrayContaining(['-3', '感載 +7', '擦傷', '感載 +2']))
    const crit = fakeStage(UNITS)
    player(crit.stage).play([battle({ result: 'crit', load: 9 })])
    expect(crit.of('float').map((o) => o[2])).toEqual(['感載 +9'])
    expect(crit.of('cap').map((o) => o[1])).toEqual(['要害！'])
  })
})

describe('0kf 不變式 3782：打到遮蔽／防火牆，特效落在被打的那一格', () => {
  const cell = { side: 'foe' as const, slot: 2 }
  const cover = `${cellSel('foe', 2)} [data-cover]`
  const boxes = { ...UNITS, [cover]: { x: 420, y: 100, w: 100, h: 24 } }
  it('cover_hit：在那一格的遮蔽條上白閃、震動、碎片與數字；出手者的卡上什麼都沒有', () => {
    const { stage, ops, of } = fakeStage(boxes)
    player(stage).play([battle({ result: 'cover_hit', targets: [], cell, amount: 7 })])
    expect(of('flash').map((o) => o[1])).toEqual([cover])
    expect(of('shake').map((o) => o[1])).toEqual([cover])
    expect(of('float').map((o) => o[2])).toEqual(['-7'])
    for (const o of ops) { if (o[0] === 'ring' || o[0] === 'burst') expect(o[1], `${o[0]} 的位置`).toBeGreaterThanOrEqual(420) }
    expect(of('ring').length).toBe(1)
  })
  it('cover_break 碎得更多；cover_raise 亮綠圈；找不到那一格就不畫（不退回出手者的卡）', () => {
    const { stage, of } = fakeStage(boxes)
    player(stage).play([battle({ result: 'cover_break', targets: [], cell })])
    expect(of('burst')[0]![3]).toBe(18)
    const up = fakeStage(boxes)
    player(up.stage).play([battle({ result: 'cover_raise', targets: [], cell })])
    expect(up.of('ring')[0]![4]).toBe('--ok')
    const none = fakeStage(UNITS)
    player(none.stage).play([battle({ result: 'cover_hit', targets: [], cell })])
    expect(none.ops.filter((o) => o[0] !== 'hold')).toEqual([])
  })
})

describe('0kf 不變式 3783：換畫面清掉還沒播完的浮字', () => {
  it('每一種轉場一開始先 sweepText；轉場自己的字在清掉之後才出', () => {
    for (const act of ['battle', 'scene', 'live', 'dive', 'jack_out', 'quest', 'block'] as const) {
      const { stage, ops } = fakeStage()
      player(stage).play([{ ...base, family: 'transition', act, beat: -1 } as FxTransitionCue])
      expect(ops[0]?.[0], act).toBe('sweepText')
    }
    const { stage, ops } = fakeStage()
    player(stage).play([{ ...base, family: 'transition', act: 'battle', beat: -1 } as FxTransitionCue])
    expect(ops.findIndex((o) => o[0] === 'sweepText')).toBeLessThan(ops.findIndex((o) => o[0] === 'cap'))
  })
})

describe('0kf 不變式 3784：任務開始（接委託、出發）', () => {
  it('quest 轉場沒有任務名也寫「任務開始」', () => {
    const { stage, of } = fakeStage()
    player(stage).play([{ ...base, family: 'transition', act: 'quest', beat: -1 } as FxTransitionCue])
    expect(of('banner').map((o) => o[1])).toEqual(['任務開始'])
  })
})

describe('0kf 不變式 3785：錢變少狀態列也有特效', () => {
  const money = (act: 'in' | 'out', amount: number): FxMoneyCue => ({ ...base, family: 'money', act, amount, beat: -1 })
  it('扣錢：狀態列的錢上金幣往下掉、紅光、紅的「−N」；比照拿到錢（金幣往上）', () => {
    const bar = { x: 600, y: 4, w: 120, h: 40 }
    const out = fakeStage({ '[data-fx="money"]': bar })
    player(out.stage).play([money('out', 165)])
    const coins = out.of('burst')
    expect(coins).toHaveLength(1)
    expect((coins[0]![4] as { shape: string; angle: number }).shape).toBe('coin')
    expect((coins[0]![4] as { angle: number }).angle).toBeGreaterThan(0)
    expect(out.of('glow')[0]![1]).toBe(bar)
    expect(out.of('float').map((o) => o[2])).toEqual(['−165'])
    expect(out.of('float')[0]![3]).toBe('--danger')
    const inn = fakeStage({ '[data-fx="money"]': bar })
    player(inn.stage).play([money('in', 165)])
    expect((inn.of('burst')[0]![4] as { angle: number }).angle).toBeLessThan(0)
  })
})

// ---- DOM 的 Stage：一個很小的假 Document ----
class FEl {
  style = { cssText: '' }
  children: FEl[] = []
  parent: FEl | null = null
  attrs: Record<string, string> = {}
  textContent = ''
  rect: { left: number; top: number; width: number; height: number } | null = null
  animations: Array<{ kf: unknown[]; opts: Record<string, unknown> }> = []
  constructor(public tag: string) {}
  appendChild(c: FEl): FEl { c.parent = this; this.children.push(c); return c }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((x) => x !== this); this.parent = null }
  setAttribute(k: string, v: string): void { this.attrs[k] = v }
  getAttribute(k: string): string | null { return k in this.attrs ? this.attrs[k]! : null }
  removeAttribute(k: string): void { delete this.attrs[k] }
  animate(kf: unknown[], opts: Record<string, unknown>): { onfinish: null | (() => void) } { this.animations.push({ kf, opts }); return { onfinish: null } }
  getBoundingClientRect() { return this.rect ?? { left: 0, top: 0, width: 0, height: 0 } }
  cloneNode(): FEl { const c = new FEl(this.tag); c.attrs = { ...this.attrs }; c.rect = this.rect; c.textContent = this.textContent; for (const k of this.children) c.appendChild(k.cloneNode()); return c }
  getContext() { return null }
  all(): FEl[] { return this.children.flatMap((c) => [c, ...c.all()]) }
  matches(sel: string): boolean {
    if (sel === '[data-fx-text]') return 'data-fx-text' in this.attrs
    const m = /^\.bt-u\[data-unit(?:="(.*)")?\]$/.exec(sel)
    if (m) return this.attrs.class === 'bt-u' && 'data-unit' in this.attrs && (m[1] === undefined || this.attrs['data-unit'] === m[1])
    return false
  }
  querySelectorAll(sel: string): FEl[] { return this.all().filter((e) => e.matches(sel)) }
}
function fakeDoc() {
  const body = new FEl('body')
  const doc = {
    body, documentElement: {},
    defaultView: { innerWidth: 1000, innerHeight: 600, devicePixelRatio: 1, getComputedStyle: () => ({ getPropertyValue: (t: string) => t }), requestAnimationFrame: () => 0 },
    createElement: (tag: string) => new FEl(tag), querySelectorAll: (sel: string) => body.querySelectorAll(sel),
  }
  const card = (id: string, x: number): FEl => { const e = new FEl('div'); e.attrs = { class: 'bt-u', 'data-unit': id }; e.rect = { left: x, top: 100, width: 100, height: 120 }; body.appendChild(e); return e }
  const layer = (): FEl => body.children.find((c) => 'data-fx-root' in c.attrs)!
  const texts = (): FEl[] => layer().children.filter((c) => 'data-fx-text' in c.attrs)
  return { doc: doc as unknown as Document, body, card, layer, texts }
}
const topOf = (e: FEl): number => Number(/top:([-\d.]+)px/.exec(e.style.cssText)![1])

describe('0kf 不變式 3786：同時出現的字錯開（依序往上排），不疊在同一處', () => {
  it('兩個大字落在同一處：後來的往上排一個字高，不重疊；不同位置的不受影響', () => {
    const d = fakeDoc()
    const st = createDomStage(d.doc)
    const at = { x: 100, y: 100, w: 100, h: 120 }
    st.cap('要害！', '#fff', { at, size: 1.4 })
    st.cap('過載', '#f0f', { at })
    st.cap('拿到：跳線', '#0f0', { at })
    const tops = d.texts().map(topOf)
    expect(tops).toHaveLength(3)
    expect(tops[0]!).toBeGreaterThan(tops[1]!)
    expect(tops[1]!).toBeGreaterThan(tops[2]!)
    // 相鄰兩個至少隔半個字高（字高 36 上下）
    expect(tops[0]! - tops[1]!).toBeGreaterThanOrEqual(28)
    st.cap('遠處', '#fff', { at: { x: 700, y: 100, w: 100, h: 120 } })
    expect(topOf(d.texts()[3]!)).toBe(tops[0])
  })
  it('浮字與大字也一起排；過了留的時間就回到原位', () => {
    vi.useFakeTimers()
    try {
      const d = fakeDoc()
      const st = createDomStage(d.doc)
      const at = { x: 100, y: 100, w: 100, h: 100 }
      st.float(at, '-165', '#fff', 24)
      st.float(at, '拿到：跳線', '#fff', 24)
      const [a, b] = d.texts().map(topOf)
      expect(a! - b!).toBeGreaterThanOrEqual(24)
      vi.setSystemTime(Date.now() + 5000)
      st.float(at, '-1', '#fff', 24)
      expect(topOf(d.texts().at(-1)!)).toBe(a)
    } finally { vi.useRealTimers() }
  })
  it('sweepText 只清字（換畫面），粒子與殘影不動；之後的字回到原位', () => {
    const d = fakeDoc()
    const st = createDomStage(d.doc)
    const at = { x: 100, y: 100, w: 100, h: 120 }
    st.cap('大失敗', '#f00', { at })
    expect(d.texts()).toHaveLength(1)
    st.sweepText!()
    expect(d.texts()).toHaveLength(0)
    st.cap('遭遇！', '#ff0', { at })
    expect(topOf(d.texts()[0]!)).toBe(100 + 120 * 0.45)
  })
})

describe('0kf 不變式 3787：倒下的卡從畫面拿掉之後，舞台靠殘影找位置並播完', () => {
  it('snapshot 記下單位卡；卡拿掉後 find 仍給原位置，hold 在原位留一張殘影（不再被當成真的單位卡）', () => {
    const d = fakeDoc()
    const st = createDomStage(d.doc)
    const c1 = d.card('f1', 300)
    d.card('f2', 420)
    st.snapshot!()
    c1.remove()
    expect(st.find(unitSel('f1'))).toEqual({ x: 300, y: 100, w: 100, h: 120 })
    expect(st.find(unitSel('f2'))).toEqual({ x: 420, y: 100, w: 100, h: 120 })
    st.hold!()
    const ghosts = d.layer().children.filter((c) => 'data-fx-ghost' in c.attrs)
    expect(ghosts.map((g) => g.attrs['data-fx-ghost'])).toEqual(['f1'])
    expect(d.doc.querySelectorAll('.bt-u[data-unit="f1"]')).toEqual([])
    // 命中與倒下落在殘影上：白閃有、淡出動畫在殘影上、淡完拿掉
    st.flash(unitSel('f1'))
    expect(d.layer().children.some((c) => c.style.cssText.includes('left:300px'))).toBe(true)
    vi.useFakeTimers()
    try {
      st.fade(unitSel('f1'))
      expect(ghosts[0]!.animations).toHaveLength(1)
      expect(ghosts[0]!.animations[0]!.opts.duration).toBe(900)
      vi.advanceTimersByTime(1200)
      expect(d.layer().children.filter((c) => 'data-fx-ghost' in c.attrs)).toEqual([])
    } finally { vi.useRealTimers() }
  })
  it('還在畫面上的卡不留殘影；卡片位置沒記過（沒有 snapshot）也不丟錯', () => {
    const d = fakeDoc()
    const st = createDomStage(d.doc)
    d.card('a1', 0)
    st.snapshot!()
    st.hold!()
    expect(d.layer()?.children.filter((c) => 'data-fx-ghost' in c.attrs) ?? []).toEqual([])
    expect(createDomStage(fakeDoc().doc).find(unitSel('zz'))).toBeNull()
  })
})

describe('0kf 不變式 3788：彈幕只走一條半透明的窄帶，不蓋卡頂與狀態列', () => {
  const dm = readFileSync(join(__dirname, '../../src/components/combat/Danmaku.vue'), 'utf8')
  it('Danmaku 有 band 模式：兩道、貼底、半透明；戰鬥與直播都用 band', () => {
    expect(dm).toMatch(/band\?: boolean/)
    expect(dm).toMatch(/props\.band \? 2 : 8/)
    expect(dm).toMatch(/\.dm\.band \{[^}]*inset: auto 0 0 0[^}]*opacity: \.55/)
    expect(readFileSync(join(__dirname, '../../src/components/combat/BattleBoard.vue'), 'utf8')).toContain('<Danmaku ref="dm" band />')
    expect(readFileSync(join(__dirname, '../../src/components/live/LiveLayer.vue'), 'utf8')).toContain('<Danmaku ref="dm" band />')
  })
  it('戰場面板底下預留那一條（padding-bottom），彈幕不壓在卡片上', () => {
    const css = readFileSync(join(__dirname, '../../src/styles/battle.css'), 'utf8')
    expect(css).toMatch(/\.bt-fieldp \{[^}]*--band: calc\([^;]*;[^}]*padding-bottom: var\(--band\)/)
  })
})
