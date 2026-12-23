// 白箱 S6：特效層（ui/src/fx/；規格 docs/art/AUDIO.md 第 7 節、dev/work/fx-plan.md）。
// 玩家會遇到的：沒有畫布、減少動態、卡片已經倒下、瀏覽器不支援動畫。假的畫面與假的畫布，格數由測試推。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FxCue } from '@engine/src'
import { createDomStage } from '../../src/fx/domStage'
import { createFxPlayer } from '../../src/fx/player'
import type { FxNames, ParticleSpec } from '../../src/fx/types'
import { FEl, fakeScreen } from './S6-fx-fakes'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })
const names: FxNames = { block: () => '巷口', district: () => '南區', quest: () => '送貨', item: () => '刀', skill: () => '開鎖', perk: () => '夜貓' }
const base = { report: 'r', beat: 0, slot: null, why: '測試' }
const unit = (id: string, x = 100): FEl => { const e = new FEl('div'); e.attrs = { class: 'bt-u', 'data-unit': id }; e.rect = { left: x, top: 100, width: 80, height: 120 }; return e }
const battle = (o: Record<string, unknown>): FxCue => ({ ...base, family: 'battle', elem: 'physical', act: 'shoot', result: 'hit', actor: 'pc', targets: ['f1'], ...o }) as unknown as FxCue

describe('fx-plan：畫布的迴圈', () => {
  it('有東西才跑：一顆 0.1 秒的粒子畫幾格就停，畫布清乾淨；之後再來一顆又跑', () => {
    const s = fakeScreen()
    const st = createDomStage(s.doc)
    expect(s.frames.length).toBe(0)
    st.particle({ x: 1, y: 1, col: 'red', life: 0.1 })
    const n = s.run(100)
    expect(n).toBeGreaterThan(3)
    expect(n).toBeLessThan(10)
    expect(s.canvas().width).toBe(2000) // 視窗 1000 × 倍率 2
    expect(s.log.at(-1)).toBe('clearRect')
    st.particle({ x: 1, y: 1, col: 'red', life: 0.1 })
    expect(s.run(100)).toBe(n)
  })
  it('七種形狀都畫得出來；同時最多 420 顆', () => {
    const s = fakeScreen()
    const st = createDomStage(s.doc)
    for (const shape of ['dot', 'spark', 'shard', 'heart', 'glyph', 'coin', 'ring'] as const) st.particle({ x: 1, y: 1, col: 'red', shape, ch: '01', life: 0.05 } satisfies ParticleSpec)
    s.run(2)
    for (const op of ['arc', 'lineTo', 'bezierCurveTo', 'fillText', 'ellipse', 'stroke']) expect(s.log, op).toContain(op)
    s.run(50)
    st.burst(0, 0, 1000, { col: ['a', 'b'], chars: ['x', 'y'], shape: 'glyph', spin: true, life: 0.5 })
    s.log.length = 0
    s.run(1)
    expect(s.log.filter((x) => x === 'fillText').length).toBeGreaterThan(400)
    expect(s.log.filter((x) => x === 'fillText').length).toBeLessThanOrEqual(420)
  })
  it('主題要一般疊色時不用亮光疊色', () => {
    const s = fakeScreen({ '--fx-blend': 'source-over' })
    createDomStage(s.doc).particle({ x: 1, y: 1, col: 'red', life: 0.1 })
    s.run(1)
    expect(s.ctx.globalCompositeOperation).toBe('source-over')
  })
  it('全部停掉：排程取消、畫上去的字與殘影拿掉，下一格就停', () => {
    const s = fakeScreen()
    const st = createDomStage(s.doc)
    let late = false
    st.later(500, () => { late = true })
    st.cap('字', 'red'); st.ring(1, 1, 10, 'red', 5)
    st.clear()
    vi.advanceTimersByTime(3000)
    expect(late).toBe(false)
    expect(s.run(100)).toBe(1)
    expect(s.root().children).toHaveLength(1) // 只剩畫布
  })
})

describe('fx-plan：畫布用不了、瀏覽器沒有動畫', () => {
  it('拿不到 2D 畫布：字與光照出，不丟錯，也不會一直空轉', () => {
    const s = fakeScreen({}, { canvas: false })
    const st = createDomStage(s.doc)
    st.burst(1, 1, 5, { col: 'red' })
    st.cap('大成功', 'red')
    expect(s.run(100)).toBe(1)
    expect(s.root().children.some((c) => c.textContent === '大成功')).toBe(true)
  })
  it('沒有 Web Animations：字到時間照樣拿掉；震動、倒下不丟錯', () => {
    const s = fakeScreen({}, { animate: false })
    s.body.appendChild(unit('f1'))
    const st = createDomStage(s.doc)
    st.cap('字', 'red'); st.title({ x: 0, y: 0, w: 10, h: 10 }, '巷口', '南區'); st.banner('任務', 'red'); st.tint({ x: 0, y: 0, w: 1, h: 1 }, 'red')
    st.shake('.bt-u[data-unit="f1"]'); st.dodge('.bt-u[data-unit="f1"]'); st.lunge('.bt-u[data-unit="f1"]', 1, 1); st.fade('.bt-u[data-unit="f1"]')
    vi.advanceTimersByTime(10_000)
    expect(s.root().children).toHaveLength(1)
  })
  it('有動畫：播完就拿掉，不等保險的計時', () => {
    const s = fakeScreen()
    const st = createDomStage(s.doc)
    st.float({ x: 0, y: 0, w: 10, h: 10 }, '-5', 'red', 20, 'down')
    const el = s.root().children[1]!
    el.animations[0]!.handle.onfinish!()
    expect(s.root().children).toHaveLength(1)
  })
  it('壞掉的選擇器、看不見的元素：找不到就是 null，不丟錯', () => {
    const s = fakeScreen()
    const hidden = unit('f1'); hidden.rect = null
    s.body.appendChild(hidden)
    const st = createDomStage(s.doc)
    expect(st.find('壞[')).toBeNull()
    expect(st.find('.bt-u[data-unit="f1"]')).toBeNull()
    expect(() => st.flash('.bt-u[data-unit="f1"]')).not.toThrow()
  })
})

describe('fx-plan：倒下的卡留殘影', () => {
  it('卡拿掉之後特效落在殘影；倒下淡出後拿掉；沒有人用的 2.6 秒後自己拿掉；還在的卡不做殘影', () => {
    const s = fakeScreen()
    const a = unit('f1'); const b = unit('f2', 300); const c = unit('p1', 500)
    for (const e of [a, b, c]) s.body.appendChild(e)
    const st = createDomStage(s.doc)
    st.snapshot!()
    a.remove(); b.remove()
    st.hold!(); st.hold!()
    const ghosts = (): string[] => s.root().children.map((x) => x.attrs['data-fx-ghost']).filter(Boolean) as string[]
    expect(ghosts()).toEqual(['f1', 'f2'])
    expect(st.find('.bt-u[data-unit="f1"]')).toEqual({ x: 100, y: 100, w: 80, h: 120 })
    st.fade('.bt-u[data-unit="f1"]')
    vi.advanceTimersByTime(1200)
    expect(ghosts()).toEqual(['f2'])
    vi.advanceTimersByTime(1500)
    expect(ghosts()).toEqual([])
    expect(st.find('.bt-u[data-unit="f1"]')).not.toBeNull() // 位置還記得到下一次記錄
    st.snapshot!()
    expect(st.find('.bt-u[data-unit="f1"]')).toBeNull()
  })
  it('字疊在同一處會錯開、太寬會推進畫面；過了時間又回到原位', () => {
    const s = fakeScreen({}, { width: 400 })
    const st = createDomStage(s.doc)
    st.cap('一', 'red', { at: { x: 900, y: 100, w: 80, h: 40 }, ms: 100 }); st.cap('二', 'red', { at: { x: 900, y: 100, w: 80, h: 40 }, ms: 100 })
    const [x, y] = s.root().children.slice(1)
    expect(x!.style.left).toBe('792px')
    expect(x!.style.cssText).not.toBe(y!.style.cssText)
    st.sweepText!()
    expect(s.root().children).toHaveLength(1)
  })
})

describe('AUDIO 7、fx-plan：減少動態與整套播放（不變式 4443）', () => {
  const cues: FxCue[] = [
    ...(['hit', 'crit', 'graze', 'miss', 'heal', 'status', 'down', 'ally_down', 'overload', 'load', 'cover_raise', 'cover_hit', 'cover_break', 'summon'] as const).map((result) => battle({ result, amount: 3, load: 2, elem: 'em', cell: { side: 'foe', slot: 1 } })),
    ...(['melee', 'area', 'hack', 'skill', 'support'] as const).map((act) => battle({ act, elem: act === 'skill' ? 'pleasure' : act === 'area' ? 'thermal' : 'neural' })),
    battle({ act: 'skill', result: 'status', elem: null }), battle({ act: 'skill', result: 'buff' }), battle({ result: 'miss', hits: [{ unit: 'f1', result: 'crit', amount: 9, load: 1 }, { unit: 'gone', result: 'miss' }] }),
    { ...base, family: 'live', act: 'tip', size: 'big', amount: 5000 }, { ...base, family: 'live', act: 'tip', amount: 5 }, { ...base, family: 'live', act: 'flood' }, { ...base, family: 'live', act: 'goal' }, { ...base, family: 'live', act: 'flame' },
    { ...base, family: 'check', act: 'critical', actor: null }, { ...base, family: 'check', act: 'fumble', actor: null }, { ...base, family: 'check', act: 'success', actor: null },
    { ...base, family: 'money', act: 'in', amount: 10 }, { ...base, family: 'money', act: 'out', amount: -10 }, { ...base, family: 'money', act: 'in', amount: 0 }, { ...base, family: 'money', act: 'out', amount: 0 },
    { ...base, family: 'item', act: 'get', items: ['a', 'b'] }, { ...base, family: 'item', act: 'get', items: [] }, { ...base, family: 'grow', act: 'skill', skills: ['a'], perks: [] }, { ...base, family: 'grow', act: 'perk', skills: [], perks: ['a'] },
    ...(['block', 'dive', 'jack_out', 'battle', 'scene', 'live', 'quest'] as const).map((act) => ({ ...base, family: 'transition', act, block: 'b', district: 'd', quest: 'q' })),
    ...(['touch', 'kiss', 'link', 'talk', 'climax', 'init_swap', 'position', 'tool'] as const).map((act) => ({ ...base, family: 'scene', act, actor: 'a', targets: ['b'], parts: [{ by: 'a', part: 'hand', to: 'b', their: 'hand' }] })),
  ] as unknown as FxCue[]
  function screen(o = {}) {
    const s = fakeScreen({}, o)
    s.body.appendChild(unit('pc')); s.body.appendChild(unit('f1', 400))
    const person = (id: string, x: number): void => { const e = new FEl('div'); e.attrs = { 'data-actor-id': id }; e.rect = { left: x, top: 10, width: 50, height: 90 }; const p = new FEl('i'); p.attrs = { 'data-part': `${id}:hand` }; p.rect = { left: x, top: 10, width: 9, height: 9 }; e.appendChild(p); s.body.appendChild(e) }
    person('a', 10); person('b', 200)
    const cell = new FEl('div'); cell.attrs = { 'data-cell': 'foe1' }; cell.rect = { left: 1, top: 1, width: 9, height: 9 }; s.body.appendChild(cell)
    return s
  }
  for (const [title, o] of [['正常', {}], ['沒有畫布', { canvas: false }], ['沒有動畫', { animate: false }]] as const) {
    it(`每一種特效在真的特效層上都畫得完、不丟錯，播完什麼都不留（${title}）`, () => {
      const s = screen(o)
      const errors: unknown[] = []
      const p = createFxPlayer({ stage: createDomStage(s.doc), reduced: () => false, names, onError: (e) => { errors.push(e) } })
      for (const cue of cues) { p.play([cue]); for (let i = 0; i < 60; i++) { s.run(3); vi.advanceTimersByTime(50) } }
      s.run(500); vi.advanceTimersByTime(20_000)
      expect(errors).toEqual([])
      expect(s.frames.length).toBe(0)
      expect(s.root().children).toHaveLength(1)
    })
  }
  it('減少動態：一格畫布都不跑、一個動畫都不做，只有短短的純色提示，160 毫秒後拿掉', () => {
    const s = screen()
    const p = createFxPlayer({ stage: createDomStage(s.doc), reduced: () => true, names })
    p.play(cues)
    expect(s.frames.length).toBe(0)
    expect(s.body.all().flatMap((e) => e.animations)).toEqual([])
    expect(s.root().children.length).toBeGreaterThan(5)
    vi.advanceTimersByTime(200)
    expect(s.root().children).toHaveLength(1)
  })
  it('一筆出錯不影響後面的；停掉就全部取消', () => {
    const s = screen()
    const st = createDomStage(s.doc)
    const errors: unknown[] = []
    const p = createFxPlayer({ stage: { ...st, hold: () => { throw new Error('留不了') }, cap: (t, c, o) => { if (t === '大失敗') throw new Error('壞了'); st.cap(t, c, o) } }, reduced: () => false, names, onError: (e) => { errors.push((e as Error).message) } })
    p.play([{ ...base, family: 'check', act: 'fumble', actor: null } as FxCue, battle({}), { ...base, family: 'check', act: 'critical', actor: null } as FxCue])
    vi.advanceTimersByTime(600)
    expect(errors).toEqual(['留不了', '壞了'])
    expect(s.root().children.some((c) => c.textContent === '大成功')).toBe(true)
    p.play(cues); p.stop()
    vi.advanceTimersByTime(5000)
    expect(s.root().children).toHaveLength(1)
    p.play([])
  })
})
