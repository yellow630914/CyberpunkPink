// 驗收測試：dev/work/M7-post-social.md（cpp-feature）。發文的後果：判讀 post_take（AI 從清單挑數字）、AI 關著的固定表（照素材種類）、夾值、每日上限、打碼、
// 擅自發布（media 給的）怎麼併進來、預覽與發文一致、放閒話、動態牆的城市傳聞。
// 規格：dev/adr/0026 第二～五、七、八節；MEDIA 13.1、13.2 節；NPC_SYSTEM 7.3 節；AI_TASKS 4.8 節；不變式 1546～1555。
// 測試裝真的 media 與 social；其餘用替身：量表（親密度、忠誠、敵對值、聲望、人氣、豔名）、條件 knows（旗標 known）、in_roster（旗標 roster）、district 種類。
// 人：npc_ann（安）、npc_ray（雷，願意上鏡）、npc_bob（波）；npc_zed（澤）不認識。勢力：f_a（甲幫）、f_b（乙）。時間從第 3 天 10:00 開始。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { buzzList, effectCtx, meterOf, toMinutes } from '../../src'
import { mediaFeature, readMedia } from '../../src/features/media'
import { DEFAULT_SOCIAL_RULES, POST_TAKE_INTENT, feedFillRefs, feedView, post, postPreview, postTake, postTakeText, readSocial, socialFeature, socialRules } from '../../src/features/social'
import { ruleProblems } from '../../src/features/social/model'
import { makeGame } from '../../src/testkit'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

function toy(o: { noPop?: boolean } = {}): Feature {
  return {
    id: 'take_toy',
    install(k: Kernel) {
      k.content.defineKind({ kind: 'district', owner: 'take_toy', validate: () => [] })
      const def = (kind: string, name: string, extra: Rec = {}) => k.meters.define({ kind, owner: 'take_toy', name, min: 0, max: 100, start: 0, keyed: 'none', ...extra } as never)
      def('affinity', '親密度', { keyed: 'npc', min: -100 })
      def('loyalty', '忠誠', { keyed: 'npc', start: 30 })
      def('hostility', '敵對值', { keyed: 'faction' })
      def('standing', '聲望', { keyed: 'faction', start: 50 })
      if (!o.noPop) def('popularity', '人氣', { keyed: 'npc' })
      def('fame', '豔名', { keyed: 'district' })
      const list = (s: GameState, flag: string) => String(s.flags[flag] ?? '').split(',')
      k.conditions.register({ kind: 'knows', owner: 'take_toy', validate: () => [], test: (c: Rec, ctx: Rec) => list(ctx.state, 'known').includes(c.npc) })
      k.conditions.register({ kind: 'in_roster', owner: 'take_toy', validate: () => [], test: (c: Rec, ctx: Rec) => list(ctx.state, 'roster').includes(c.who) })
    },
  }
}

const PACK: ContentPack = {
  id: 'take_pack',
  content: {
    district: [{ id: 'test', name: '測試區' }, { id: 'other', name: '別區' }],
    faction: [{ id: 'f_a', name: '甲幫全名', short: '甲幫', class: 'street' }, { id: 'f_b', name: '乙公司', short: '乙', class: 'corp' }],
    npc: [{ id: 'npc_ann', name: '安' }, { id: 'npc_ray', name: '雷', stream_ok: true }, { id: 'npc_bob', name: '波' }, { id: 'npc_zed', name: '澤' }],
  },
}

function make(o: { roster?: string[]; noPop?: boolean; fake?: FakeProviderOpts } = {}): G {
  return makeGame({
    features: [mediaFeature, toy(o), socialFeature], content: [PACK], seed: 7,
    patch: { time: { day: 3, hour: 10, minute: 0 }, flags: { known: 'npc_ann,npc_ray,npc_bob', ...(o.roster ? { roster: o.roster.join(',') } : {}) } } as Partial<GameState>,
    ...(o.fake ? { fake: o.fake, ai: { ai: 1 } } : {}),
  }).game
}

const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const give = (g: G, changes: Change[]) => g.commit(sys(changes))
const m = (g: G, kind: string, key: string) => meterOf(g.k, g.state, kind, key)
const set = (g: G, kind: string, key: string, v: number) => give(g, [{ op: 'meter', kind, key, set: v }])
const advance = (g: G, minutes: number) => g.commit({ kind: 'action', action: 'test.wait', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: '測試' } })
const media = (g: G) => readMedia(g.state)

const footageInit = (g: G, o: Rec = {}) => ({
  title: '碼頭的一段畫面', text: '', type: 'daily', quality: 3, authentic: 'real', exclusive: false, involves: { factions: [], people: [] }, uses: 3,
  made_at: toMinutes(g.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o,
})
function addFootage(g: G, o: Rec = {}): string {
  give(g, [{ op: 'media.make', footage: footageInit(g, o) } as never])
  return `ft${media(g).seq}`
}
function addClip(g: G, o: Rec = {}): string {
  give(g, [{
    op: 'media.clip',
    clip: {
      from: ['ft_x'], angle: 'documentary', title: '一支片', intro: '', quality: 3, types: ['daily'], involves: { factions: [], people: [] }, celebrity: false, self: false, adult: false,
      forged: false, exclusive: false, draw: 3, trust: 6, risk: 2, uses: 3, card: { kind: 'fuel', value: 3 }, made_at: toMinutes(g.state.time), ...o,
    },
  } as never])
  return `cl${media(g).seq}`
}
const ANN_A = { involves: { factions: ['f_a'], people: ['npc_ann'] } }
const lineTexts = (p: Rec | null) => (p?.take.lines ?? []).map((l: Rec) => l.text)
const doPost = (g: G, ref: string, opts: Rec = {}) => g.commit(post(g.k, g.state, ref, opts as never))[0]!

// ===================================================================================================================
describe('規則表 social_rule.take（1546）', () => {
  it('預設值就是 ADR 0026 第四節的表；格式不對的擋', () => {
    const t = DEFAULT_SOCIAL_RULES.take
    expect(t.table).toEqual({
      praise: { affinity: 1, hostility: -1, standing: 1, e: 0, pop: 0 },
      share: { affinity: 0, hostility: 0, standing: 0, e: 0, pop: 0, heavy: { hostility: 1, standing: -1 } },
      slam: { affinity: -3, hostility: 2, standing: -1, e: 2, pop: -1, heavy: { hostility: 3, standing: -2 } },
    })
    expect(t.heavy).toEqual(['crime', 'scandal'])
    expect(t.angles).toEqual({ hero: 'praise', expose: 'slam', smear: 'slam' })
    expect(t.band).toEqual({ affinity: [-49, 39], hostility: 59 })
    expect(t.blur_e).toBe(-1)
    expect(t.daily_buzz).toBe(2)
    expect(t.buzz_types).toEqual(['scandal', 'crime', 'intimate'])
    expect(t.buzz_e).toEqual([6, 10])
    for (const f of ['praise', 'share', 'slam', 'adult'] as const) expect(typeof t.buzz_text[f]).toBe('string')
    expect(ruleProblems({ id: 'default', take: { table: { praise: { affinity: 'x' } } } } as never)).not.toEqual([])
    expect(ruleProblems({ id: 'default', take: { angles: { hero: 'love' } } } as never)).not.toEqual([])
    expect(ruleProblems({ id: 'default', take: { band: { affinity: [10, -10] } } } as never)).not.toEqual([])
    expect(ruleProblems({ id: 'default', take: { daily_buzz: 3 } } as never)).toEqual([])
  })

  it('資料只寫一部分時其他照預設；social.post 的 today 格式不對擋下', () => {
    const g = makeGame({
      features: [mediaFeature, toy({}), socialFeature], seed: 7,
      content: [PACK, { id: 'take_rule', content: { social_rule: [{ id: 'default', name: '社群規則', take: { daily_buzz: 5, table: { slam: { affinity: -9, heavy: { hostility: 4 } } } } }] } } as ContentPack],
    }).game
    const t = socialRules(g.k).take
    expect(t.daily_buzz).toBe(5)
    expect(t.table.slam).toMatchObject({ affinity: -9, hostility: 2, standing: -1, heavy: { hostility: 4, standing: -2 } })
    expect(t.table.praise).toEqual(DEFAULT_SOCIAL_RULES.take.table.praise)
    expect(t.band).toEqual(DEFAULT_SOCIAL_RULES.take.band)
    const rejects = (today: unknown): boolean => {
      try {
        g.k.changes.applyAll(structuredClone(g.state), [{ op: 'social.post', post: { at: 0, ref: 'ft1', kind: 'footage', title: 't', text: 't', reach: 0, likes: 0, comments: 0, gained: 0 }, today } as never])
        return false
      } catch {
        return true
      }
    }
    expect(rejects({ day: 3, people: [], factions: [], pop: false, buzz: 0 })).toBe(false)
    expect(rejects({ day: -1, people: [], factions: [], pop: false, buzz: 0 })).toBe(true)
    expect(rejects({ day: 3, people: 'x', factions: [], pop: false, buzz: 0 })).toBe(true)
  })
})

// ===================================================================================================================
describe('AI 關著的固定表：照素材種類（1547）', () => {
  it('日常類：分享，什麼都不動、不放閒話', () => {
    const g = make()
    const ref = addFootage(g, ANN_A)
    const p = postPreview(g.k, g.state, ref)!
    expect(p.take).toMatchObject({ source: 'table', tone: 'share', blur: false, lines: [], buzz: null })
    const r = doPost(g, ref)
    expect(JSON.stringify(r.changes)).not.toMatch(/"kind":"(affinity|hostility|standing|popularity|loyalty)"|buzz\.add/)
  })

  it('醜聞類：嗆（重的那一列）：人 −3、勢力敵對值 +3、聲望 −2、人氣 −1、互動分多一項「語氣 +2」；放一則閒話', () => {
    const g = make()
    set(g, 'affinity', 'npc_ann', 20)
    set(g, 'hostility', 'f_a', 10)
    set(g, 'popularity', 'pc', 10)
    const ref = addFootage(g, { ...ANN_A, type: 'scandal' })
    const p = postPreview(g.k, g.state, ref)!
    expect(p.take.tone).toBe('slam')
    expect(lineTexts(p)).toEqual(['安：親密度 −3', '甲幫：敵對值 +3', '甲幫：聲望 −2', '你：人氣 −1'])
    expect(p.e.parts).toContainEqual({ label: '語氣', value: 2 })
    expect(p.take.buzz).toMatchObject({ district: 'test', about: { people: ['npc_ann'], factions: [] }, fact: true, adult: false, line: '這一篇會在測試區放出一則閒話' })
    doPost(g, ref)
    expect([m(g, 'affinity', 'npc_ann'), m(g, 'hostility', 'f_a'), m(g, 'standing', 'f_a'), m(g, 'popularity', 'pc')]).toEqual([17, 13, 48, 9])
  })

  it('片的角度先看：英雄是捧（人 +1、敵對值 −1、聲望 +1）；揭弊、抹黑是嗆；罪證類沒有角度也是嗆', () => {
    const g = make()
    set(g, 'hostility', 'f_a', 10)
    const hero = addClip(g, { ...ANN_A, angle: 'hero', types: ['battle'] })
    const p = postPreview(g.k, g.state, hero)!
    expect(p.take.tone).toBe('praise')
    expect(lineTexts(p)).toEqual(['安：親密度 +1', '甲幫：敵對值 −1', '甲幫：聲望 +1'])
    expect(p.take.buzz).toBeNull()
    expect(postPreview(g.k, g.state, addClip(g, { ...ANN_A, angle: 'expose', types: ['crime'] }))!.take.tone).toBe('slam')
    expect(postPreview(g.k, g.state, addClip(g, { ...ANN_A, angle: 'smear', types: ['daily'], blame: 'f_b' }))!.take.tone).toBe('slam')
    expect(postPreview(g.k, g.state, addFootage(g, { ...ANN_A, type: 'crime' }))!.take.tone).toBe('slam')
  })

  it('抹黑的片：勢力多一個被指向的那一個；不認識的人與主角不算；沒有勢力量表就沒有勢力那幾列', () => {
    const g = make()
    set(g, 'popularity', 'pc', 10)
    const ref = addClip(g, { angle: 'smear', types: ['daily'], blame: 'f_b', involves: { factions: ['f_a'], people: ['npc_zed', 'pc', 'npc_bob'] } })
    expect(lineTexts(postPreview(g.k, g.state, ref))).toEqual(['波：親密度 −3', '甲幫：敵對值 +2', '甲幫：聲望 −1', '乙：敵對值 +2', '乙：聲望 −1', '你：人氣 −1'])
    const h = make({ noPop: true })
    expect(lineTexts(postPreview(h.k, h.state, addFootage(h, { ...ANN_A, type: 'scandal' })))).toEqual(['安：親密度 −3', '甲幫：敵對值 +3', '甲幫：聲望 −2'])
  })
})

// ===================================================================================================================
describe('夾值（1548）', () => {
  it('親密度只在 −49～39 之間推：38 捧到 39；39 不動；範圍外的人（50、−60）不動；寫「已經到頭了」', () => {
    const g = make()
    const hero = () => addClip(g, { involves: { factions: [], people: ['npc_ann'] }, angle: 'hero', types: ['battle'] })
    const slam = () => addFootage(g, { involves: { factions: [], people: ['npc_ann'] }, type: 'scandal' })
    const one = (ref: string) => postTake(g.k, g.state, ref)!.lines.find((l: Rec) => l.id === 'npc_ann' && l.meter === 'affinity')
    set(g, 'affinity', 'npc_ann', 38)
    expect(one(hero())).toMatchObject({ want: 1, delta: 1, note: null })
    set(g, 'affinity', 'npc_ann', 39)
    expect(one(hero())).toMatchObject({ want: 1, delta: 0, note: 'edge', text: '安：親密度不動（已經到頭了）' })
    set(g, 'affinity', 'npc_ann', 50)
    expect(one(slam())).toMatchObject({ want: -3, delta: 0, note: 'edge' })
    set(g, 'affinity', 'npc_ann', -47)
    expect(one(slam())).toMatchObject({ want: -3, delta: -2, note: null })
    set(g, 'affinity', 'npc_ann', -60)
    expect(one(hero())).toMatchObject({ want: 1, delta: 0, note: 'edge' })
  })

  it('敵對值往上推到 59 為止；往下照量表的範圍', () => {
    const g = make()
    const ref = () => addFootage(g, { involves: { factions: ['f_a'], people: [] }, type: 'scandal' })
    const host = (r: string) => postTake(g.k, g.state, r)!.lines.find((l: Rec) => l.id === 'f_a' && l.meter === 'hostility')
    set(g, 'hostility', 'f_a', 58)
    expect(host(ref())).toMatchObject({ want: 3, delta: 1 })
    set(g, 'hostility', 'f_a', 59)
    expect(host(ref())).toMatchObject({ want: 3, delta: 0, note: 'edge' })
    set(g, 'hostility', 'f_a', 0)
    const hero = addClip(g, { involves: { factions: ['f_a'], people: [] }, angle: 'hero', types: ['battle'] })
    expect(host(hero)).toMatchObject({ want: -1, delta: 0, note: 'edge' })
  })
})

// ===================================================================================================================
describe('每日上限（1549）', () => {
  it('同一天第二篇提到同一個人、同一個勢力：「今天已經算過了」，不動；人氣一天一次；隔天又算', () => {
    const g = make()
    set(g, 'affinity', 'npc_ann', 20)
    set(g, 'popularity', 'pc', 10)
    const ref = () => addFootage(g, { ...ANN_A, type: 'scandal' })
    doPost(g, ref())
    expect(readSocial(g.state).today).toEqual({ day: 3, people: ['npc_ann'], factions: ['f_a'], pop: true, buzz: 1 })
    const p = postPreview(g.k, g.state, ref())!
    expect(lineTexts(p)).toEqual(['安：今天已經算過了', '甲幫：今天已經算過了', '你：今天已經算過了'])
    expect(p.take.lines.every((l: Rec) => l.delta === 0 && l.note === 'today')).toBe(true)
    const before = [m(g, 'affinity', 'npc_ann'), m(g, 'hostility', 'f_a'), m(g, 'popularity', 'pc')]
    doPost(g, ref())
    expect([m(g, 'affinity', 'npc_ann'), m(g, 'hostility', 'f_a'), m(g, 'popularity', 'pc')]).toEqual(before)
    advance(g, 24 * 60)
    expect(lineTexts(postPreview(g.k, g.state, ref()))).toEqual(['安：親密度 −3', '甲幫：敵對值 +3', '甲幫：聲望 −2', '你：人氣 −1'])
  })

  it('發文放的閒話一天最多 2 則', () => {
    const g = make()
    const people = ['npc_ann', 'npc_ray', 'npc_bob']
    for (const who of people) doPost(g, addFootage(g, { type: 'scandal', involves: { factions: [], people: [who] } }))
    expect(buzzList(g.state).length).toBe(2)
    expect(readSocial(g.state).today!.buzz).toBe(2)
  })

  it('天是發文那一刻的天：23:55 發、加完 10 分鐘跨日，記的是前一天', () => {
    const g = make()
    advance(g, (23 - 10) * 60 + 55)
    doPost(g, addFootage(g, { ...ANN_A, type: 'scandal' }))
    expect(readSocial(g.state).today!.day).toBe(3)
    expect(g.state.time.day).toBe(4)
    expect(lineTexts(postPreview(g.k, g.state, addFootage(g, { ...ANN_A, type: 'scandal' })))[0]).toBe('安：親密度 −3')
  })
})

// ===================================================================================================================
describe('打碼與擅自發布（1550、1551）', () => {
  it('打碼：人與勢力都不受影響、不放閒話、不算擅自發布；互動分多一項「打碼 −1」', () => {
    const g = make()
    const ref = addFootage(g, { ...ANN_A, type: 'scandal', unconsented: ['npc_ann'] })
    const p = postPreview(g.k, g.state, ref, { blur: true })!
    expect(p.take).toMatchObject({ blur: true, lines: [], buzz: null, consent: { charged: [], forgiven: [], done: [] } })
    expect(p.e.parts).toContainEqual({ label: '打碼', value: -1 })
    const r = doPost(g, ref, { blur: true })
    expect(JSON.stringify(r.changes)).not.toMatch(/"kind":"(affinity|hostility|standing|popularity|loyalty)"|buzz\.add|media\.charge/)
    expect(readSocial(g.state).posts.at(-1)).toMatchObject({ blur: true })
  })

  it('擅自發布：那個人只算 −6（名冊上的再忠誠 −10），不再算語氣那一筆；原諒的人照常吃語氣那一筆（親密度 60 以上的人本來就在夾值的範圍外，所以不動）', () => {
    const g = make({ roster: ['npc_ann'] })
    set(g, 'affinity', 'npc_ann', 20)
    set(g, 'affinity', 'npc_ray', 20)
    set(g, 'affinity', 'npc_bob', 70)
    set(g, 'popularity', 'pc', 10)
    const ref = addFootage(g, { type: 'scandal', involves: { factions: [], people: ['npc_ann', 'npc_ray', 'npc_bob'] }, unconsented: ['npc_ann', 'npc_ray', 'npc_bob'] })
    const p = postPreview(g.k, g.state, ref)!
    expect(lineTexts(p)).toEqual(['安：擅自發布，親密度 −6', '安：擅自發布，忠誠 −10', '雷：親密度 −3', '波：親密度不動（已經到頭了）', '你：人氣 −1'])
    expect(p.take.lines.filter((l: Rec) => l.id === 'npc_ann').map((l: Rec) => [l.meter, l.delta, l.note])).toEqual([['affinity', -6, 'unauthorized'], ['loyalty', -10, 'unauthorized']])
    expect(p.take.consent).toMatchObject({ charged: [{ who: 'npc_ann', roster: true }], forgiven: [{ who: 'npc_ray', why: 'willing' }, { who: 'npc_bob', why: 'affinity' }], done: [] })
    const r = doPost(g, ref)
    expect([m(g, 'affinity', 'npc_ann'), m(g, 'loyalty', 'npc_ann'), m(g, 'affinity', 'npc_ray'), m(g, 'affinity', 'npc_bob')]).toEqual([14, 20, 17, 70])
    expect(r.changes).toContainEqual({ op: 'media.charge', refs: [ref], who: 'npc_ann' })
    expect(readSocial(g.state).today!.people).toEqual(['npc_ann', 'npc_ray', 'npc_bob'])
    // 同一件料再發一次：安已經算過了（done），今天也算過了
    const again = postPreview(g.k, g.state, ref)!
    expect(again.take.consent).toMatchObject({ charged: [], done: [{ who: 'npc_ann' }] })
  })

  it('預覽列的每一筆就是發文套用的每一筆（實際動的量）', () => {
    const g = make({ roster: ['npc_ann'] })
    set(g, 'affinity', 'npc_ann', 20)
    set(g, 'affinity', 'npc_bob', 38)
    set(g, 'hostility', 'f_a', 58)
    set(g, 'popularity', 'pc', 5)
    const ref = addClip(g, { angle: 'expose', types: ['scandal'], involves: { factions: ['f_a', 'f_b'], people: ['npc_ann', 'npc_bob'] }, unconsented: ['npc_ann'] })
    const p = postPreview(g.k, g.state, ref)!
    const key = (l: Rec) => `${l.meter}:${l.id === 'pc' ? (g.state.pc as string) : l.id}`
    const before = Object.fromEntries(p.take.lines.map((l: Rec) => [key(l), m(g, l.meter, l.id === 'pc' ? (g.state.pc as string) : l.id)]))
    doPost(g, ref)
    for (const l of p.take.lines) expect(m(g, l.meter, l.id === 'pc' ? (g.state.pc as string) : l.id) - before[key(l)]!).toBe(l.delta)
  })
})

// ===================================================================================================================
describe('判讀 post_take（1552）', () => {
  it('登記了；欄位：tone、e、pop、每個認識的人、每個勢力的敵對值與聲望；清單是表的範圍；fallback 就是固定表；過得了 check', () => {
    const g = make()
    const ref = addFootage(g, { ...ANN_A, type: 'scandal' })
    const def = g.k.intents.get(POST_TAKE_INTENT)!
    expect(def).toMatchObject({ id: 'post_take', owner: 'social' })
    const ctx = { ref, blur: false }
    const f = def.fields(g.state, ctx)
    expect(Object.keys(f).sort()).toEqual(['e', 'hostility:f_a', 'npc:npc_ann', 'pop', 'standing:f_a', 'tone'].sort())
    const ids = (k: string) => f[k]!.from.map((o) => o.id)
    expect(ids('tone')).toEqual(['praise', 'share', 'slam'])
    expect(ids('npc:npc_ann')).toEqual(['-3', '-2', '-1', '0', '1'])
    expect(ids('hostility:f_a')).toEqual(['-1', '0', '1', '2', '3'])
    expect(ids('standing:f_a')).toEqual(['-2', '-1', '0', '1'])
    expect(ids('e')).toEqual(['0', '1', '2'])
    expect(ids('pop')).toEqual(['-1', '0'])
    for (const v of Object.values(f)) expect([v.min, v.max]).toEqual([1, 1])
    const fb = def.fallback(g.state, ctx)
    expect(fb).toEqual({ tone: ['slam'], e: ['2'], pop: ['-1'], 'npc:npc_ann': ['-3'], 'hostility:f_a': ['3'], 'standing:f_a': ['-2'] })
    expect(g.k.intents.check(def, g.state, ctx, fb).problems).toEqual([])
    // 不重的素材：敵對值 −1～2、聲望 −1～1
    const light = addFootage(g, ANN_A)
    const lf = def.fields(g.state, { ref: light, blur: false })
    expect(lf['hostility:f_a']!.from.map((o) => o.id)).toEqual(['-1', '0', '1', '2'])
    expect(lf['standing:f_a']!.from.map((o) => o.id)).toEqual(['-1', '0', '1'])
    // 打碼：只剩 tone 與 e
    expect(Object.keys(def.fields(g.state, { ref, blur: true })).sort()).toEqual(['e', 'tone'])
    // 成人的素材走成人路由
    expect(def.adult?.(g.state, ctx)).toBe(false)
    expect(def.adult?.(g.state, { ref: addFootage(g, { ...ANN_A, type: 'intimate', adult: true }), blur: false })).toBe(true)
  })

  it('今天算過的人與勢力、擅自發布要扣的人不列欄；人氣今天動過也不列', () => {
    const g = make()
    doPost(g, addFootage(g, { ...ANN_A, type: 'scandal' }))
    const ref = addFootage(g, { type: 'scandal', involves: { factions: ['f_a', 'f_b'], people: ['npc_ann', 'npc_bob'] }, unconsented: ['npc_bob'] })
    expect(Object.keys(g.k.intents.get(POST_TAKE_INTENT)!.fields(g.state, { ref, blur: false })).sort()).toEqual(['e', 'hostility:f_b', 'standing:f_b', 'tone'].sort())
  })

  it('情況描述：有素材時是不空的一段（含標題與被提到的人的名字）；沒有素材或打碼時是空字串', () => {
    const g = make()
    const ref = addFootage(g, { ...ANN_A, type: 'scandal', title: '倉庫裡的十分鐘' })
    const text = postTakeText(g.k, g.state, ref)
    expect(text).toContain('倉庫裡的十分鐘')
    expect(text).toContain('安')
    expect(text).toContain('甲幫')
    expect(postTakeText(g.k, g.state, ref, { blur: true })).toBe('')
    expect(postTakeText(g.k, g.state, 'ft999')).toBe('')
  })

  it('套用 picks：每一欄在清單裡就用 picks，其他欄用固定表；全部用 picks 才是 source ai；結果固定', () => {
    const g = make()
    set(g, 'affinity', 'npc_ann', 20)
    set(g, 'hostility', 'f_a', 10) // 敵對值 0 時往下推不動（量表的下限），預覽會寫「到頭了」；要看到 −1 得先有一點敵對值
    const ref = addFootage(g, { ...ANN_A, type: 'scandal' })
    const picks = { tone: ['praise'], e: ['1'], pop: ['0'], 'npc:npc_ann': ['1'], 'hostility:f_a': ['-1'], 'standing:f_a': ['1'] }
    const t = postTake(g.k, g.state, ref, { take: picks })!
    expect(t).toMatchObject({ source: 'ai', tone: 'praise' })
    expect(t.lines.map((l: Rec) => l.text)).toEqual(['安：親密度 +1', '甲幫：敵對值 −1', '甲幫：聲望 +1'])
    expect(postTake(g.k, g.state, ref, { take: picks })).toEqual(t)
    const stale = postTake(g.k, g.state, ref, { take: { ...picks, 'npc:npc_ann': ['-9'], 'npc:npc_bob': ['1'] } })!
    expect(stale.source).toBe('table')
    expect(stale.lines.find((l: Rec) => l.id === 'npc_ann')).toMatchObject({ want: -3 })
    expect(stale.lines.find((l: Rec) => l.id === 'f_a' && l.meter === 'hostility')).toMatchObject({ want: -1 })
    const r = doPost(g, ref, { take: picks })
    expect(m(g, 'affinity', 'npc_ann')).toBe(21)
    expect(r.timeline[0]!.data).toMatchObject({ take: { source: 'ai', tone: 'praise', blur: false } })
  })

  it('經外殼問 AI：假的服務商回 picks → readIntent 的 source 是 ai → 發文照它；AI 關著是固定表', async () => {
    const picks = { tone: ['share'], e: ['0'], pop: ['0'], 'npc:npc_ann': ['-1'], 'hostility:f_a': ['1'], 'standing:f_a': ['0'] }
    const g = make({ fake: { byTask: { intent: [{ json: { picks } }] } } })
    set(g, 'affinity', 'npc_ann', 20)
    const ref = addFootage(g, { ...ANN_A, type: 'scandal' })
    const r = await g.readIntent(POST_TAKE_INTENT, postTakeText(g.k, g.state, ref), { ref, blur: false })
    expect(r).toMatchObject({ source: 'ai', picks })
    doPost(g, ref, { take: r.picks })
    expect(m(g, 'affinity', 'npc_ann')).toBe(19)
    const off = make()
    const ref2 = addFootage(off, { ...ANN_A, type: 'scandal' })
    const r2 = await off.readIntent(POST_TAKE_INTENT, postTakeText(off.k, off.state, ref2), { ref: ref2, blur: false })
    expect(r2.source).toBe('fallback')
    expect(r2.picks).toEqual(off.k.intents.get(POST_TAKE_INTENT)!.fallback(off.state, { ref: ref2, blur: false }))
  })
})

// ===================================================================================================================
describe('放閒話與動態牆（1553、1554）', () => {
  it('嗆、或醜聞罪證親密類：放一則（內建、from post、ref 是這一篇）；熱度看互動分；假料記成假的；字照模板', () => {
    const g = make()
    const ref = addFootage(g, { ...ANN_A, type: 'scandal', authentic: 'forged', title: '倉庫' })
    const p = postPreview(g.k, g.state, ref)!
    const e = p.e.value
    const heat = 1 + (e >= 6 ? 1 : 0) + (e >= 10 ? 1 : 0)
    doPost(g, ref)
    const b = buzzList(g.state)[0]!
    expect(b).toMatchObject({ heat, source: 'post', ref: 'sp1', fact: false, district: 'test', about: { people: ['npc_ann'], factions: [] } })
    expect(b.text).toBe(socialRules(g.k).take.buzz_text.slam.replace('{who}', '安').replace('{title}', '倉庫'))
    expect(readSocial(g.state).posts.at(-1)).toMatchObject({ tone: 'slam' })
  })

  it('關於誰：親密類而且畫面裡有你是你（加第一個認識的人）；沒有認識的人是第一個勢力；都沒有就不放；成人的用固定的一句', () => {
    const g = make()
    doPost(g, addFootage(g, { type: 'intimate', self: true, involves: { factions: [], people: ['npc_zed', 'npc_bob'] } }))
    expect(buzzList(g.state)[0]!.about).toEqual({ pc: true, people: ['npc_bob'], factions: [] })
    doPost(g, addFootage(g, { type: 'crime', involves: { factions: ['f_b'], people: ['npc_zed'] } }))
    expect(buzzList(g.state, { faction: 'f_b' })).toHaveLength(1)
    advance(g, 24 * 60)
    doPost(g, addFootage(g, { type: 'crime', involves: { factions: [], people: ['npc_zed'] } }))
    expect(buzzList(g.state)).toHaveLength(2)
    doPost(g, addFootage(g, { type: 'intimate', self: true, adult: true, tags: ['x'], involves: { factions: [], people: [] } }))
    const adult = buzzList(g.state, { pc: true }).find((b) => b.ref === 'sp4')!
    expect(adult).toMatchObject({ adult: true, tags: ['x'], text: socialRules(g.k).take.buzz_text.adult })
  })

  it('動態牆：傳到主角所在那一區的閒話是「城市傳聞」（id bz:<key>）；別區熱度 1 的看不到；成人的只留固定的一句', () => {
    const g = make()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    give(g, g.k.effects.resolve([{ kind: 'buzz', text: '這一區的事。', npc: 'npc_ann' }, { kind: 'buzz', text: '別區的事。', npc: 'npc_ann', district: 'other' }, { kind: 'buzz', text: '不方便的事。', pc: true, adult: true }], ctx).changes)
    const wall = feedView(g.k, g.state).filter((f) => f.source === 'rumor')
    expect(wall.map((f) => f.id).sort()).toEqual(['bz:b1', 'bz:b3'])
    expect(wall.find((f) => f.id === 'bz:b1')!.text).toBe('這一區的事。')
    expect(wall.find((f) => f.id === 'bz:b3')).toMatchObject({ adult: true, text: socialRules(g.k).feed.adult_text })
  })

  it('城市傳聞進文字槽 feed_text：feedFillRefs 列到 bz:<key>（成人的不列）；槽的 input 與 apply 收這種 id，字寫進快取、動態牆用它', () => {
    const g = make()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    give(g, g.k.effects.resolve([{ kind: 'buzz', text: '這一區的事。', npc: 'npc_ann' }, { kind: 'buzz', text: '不方便的事。', pc: true, adult: true }], ctx).changes)
    expect(feedFillRefs(g.k, g.state).sort()).toEqual(['bz:b1'])
    const slot = g.k.texts.get('feed_text')!
    expect(slot.input(g.state, 'bz:b1')).not.toBeNull()
    expect(slot.input(g.state, 'bz:b2')).toBeNull()
    give(g, slot.apply(g.state, 'bz:b1', { text: '聽說碼頭那邊出事了。' } as never))
    expect(feedView(g.k, g.state).find((f) => f.id === 'bz:b1')!.text).toBe('聽說碼頭那邊出事了。')
    expect(feedFillRefs(g.k, g.state)).toEqual([])
  })

  it('不給街頭信譽、不動公信力（照舊）', () => {
    const g = make()
    const r = doPost(g, addFootage(g, { ...ANN_A, type: 'scandal' }))
    expect(JSON.stringify(r.changes)).not.toMatch(/"op":"rep"|"kind":"rep"|"kind":"credibility"/)
  })
})
