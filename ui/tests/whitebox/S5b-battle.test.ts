// 白箱 S5b：戰鬥畫面的整理（lib/battleView、battleLog、battlePicks、battleReturn、afterBattleView）。只加測試、不改程式。
// 規格：docs/systems/COMBAT_SYSTEM.md 第 8～10 節；報告：dev/reports/whitebox/S5b.md。
import { describe, expect, it } from 'vitest'
import { DEFAULT_MODES } from '@engine/src'
import { slotLayout, battleView, cooldownTag, disabledReason, ringOf, RING_KEYS, statusChip, tokenChips } from '../../src/lib/battleView'
import { logLines, tokenBeat } from '../../src/lib/battleLog'
import { pickFlow } from '../../src/lib/battlePicks'
import { NOT_A_RETURN, battleReturn, unwrapFrom, usableFrom } from '../../src/lib/battleReturn'
import { asking, choiceGroups, commissionKept, consequences, defeatStory, defeatStoryId, glossaryFor, itemName, spoilsOf, COMMISSION_KEPT_NOTE, PLAYED_FAIL_NOTE, PLAYED_NOTE, PLAYING_FAIL_NOTE, PLAYING_NOTE } from '../../src/lib/afterBattleView'

const battleMode = () => DEFAULT_MODES.meat!
const beat = (text: string, tag?: string, data?: Record<string, unknown>) => ({ text, ...(tag ? { tag } : {}), ...(data ? { data } : {}) })

describe('戰鬥紀錄（battleLog；COMBAT_SYSTEM 第 10 節「紀錄」）', () => {
  it('空的時間軸是空的；沒有 tag 與 data 的拍原樣一行', () => {
    expect(logLines([])).toEqual([])
    expect(logLines([beat('開打了。')])[0]).toMatchObject({ text: '開打了。', token: null })
  })
  it('代幣操作的七種認法：偷取、反轉、引爆（狀態結束與扣血）、打不到、擋下、解除；都不是回 null', () => {
    expect(tokenBeat({ tag: 'status', data: { stolen: true } })).toBe('steal')
    expect(tokenBeat({ tag: 'status', data: { flipped: '反護盾' } })).toBe('flip')
    expect(tokenBeat({ tag: 'status', data: { guard: 'b' } })).toBe('guard')
    expect(tokenBeat({ tag: 'status.end', data: { broken: 'attack' } })).toBe('broken')
    expect(tokenBeat({ tag: 'status.end', data: { detonate: 1 } })).toBe('detonate')
    expect(tokenBeat({ tag: 'damage', data: { detonate: 'x' } })).toBe('detonate')
    expect(tokenBeat({ data: { unreachable: 'far' } })).toBe('unreachable')
    for (const b of [{}, { tag: 'status' }, { tag: 'status', data: {} }, { tag: 'damage', data: { detonate: false } }, { tag: 'hit', data: { unreachable: 'far' } }, { tag: 'status.end', data: {} }]) expect(tokenBeat(b)).toBeNull()
  })
  it('解除的是潛行標「現形」，不是潛行或查不到狀態標「解除」', () => {
    const flagsOf = (s: string) => (s === 'cloak' ? ['stealth'] : undefined)
    const name = (status?: string) => logLines([beat('結束', 'status.end', { broken: 'attack', ...(status ? { status } : {}) })], { flagsOf })[0]!.tokenName
    expect(name('cloak')).toBe('現形')
    expect(name('gone')).toBe('解除')
    expect(name()).toBe('解除')
  })
  it('回合開始的發作排在「輪到」後面、屬於那個人；失去這一回合的那一句留在後面', () => {
    const t = [beat('第 2 輪', 'round'), beat('流血', 'damage', { turnStart: true }), beat('過熱', 'load', { turnStart: true }), beat('輪到露', 'turn', { unit: 'pc' }), beat('露開槍'), beat('燃燒', 'damage', { turnStart: true }), beat('甲失去這一回合', 'turn.skip', { unit: 'a' })]
    const out = logLines(t)
    expect(out.map((x) => x.text)).toEqual(['第 2 輪', '輪到露', '流血', '過熱', '露開槍', '燃燒', '甲失去這一回合'])
    expect(out.map((x) => x.turnStart ?? '')).toEqual(['', '', 'pc', 'pc', '', 'a', ''])
  })
  // 引擎 core/battle/turn.ts 的 beginTurn：發作時倒下的人直接換下一個（沒有「輪到」那一拍）；AI 不做事就結束回合時也沒有別的拍
  const died = [beat('甲開槍', 'hit', { attacker: 'a' }), beat('乙流血：生命 -3', 'damage', { target: 'b', turnStart: true }), beat('乙倒下', 'down', { target: 'b', turnStart: true }), beat('輪到丙', 'turn', { unit: 'c' })]
  const idle = [beat('乙流血', 'damage', { target: 'b', turnStart: true }), beat('輪到乙', 'turn', { unit: 'b' }), beat('丙流血', 'damage', { target: 'c', turnStart: true }), beat('輪到丙', 'turn', { unit: 'c' })]
  it('前提：這兩種時間軸一行都沒有少', () => {
    expect(logLines(died).map((x) => x.text).sort()).toEqual(died.map((x) => x.text).sort())
    expect(logLines(idle)).toHaveLength(4)
  })
  it('S5b-7a 乙在自己回合開始時流血倒下：不排到「輪到丙」底下、不算丙的發作', () => {
    const out = logLines(died)
    expect(out.map((x) => x.text)).toEqual(['甲開槍', '乙流血：生命 -3', '乙倒下', '輪到丙'])
    expect(out.map((x) => x.turnStart)).not.toContain('c')
  })
  it('S5b-7b 乙發作之後沒做事，接著丙也發作：乙的那一句留在「輪到乙」底下', () => {
    expect(logLines(idle).map((x) => x.text)).toEqual(['輪到乙', '乙流血', '輪到丙', '丙流血'])
  })
  it('「輪到」沒有單位（資料缺欄位）不搬動、不丟錯；時間軸尾巴只有發作也留著', () => {
    const t = [beat('流血', 'damage', { turnStart: true }), beat('輪到？', 'turn'), beat('燃燒', 'damage', { turnStart: true })]
    expect(logLines(t).map((x) => x.text)).toEqual(['流血', '輪到？', '燃燒'])
  })
  it('護衛擋下：命中自己帶 guard 的用它；沒帶的接前一拍；兩種只標一次；名字查不到用單位 id', () => {
    const own = logLines([beat('甲替露擋', 'status', { guard: 'g', target: 'pc', attacker: 'e' }), beat('命中', 'hit', { attacker: 'e', target: 'g', guard: 'pc' })], { nameOf: (u) => ({ g: '甲', pc: '露' })[u] })
    expect(own[1]!.text).toBe('命中（本來打露，被甲擋下）')
    const prev = logLines([beat('擋', 'status', { guard: 'g', target: 'pc', attacker: 'e' }), beat('落空', 'miss', { attacker: 'e', target: 'g' })])
    expect(prev[1]).toMatchObject({ text: '落空（本來打pc，被g擋下）', guard: { from: 'pc', to: 'g' } })
    const other = logLines([beat('擋', 'status', { guard: 'g', target: 'pc', attacker: 'e' }), beat('命中', 'hit', { attacker: 'x', target: 'g' })])
    expect(other[1]!.guard).toBeUndefined()
  })
})

describe('打完回哪一頁（battleReturn；0fv、0hi）', () => {
  it('缺、空、外部網址、不能當回去的頁都回主畫面；同名開頭的別頁不受影響', () => {
    for (const x of [undefined, '', 'subnet', 'https://x.y/', ...NOT_A_RETURN, '/combat?from=', '/title?x=1', '/scene/1']) expect(battleReturn(x, { commission: false }), String(x)).toBe('/')
    expect(usableFrom('/sceneries')).toBe(true)
    expect(battleReturn('/subnet?x=1', { commission: true })).toBe('/subnet?x=1')
  })
  it('套了幾層的 from 拆到能用的那一頁；最多四層；自己指自己不會停不下來', () => {
    const wrap = (inner: string, n: number): string => (n === 0 ? inner : `/combat?from=${encodeURIComponent(wrap(inner, n - 1))}`)
    expect(unwrapFrom(wrap('/subnet', 1))).toBe('/subnet')
    expect(unwrapFrom(wrap('/subnet', 3))).toBe('/subnet')
    expect(unwrapFrom(wrap('/subnet', 6))).toBe('/')
    expect(unwrapFrom('/netcombat?from=/netcombat')).toBe('/')
  })
})

describe('戰敗面板（afterBattleView；COMBAT_SYSTEM 8 節、docs/lewd 的 DEFEAT_EVENTS）', () => {
  const accept = { fails_commission: false, money_max: 0, gear_taken: false, companions: [] as string[], lines: ['第 1 段要擲一次檢定'] }
  const v = (o: Record<string, unknown> = {}) => ({ step: 'choose', skipped: false, choices: [], accept, ...o }) as never
  const cell = (c: { rows: Array<{ k: string; v: string }> }) => Object.fromEntries(c.rows.map((r) => [r.k, r.v]))
  it('敘事：收回的不算、沒有正文用摘要、都沒有是空字串', () => {
    const r = (id: string, o: Record<string, unknown>) => ({ id, action: 'defeat.pending', outcome: { summary: `摘要${id}` }, changes: [], ...o }) as never
    expect([defeatStory([]), defeatStoryId([])]).toEqual(['', null])
    expect(defeatStory([r('1', {}), r('2', { retracted: true, narration: { text: '不該出現' } })])).toBe('摘要1')
    expect(defeatStory([r('1', {}), r('3', { narration: { text: '正文' } })])).toBe('正文')
    expect(defeatStory([r('1', { narration: { text: '' } })])).toBe('摘要1')
    expect(defeatStoryId([r('1', {}), r('2', { retracted: true })])).toBe('1')
  })
  it('後果：在不在副本、錢 0 與有錢、裝備、同行的人', () => {
    expect(cell(consequences(v(), null).now)).toEqual({ 現金: '不會被拿', 裝備與義體: '不會被拿走' })
    const bad = consequences(v({ accept: { ...accept, fails_commission: true, money_max: 12345, gear_taken: true, companions: ['甲', '乙'] } }), { name: '送貨' })
    expect(cell(bad.now)).toEqual({ 委託: '「送貨」算失敗', 現金: '最多被拿 12,345', 裝備與義體: '可能被拿走', 同行: '甲、乙一起被處置' })
    expect(bad.kept.rows.map((r) => r.k)).toEqual(['紀錄', '委託失敗', '性經歷'])
    // 不在委託裡就沒有這一列；任務點開的戰鬥寫是哪一條任務線（v0.1.8 G10）
    expect(consequences(v({ accept: { ...accept, fails_commission: true } }), null).now.rows[0]!.k).toBe('現金')
    expect(consequences(v({ accept: { ...accept, fails_commission: true } }), null, 0, '夜鶯').now.rows[0]).toEqual({ k: '任務', v: '「夜鶯」這一步沒做成', tone: 'bad' })
  })
  it('事件演到一半、演完：預告的幾行收起來換成一句；跳過的照列預告（0ik ⑤）', () => {
    const fails = { ...accept, fails_commission: true }
    const note = (step: string, a: object, inC: { name: string } | null, skipped = false) => consequences(v({ step, accept: a, skipped }), inC).now
    expect(note('playing', accept, null)).toMatchObject({ note: PLAYING_NOTE, lines: [] })
    expect(note('played', accept, null).note).toBe(PLAYED_NOTE)
    expect(note('playing', fails, { name: 'x' }).note).toBe(PLAYING_FAIL_NOTE)
    expect(note('played', fails, { name: 'x' }).note).toBe(PLAYED_FAIL_NOTE)
    expect(note('playing', fails, null).note).toBe(PLAYING_NOTE)
    expect(note('playing', accept, null, true).lines).toEqual(accept.lines)
  })
  it('委託還在的那一句：只有在副本裡而且不算失敗才有（0gt）', () => {
    expect(commissionKept(v(), { name: 'x' })).toBe(COMMISSION_KEPT_NOTE)
    expect(commissionKept(v(), null)).toBeNull()
    expect(commissionKept(v({ accept: { ...accept, fails_commission: true } }), { name: 'x' })).toBeNull()
  })
  it('選項分組：不認得的進「別的辦法」；和別的一樣（same_as）的最後三個不重複列', () => {
    const c = (id: string, o = {}) => ({ id, ...o })
    const g = choiceGroups(v({ choices: [c('watch'), c('ransom'), c('accept'), c('retry', { same_as: 'accept' }), c('stage')] }))
    expect([g.ask, g.extra, g.final].map((l) => l.map((x) => x.id))).toEqual([['watch'], ['ransom'], ['accept', 'stage']])
    expect([asking(v()), asking(v({ step: 'ask' }))]).toEqual([false, true])
  })
  it('名詞說明：只列出現過的；同一個狀態寫兩次只說一次；查不到效果的不列', () => {
    expect(glossaryFor([])).toEqual([])
    const out = glossaryFor(['狀態：蜜（2 小時）；狀態：疲倦', '狀態：蜜（3 小時）', '傾向：綁縛'], (n) => (n === '蜜' ? '甜的' : undefined))
    expect(out.map((x) => x.term)).toEqual(['傾向', '狀態', '蜜'])
  })
})

describe('戰利品（spoilsOf；COMBAT_SYSTEM 8 節）', () => {
  const end = (changes: unknown[], o = {}) => ({ id: 'e1', action: 'battle.end', outcome: { result: 'win', summary: '' }, changes, ...o }) as never
  it('沒有戰鬥結束的報告是 null；收回的不算', () => {
    expect(spoilsOf([])).toBeNull()
    expect(spoilsOf([end([], { retracted: true })])).toBeNull()
  })
  it('只收拿到的（正的）東西與現金；0、負的、缺欄位、帳戶的不算；報告沒有正文時結果是空的', () => {
    const s = spoilsOf([end([{ op: 'item', id: 'a', qty: 2 }, { op: 'item', id: 'b', qty: -1 }, { op: 'item', id: 'c', qty: 0 }, { op: 'item' }, { op: 'cash', delta: 100 }, { op: 'cash', delta: 20 }, { op: 'cash', delta: -50 }, { op: 'cred', delta: 999 }])])!
    expect(s).toMatchObject({ items: [{ id: 'a', qty: 2 }], cash: 120, lines: [], outcome: 'win' })
  })
  it('名字查物品、零件、設計圖；都查不到退回 id（內容包少了東西時不會是空白）', () => {
    const look = (kind: string, id: string) => (({ 'item:a': '繃帶', 'part:b': '鏡片', 'blueprint:c': '手槍' }) as Record<string, string>)[`${kind}:${id}`]
    expect(['a', 'b', 'c', 'zz'].map((i) => itemName(look, i))).toEqual(['繃帶', '鏡片', '手槍', 'zz'])
  })
})

describe('行動要玩家多選的東西（pickFlow；dev/adr/0014）', () => {
  const opt = (value: unknown, o = {}) => ({ value, label: String(value), blocks: [], ...o })
  const act = (o: Record<string, unknown>) => ({ id: 'item', name: '道具', ok: true, blocks: [], target: 'unit', targets: [{ target: { unit: 'a' }, blocks: [] }, { target: { unit: 'b' }, blocks: ['太遠。', '看不到。'] }], picks: [], ...o }) as never
  it('沒選目標就說要選；不用目標的行動不說；目標擋住的原因一條一行', () => {
    const f = pickFlow(act({}), { target: null, pick: {} })
    expect(f.missing).toEqual(['要選一個目標。'])
    expect(f.ready).toBe(false)
    expect(f.targets.map((t) => t.reason)).toEqual([null, '太遠。\n看不到。'])
    expect(pickFlow(act({ target: 'none', targets: [] }), { target: null, pick: {} })).toMatchObject({ ready: true, input: { action: 'item' } })
  })
  it('一個選項都沒有的多選不顯示；沒開的開關不送出；開著的送 true', () => {
    const picks = [{ key: 'k', label: '哪一個', kind: 'choice', required: false, options: [] }, { key: 't', label: '全力', kind: 'toggle', required: false, options: [opt(true)] }]
    const go = (pick: Record<string, unknown>) => pickFlow(act({ picks }), { target: { unit: 'a' } as never, pick })
    expect(go({}).picks.map((p) => p.key)).toEqual(['t'])
    expect(go({ t: false }).input).toEqual({ action: 'item', target: { unit: 'a' } })
    expect(go({ t: true }).input).toMatchObject({ pick: { t: true } })
  })
  it('選了只給某個目標用的選項，別的目標灰掉而且寫得出是哪一項', () => {
    const picks = [{ key: 'k', label: '部位', kind: 'choice', required: true, options: [opt('arm', { label: '左臂', for: [{ unit: 'zz' }] })] }]
    const f = pickFlow(act({ picks }), { target: null, pick: { k: 'arm' } })
    expect(f.targets[0]!.reason).toBe('這個目標用不上選的「左臂」。')
  })
})

describe('戰場的整理（battleView）', () => {
  it('八格的位置：桌面一列、手機兩排，都不重複、不缺（手機寬度）', () => {
    for (const m of ['desktop', 'mobile'] as const) {
      const l = slotLayout(m)
      expect(new Set(l.map((c) => `${c.row},${c.col}`)).size).toBe(8)
      expect(new Set(l.map((c) => `${c.side}${c.slot}`)).size).toBe(8)
    }
    expect(Math.max(...slotLayout('mobile').map((c) => c.col))).toBe(4)
  })
  it('狀態的牌子：沒寫層數是 1 層；用掉超過次數夾在 0；沒有規則也不丟錯', () => {
    expect(statusChip({ id: 'x' } as never, '流血')).toMatchObject({ stacks: 1, charges: null, text: '流血', title: '' })
    expect(statusChip({ id: 'x', stacks: 3, used: 9 } as never, '反擊', { charges: 2, stacksMax: 3, desc: '打回去。' })).toMatchObject({ charges: 0, text: '反擊 ×3（剩 0 次）', title: '現在 3 層（最多 3 層）\n這一層還能發動 0 次\n打回去。' })
  })
  it('代幣的牌子：buff 不查狀態表、旗標與種類寫中文、反轉的標出來', () => {
    const u = { statuses: [{ id: 's', stacks: 2 }] } as never
    const tk = (o: object) => ({ id: 'b', name: '強化', source: 'buff', kind: 'buff', stacks: 1, dot: false, ...o }) as never
    expect(tokenChips(u, [tk({})])[0]).toMatchObject({ text: '強化', charges: null, flags: [] })
    const c = tokenChips(u, [tk({ stacks: 2, flags: ['guard', 'zz'], flipped: true, flipTo: '虛弱' })])[0]!
    expect(c.title).toContain('護衛・zz')
    expect(c.title).toContain('被反轉過')
    expect(c.title).toContain('可被反轉成「虛弱」')
    expect(tokenChips(u, [tk({ id: 's', source: 'status', name: '流血', kind: 'debuff', dot: true, stacks: 2 })])[0]!.title).toMatch(/持續傷害[\s\S]*現在 2 層/)
  })
  const unit = (id: string, side: 'ally' | 'foe', slot: number, o: Record<string, unknown> = {}) => ({ id, name: id, side, slot, rank: 'x', layers: 0, layersMax: 3, ap: { now: 1, max: 3 }, weapons: [], wield: 0, control: 'ai', statuses: [], pools: {}, ...o })
  const battle = (units: Array<ReturnType<typeof unit>>, o: Record<string, unknown> = {}) => ({ round: 2, grade: 1, units: Object.fromEntries(units.map((u) => [u.id, u])), order: units.map((u) => u.id), cover: { ally: [0, 1, 2, 3].map(() => ({ level: 0, hp: 0 })), foe: [0, 1, 2, 3].map(() => ({ level: 1, hp: 3, max: [8, 16] })) }, overlays: [], field: {}, nodes: [], ...o }) as never
  const opts = (o: Record<string, unknown> = {}) => ({ waiting: 'player', current: 'pc', actions: [], ...o }) as never
  it('沒有武器、沒有生命與感載的單位不丟錯；退場的不佔格但留在順序裡', () => {
    const v = battleView(battle([unit('pc', 'ally', 1), unit('x', 'foe', 2, { out: 'down' })], { delayed: [{ unit: 'x', round: 2 }, { unit: 'pc', round: 3 }] }), opts(), battleMode())
    const cell = v.cells.find((c) => c.side === 'ally' && c.slot === 1)!
    expect(cell.unit).toMatchObject({ weapon: '', id: 'pc' })
    expect(cell.unit!.hp).toBeUndefined()
    expect(v.cells.find((c) => c.side === 'foe' && c.slot === 2)!.unit).toBeNull()
    expect(v.order).toEqual([{ id: 'pc', name: 'pc', side: 'ally', now: true }, { id: 'x', name: 'x', side: 'foe', now: false, out: 'down', delayed: true }])
    expect(v.cells.find((c) => c.side === 'foe')!.cover).toMatchObject({ level: 1, hp: 3, max: 8 })
  })
  it('藏起來的單位只畫名字與比例；機體的停機、開艙、打掉的武器都不洩漏（M7-ui-wire-3）', () => {
    const hull = { name: '機甲', hp: { now: 40, max: 100 }, armor: 9, backlash: 0.255, off: ['g'], stalled: true, open: true, track: 'hp' }
    const w = [{ id: 'g', name: '主砲' }]
    const at = (hidden: boolean) => battleView(battle([unit('m', 'foe', 1, { hull, weapons: w, ...(hidden ? { hidden: true } : {}) })]), opts(), battleMode()).cells.find((c) => c.unit)!.unit!
    expect(at(false).hull).toMatchObject({ stalled: true, open: true, backlashPct: 26, weapons: [{ off: true }] })
    expect(at(true)).toMatchObject({ hidden: true, hull: { stalled: false, open: false, weapons: [{ off: false }] } })
  })
  it('距離只在輪到玩家時列，讀射擊或內海的攻擊；沒帶距離、單位不見了就不列', () => {
    const t = (unitId: string, d?: number) => ({ target: { unit: unitId }, blocks: [], ...(d !== undefined ? { hint: { distance: d } } : {}) })
    const b = battle([unit('pc', 'ally', 1), unit('e', 'foe', 1)])
    const a = (id: string) => ({ id, group: 'attack', targets: [t('e', 0), t('gone', 3), t('pc')] })
    expect(battleView(b, opts({ actions: [a('net_attack')] }), battleMode()).distances).toEqual([{ id: 'e', name: 'e', distance: 0 }])
    expect(battleView(b, opts({ waiting: 'ai', actions: [a('shoot')] }), battleMode()).distances).toEqual([])
  })
})

describe('按鈕灰掉的原因（disabledReason；UI 第 1 節原則 4）', () => {
  it('能做是 null；自己的原因優先；全部目標擋住寫目標的原因（去重複）', () => {
    const t = (...blocks: string[]) => ({ target: { unit: 'a' }, blocks }) as never
    expect(disabledReason({ ok: true, blocks: ['x'], targets: [] })).toBeNull()
    expect(disabledReason({ ok: false, blocks: ['行動點不夠。', '沒有彈藥。'], targets: [t('太遠。')] })).toBe('行動點不夠。\n沒有彈藥。')
    expect(disabledReason({ ok: false, blocks: [], targets: [t('太遠。'), t('太遠。', '看不到。')] })).toBe('太遠。\n看不到。')
  })
  it('冷卻的字；數字鍵最多九個，照內、中、外環排，技能與系統不佔鍵', () => {
    expect(cooldownTag(null)).toBeNull()
    expect(cooldownTag({ left: 2, skip: true })!.title).toBe('自己的回合還要再結束 2 次才能用（這一回合的結束不算）。')
    const a = (id: string, group: string) => ({ id, group })
    const o = { actions: [a('t1', 'tactic'), a('end', 'system'), a('sk', 'skill'), a('s1', 'supply'), ...Array.from({ length: 9 }, (_, i) => a(`a${i}`, 'attack'))] } as never
    expect(RING_KEYS(o)).toEqual(Array.from({ length: 9 }, (_, i) => `a${i}`))
    expect(ringOf(o).system.map((x) => x.id)).toEqual(['end'])
    expect(RING_KEYS({ actions: [] } as never)).toEqual([])
  })
})
