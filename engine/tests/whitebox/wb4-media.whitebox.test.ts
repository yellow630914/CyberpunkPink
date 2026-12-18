// 白箱第 4 批（W4-31～W4-36）：features/media 的錯誤路徑與退路（媒體的變更格式、素材效果與條件、規則表、讀存檔、重剪與改標題與偽造的擋法、車上的「看帶子」）。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：MEDIA 第 2 節（素材）、2.1（使用次數）、2.2（視角與鏡頭來源）、2.3（同意入鏡）、第 3 節（剪）、5.1（規則表 media_rule）；
//       EVENTS 2.4（AI 的效果與上限）；DATA 第 5 節（存檔讀回的容錯）；DISTRICTS 1.2.1（車上能做的事）；GAME_DESIGN 第 3 節第 3、13 條。

import { describe, expect, it } from 'vitest'
import type { Change, Report } from '../../src'
import { ActionBlocked, effectCtx } from '../../src'
import type { Game } from '../../src/shell/game'
import { DEFAULT_MEDIA_RULES, RULE_KIND, mediaRules, readMedia, ruleProblems } from '../../src/features/media/model'
import { forgeBlock, recutReady, retitle, retitleBlock } from '../../src/features/media/cut'
import { MEDIA_SETUPS, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

const commit = (g: Game, changes: unknown[], action = 'test.wb4'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '白箱用的提交。' } })

const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; throw e }
  return ''
}

/** 一份變更不過驗證：整份報告不套、狀態不動，丟出的錯誤符合 re。 */
function rejects(g: Game, c: Rec, re: RegExp): void {
  const before = stateHash(g.state)
  expect(() => commit(g, [c]), JSON.stringify(c)).toThrow(re)
  expect(stateHash(g.state)).toBe(before)
}

const lib = () => MEDIA_SETUPS.library().game
const clipIds = (g: Game): string[] => Object.keys(readMedia(g.state).clips)
const footIds = (g: Game): string[] => Object.keys(readMedia(g.state).footage)
const ctx = (g: Game) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

/** 假的核心：只有內容（media_rule/default 這一筆，不經載入的驗證）。 */
const fakeK = (entry?: Rec) => ({
  content: {
    hasKind: (kind: string) => kind === RULE_KIND && entry !== undefined,
    get: (kind: string, id: string) => (kind === RULE_KIND && id === 'default' ? entry : undefined),
  },
}) as unknown as Parameters<typeof mediaRules>[0]

// ===================================================================================================================

describe('不變式 4090 媒體的變更：格式錯誤整份報告不套、狀態不動（GAME_DESIGN 3 第 3、13 條；MEDIA 第 2、3 節）', () => {
  it('media.rec：on 不是布林擋「on 要是 true 或 false」；關掉再開回來、describe 兩句不同', () => {
    const g = lib()
    rejects(g, { op: 'media.rec', on: 'no' }, /on 要是 true 或 false/)
    commit(g, [{ op: 'media.rec', on: false }])
    expect(readMedia(g.state).rec).toBe(false)
    expect(g.k.changes.describe(g.state, [{ op: 'media.rec', on: false } as unknown as Change])).toEqual(['錄影：關掉了。'])
    expect(g.k.changes.describe(g.state, [{ op: 'media.rec', on: true } as unknown as Change])).toEqual(['錄影：開著。'])
    commit(g, [{ op: 'media.rec', on: true }])
    expect(readMedia(g.state).rec).toBe(true)
  })

  it.each([
    [{ op: 'media.charge', refs: [], who: 'x' }, /refs 要是素材或片的 id 的陣列（至少一個）/],
    [{ op: 'media.charge', refs: 'ft1', who: 'x' }, /refs 要是素材或片的 id 的陣列/],
    [{ op: 'media.charge', refs: ['ft1'], who: '' }, /who 要是被拍的人的 id/],
    [{ op: 'media.charge', refs: ['nope', 7], who: 'x' }, /沒有 nope 這件料[\s\S]*沒有 7 這件料/],
  ])('media.charge 格式錯（MEDIA 2.3 擅自發布扣過的記號）：%j', (c, re) => {
    rejects(lib(), c, re)
  })

  it('media.charge：素材與片都記上、同一個人記兩次不重複（MEDIA 2.3）', () => {
    const g = lib()
    const ft = footIds(g)[0]!
    const cl = clipIds(g)[0]!
    commit(g, [{ op: 'media.charge', refs: [ft, cl], who: 'victim' }])
    commit(g, [{ op: 'media.charge', refs: [ft, cl], who: 'victim' }])
    const m = readMedia(g.state)
    expect(m.footage[ft]!.charged).toEqual(['victim'])
    expect(m.clips[cl]!.charged).toEqual(['victim'])
    expect(g.k.changes.describe(g.state, [{ op: 'media.charge', refs: [ft], who: 'victim' } as unknown as Change])[0]).toMatch(/擅自發布/)
  })

  it('media.recut：沒有這支片、欄位錯（angle、三個數字、forged）各自列出（MEDIA 第 3 節 重剪）', () => {
    const g = lib()
    rejects(g, { op: 'media.recut', ref: 'cl999', angle: 'expose', draw: 1, trust: 1, risk: 0, forged: false }, /沒有 cl999 這支片/)
    rejects(g, { op: 'media.recut', ref: 7 }, /沒有 7 這支片/)
    const cl = clipIds(g)[0]!
    rejects(g, { op: 'media.recut', ref: cl, angle: '', draw: -1, trust: 1.5, risk: 'x', forged: 'no' },
      /angle 要是角度的 id[\s\S]*draw 要是 0 以上的整數[\s\S]*trust 要是 0 以上的整數[\s\S]*risk 要是 0 以上的整數[\s\S]*forged 要是 true 或 false/)
  })

  it('media.recut：每支片只能重剪一次；第二次擋「這支片已經重剪過了」，舊的 blame 拿掉、新的帶上（MEDIA 第 3 節）', () => {
    const g = lib()
    const cl = clipIds(g)[0]!
    commit(g, [{ op: 'media.recut', ref: cl, angle: 'smear', draw: 2, trust: 0, risk: 3, forged: true, card: { kind: 'fuel', value: 2 }, blame: 'f_x' }])
    const c1 = readMedia(g.state).clips[cl]!
    expect(c1).toMatchObject({ angle: 'smear', draw: 2, trust: 0, risk: 3, forged: true, recut: true, blame: 'f_x', card: { kind: 'fuel', value: 2 } })
    rejects(g, { op: 'media.recut', ref: cl, angle: 'expose', draw: 1, trust: 1, risk: 0, forged: false }, /這支片已經重剪過了/)
    // 另一支片重剪時沒寫 blame：不帶 blame
    const other = clipIds(g)[1]!
    commit(g, [{ op: 'media.recut', ref: other, angle: 'expose', draw: 1, trust: 1, risk: 0, forged: false }])
    expect(readMedia(g.state).clips[other]!.blame).toBeUndefined()
    expect(readMedia(g.state).clips[other]!.card).toBeNull()
  })

  it('media.retitle：沒有這支片、title/intro 不是字串擋；寫進去時 own_* 與 titled 照給的旗標（MEDIA 第 3 節 標題與簡介）', () => {
    const g = lib()
    rejects(g, { op: 'media.retitle', ref: 'cl999', title: 'a', intro: 'b' }, /沒有 cl999 這支片/)
    const cl = clipIds(g)[0]!
    rejects(g, { op: 'media.retitle', ref: cl, title: 1, intro: 'b' }, /title 與 intro 要是字串/)
    commit(g, [{ op: 'media.retitle', ref: cl, title: '新標題', intro: '', own_title: true, own_intro: false }])
    expect(readMedia(g.state).clips[cl]).toMatchObject({ title: '新標題', intro: '', own_title: true, titled: true })
    expect(readMedia(g.state).clips[cl]!.own_intro).toBeUndefined()
    commit(g, [{ op: 'media.retitle', ref: cl, title: '', intro: '', own_title: false, own_intro: false }])
    const c2 = readMedia(g.state).clips[cl]!
    expect(c2.titled).toBeUndefined()
    expect(c2.own_title).toBeUndefined()
  })

  it.each([
    [{ op: 'media.cam' }, /要寫 set（留下一台）或 drop（拿掉）/],
    [{ op: 'media.cam', drop: 'cm9' }, /沒有 cm9 這台留在現場的鏡頭/],
    [{ op: 'media.cam', drop: '' }, /這台留在現場的鏡頭/],
    [{ op: 'media.cam', set: { kind: 'tripod', grade: 1, at: {} } }, /set\.kind 要是 arm、pinhole 其中一個/],
    [{ op: 'media.cam', set: { kind: 'pinhole', item: '', grade: 1, at: {} } }, /set\.item 要是攝影臂的物品 id/],
    [{ op: 'media.cam', set: { kind: 'arm', grade: 1, at: {} } }, /夾上的攝影臂要寫 set\.item（收回時還給背包）/],
    [{ op: 'media.cam', set: { kind: 'pinhole', grade: 6, at: {} } }, /set\.grade 要是 1～5 的整數/],
    [{ op: 'media.cam', set: { kind: 'pinhole', grade: 0, at: {} } }, /set\.grade 要是 1～5 的整數/],
    [{ op: 'media.cam', set: { kind: 'pinhole', grade: 1, at: 'here' } }, /set\.at 要是/],
    [{ op: 'media.cam', set: { kind: 'pinhole', grade: 1, at: {}, since: -1 } }, /set\.since 要是 0 以上的整數/],
  ])('media.cam 格式錯（MEDIA 2.2 留在現場的鏡頭）：%j', (c, re) => {
    rejects(lib(), c, re)
  })

  it('media.cam：留下一台再拿掉；拿掉後同一個 id 再拿擋（MEDIA 2.2）', () => {
    const g = lib()
    commit(g, [{ op: 'media.cam', set: { kind: 'pinhole', grade: 2, at: { district: 'd1' } } }])
    const placed = readMedia(g.state).placed
    expect(placed).toHaveLength(1)
    const id = placed[0]!.id
    expect(placed[0]).toMatchObject({ kind: 'pinhole', grade: 2, at: { district: 'd1' } })
    commit(g, [{ op: 'media.cam', drop: id }])
    expect(readMedia(g.state).placed).toEqual([])
    rejects(g, { op: 'media.cam', drop: id }, new RegExp(`沒有 ${id} 這台`))
  })

  it.each([
    [{ op: 'media.use', ref: 'nope', take: 1 }, /沒有 nope 這件料/],
    [{ op: 'media.use', ref: '__FT0__', take: 0 }, /take 要是 1 以上的整數，或 all/],
    [{ op: 'media.use', ref: '__FT0__', take: 1, exclusive: true }, /exclusive 只能寫 false/],
    [{ op: 'media.use', ref: '__FT3__', take: 1 }, /已經用完了/],
  ])('media.use 格式錯與用完（MEDIA 2.1 使用次數）：%j', (c, re) => {
    const g = lib()
    const ids = footIds(g)
    const ref = String(c.ref).replace(/__FT(\d)__/, (_m, i: string) => ids[Number(i)]!)
    rejects(g, { ...c, ref }, re)
  })

  it('media.use：片用 all 扣到 0、exclusive:false 之後不再是獨家；不動來源素材（MEDIA 2.1）', () => {
    const g = lib()
    const cl = clipIds(g)[0]!
    const src = readMedia(g.state).clips[cl]!.from[0]!
    const srcUses = readMedia(g.state).footage[src]!.uses
    commit(g, [{ op: 'media.use', ref: cl, take: 'all', exclusive: false }])
    expect(readMedia(g.state).clips[cl]).toMatchObject({ uses: 0, exclusive: false })
    expect(readMedia(g.state).footage[src]!.uses).toBe(srcUses)
  })

  it.each([
    [{ op: 'media.stage' }, /要寫 clear: true，或 add 帶 commission/],
    [{ op: 'media.stage', add: { commission: 'c1', marks: [], people: [], factions: [], cut: 'abc' } }, /add\.cut 要是字串的陣列/],
    [{ op: 'media.stage', add: { commission: 'c1', marks: ['nope'], people: [], factions: [] } }, /add 要有 marks、people、factions 的陣列/],
    [{ op: 'media.stage', add: { commission: 'c1', marks: [], people: 'x', factions: [] } }, /add 要有 marks、people、factions 的陣列/],
  ])('media.stage 格式錯（B047 的回歸；MEDIA 1.1 委託的暫存）：%j', (c, re) => {
    rejects(lib(), c, re)
  })

  it('media.stage：同一件委託合併、換一件委託整份換掉、clear 清空（MEDIA 1.1）', () => {
    const g = lib()
    commit(g, [{ op: 'media.stage', add: { commission: 'c1', marks: ['crit'], people: ['p1'], factions: [], cut: ['x'] } }])
    commit(g, [{ op: 'media.stage', add: { commission: 'c1', marks: ['boss', 'crit'], people: ['p2'], factions: ['f1'], cut: null } }])
    expect(readMedia(g.state).stage).toMatchObject({ commission: 'c1', marks: ['crit', 'boss'], people: ['p1', 'p2'], factions: ['f1'], cut: ['x'] })
    commit(g, [{ op: 'media.stage', add: { commission: 'c2', marks: [], people: [], factions: [] } }])
    expect(readMedia(g.state).stage).toEqual({ commission: 'c2', marks: [], people: [], factions: [] })
    commit(g, [{ op: 'media.stage', clear: true }])
    expect(readMedia(g.state).stage).toBeNull()
  })

  it('media.make：指到沒有的紀錄擋「沒有 … 這則紀錄」（MEDIA 第 2 節）', () => {
    const g = lib()
    const footage = { title: '一段', text: '', type: 'daily', quality: 1, authentic: 'real', exclusive: true, involves: { factions: [], people: [] }, uses: 3, made_at: 0, origin: 'own', celebrity: false, self: false, adult: false }
    rejects(g, { op: 'media.make', footage, record: 'rc999' }, /沒有 rc999 這則紀錄/)
  })
})

// ===================================================================================================================

describe('不變式 4091 素材效果與條件的格式、AI 的上限（EVENTS 2.4；MEDIA 第 2 節、2.2）', () => {
  const g = lib()
  const v = (fx: Rec): string => g.k.effects.validate([fx], effectCtx(g.k, g.state, { source: 'builtin' })).join('\n')

  it.each([
    [{ kind: 'footage', type: 'daily', tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }, /tags 要是字串的陣列（最多八個）/],
    [{ kind: 'footage', type: 'daily', tags: [''] }, /tags 要是字串的陣列/],
    [{ kind: 'footage', type: 'daily', pov: { kind: 'satellite' } }, /pov 要是 \{ kind, who\? \}/],
    [{ kind: 'footage', type: 'gossip' }, /type 要是 battle、scandal、crime、intimate、celebrity、daily 其中一個/],
    [{ kind: 'footage', type: 'daily', quality: 6 }, /quality 要是 1～5 的整數/],
    [{ kind: 'footage', type: 'daily', quality: 2.5 }, /quality 要是 1～5 的整數/],
    [{ kind: 'footage', type: 'daily', title: 'x'.repeat(61) }, /title 要是 60 字以內的一句話/],
    [{ kind: 'footage', type: 'daily', title: '  ' }, /title 要是 60 字以內/],
    [{ kind: 'footage', type: 'daily', involves: { places: [] } }, /involves 要是 \{ factions/],
    [{ kind: 'footage', type: 'daily', involves: 'x' }, /involves 要是 \{ factions/],
    [{ kind: 'footage', type: 'daily', forged: 'yes', exclusive: 1, consent: 'ok' }, /forged 要是 true 或 false[\s\S]*exclusive 要是 true 或 false[\s\S]*consent 要是 true 或 false/],
    [{ kind: 'footage', type: 'daily', origin: 'found' }, /origin 要是 own、bought、stolen、given、staff、event 其中一個/],
    [{ kind: 'footage', type: 'daily', color: 'red' }, /color/],
  ])('footage 格式錯：%j', (fx, re) => {
    expect(v(fx)).toMatch(re)
  })

  it('footage：title 剛好 60 字是可以的（照「字」數，不是位元組）', () => {
    expect(v({ kind: 'footage', type: 'daily', title: '字'.repeat(60) })).toBe('')
  })

  it('footage：involves.factions 查不到勢力時列出（有勢力這一種內容時）', () => {
    expect(g.k.content.hasKind('faction')).toBe(true)
    expect(v({ kind: 'footage', type: 'daily', involves: { factions: ['f_no_such'] } })).toMatch(/involves\.factions 查不到勢力 f_no_such/)
  })

  it('footage 的 AI 上限：tags、pov、origin、exclusive、consent 拿掉，品質夾到這一區的等級並提醒（EVENTS 2.4；MEDIA 2.2）', () => {
    const r = g.k.effects.resolve([{ kind: 'footage', type: 'daily', quality: 5, title: 'AI 給的', tags: ['house:h1'], pov: { kind: 'fixed' }, origin: 'stolen', exclusive: true, consent: true }],
      effectCtx(g.k, g.state, { source: 'ai', grade: 1 }))
    expect(r.errors).toEqual([])
    const make = r.changes.find((c) => c.op === 'media.make') as unknown as { footage: Rec }
    expect(make.footage.quality).toBe(1)
    expect(make.footage.tags).toBeUndefined()
    expect(make.footage.origin).not.toBe('stolen')
    expect(r.clamps.some((c) => /品質降到這一區的等級/.test(JSON.stringify(c)))).toBe(true)
  })

  it('footage 的 AI 上限：一件事最多一段，第二段不收（EVENTS 2.4 合計上限）', () => {
    const r = g.k.effects.resolve([{ kind: 'footage', type: 'daily', quality: 1 }, { kind: 'footage', type: 'crime', quality: 1 }], effectCtx(g.k, g.state, { source: 'ai', grade: 1 }))
    expect(r.changes.filter((c) => c.op === 'media.make')).toHaveLength(1)
  })

  it('footage 內建的：品質不夾、consent 留著（MEDIA 2.3 同意入鏡只有內建的能寫）', () => {
    const r = g.k.effects.resolve([{ kind: 'footage', type: 'daily', quality: 5, consent: true }], effectCtx(g.k, g.state, { source: 'builtin', grade: 1 }))
    const make = r.changes.find((c) => c.op === 'media.make') as unknown as { footage: Rec }
    expect(make.footage.quality).toBe(5)
  })

  it('footage 的 describe：沒寫標題用類型的名字（MEDIA 第 2 節）', () => {
    const r = g.k.effects.resolve([{ kind: 'footage', type: 'crime' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.lines.join('\n')).toMatch(/一段罪證的畫面/)
  })

  it('cam_lost：沒寫 id 擋；那一台不在現場時沒有變更也不丟錯，說明「那一台已經不在現場了」（MEDIA 2.2）', () => {
    expect(v({ kind: 'cam_lost' })).toMatch(/id 要是留在現場那一筆的 id/)
    expect(v({ kind: 'cam_lost', id: 'cm1', extra: 1 })).toMatch(/extra/)
    const r = g.k.effects.resolve([{ kind: 'cam_lost', id: 'cm_none' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.lines.join('\n')).toMatch(/那一台已經不在現場了/)
  })

  it('cam_lost：在現場的攝影臂與針孔各有一句、拿掉那一筆（MEDIA 2.2）', () => {
    const h = lib()
    commit(h, [{ op: 'media.cam', set: { kind: 'arm', item: 'it_arm', grade: 1, at: {} } }, { op: 'media.cam', set: { kind: 'pinhole', grade: 1, at: {} } }])
    const [arm, pin] = readMedia(h.state).placed
    const ra = h.k.effects.resolve([{ kind: 'cam_lost', id: arm!.id }], effectCtx(h.k, h.state, { source: 'builtin' }))
    expect(ra.lines.join('\n')).toMatch(/攝影臂被人拿走了/)
    expect(ra.changes).toEqual([{ op: 'media.cam', drop: arm!.id }])
    const rp = h.k.effects.resolve([{ kind: 'cam_lost', id: pin!.id }], effectCtx(h.k, h.state, { source: 'builtin' }))
    expect(rp.lines.join('\n')).toMatch(/針孔被人拆走了/)
  })

  it.each([
    [{ kind: 'has_footage', faction: '' }, /faction 要是勢力的 id/],
    [{ kind: 'has_footage', type: 'gossip' }, /type 要是/],
    [{ kind: 'has_footage', min_quality: 0 }, /min_quality 要是 1～5 的整數/],
    [{ kind: 'has_footage', usable: 'yes' }, /usable 要是 true 或 false/],
    [{ kind: 'has_footage', where: 1 }, /where/],
    [{ kind: 'rec_on', on: true }, /on/],
  ])('條件格式錯：%j', (c, re) => {
    expect(g.k.conditions.validate(c).join('\n')).toMatch(re)
  })

  it('has_footage：類型、品質、還能用照素材庫判斷；說明句帶上這幾項（MEDIA 第 2 節）', () => {
    const fs = Object.values(readMedia(g.state).footage)
    const usedUp = fs.find((f) => f.uses === 0)!
    expect(g.k.conditions.test({ kind: 'has_footage', type: usedUp.type }, ctx(g))).toBe(true)
    expect(g.k.conditions.test({ kind: 'has_footage', min_quality: 5 }, ctx(g))).toBe(fs.some((f) => f.quality >= 5))
    const onlyUsedUpType = fs.filter((f) => f.type === usedUp.type).every((f) => f.uses === 0)
    expect(g.k.conditions.test({ kind: 'has_footage', type: usedUp.type, usable: true }, ctx(g))).toBe(!onlyUsedUpType)
    expect(g.k.conditions.test({ kind: 'has_footage', faction: 'f_nobody' }, ctx(g))).toBe(false)
    const ex = g.k.conditions.explain({ kind: 'has_footage', faction: 'f_nobody', type: 'crime', min_quality: 3, usable: true }, ctx(g)) ?? ''
    expect(ex).toMatch(/涉及f_nobody的罪證類的素材（品質 3 以上），而且還能用/)
  })

  it('rec_on：錄影關掉就不成立，說明句講清楚要什麼（MEDIA 2.2）', () => {
    const h = lib()
    expect(h.k.conditions.test({ kind: 'rec_on' }, ctx(h))).toBe(true)
    commit(h, [{ op: 'media.rec', on: false }])
    expect(h.k.conditions.test({ kind: 'rec_on' }, ctx(h))).toBe(false)
    expect(h.k.conditions.explain({ kind: 'rec_on' }, ctx(h))).toMatch(/要正在錄影/)
  })
})

// ===================================================================================================================

describe('不變式 4092 規則表 media_rule：格式錯列出、讀的時候不合格的欄位用預設（MEDIA 5.1；DATA 第 11 節）', () => {
  it.each([
    [{ source_type: 'x' }, /source_type 要是 \{ 來源: 類型 \}/],
    [{ source_type: { battle: 'gossip' } }, /source_type\.battle 要是/],
    [{ quality: 3 }, /quality 要是物件/],
    [{ quality: { base: 6 } }, /quality\.base 要是 −5～5 的整數/],
    [{ quality: { retreat: -6 } }, /quality\.retreat 要是 −5～5 的整數/],
    [{ quality: { cap_base: 0 } }, /quality\.cap_base 要是 1～5 的整數/],
    [{ quality: { cap_max: 6 } }, /quality\.cap_max 要是 1～5 的整數/],
    [{ quality: { rec_steps: [[0, 1]] } }, /quality\.rec_steps 要是 \[等級, 加成\] 的陣列/],
    [{ quality: { skill_steps: [[1, 6]] } }, /quality\.skill_steps 要是 \[等級, 加成\] 的陣列/],
    [{ quality: { skills: [''] } }, /quality\.skills 要是基本功 id 的陣列/],
    [{ draw: 1 }, /draw 要是物件/],
    [{ trust: { max: 1001 } }, /trust\.max 要是 0～1000 的整數/],
    [{ risk: { base: -1 } }, /risk\.base 要是 0～1000 的整數/],
    [{ fresh_days: { new: 10, ok: 5 } }, /fresh_days\.new 不能大於 fresh_days\.ok/],
    [{ fame_step: 0 }, /fame_step 要是 1～1000 的整數/],
    [{ old_days: 3651 }, /old_days 要是 1～3650 的整數/],
    [{ uses: 21 }, /uses 要是 1～20 的整數/],
    [{ cut: 'x' }, /cut 要是物件/],
    [{ keep: { type: 'gossip' } }, /keep\.type 要是/],
    [{ grade_default: 6 }, /grade_default 要是 1～5 的整數/],
    [{ consent: 1 }, /consent 要是物件/],
    [{ consent: { min: 101 } }, /consent\.min 要是 0～100 的整數/],
    [{ consent: { affinity: 1 } }, /consent\.affinity 要是 0 以下的整數/],
    [{ consent: { loyalty: -1.5 } }, /consent\.loyalty 要是 0 以下的整數/],
    [{ consent: { types: ['gossip'] } }, /consent\.types 要是/],
    [{ consent: { hows: [] } }, /consent\.hows 要是非空文字的陣列（至少一個）/],
    [{ consent: { hows: [''] } }, /consent\.hows 要是非空文字的陣列/],
  ])('ruleProblems：%j', (e, re) => {
    expect(ruleProblems(e).join('\n')).toMatch(re)
  })

  it('ruleProblems：空的規則表沒有問題；pov 與 cam 的欄位要是整數（INT_GROUPS）', () => {
    expect(ruleProblems({})).toEqual([])
    const pov = Object.keys(DEFAULT_MEDIA_RULES.pov)[0]
    if (pov) expect(ruleProblems({ pov: { [pov]: 1.5 } }).join('\n')).toMatch(new RegExp(`pov\\.${pov} 要是 .*的整數`))
  })

  it('mediaRules：沒有規則表是預設、同一個（凍結的）物件（0dj）', () => {
    const a = mediaRules(fakeK())
    expect(a).toBe(mediaRules(fakeK()))
    expect(Object.isFrozen(a)).toBe(true)
    expect(a.uses).toBe(DEFAULT_MEDIA_RULES.uses)
  })

  it('mediaRules：合格的欄位蓋掉預設、不合格的忽略；同一筆內容問兩次是同一個物件（MEDIA 5.1；0dj）', () => {
    const entry = {
      id: 'default', source_type: { battle: 'crime', bad: 'gossip' },
      quality: { base: 2, highlight: 9, cap_base: 4, cap_max: 2, rec_steps: [[1, 1], [3, 2]], skill_steps: [[0, 1]], skills: ['sk_a'] },
      trust: { mult: 3, max: -1 }, fresh_days: { new: 9, ok: 3 }, keep: { type: 'scandal' }, grade_default: 4,
      consent: { min: 40, affinity: -5, loyalty: 3, types: ['intimate', 'intimate'], hows: ['問過', '問過'] }, fame_step: 50, old_days: 0, uses: 5,
    }
    const k = fakeK(entry)
    const r = mediaRules(k)
    expect(r).toBe(mediaRules(k))
    expect(r.source_type.battle).toBe('crime')
    expect(r.source_type.bad).toBeUndefined()
    expect(r.quality.base).toBe(2)
    expect(r.quality.highlight).toBe(DEFAULT_MEDIA_RULES.quality.highlight)
    expect(r.quality.rec_steps).toEqual([[1, 1], [3, 2]])
    expect(r.quality.skill_steps).toEqual(DEFAULT_MEDIA_RULES.quality.skill_steps)
    expect(r.quality.skills).toEqual(['sk_a'])
    // cap_base 4 > cap_max 2：cap_max 拉到 cap_base
    expect(r.quality.cap_base).toBe(4)
    expect(r.quality.cap_max).toBe(4)
    expect(r.trust.mult).toBe(3)
    expect(r.trust.max).toBe(DEFAULT_MEDIA_RULES.trust.max)
    // new > ok：整組退回預設
    expect(r.fresh_days).toEqual(DEFAULT_MEDIA_RULES.fresh_days)
    expect(r.keep.type).toBe('scandal')
    expect(r.grade_default).toBe(4)
    expect(r.consent).toMatchObject({ min: 40, affinity: -5, types: ['intimate'], hows: ['問過'] })
    expect(r.consent.loyalty).toBe(DEFAULT_MEDIA_RULES.consent.loyalty)
    expect(r.fame_step).toBe(50)
    expect(r.old_days).toBe(DEFAULT_MEDIA_RULES.old_days)
    expect(r.uses).toBe(5)
    // 預設那一份沒被改到
    expect(DEFAULT_MEDIA_RULES.source_type.battle).not.toBe('crime')
  })
})

// ===================================================================================================================

describe('不變式 4093 讀存檔的容錯：形狀不對的部分丟掉或夾值，不丟錯（DATA 第 5 節；MEDIA 第 2 節）', () => {
  const read = (media: unknown) => readMedia({ ext: { media } } as never)

  it('沒有、不是物件：空的素材庫、錄影開著', () => {
    for (const raw of [undefined, null, 3, 'x', []]) {
      expect(read(raw)).toEqual({ rec: true, seq: 0, records: {}, footage: {}, clips: {}, stage: null, placed: [] })
    }
    expect(readMedia({ ext: undefined } as never).rec).toBe(true)
  })

  it('seq 不是正整數當 0；rec 只有 false 才關', () => {
    expect(read({ seq: -3, rec: 0 })).toMatchObject({ seq: 0, rec: true })
    expect(read({ seq: 4, rec: false })).toMatchObject({ seq: 4, rec: false })
  })

  it('素材：缺標題或時間的丟掉；品質、次數夾值；類型、真假、來歷不認得用預設；__proto__ 不讀', () => {
    const raw = JSON.parse('{"footage":{"__proto__":{"title":"x","made_at":0},"a":{"title":"甲","made_at":5,"quality":9,"uses":99,"type":"gossip","authentic":"fake","origin":"alien","exclusive":0,"tags":["", "t"],"event":"","unconsented":["p1"]},"b":{"title":"","made_at":0},"c":{"title":"丙","made_at":1.5}}}')
    const m = read(raw)
    expect(Object.keys(m.footage)).toEqual(['a'])
    expect(m.footage.a).toMatchObject({ title: '甲', text: '', quality: 5, uses: 20, type: 'daily', authentic: 'real', origin: 'own', exclusive: true, tags: ['t'], unconsented: ['p1'] })
    expect(m.footage.a!.event).toBeUndefined()
    expect(read({ footage: { a: { title: '甲', made_at: 0, quality: 0, uses: -1 } } }).footage.a).toMatchObject({ quality: 1, uses: 0 })
  })

  it('片：缺 from/angle/made_at 的丟掉；數字夾值；card 形狀不對當 null；types 空用 daily', () => {
    const m = read({ clips: {
      a: { from: ['ft1', 3, ''], angle: 'expose', made_at: 0, quality: 7, trust: 30, draw: -2, risk: -1, uses: 40, types: ['gossip'], card: { kind: 'bomb', value: 1 }, pick: 'x', recut: 1, titled: true, povs: [{ kind: 'fixed' }, { kind: 'nope' }], pov_parts: {} },
      b: { from: 'ft1', angle: 'expose', made_at: 0 },
      c: { from: [], angle: '', made_at: 0 },
    } })
    expect(Object.keys(m.clips)).toEqual(['a'])
    expect(m.clips.a).toMatchObject({ from: ['ft1'], quality: 5, trust: 10, draw: 0, risk: 0, uses: 20, types: ['daily'], card: null, titled: true, title: '', intro: '' })
    expect(m.clips.a!.pick).toBeUndefined()
    expect(m.clips.a!.recut).toBeUndefined()
    expect(m.clips.a!.povs).toEqual([{ kind: 'fixed' }])
    expect(read({ clips: { a: { from: [], angle: 'x', made_at: 0, card: { kind: 'line', value: 2 }, pick: 'trust', types: ['crime', 'crime'] } } }).clips.a).toMatchObject({ card: { kind: 'line', value: 2 }, pick: 'trust', types: ['crime'] })
  })

  it('暫存：commission 不是文字是 null；marks 只留認得的、去重複', () => {
    expect(read({ stage: { commission: '' } }).stage).toBeNull()
    expect(read({ stage: { commission: 'c1', marks: ['crit', 'crit', 'nope'], people: 'x' } }).stage).toEqual({ commission: 'c1', marks: ['crit'], people: [], factions: [] })
  })

  it('留在現場的鏡頭：kind 不認得、沒 id 的丟掉；同一個 id 只留第一台；只有攝影臂帶 item；grade、since 夾值', () => {
    const m = read({ placed: [
      { id: 'cm1', kind: 'arm', item: 'it1', grade: 9, at: { district: 'd', block: 3 }, since: -1 },
      { id: 'cm1', kind: 'pinhole', grade: 1 },
      { id: 'cm2', kind: 'pinhole', item: 'it2', grade: 0 },
      { id: 'cm3', kind: 'tripod' }, 'x', { kind: 'arm' },
    ] })
    expect(m.placed).toEqual([
      { id: 'cm1', kind: 'arm', item: 'it1', grade: 5, at: { district: 'd' }, since: 0 },
      { id: 'cm2', kind: 'pinhole', grade: 1, at: {}, since: 0 },
    ])
  })

  it('舊存檔（M6 之前）的 cams：腳架、夾具讀成攝影臂；手持、沒 uid 或 item 的丟掉（MEDIA 2.2 的舊資料）', () => {
    const m = read({ cams: [
      { uid: 'u1', kind: 'tripod', item: 'it_t', place: { facility: 'f1' } },
      { uid: 'u2', kind: 'clamp', item: 'it_c' },
      { uid: 'u3', kind: 'pinhole', item: 'it_p' },
      { uid: 'u4', kind: 'handheld', item: 'it_h' },
      { uid: '', kind: 'clamp', item: 'it' }, { uid: 'u5', kind: 'clamp' }, 3,
    ] })
    expect(m.placed).toEqual([
      { id: 'u1', kind: 'arm', item: 'it_t', grade: 1, at: { facility: 'f1' }, since: 0 },
      { id: 'u2', kind: 'arm', item: 'it_c', grade: 1, at: {}, since: 0 },
      { id: 'u3', kind: 'pinhole', grade: 1, at: {}, since: 0 },
    ])
    // placed 是陣列時不看 cams
    expect(read({ placed: [], cams: [{ uid: 'u1', kind: 'clamp', item: 'x' }] }).placed).toEqual([])
  })

  it('讀回的是新物件：改它不動狀態', () => {
    const g = lib()
    const before = stateHash(g.state)
    const m = readMedia(g.state)
    m.rec = false
    m.footage = {}
    expect(stateHash(g.state)).toBe(before)
  })
})

// ===================================================================================================================

describe('不變式 4094 重剪、改標題、偽造的擋法（MEDIA 第 3 節）', () => {
  it('recutReady：沒有這支片、用完的片、沒有製作各有一句', () => {
    const g = lib()
    expect(recutReady(g.k, g.state, 'cl999')).toBe('素材庫裡沒有這支片。')
    const cl = clipIds(g)[0]!
    // 這一局沒有製作（編制裡沒有 producer）
    expect(recutReady(g.k, g.state, cl)).toBe('要有製作才能重剪。')
    commit(g, [{ op: 'media.use', ref: cl, take: 'all' }])
    expect(recutReady(g.k, g.state, cl)).toMatch(/已經用完了，只能留著當紀念/)
  })

  it('retitleBlock：沒有這支片、兩項都沒寫各有一句；retitle 擋下時丟 ActionBlocked', () => {
    const g = lib()
    expect(retitleBlock(g.k, g.state, 'cl999', { title: 'a' })).toBe('素材庫裡沒有這支片。')
    const cl = clipIds(g)[0]!
    expect(retitleBlock(g.k, g.state, cl, {})).toBe('要寫標題或簡介其中一項。')
    expect(reason(() => retitle(g.k, g.state, cl, {}))).toBe('要寫標題或簡介其中一項。')
  })

  it('retitle：只給簡介時標題不動；玩家寫的原樣存、超過上限照字截掉並提醒（MEDIA 第 3 節；GAME_DESIGN 3 第 13 條）', () => {
    const g = lib()
    const cl = clipIds(g)[0]!
    const oldTitle = readMedia(g.state).clips[cl]!.title
    const intro = '  開頭有空白\n' + '長'.repeat(200)
    const d = retitle(g.k, g.state, cl, { intro })
    g.commit(d)
    const c = readMedia(g.state).clips[cl]!
    expect(c.title).toBe(oldTitle)
    expect(c.intro.startsWith('  開頭有空白')).toBe(true)
    expect(Array.from(c.intro).length).toBeLessThan(Array.from(intro).length)
    expect((d.narration?.results ?? []).join('\n')).toMatch(/簡介/)
  })

  it.each([
    [{ type: 'daily', faction: 'f1' }, /偽造只做醜聞或罪證類的素材/],
    [{ type: 'scandal', faction: '' }, /要指定這段畫面栽在哪一個勢力頭上/],
    [{ type: 'crime' }, /要指定這段畫面栽在哪一個勢力頭上/],
  ])('forgeBlock：%j', (o, re) => {
    const g = lib()
    expect(forgeBlock(g.k, g.state, o as never) ?? '').toMatch(re)
  })

  it('forgeBlock：勢力查不到（有勢力這一種內容時）', () => {
    const g = lib()
    expect(g.k.content.hasKind('faction')).toBe(true)
    expect(forgeBlock(g.k, g.state, { type: 'crime', faction: 'f_no_such' } as never)).toBe('查不到你指定的那個勢力。')
  })
})

// ===================================================================================================================

describe('不變式 4095 車上的「看帶子」（DISTRICTS 1.2.1；M7-engine-followups-feature 第二節）', () => {
  type RideAnswer = { id: string; name: string; block?: string | null }
  const ask = (g: Game): RideAnswer[] =>
    (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: RideAnswer[] }>).call(g.k.hooks, 'transit.ride_uses', { state: g.state })
      .filter((r) => r.owner === 'media').flatMap((r) => r.result)

  it('身上有能用的料就放行；全部用完就回「你身上沒有可以看的帶子。」', () => {
    const g = lib()
    const a = ask(g)
    expect(a[0]).toMatchObject({ id: 'media.tapes', name: '看帶子' })
    expect(a[0]!.block).toBeNull()
    const m = readMedia(g.state)
    commit(g, [...Object.keys(m.footage), ...Object.keys(m.clips)].filter((id) => (m.footage[id] ?? m.clips[id])!.uses > 0).map((ref) => ({ op: 'media.use', ref, take: 'all' })))
    expect(ask(g)[0]!.block).toBe('你身上沒有可以看的帶子。')
  })
})
