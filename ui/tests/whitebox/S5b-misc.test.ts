// 白箱 S5b：零碎的畫面整理（ui/src/lib 裡只有 0～1 個測試引用的檔）。只加測試、不改程式。
// 規格：UI 1、3、7、10、15 節；WORLD_MAP；CYBERSPACE 2.3。報告：dev/reports/whitebox/S5b.md。
import { afterEach, describe, expect, it, vi } from 'vitest'
import pack from '../../../engine/packs/base/pack.json'
import { SERIES_KINDS } from '@engine/src/features/series'
import { organsKey, organsName, parseCells, parseOrgans, parsePrivate } from '../../src/lib/bodyworkView'
import { kindName, kindRank } from '../../src/lib/seriesView'
import { hullBeat, mechPanel } from '../../src/lib/mechPanel'
import { descWithoutAlias, nameWithAlias, toyAlias, toyUses } from '../../src/lib/toyView'
import { kindOf, kindVariants, withKind } from '../../src/lib/kindPick'
import { blockOfWhere, moreText, questsByBlock } from '../../src/lib/regionQuests'
import { netPlaceNote, netPlaceOf } from '../../src/lib/netPlace'
import { overviewDistricts } from '../../src/lib/cityOverview'
import { cargoText, className, effectText, mechCarryText, ownedState, traitLines } from '../../src/lib/vehicleView'
import { fmtCost, fmtMs, fmtNum, fmtPct, head, kindText, showValue } from '../../src/lib/workshopFormat'
import { gradeClass, gradeColorVar, parseGrade } from '../../src/lib/grade'
import { pruneBodyPicks, randomBodyPicks } from '../../src/lib/bodyPick'
import { reducedMotion } from '../../src/lib/motion'
import { driveBlock, driveMinutes } from '../../src/lib/transit'
import { guideImageSrc } from '../../src/lib/guideImage'
import { escortNote } from '../../src/lib/netEscort'
import { selectorOptions, statusTagsOf } from '../../src/lib/statusTags'
import { showRunHeadOnNet } from '../../src/lib/subnetRun'
import { latestLogLine } from '../../src/lib/logStrip'
import { isPlainDone, questStoryLines } from '../../src/lib/questResult'
import { avatarGlyph, avatarSubject } from '../../src/lib/avatarView'
import { LIVE_WIN_MIN, clampWindow, sameRect } from '../../src/lib/liveWindow'
import { conditionRows } from '../../src/lib/conditionRows'
import { ringLabel } from '../../src/lib/ringLabel'
import { makeRunId } from '../../src/lib/runId'
import { unavailable } from '../../src/lib/unavailable'
import { SETTLE_GRACE_MS, settleClosesOnLeave } from '../../src/lib/settleCard'
import { OUT_OF_GAME, landingPage } from '../../src/lib/landingPage'
import { hintShown, hoursShown } from '../../src/lib/hoursShown'
import { withTargetInput, choiceOfInput } from '../../src/lib/scene/sceneInput'
import { lockText } from '../../src/lib/scene/mountView'
import { nightBeatsOf } from '../../src/lib/scene/nightBeats'

const content = (pack as unknown as { content: Record<string, Array<Record<string, any>>> }).content
afterEach(() => { vi.unstubAllGlobals() })

describe('灰掉與動態（UI 1.1 節）', () => {
  it('有原因才灰、灰了一定帶原因；沒有原因是空的', () => {
    for (const r of [undefined, null, false, ''] as const) expect(unavailable(r)).toEqual({})
    expect(unavailable('太遠')).toEqual({ class: 'is-unavailable', 'aria-disabled': 'true', title: '太遠' })
  })
  it('減少動態：遊戲設定或系統任一；沒有 window 也不丟錯', () => {
    expect(reducedMotion()).toBe(false)
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) }); expect(reducedMotion()).toBe(true)
    vi.stubGlobal('window', {}); expect(reducedMotion()).toBe(false)
    vi.stubGlobal('document', { documentElement: { dataset: { reduceMotion: 'true' } } }); expect(reducedMotion()).toBe(true)
  })
  it('小窗夾回畫面：拖出界、太小、太大、手機寬度比最小還小、NaN 以外都落在畫面裡', () => {
    const view = { w: 390, h: 700 }
    for (const r of [{ x: -50, y: -50, w: 10, h: 10 }, { x: 9999, y: 9999, w: 9999, h: 9999 }, { x: 100, y: 100, w: 250, h: 100 }]) {
      const c = clampWindow(r, view)
      expect(c.x >= 0 && c.y >= 0 && c.x + c.w <= view.w && c.y + c.h <= view.h && c.w >= LIVE_WIN_MIN.w && c.h >= LIVE_WIN_MIN.h).toBe(true)
      expect(sameRect(clampWindow(c, view), c)).toBe(true)
    }
    expect(clampWindow({ x: 5, y: 5, w: 1, h: 1 }, { w: 100, h: 50 })).toEqual({ x: 0, y: 0, ...LIVE_WIN_MIN })
    expect([settleClosesOnLeave(0, SETTLE_GRACE_MS - 1), settleClosesOnLeave(0, SETTLE_GRACE_MS)]).toEqual([false, true])
  })
  it('讀檔落在哪一頁：從局外進主畫面才看，順序是網內、牆外、地點', () => {
    const all = { net: true, outside: true, site: true }, none = { net: false, outside: false, site: false }
    for (const from of OUT_OF_GAME) expect(landingPage('/', from, all)).toBe('/subnet')
    expect([landingPage('/', '/title', { ...all, net: false }), landingPage('/', '/title', { ...none, site: true }), landingPage('/', '/title', none), landingPage('/', '/subnet', all), landingPage('/people', '/title', all)]).toEqual(['/outside', '/site', null, null, null])
  })
})

describe('名字與短字', () => {
  it('頭像取第一個字不切壞表情；圓環短名最多四個字、去框', () => {
    expect([avatarGlyph(' 露'), avatarGlyph('😀x'), avatarGlyph(''), avatarGlyph(null)]).toEqual(['露', '😀', '？', '？'])
    expect([avatarSubject('a'), avatarSubject('a', true).kind]).toEqual([{ kind: 'npc', id: 'a' }, 'player'])
    expect([ringLabel('構裝「光刃」'), ringLabel('一二三四五六'), ringLabel(''), ringLabel('構裝「」'), ringLabel('😀😀😀😀😀')]).toEqual(['光刃', '一二三四', '', '', '😀😀😀😀'])
  })
  it('等級：1～5 以外回傳中性的樣子；三種寫法都讀得到', () => {
    expect([gradeColorVar(3), gradeColorVar(null), gradeColorVar(9 as never), gradeClass(5), gradeClass(0 as never)]).toEqual(['var(--g3)', 'var(--line-2)', 'var(--line-2)', 'g5', ''])
    expect(['III', 'iv', ' 3 ', 2, 0, '6', 'x', ''].map((s) => parseGrade(s))).toEqual([3, 4, 3, 2, null, null, null, null])
  })
  it('成人道具的叫法：正式包每一件的名字都不重複叫法、說明不變成空的（0ik ⑥）', () => {
    const toys = content.item!.filter((i) => i.category === 'toy')
    expect(toys.length).toBeGreaterThan(0)
    for (const t of toys) { const n = nameWithAlias(t.name, t); expect(n, t.id).not.toMatch(/（）|undefined/); expect(descWithoutAlias(t).trim(), t.id).not.toBe('') }
    const t = { name: '晚安', category: 'toy', desc: '眼罩。戴上就看不見。' }
    expect([toyAlias(t), nameWithAlias('晚安', t), descWithoutAlias(t)]).toEqual(['眼罩', '晚安（眼罩）', '戴上就看不見。'])
    expect([toyAlias(null), toyAlias({ ...t, category: 'drug' }), toyAlias({ ...t, desc: '晚安。' }), toyAlias({ ...t, desc: '感載 +1。' }), toyAlias({ ...t, desc: '。' })]).toEqual([null, null, null, null, null])
    expect([descWithoutAlias({ category: 'toy', name: 'x', desc: '眼罩' }), descWithoutAlias({})]).toEqual(['眼罩', ''])
  })
  it('一瓶幾次：沒用過、用了幾次、算過頭也至少剩 1；不是消耗品是 null', () => {
    const b = { id: 'oil', scene: {}, consumable: true, uses: 3 }
    expect([toyUses(b, undefined), toyUses(b, { 'use:oil': 2 }), toyUses(b, { 'use:oil': 99 }), toyUses({ ...b, uses: undefined }, {}), toyUses({ ...b, consumable: false }, {}), toyUses(null, {})]).toEqual([{ total: 3, left: 3 }, { total: 3, left: 1 }, { total: 3, left: 1 }, { total: 1, left: 1 }, null, null])
  })
  it('系列：引擎的每一種都有名字；沒列到的排最後、顯示原字', () => {
    for (const k of SERIES_KINDS) expect(kindName(k), k).not.toBe(k)
    expect([kindRank('story'), kindRank('zz') > kindRank('contract'), kindName('zz')]).toEqual([0, true, 'zz'])
  })
})

describe('時間的字（0jt、0jv）', () => {
  it('跨夜補「隔天」、同時段合成一句、認不得的原樣', () => {
    expect([hoursShown('19:00～15:00'), hoursShown('09:00～18:00'), hoursShown('00:00～00:00'), hoursShown('')]).toEqual(['19:00～隔天 15:00', '09:00～18:00', '00:00～隔天 00:00', ''])
    expect(hintShown('平常：15:00～19:00 在糖罐；20:00～02:00 在家；15:00～19:00 在半夢…')).toBe('平常：15:00～19:00 在糖罐或半夢；20:00～隔天 02:00 在家…')
    expect([hintShown('平常：不一定'), hintShown('隨便')]).toEqual(['平常：不一定', '隨便'])
  })
  it('身上的狀態：有剩的寫還有多久，沒有的寫引擎的 ends；只對誰', () => {
    const r = conditionRows([{ id: 'a', name: 'A', text: 't', left: 90, ends: 'x', used: false }, { id: 'b', name: 'B', text: 't', ends: '到下次長休', vs: 'n', used: true }] as never, (id) => `【${id}】`)
    expect(r.map((x) => [x.when, x.vs, x.vsText])).toEqual([['還有 1 小時 30 分', null, null], ['到下次長休', 'n', '只對【n】']])
  })
})

describe('地圖（UI 7 節、WORLD_MAP）', () => {
  it('街區任務：三角優先、同一個任務點只列一次、沒有位置的不標、沒開著的看下一步', () => {
    const q = (id: string, o: object) => ({ id, title: id, status: 'active', open: [], ...o })
    const inp = {
      markers: [{ quest: 'a', node: '1', role: 'report', status: 'active', title: 'A' }, { quest: 'b', node: null, role: 'start', status: 'open', title: 'B' }], hereBlock: 'h', homeBlock: 'home', placeBlock: (_k: string, id: string) => (id === 's' ? 'h' : null),
      groups: [{ quests: [q('a', { open: [{ node: '1', title: 't', where: { kind: 'block', id: 'h' } }, { node: '2', title: 't2', where: { kind: 'site', id: 's' }, waiting: '等天黑', deadline: { urgent: true } }, { node: '3', title: 'x', where: null }] }),
        q('c', { next: [{ node: 'n', title: '下一步', where: { kind: 'home', id: '' }, why: '還差一件' }, { node: 'm', title: 'x' }] }), q('d', { status: 'done', open: [{ node: 'z', where: { kind: 'block', id: 'h' } }] })] }],
    }
    const r = questsByBlock(inp as never)
    expect(Object.keys(r).sort()).toEqual(['h', 'home'])
    expect([r.h!.count, r.h!.urgent, r.h!.icon, r.h!.items[0]!.text]).toEqual([3, true, 'start', 'B'])
    expect(r.home!.items[0]).toMatchObject({ text: 'c：下一步', waiting: '還差一件' })
    expect(questsByBlock({ markers: [{ quest: 'a', role: 'start' }], hereBlock: null, groups: [] } as never)).toEqual({})
    expect([moreText(r.h!, 2), moreText(r.h!)]).toEqual(['還有 1 件', null])
    expect([blockOfWhere({ kind: 'district', id: 'x' } as never, {}), blockOfWhere({ kind: 'area', id: 'x' } as never, {}), blockOfWhere({ kind: 'home', id: '' } as never, {})]).toEqual([null, null, null])
  })
  it('全城圖：查不到的區略過、同名只寫一次、四種標記的順序固定', () => {
    const r = overviewDistricts({
      graph: { districts: [{ id: 'd1', name: '一' }, { id: 'd2', name: '二' }], blocks: [{ id: 'b', district: 'd1' }] } as never, position: () => ({ x: null, y: null }), hereDistrict: 'd1', homeDistrict: 'd1',
      quests: [{ title: 'Q', open: [{ where: { kind: 'block', id: 'b' } }, { where: { kind: 'home', id: '' } }, { where: { kind: 'npc', id: 'x' } }, { where: null }] }, { title: 'R', open: [], next: [{ where: { kind: 'district', id: 'd2' } }, { where: { kind: 'site', id: 's' } }] }, { title: 'S', open: [] }],
      leads: [{ hint: 'L', district: 'd1' }, { hint: 'M', district: null }, { hint: 'N', district: 'gone' }],
    } as never)
    expect(r.map((d) => d.marks.map((m) => [m.kind, m.names]))).toEqual([[['here', []], ['home', []], ['quest', ['Q']], ['lead', ['L']]], [['quest', ['R']]]])
  })
  it('牆外的地名：每一處都有名字，缺資料時不留多餘的「・」；街上與一般子網是 null', () => {
    const base = { net: null, outside: null, deep: { sea: null, layer: 0 }, wreck: null, reef: { passage: null }, colony: null }
    const f = (o: object) => netPlaceOf({ ...base, ...o } as never)
    expect(f({})).toBeNull(); expect(f({ net: { region: { id: 'old' }, layer: { name: 'x' } } })).toBeNull(); expect(f({ outside: 'colony' })).toBeNull()
    expect([f({ net: { region: { id: 'deep' }, layer: { name: '第一層' } } }), f({ net: { region: { id: 'wreck' }, layer: { name: '艙' } }, wreck: { ship: '船' } }), f({ outside: 'reef' }), f({ outside: 'reef', reef: { passage: { back: true } } }), f({ outside: 'deep' }), f({ outside: 'colony', colony: { name: 'C', deep: true } }), f({ outside: 'colony', colony: { name: 'C' } })].map((p) => `${p!.district}/${p!.block}`)).toEqual(['深海/第一層', '沉船帶/船・艙', '暗礁/通路', '暗礁/回程', '深海/海流', '深海/C', '牆外/C'])
    expect(netPlaceNote(f({ outside: 'deep' })!)).not.toBe(netPlaceNote(f({ net: { region: { id: 'deep' }, layer: { name: '一' } } })!))
  })
  it('開車：三種不能開都有原因；同區比較快', () => {
    const at = (district: string, block: string) => ({ district, block }) as never
    expect([driveBlock([], at('a', '1'), at('a', '2')), driveBlock(['c'], at('a', '1'), at('a', '1')), driveBlock(['c'], at('under', '1'), at('a', '1'))].every((x) => typeof x === 'string' && x.endsWith('。'))).toBe(true)
    expect([driveBlock(['c'], at('a', '1'), at('b', '1')), driveMinutes(at('a', '1'), at('a', '2')), driveMinutes(at('a', '1'), at('b', '2'))]).toEqual([null, 4, 10])
  })
  it('載具：效果、特性、狀態；正式包的類別都有名字', () => {
    for (const v of content.vehicle ?? []) if (v.class) expect(className(v.class), v.id).not.toBe(v.class)
    expect([className(undefined), effectText({} as never), effectText({ trip_mult: 0.8, cargo_add: 2, cover_add: 5 } as never)]).toEqual(['', '', '一趟的時間 ×0.8、後車廂 +2 種、掩體耐久 +5'])
    expect([traitLines(undefined as never), traitLines([{ text: 't' }, { x: 1 }, { name: 'n', desc: '' }] as never)]).toEqual([[], ['t', 'n']])
    expect([ownedState({ missing: true, wrecked: true } as never), ownedState({ wrecked: true } as never), ownedState({} as never), mechCarryText(true) !== mechCarryText(false), cargoText({ used: 0, max: 0 })]).toEqual(['這台車的資料不見了', '打爛了，要先修好', null, true, '0／0 種'])
  })
})

describe('任務、日誌、內海', () => {
  it('最新一則：沒有、空白、只有正文', () => {
    const e = (o: object) => ({ time: 'T', place: 'P', prose: [], ...o })
    expect([latestLogLine([]), latestLogLine([e({})]), latestLogLine([e({ summary: ' ' })])]).toEqual([null, null, null])
    expect(latestLogLine([e({ prose: ['第一\n段', 'x'] }), e({ summary: '舊' })])).toEqual({ meta: 'T · P', text: '第一 段' })
  })
  it('任務結果的劇情：沒有報告、沒有字；「做完了」那一句認得出來', () => {
    expect([questStoryLines(null), questStoryLines({ timeline: [{ tag: 'quest.node', text: 'x' }, { tag: 'quest.open', text: ' ' }, { tag: 'quest.open', text: '劇情' }] } as never)]).toEqual([[], ['劇情']])
    expect([isPlainDone('找貓：做完了。'), isPlainDone('做完了'), isPlainDone('找貓：做完了 '), isPlainDone('都做完了。走吧')]).toEqual([true, false, true, false])
  })
  it('帶潛的說明：沒有是 null；名字查不到寫「隊友」', () => {
    expect([escortNote(null), escortNote({ origin: {}, units: {} } as never)]).toEqual([null, null])
    expect(escortNote({ origin: { ext: { escort: { by: '老貓', to: ['a', 'b'], grade: 2, firewall: 0, constructs: [] } } }, units: { u: { actor: 'a', name: '露' } } } as never)).toContain('老貓帶露、隊友潛')
  })
  it('子網頁的副本抬頭：只有委託的內海面', () => {
    const v = (step: string, face: string, chosen: boolean) => ({ step, faces: [{ face, chosen }] })
    expect([showRunHeadOnNet('face.net', v('run', 'net', true)), showRunHeadOnNet('dig', v('run', 'net', true)), showRunHeadOnNet('face.net', v('done', 'net', true)), showRunHeadOnNet('face.net', v('run', 'meat', true)), showRunHeadOnNet('face.net', v('run', 'net', false)), showRunHeadOnNet('face.net', null)]).toEqual([true, false, false, false, false, false])
  })
  it('機體面板：沒有任何機體行動是 null；啟動中不再給啟動；每一種拍子', () => {
    const a = (id: string) => ({ id })
    const f = (ids: string[], mv: unknown) => mechPanel({ actions: ids.map(a) } as never, mv as never, (x) => (x.id === 'mech.shift' ? '換過了' : null))
    expect(f(['attack'], null)).toBeNull()
    expect(f(['net_body'], null)).toMatchObject({ active: false, activate: { action: { id: 'net_body' }, reason: null }, gears: [], release: null, advancedBlock: null })
    const p = f(['mech.activate', 'mech.shift', 'mech.release'], { active: true, frame: { name: 'F', grade: 2 }, gears: [{ id: 'g', name: '深', current: true, check: 3, backlash_pct: null, blocks: ['a', 'b'] }, { id: 'h', blocks: [] }], advanced_block: '淺檔' })!
    expect([p.activate, p.shift!.reason, p.gears.map((g) => g.reason), p.frame, p.advancedBlock]).toEqual([null, '換過了', ['a\nb', null], { name: 'F', grade: 2 }, '淺檔'])
    expect([{}, { tag: 'hull', data: { mount: true } }, { tag: 'hull.break' }, { tag: 'hull', data: { end: 'break' } }, { tag: 'hull', data: { end: 'time' } }, { tag: 'hull' }].map((b) => hullBeat(b))).toEqual([null, 'mount', 'break', 'break', 'end', 'hit'])
  })
})

describe('身體療程、編輯器的小工具、工坊的字', () => {
  it('深連結的參數：認不得的略過、順序照引擎、空的是 null', () => {
    expect([parseCells(undefined), parseCells('zz:1,bust_size:爆,hip_shape,:x')]).toEqual([{}, { bust_size: '爆' }])
    expect([parseOrgans(undefined), parseOrgans(''), parseOrgans('vulva,penis,x'), parseOrgans('x')]).toEqual([null, null, ['penis', 'vulva'], []])
    expect([parsePrivate(undefined), parsePrivate('vulva:小:花瓣狀;penis:大;x:1:2')]).toEqual([{}, { vulva: { size: '小', shape: '花瓣狀' } }])
    expect([organsName(['penis', 'vulva']), organsName(['penis']), organsName(['vulva']), organsKey(['vulva', 'penis'])]).toEqual(['兩者都有', '陰莖', '陰部', 'penis+vulva'])
  })
  it('種類選單：形狀不對回空；換種類只留共有的欄位', () => {
    const v = (k: unknown, ...f: string[]) => ({ properties: { kind: { const: k }, ...Object.fromEntries(f.map((x) => [x, {}])) }, 'x-cpp': { label: k === 'a' ? '甲' : '' } })
    expect([kindVariants(undefined), kindVariants({ oneOf: [v('a')] }), kindVariants({ oneOf: [v('a'), v(3)] }), kindVariants({ oneOf: [v('a'), null] })]).toEqual([[], [], [], []])
    const list = kindVariants({ oneOf: [v('a', 'x', 'y'), v('b', 'y')] })
    expect(list).toEqual([{ kind: 'a', label: '甲', fields: ['x', 'y'] }, { kind: 'b', label: 'b', fields: ['y'] }])
    expect([withKind({ kind: 'a', x: 1, y: 2 }, list, 'b'), withKind(null, list, 'b'), withKind([1], list, 'zz'), kindOf(null), kindOf({ kind: 3 }), kindOf({ kind: 'a' })]).toEqual([{ kind: 'b', y: 2 }, { kind: 'b' }, { kind: 'zz' }, '', '', 'a'])
  })
  it('身體的選擇：不在清單的拿掉並說出來、空的不算；隨機抽到的都在清單裡', () => {
    const forPicks = (p: Readonly<Record<string, string>>) => [{ field: 'bust_size', label: '胸', options: ['小', '大'] }, { field: 'face_gender', label: '臉', options: p.bust_size === '大' ? ['女'] : ['女', '中'] }, { field: 'hip', label: '臀', options: [] }] as never
    expect(pruneBodyPicks({ bust_size: '大', face_gender: '中', hip: '', zz: '1' }, forPicks)).toEqual({ picks: { bust_size: '大', hip: '', zz: '1' }, dropped: [{ field: 'face_gender', label: '臉', value: '中' }] })
    expect(randomBodyPicks(forPicks, (xs) => xs[xs.length - 1]!)).toEqual({ bust_size: '大', face_gender: '女' })
  })
  it('工坊的字：沒有資料寫「—」、零照寫', () => {
    expect([fmtMs(null), fmtMs(0), fmtMs(1500), fmtPct(undefined), fmtPct(0), fmtNum(1234), fmtCost(undefined), fmtCost(0), fmtCost(1.5), showValue(undefined), showValue(''), showValue({ a: 1 }), head('abc', 3), head('abcd', 3)]).toEqual(['—', '0 毫秒', '1.5 秒', '—', '0%', '1,234', '—', '$0.0000', '$1.50', '（沒有）', '', '{\n  "a": 1\n}', 'abc', 'abc…'])
    expect(kindText('timeout' as never)).not.toBe('')
  })
  it('狀態記號的下拉：去重排序、空的略過；指南圖只認圖檔位址', () => {
    expect(statusTagsOf({ kinds: {} } as never)).toEqual([])
    const o = selectorOptions(['mind'])
    expect(new Set(o.map((x) => x.value)).size).toBe(o.length)
    expect(o.at(-1)!.value).toBe('tag:mind')
    expect(['圖：主畫面全景', null, '', 'a b.png', 'x.webp', '/art/a', 'https://x/y', 'data:image/png;base64,A', 'data:text/html,x'].map((x) => guideImageSrc(x) !== null)).toEqual([false, false, false, false, true, true, true, true, false])
  })
  it('局的 id：格式合引擎、連開不重複；沒有 crypto 也一樣', () => {
    const many = () => Array.from({ length: 200 }, () => makeRunId())
    const a = many(); expect(new Set(a).size).toBe(200)
    vi.stubGlobal('crypto', undefined)
    const b = many(); expect(new Set(b).size).toBe(200)
    for (const id of [...a, ...b]) expect(id).toMatch(/^[A-Za-z0-9_-]{1,64}$/)
  })
})

describe('成人場景的輸入與字（UI 10 節；只有組裝，人物都是成年人）', () => {
  it('補對象：已經帶對象的不蓋、用不到對象的不補；認得回是哪個選項', () => {
    const t = new Set(['skill'])
    const i = { kind: 'skill', id: 's' } as never
    expect(withTargetInput(i, null, t)).toBe(i)
    expect(withTargetInput(i, 'n', t)).toEqual({ kind: 'skill', id: 's', target: 'n' })
    expect(withTargetInput({ kind: 'skill', id: 's', target: 'pc' } as never, 'n', t)).toMatchObject({ target: 'pc' })
    expect(withTargetInput({ kind: 'talk' } as never, 'n', t)).toEqual({ kind: 'talk' })
    const c = (input: object) => ({ input })
    const opts = { basics: [c({ kind: 'skill', id: 'touch' })], actions: [{ id: 'skill', choices: [c({ kind: 'skill', id: 's', tag: 'a' }), c({ kind: 'skill', id: 's', tag: 'b' })] }] } as never
    expect(choiceOfInput(opts, { kind: 'skill', id: 's', tag: 'b' } as never)!.input).toMatchObject({ tag: 'b' })
    expect(choiceOfInput(opts, { kind: 'skill', id: 'touch' } as never)).not.toBeNull()
    expect([choiceOfInput(opts, { kind: 'skill', id: 's' } as never), choiceOfInput(opts, { kind: 'talk' } as never), choiceOfInput({ actions: [] } as never, { kind: 'item', id: 'x' } as never)]).toEqual([null, null, null])
  })
  it('鎖的五種說法；夜課的拍子只看這一場、最多留幾筆', () => {
    expect([{ locked: false }, { locked: true, has_key: true, key: 'k' }, { locked: true, key: 'k', key_name: '小鑰匙' }, { locked: true, lock_dc: 14, key: 'k' }, { locked: true, lock_dc: 14 }].map((m) => lockText(m as never))).toEqual(['', '鎖著（你有「k」）', '鎖著：要「小鑰匙」才開得了', '鎖著：沒有「k」要過機械檢定（DC 14）', '鎖著：要過機械檢定（DC 14）'])
    const r = (id: string, action: string, n: number) => ({ id, action, timeline: [{ tag: 'x', text: 'x' }, ...Array.from({ length: n }, (_, i) => ({ tag: 'night.item', text: `${id}${i}` })), { tag: 'night.active', text: '' }] })
    const reps = [r('a', 'scene.start', 2), r('b', 'scene.start', 1), r('c', 'scene.act', 2)] as never
    expect(nightBeatsOf(reps).map((b) => b.text)).toEqual(['b0', 'c0', 'c1'])
    expect(nightBeatsOf(reps, 1).map((b) => b.id)).toEqual(['c.2'])
    expect(nightBeatsOf([])).toEqual([])
  })
})
