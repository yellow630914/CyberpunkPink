// 白箱 S5b：直播、頻道、素材、日誌、按鍵、判定鎖（ui/src/lib）。只加測試、不改程式。
// 規格：docs/systems/MEDIA.md 1.2、6.2；日誌分層 0ld；快捷鍵 UI 1.1 節；判定鎖 AI_TASKS 2.9 節。報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it, vi } from 'vitest'
import { VIEWER_JITTER, chatFly, chatterFly, danmakuOf, flatTagOfAction, freshChat, houseLines, houseName, jitterOf, reactTo, reactionsOf, tierColor } from '../../src/lib/liveView'
import { liveEventsOf } from '../../src/lib/liveEvents'
import { curvePoints, episodeDay, recoCells, roleHow, subsCurve, weeklyRows, ROLE_ORDER } from '../../src/lib/channelView'
import { atText, cardName, dayOf, shownMarks, sourceName, spentLast, textCount, useCells } from '../../src/lib/mediaView'
import { LOG_FIXED_TIER4, LOG_TIERS, archiveShown, defaultTierOf, logShown, normalizeLogTier, tierOf } from '../../src/lib/logTier'
import { anchorShift, isFollowing, layoutEntries, normalizeOrder, normalizePage, olderLeft, revealShift, shownAfterLoad, tidySummary, windowCount } from '../../src/lib/logWindow'
import { DIALOG_KEYS, KEY_OF, SHORTCUTS, combatKey, escapeStep, inCombatNow, isTyping, keyAction, type KeyContext } from '../../src/lib/keys'
import { clickBlock, installJudgeLock, isLockable, lockTree, unlockTree, type LockEl } from '../../src/lib/judgeLock'
import { needsWaitBar, waitKey, waitingOnAi } from '../../src/lib/aiWait'
import { CLOSE_RULES, closesOnLog, closesOnWait, visibleActions } from '../../src/lib/closeOnLog'
import { LOG_HIDDEN_ACTIONS } from '../../src/lib/engineView'

const rep = (timeline: unknown[]) => ({ timeline }) as never
const b = (tag: string | undefined, data?: Record<string, unknown>, text = 't') => ({ text, ...(tag ? { tag } : {}), ...(data ? { data } : {}) })

describe('觀看數的起伏（MEDIA 1.2：中心值的 ±5%，不累加）', () => {
  it('0、負數、NaN 是 0；兩端剛好是 ±5%，很大的數也不超過', () => {
    for (const n of [0, -5, NaN]) expect(jitterOf(n, () => 0.9)).toBe(0)
    for (const c of [1, 20, 1000, 9_999_999]) for (const r of [0, 0.5, 0.999999]) {
      const v = jitterOf(c, () => r)
      expect(Math.abs(v - c)).toBeLessThanOrEqual(Math.round(c * VIEWER_JITTER) + 1)
      expect(Number.isInteger(v)).toBe(true)
    }
    expect(jitterOf(1000, () => 0.5)).toBe(1000)
  })
})

describe('直播的事件與彈幕（MEDIA 1.2；只看 tag，不掃文字）', () => {
  const battle = { units: { pc: { side: 'ally' }, e: { side: 'foe' } } } as never
  it('沒有 tag、不收的 tag 略過；沒有戰鬥狀態時查不到站哪一邊，都不算好事', () => {
    expect(liveEventsOf([rep([b(undefined), b('move')])], battle)).toEqual([])
    expect(liveEventsOf([rep([b('crit', { attacker: 'pc' }), b('down', { target: 'e' }), b('overload')])], null).map((x) => x.good)).toEqual([false, false, false])
  })
  it('要害看出手的人、倒下看被打的人；追蹤度與拔線永遠不算好事；失敗的管理行動不算', () => {
    const g = (tag: string, d: Record<string, unknown>) => liveEventsOf([rep([b(tag, d)])], battle)[0]!.good
    expect([g('crit', { attacker: 'pc' }), g('crit', { attacker: 'e' }), g('down', { target: 'e' }), g('down', { target: 'pc' })]).toEqual([true, false, true, false])
    expect([g('trace', { target: 'e' }), g('jack_out', { target: 'e' }), g('admin', { unit: 'pc', ok: false }), g('admin', { unit: 'pc' })]).toEqual([false, false, false, true])
    expect(g('down', { target: 'gone', side: 'foe' })).toBe(true)
  })
  it('戰鬥結束帶結果；沒帶結果也不丟錯', () => {
    expect(liveEventsOf([rep([b('battle.end', { outcome: 'win' }), b('battle.end')])], battle)).toEqual([{ tag: 'battle.end', good: true, text: 't', outcome: 'win' }, { tag: 'battle.end', good: false, text: 't' }])
  })
  it('反應：沒有句子的（制伏我方、沒登記的 tag）是 null；亂數 0 與將近 1 都取得到字', () => {
    expect([reactTo('subdue', false), reactTo('nope', true)]).toEqual([null, null])
    for (const r of [0, 0.999999, 1]) {
      expect(reactTo('crit', true, () => r)!.kind).toBe('hot')
      expect(reactTo('crit', false, () => r)!.kind).toBeUndefined()
      expect(reactTo('goal', false, () => r)!.text).toBeTruthy()
      expect(chatterFly(() => r).text).toBeTruthy()
    }
    expect(reactionsOf([{ tag: 'subdue', good: false, text: '' }, { tag: 'go', good: true, text: '' }])).toHaveLength(1)
    expect(tierColor('nope')).toBe('var(--ink-3)')
  })
  it('AI 寫的彈幕：沒有、空字串回 null；同一句不重複飄；收播清空後可以再飄', () => {
    expect([chatFly(undefined), chatFly(['', ''])]).toEqual([null, null])
    expect(chatFly(['a'], 'gift')).toEqual({ text: 'a', kind: 'gift' })
    const seen = new Set<string>()
    expect(freshChat(['a', '', 'b'], seen)).toEqual(['a', 'b'])
    expect(freshChat(['a', 'b', 'c'], seen)).toEqual(['c'])
    expect(freshChat(undefined, seen)).toEqual([])
    expect(freshChat(['a'], seen)).toEqual(['a'])
  })
  it('內海彈幕：只有要害、制伏、釘住的好事標亮；報告的動作對不到的是 null', () => {
    const d = danmakuOf([{ tag: 'pin', good: true, text: '釘' }, { tag: 'trace', good: false, text: '追' }, { tag: 'zz', good: true, text: 'x' }, { tag: 'down', good: true, text: '倒' }])
    expect(d).toEqual([{ text: '釘', kind: 'hot' }, { text: '追' }, { text: '倒' }])
    expect(['scene.act', 'scene.end', 'commission.milestone', 'commission.branch', 'live.go', 'x', undefined].map(flatTagOfAction)).toEqual(['scene_act', 'scene_end', 'stage_done', 'branch', 'go', null, null])
  })
  it('館的條件：都是 1、0 時一行也沒有；內場、打賞 0、抽成、倍數各一行', () => {
    const h = { id: 'maze', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0 }
    expect(houseLines(h)).toEqual([])
    expect(houseLines({ ...h, viewers_mult: 0.5, tips_mult: 0, to_channel: false, cut: 0.125 }, 1.5)).toEqual(['不進頻道：只有館裡的會員看得到，不算頻道的訂閱與公信力。', '觀看數 ×0.5。', '直播自己不給打賞；打賞算在館方照場熱給的那一筆裡，開過內場直播的那一趟 ×1.5。', '館方抽走打賞的 12.5%。'])
    expect(houseLines({ ...h, tips_mult: 0 }, 1)[0]).not.toContain('×1')
    expect(houseLines({ ...h, tips_mult: 2 })).toEqual(['直播的打賞 ×2。'])
    expect([houseName(h), houseName({ id: 'curtain', to_channel: false })]).toEqual(['迷宮館', '內場'])
  })
})

describe('頻道（MEDIA 6.2）', () => {
  it('訂閱曲線：剛開局沒有集數只有現在；最後一點一定是現在；沒記 subs_after 的舊存檔往回推', () => {
    expect(subsCurve([], 0)).toEqual([0])
    expect(subsCurve([{ subs: 10 }, { subs: -4 }], 100)).toEqual([94, 104, 100])
    expect(subsCurve([{ subs: 10, subs_after: 50 }], 45)).toEqual([40, 50, 45])
  })
  it('曲線的點：少於兩點是空的；全部一樣高不會除以 0；都落在框裡', () => {
    expect([curvePoints([]), curvePoints([5])]).toEqual(['', ''])
    for (const v of [[5, 5], [0, 1], [-10, 0, 1_000_000]]) for (const p of curvePoints(v).split(' ')) {
      const [x, y] = p.split(',').map(Number)
      expect(x! >= 0 && x! <= 100 && y! >= 2 && y! <= 28, p).toBe(true)
    }
  })
  it('推薦權重的格子含負的一邊；範圍反了是空的；每週結算只列認得的拍', () => {
    expect(recoCells({ min: -2, max: 1 })).toEqual([-2, -1, 0, 1])
    expect(recoCells({ min: 1, max: 0 })).toEqual([])
    expect(weeklyRows(null)).toEqual([])
    expect(weeklyRows({ timeline: [{ text: '付了', tag: 'channel.wage' }, { text: 'x' }, { text: 'y', tag: 'zz' }] })).toEqual([{ label: '薪水', text: '付了', tag: 'channel.wage' }])
    for (const r of ROLE_ORDER) expect(roleHow(r, { producer: { bonus: 2, media_bonus: 4 } })).toMatch(/。$/)
    expect(episodeDay({ at: 0 })).toBe(1)
  })
})

describe('素材（MEDIA 1、2 節）', () => {
  it('次數的格子：0 次上限也至少一格；用超過上限照用過的畫', () => {
    expect(useCells(0, 0)).toEqual([false])
    expect(useCells(3, 2)).toEqual([true, true, true])
    expect(useCells(1, 3)).toEqual([true, false, false])
  })
  it('用完的排最後而且順序不亂；沒登記的記號不顯示；字數照字算（表情符號算一個）', () => {
    const l = [{ id: 1, spent: true }, { id: 2, spent: false }, { id: 3, spent: true }, { id: 4, spent: false }]
    expect(spentLast(l).map((x) => x.id)).toEqual([2, 4, 1, 3])
    expect(shownMarks(['self', 'live', 'zz'] as never)).toEqual(['live'])
    expect([textCount(''), textCount('😀好'), textCount(' a ')]).toEqual([0, 2, 3])
    expect([cardName(null), cardName(undefined), sourceName('zz'), sourceName('stage:net')]).toEqual(['不能當牌', '不能當牌', 'zz', '內海階段'])
    expect([dayOf(0), dayOf(1440), atText(0), atText(1440 * 400 + 65)]).toEqual([1, 2, '第 1 天 00:00', '第 401 天 01:05'])
  })
})

describe('日誌分層（0ld；DECISIONS 2026-12-19）', () => {
  it('設定值：不是數字、超出 1～4 用預設；小數取整', () => {
    for (const v of [undefined, null, 'x', '3', 0, 5, -1, NaN, Infinity]) expect(normalizeLogTier(v), String(v)).toBe(1)
    expect([normalizeLogTier(3.9), normalizeLogTier(4)]).toEqual([3, 4])
    expect(LOG_TIERS.map((t) => t.id)).toEqual([1, 2, 3, 4])
  })
  it('沒有 action、沒登記的退回 2 並標沒有登記；前綴取最長的', () => {
    for (const a of [undefined, '', 'zzz.x']) expect(defaultTierOf(a)).toEqual({ tier: 2, listed: false })
    expect(defaultTierOf('opinion.turn').tier).toBe(1)
    expect(defaultTierOf('opinion.end').tier).toBe(3)
  })
  it('固定第 4 層的不管正文狀態；正文狀態的六種修正', () => {
    for (const a of LOG_FIXED_TIER4) expect(tierOf({ action: a }, { status: 'quiet' }), a).toBe(4)
    const t = (status: string, action = 'event.choose') => tierOf({ action }, { status } as never)
    expect(['written', 'writing', 'missing', 'off', 'quiet', 'none'].map((s) => t(s))).toEqual([4, 3, 4, 4, 2, 2])
    expect(t('quiet', 'battle.step')).toBe(1)
    expect(tierOf({ action: 'event.choose' }, null)).toBe(3)
  })
  it('交易不寫正文（trade_text 關）降成 2，AI 整個關著才是 4；送貨不算交易', () => {
    const cfg = { narrate: true, tradeText: false }
    expect(tierOf({ action: 'trade.buy' }, { status: 'off' }, cfg)).toBe(2)
    expect(tierOf({ action: 'trade.buy' }, { status: 'off' }, { ...cfg, narrate: false })).toBe(4)
    expect(tierOf({ action: 'trade.buy' }, null)).toBe(3)
    expect(tierOf({ action: 'trade.deliver' }, { status: 'off' }, cfg)).toBe(4)
  })
  it('走路觸發的進出（沒有任務鏈）是流水，按按鈕的不是', () => {
    expect([tierOf({ action: 'transit.board' }, null), tierOf({ action: 'transit.board', chain: 'move' }, null)]).toEqual([1, 3])
  })
  it('隱藏清單的不管設定都藏；封存有正文算 4', () => {
    const hidden = [...LOG_HIDDEN_ACTIONS][0]!
    const cfg = (min: number) => ({ min, narrate: true, tradeText: true }) as never
    expect(logShown({ action: hidden, changes: [], timeline: [] } as never, { status: 'written' }, cfg(1))).toBe(false)
    expect(logShown({ action: 'battle.step', changes: [], timeline: [] } as never, null, cfg(1))).toBe(true)
    expect(logShown({ action: 'battle.step', changes: [], timeline: [] } as never, null, cfg(2))).toBe(false)
    expect(archiveShown({ action: 'gear.equip', text: '她換上外套。' } as never, cfg(4))).toBe(true)
    expect(archiveShown({ action: 'gear.equip' } as never, cfg(3))).toBe(false)
    expect(archiveShown({ action: 'gear.equip' } as never, cfg(1))).toBe(true)
  })
})

describe('日誌的畫面（M7-log-ui）', () => {
  it('每頁幾則：壞值用預設，超出範圍夾回 10～200', () => {
    for (const v of [undefined, null, '', ' ', 'x', NaN, Infinity, {}]) expect(normalizePage(v), String(v)).toBe(30)
    expect([normalizePage(0), normalizePage(-9), normalizePage(9999), normalizePage('45'), normalizePage(20.4)]).toEqual([10, 10, 200, 45, 20])
    expect([normalizeOrder('newTop'), normalizeOrder('x'), normalizeOrder(null)]).toEqual(['newTop', 'newBottom', 'newBottom'])
  })
  it('畫幾則：空日誌 0；寫作中的在更舊的地方就一路畫到它；不超過全部', () => {
    expect(windowCount(0, 30)).toBe(0)
    expect(windowCount(100, 30, 49)).toBe(50)
    expect(windowCount(20, 30, 999)).toBe(20)
    expect(windowCount(5, -3)).toBe(0)
    expect([shownAfterLoad(100, 30), shownAfterLoad(40, 30), olderLeft(5, 9)]).toEqual([60, 40, 0])
  })
  it('擺法：最新在下是倒過來的同一批；負的則數是空的；不改原本的陣列', () => {
    const l = [3, 2, 1]
    expect([layoutEntries(l, 2, 'newTop'), layoutEntries(l, 2, 'newBottom'), layoutEntries(l, -1, 'newTop')]).toEqual([[3, 2], [2, 3], []])
    expect(l).toEqual([3, 2, 1])
  })
  it('跟著捲與要捲多少：兩個方向；看得到就是 0', () => {
    const view = { top: 100, bottom: 500 }
    expect([isFollowing('newTop', view, { top: -60, bottom: 0 }), isFollowing('newTop', view, { top: -61, bottom: 0 })]).toEqual([true, false])
    expect([isFollowing('newBottom', view, { top: 0, bottom: 660 }), isFollowing('newBottom', view, { top: 0, bottom: 661 })]).toEqual([true, false])
    expect([revealShift('newTop', view, 80), revealShift('newTop', view, 200), revealShift('newBottom', view, 520), revealShift('newBottom', view, 400)]).toEqual([-20, 0, 20, 0])
    expect(anchorShift(10, 35)).toBe(25)
  })
  it('摘要整理：連續句號收成一個、同一句的後半不重複（0as U26）；空字串、只有句號是空的', () => {
    expect(tidySummary('她走了。。')).toBe('她走了。')
    expect(tidySummary('聽到一則傳聞：港口有船。港口有船。')).toBe('聽到一則傳聞：港口有船。')
    expect(tidySummary('甲。乙。甲。')).toBe('甲。乙。')
    expect([tidySummary(''), tidySummary('。。'), tidySummary('沒有句號')]).toEqual(['', '', '沒有句號'])
  })
})

describe('全域快捷鍵（UI 1.1 節）', () => {
  const ctx = (o: Partial<KeyContext> = {}): KeyContext => ({ typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true, ...o })
  const act = (key: string, o: Partial<KeyContext> = {}, m = {}) => keyAction({ key, ...m }, ctx(o))
  it('打字中、對話框開著：只剩 Esc 與存讀檔；大小寫一樣', () => {
    for (const o of [{ typing: true }, { dialogOpen: true }]) {
      for (const k of ['w', 'e', 'b', 'm', 'h', ' ', 'ArrowUp']) expect(act(k, o), k).toBeNull()
      expect(act('Escape', o)).toEqual({ type: 'escape' })
      expect(act('F5', o)).toEqual({ type: 'quicksave' })
      expect(act('F9', o)).toEqual({ type: 'quickload' })
    }
    expect(act('B')).toEqual({ type: 'dialog', name: 'bag' })
    expect(act('W')).toEqual({ type: 'move', dx: 0, dy: -1 })
  })
  it('戰鬥中存檔鍵被攔下來；不在遊戲裡不動作；Ctrl 加字母不當快捷鍵', () => {
    expect(act('s', { inCombat: true, inGame: false }, { ctrlKey: true })).toEqual({ type: 'quicksave_blocked' })
    expect(act('s', {}, { metaKey: true })).toEqual({ type: 'quicksave' })
    expect([act('F5', { inGame: false }), act('F9', { inGame: false }), act('b', { inGame: false }), act('b', {}, { ctrlKey: true }), act('b', {}, { altKey: true })]).toEqual([null, null, null, null, null])
  })
  it('走路可以按住連走，開視窗與等一格按住只算一次；沒有地圖不走也不互動', () => {
    expect(act('w', {}, { repeat: true })).toMatchObject({ type: 'move' })
    expect(act('b', {}, { repeat: true })).toBeNull()
    expect([act(' ', { runMode: true }), act(' ', { runMode: true }, { repeat: true }), act(' ')]).toEqual([{ type: 'wait' }, null, null])
    expect([act('d', { canMove: false }), act('e', { canMove: false })]).toEqual([null, null])
    expect([act('m'), act('m', { onMain: false }), act('h'), act('z')]).toEqual([{ type: 'city' }, null, { type: 'home' }, null])
  })
  it('字母不和走路、互動撞在一起；設定列的每個字母都有作用', () => {
    for (const k of ['w', 'a', 's', 'd', 'e', 'm', 'h']) expect(DIALOG_KEYS[k], k).toBeUndefined()
    const single = SHORTCUTS.flatMap((s) => s.keys).filter((k) => /^[A-Z]$/.test(k))
    for (const k of single) expect(act(k), k).not.toBeNull()
    for (const [k, d] of Object.entries(DIALOG_KEYS)) { expect(KEY_OF[d]).toBe(k.toUpperCase()); expect(single, k).toContain(k.toUpperCase()) }
  })
  it('戰鬥的鍵：1～9、空白結束回合、Tab 換目標；沒在選目標時 Enter 與 Esc 不吃掉', () => {
    const c = (key: string, targeting = false, m = {}) => combatKey({ key, ...m }, { typing: false, dialogOpen: false, targeting })
    expect([c('1'), c('9'), c('0'), c('1', false, { repeat: true })]).toEqual([{ type: 'ring', i: 0 }, { type: 'ring', i: 8 }, null, null])
    expect([c(' '), c(' ', false, { repeat: true }), c('Tab'), c('Tab', false, { shiftKey: true })]).toEqual([{ type: 'end' }, null, { type: 'cycle', dir: 1 }, { type: 'cycle', dir: -1 }])
    expect([c('Enter'), c('Escape'), c('Enter', true), c('Escape', true), c('x', true)]).toEqual([null, null, { type: 'confirm' }, { type: 'cancel' }, null])
    expect(combatKey({ key: '1' }, { typing: false, dialogOpen: true, targeting: false })).toBeNull()
  })
  it('輿論戰要真的在打才算戰鬥中（0ke-C）；打字判斷不認得的目標是 false', () => {
    expect([inCombatNow('/opinion', false), inCombatNow('/opinion', true), inCombatNow('/combat', false), inCombatNow('/', true)]).toEqual([false, true, true, false])
    expect([isTyping(null), isTyping({} as never), isTyping({ closest: () => ({}) } as never), isTyping({ closest: () => null } as never)]).toEqual([false, false, true, false])
  })
  it('Esc 只關最上面一層（0jz）：八種狀況', () => {
    const s = (o = {}) => escapeStep({ asking: false, layers: [], menuOpen: false, stackLen: 0, onTitle: false, ...o })
    expect([s({ asking: true, menuOpen: true }), s({ layers: [{ locked: false }, { locked: true }], menuOpen: true }), s({ layers: [{ locked: false }] }), s({ menuOpen: true, stackLen: 1 }), s({ stackLen: 1, home: 'browse' }), s({ home: 'browse' }), s({ home: 'inside' }), s({ onTitle: true }), s()])
      .toEqual(['asking', 'swallow', 'layer', 'menu', 'dialog', 'home_close', 'home_stay', 'none', 'open_menu'])
  })
})

describe('判定中的鎖（AI_TASKS 2.9 節）', () => {
  class El implements LockEl {
    a: Record<string, string>
    constructor(a: Record<string, string> = {}, public free = false, public action = true) { this.a = { ...a } }
    matches() { return this.action }
    closest(sel: string): LockEl | null { return sel.includes('data-judge-free') ? (this.free ? this : null) : this.action ? this : null }
    getAttribute(n: string) { return this.a[n] ?? null }
    setAttribute(n: string, v: string) { this.a[n] = v }
    removeAttribute(n: string) { delete this.a[n] }
  }
  const root = (els: El[]) => ({ querySelectorAll: (s: string) => (s.startsWith('[data-judge-locked') ? els.filter((e) => 'data-judge-locked' in e.a) : els) })
  it('鎖了再解回原樣：原本有提示的還原、沒有的拿掉；自己灰著的與免鎖的不動；重掃不重複標', () => {
    const els = [new El({ title: '買' }), new El(), new El({ 'aria-disabled': 'true', title: '錢不夠。' }), new El({}, true)]
    const before = structuredClone(els.map((e) => e.a))
    expect(lockTree(root(els), '判定中。')).toBe(2)
    expect(lockTree(root(els), '判定中。')).toBe(0)
    expect(els[0]!.a).toMatchObject({ 'aria-disabled': 'true', title: '判定中。' })
    expect(els[2]!.a.title).toBe('錢不夠。')
    expect(unlockTree(root(els))).toBe(2)
    expect(els.map((e) => e.a)).toEqual(before)
  })
  it('點擊：沒在判定、點到空白、免鎖的都不擋', () => {
    expect([clickBlock(null, 'x'), clickBlock(new El(), null), clickBlock(new El({}, false, false), 'x'), clickBlock(new El({}, true), 'x'), clickBlock(new El(), 'x')]).toEqual([null, null, null, null, 'x'])
    expect(isLockable(new El({}, true))).toBe(false)
  })
  it('裝上去：很快結束的判定不閃；過了延遲才標灰；拆掉時還原並停掉計時', () => {
    let why: string | null = null
    let fire: (() => void) | null = null
    let click: ((ev: unknown) => void) | null = null
    const els = [new El()]
    const doc = { addEventListener: (_: string, f: never) => { click = f }, removeEventListener: () => { click = null }, body: root(els) }
    const toast = vi.fn()
    const lock = installJudgeLock(doc as never, () => why, toast, 250, { set: (f) => { fire = f; return 1 }, clear: () => { fire = null } })
    lock.refresh()
    expect(fire).toBeNull()
    why = '判定中。'; lock.refresh(); lock.refresh()
    expect(els[0]!.a).toEqual({})
    const ev = { target: els[0], preventDefault: vi.fn(), stopPropagation: vi.fn() }
    click!(ev)
    expect(toast).toHaveBeenCalledWith('判定中。')
    expect(ev.preventDefault).toHaveBeenCalled()
    why = null; lock.refresh()
    expect(fire).toBeNull()
    why = '判定中。'; lock.refresh(); fire!()
    expect(els[0]!.a['aria-disabled']).toBe('true')
    els.push(new El()); lock.refresh()
    expect(els[1]!.a['aria-disabled']).toBe('true')
    lock.dispose()
    expect(els.map((e) => e.a)).toEqual([{}, {}])
    expect(click).toBeNull()
  })
  it('計時到了但判定已經結束：不標灰；沒有 body 也不丟錯', () => {
    let why: string | null = '判定中。'
    let fire: (() => void) | null = null
    const t = { set: (f: () => void) => { fire = f; return 1 }, clear: () => {} }
    const els = [new El()]
    const l = installJudgeLock({ addEventListener() {}, removeEventListener() {}, body: root(els) } as never, () => why, () => {}, 0, t)
    l.refresh(); why = null; fire!()
    expect(els[0]!.a).toEqual({})
    const n = installJudgeLock({ addEventListener() {}, removeEventListener() {}, body: null } as never, () => '判定中。', () => {}, 0, t)
    n.refresh(); fire!(); n.refresh(); n.dispose()
  })
})

describe('等 AI 與做完就關（0be、0bk；UI 1.1 節）', () => {
  const j = (status: string, steps: Array<[string, boolean]>) => ({ status, run: 'r1', steps: steps.map(([s, after]) => ({ status: s, after })) }) as never
  it('真的在等：跑著而且是套用之前的步驟；背景寫正文、停住、沒有卡都不算', () => {
    expect(waitingOnAi(j('running', [['done', false], ['running', false]]))).toBe(true)
    for (const x of [null, undefined, j('paused', [['running', false]]), j('running', [['running', true]]), j('running', [])]) { expect(waitingOnAi(x)).toBe(false); expect(waitKey(x)).toBe('') }
    expect(waitKey(j('running', [['running', false]]))).toBe('r1')
  })
  it('判定條：看不到日誌才另外畫一條', () => {
    const n = (o = {}) => needsWaitBar({ hasJudging: true, status: 'running', onMain: true, dialogs: 0, modal: false, ...o })
    expect([n(), n({ hasJudging: false, onMain: false }), n({ onMain: false }), n({ dialogs: 1 }), n({ modal: true }), n({ modal: true, status: 'paused' })]).toEqual([false, false, true, true, false, true])
  })
  it('順帶的報告與隱藏的不算做成；三種規則；不知道是哪一步時留著', () => {
    expect(visibleActions([{ action: 'bill.settle' }, { action: [...LOG_HIDDEN_ACTIONS][0]! }, { action: 'trade.buy' }])).toEqual(['trade.buy'])
    expect([closesOnLog('board', []), closesOnLog('board', [{ action: 'event.open' }]), closesOnLog('board', [{ action: 'fixer.accept' }])]).toEqual([false, false, true])
    expect([closesOnLog('craft', [{ action: 'craft.assemble' }]), closesOnLog('bag', [{ action: 'gear.equip' }]), closesOnLog('bag', [{ action: 'gear.equip' }, { action: 'trade.sell' }])]).toEqual([false, false, true])
    expect([closesOnWait('board', null), closesOnWait('craft', 'x'), closesOnWait('shop', null), closesOnWait('shop', 'bargain'), closesOnWait('shop', 'trade.buy')]).toEqual([true, false, false, false, true])
    expect(Object.keys(CLOSE_RULES).length).toBeGreaterThan(40)
  })
})
