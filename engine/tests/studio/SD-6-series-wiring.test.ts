// SD-6（dev/work/quest-designer-v2.md 第 3.7 節與檔尾的工單；dev/adr/0141）：系列的接線 assembleSeries。
// 上半看組出來的內容，下半拿正式世界開一局真的走一遍：每件只發生一次、好感不夠時擋住、成功與失敗各開對的事件、線索揭開之後照得到、沒錢時選得了別的。
// 編排（大綱的修改、分批、錯誤分回哪一件、草稿）在 SD-6-series-run.test.ts。

import { describe, expect, it, vi } from 'vitest'
import { checkWorld, emptyPack, problemsOf, putEntry, replacePack } from '../../src'
import type { WorldPack } from '../../src'
import { eventView } from '../../src/features/director'
import type { SeriesDesign, SeriesPackEntry } from '../../src/studio/designer/series'
import { holds, type Rec } from '../helpers/0cs-pack'
import { ADULT, HEBO, PACK, PLAN, affinity, broke, contentOf, finish, flag, json, pick, playSeries, questDesign, sd6, visit, wander, worldCtx, worldView, written } from '../helpers/series-design'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const assemble = (d: SeriesDesign = written()) => sd6.assembleSeries(worldView(), d)
const entryOf = (list: readonly SeriesPackEntry[], kind: string, key: string | null): Rec => {
  const hit = list.filter((e) => e.kind === kind && e.key === key)
  expect(hit, `${kind}/${key}`).toHaveLength(1)
  return hit[0]!.entry as Rec
}
/** 條件（事件的 requires 是核心條件；任務的 start.requires 是 { all: [核心條件] }）攤平成一串，順序不管。 */
const condsOf = (e: Rec): Rec[] => {
  const list: Rec[] = e.start ? e.start.requires?.all ?? [] : e.requires?.of ?? []
  return [...list].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
}
const sorted = (list: Rec[]): Rec[] => [...list].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
const F = (key: string): Rec => ({ kind: 'flag', key })
const not = (of: Rec): Rec => ({ kind: 'not', of })
const like = (min: number): Rec => ({ kind: 'affinity', key: HEBO, min })
/** 加進玩家的包之後整個世界的錯誤（只看這幾筆）。 */
function errorsIn(entries: readonly SeriesPackEntry[]): string[] {
  let pack: WorldPack = emptyPack(PACK)
  for (const e of entries) pack = putEntry(pack, e.kind, e.entry)
  const ctx = worldCtx()
  const check = checkWorld({ ...ctx, packs: replacePack(ctx.packs, PACK, pack) }, { schema: [PACK] })
  return entries.flatMap((e) => problemsOf(check, PACK, e.kind, String(e.entry.id))).filter((p) => p.level === 'error').map((p) => p.msg)
}

describe('不變式 4918：系列的接線由程式照大綱寫，稿裡沒有 id、旗標、條件', () => {
  const S = 'hebo_letter'
  it('系列一筆、每一件一筆、照線索遇到的另外一筆線索；疊上正式世界沒有錯誤', () => {
    const { ids, entries } = assemble()
    expect(entries.map((e) => [e.kind, e.key])).toEqual([['series', null], ['event', 'meet'], ['quest', 'find'], ['event', 'thanks'], ['event', 'regret'], ['event', 'old'], ['lead', 'old'], ['event', 'shop']])
    expect(ids).toEqual({
      series: S, items: { meet: `ev_${S}_meet`, find: `oth_${S}_find`, thanks: `ev_${S}_thanks`, regret: `ev_${S}_regret`, old: `ev_${S}_old`, shop: `ev_${S}_shop` }, leads: { old: `l_${S}_old` },
    })
    for (const e of entries) expect(e.entry.id).toBe(e.kind === 'series' ? ids.series : e.kind === 'lead' ? ids.leads[e.key!] : ids.items[e.key!])
    const s = entryOf(entries, 'series', null)
    expect(s).toMatchObject({ name: '樓長的信', kind: 'life', journal: { title: '樓長的信', summary: '何伯在等一封信。' } })
    const members = [['event', ids.items.meet], ['quest', ids.items.find], ['event', ids.items.thanks], ['event', ids.items.regret], ['event', ids.items.old], ['lead', ids.leads.old], ['event', ids.items.shop]]
    expect(s.members.map((m: Rec) => [m.type, m.id])).toEqual(members)
    expect(errorsIn(entries)).toEqual([])
  })

  it('每件事件：保底一次、權重 100、答過就不再出現；時機寫成範圍、觸發點與地點', () => {
    const { entries } = assemble()
    for (const key of ['meet', 'thanks', 'regret', 'old', 'shop']) {
      const e = entryOf(entries, 'event', key)
      expect(e, key).toMatchObject({ guarantee_once: true, weight: 100, text: `${key} 的正文。`, name: PLAN.items.find((x) => x.key === key)!.title })
      expect(condsOf(e), key).toContainEqual(not(F(`s:${S}:${key}`)))
      for (const o of e.options) for (const list of Object.values(o.outcomes) as Rec[][]) expect(list, key).toContainEqual({ kind: 'flag', key: `s:${S}:${key}`, value: true })
    }
    const when = (key: string) => { const e = entryOf(entries, 'event', key); return [e.scope, e.triggers, e.where] }
    expect(when('meet')).toEqual(['street', ['enter_block', 'enter_bridge', 'walk'], { block: 'b_hive_atrium' }])
    expect(when('shop')).toEqual(['street', ['enter_facility'], { block: 'b_hive_atrium', marker: 'F6' }])
    expect(when('thanks')).toEqual(['home', ['home', 'rest'], undefined])
    expect(when('old')).toEqual(['street', ['lead'], { block: 'b_hive_atrium' }])
    expect(entryOf(entries, 'lead', 'old')).toMatchObject({ kind: 'event', name: '舊郵局', hint: '有人在天井看過那個寄信的人。', event: `ev_${S}_old`, where: { district: 'hive', block: 'b_hive_atrium' }, series: S })
  })

  it('先後與好感：接在事件後面讀旗標（分成功失敗的讀那一邊；不分的，好感到門檻再加 20 也算）；接在任務後面讀任務的結果', () => {
    const { ids, entries } = assemble()
    const quest = (status: string): Rec => ({ kind: 'quest', quest: ids.items.find, status })
    expect(condsOf(entryOf(entries, 'event', 'meet'))).toEqual([not(F(`s:${S}:meet`))])
    expect(condsOf(entryOf(entries, 'quest', 'find'))).toEqual(sorted([{ kind: 'any', of: [F(`s:${S}:meet`), like(40)] }, like(20)]))
    expect(condsOf(entryOf(entries, 'event', 'thanks'))).toEqual(sorted([not(F(`s:${S}:thanks`)), quest('done')]))
    expect(condsOf(entryOf(entries, 'event', 'regret'))).toEqual(sorted([not(F(`s:${S}:regret`)), quest('closed')]))
    expect(condsOf(entryOf(entries, 'event', 'shop'))).toEqual(sorted([not(F(`s:${S}:shop`)), F(`s:${S}:meet:bad`)]))
    // 不分成功失敗：接在任務後面是走完或失敗都算；接在事件後面、沒寫好感的是 40；接在好幾件後面是每一件都要
    const plan = json(PLAN)
    Object.assign(plan.items.find((x) => x.key === 'regret')!, { after: ['find', 'meet'], on: 'any' })
    const loose = condsOf(entryOf(assemble(written({ plan })).entries, 'event', 'regret'))
    expect(loose).toEqual(sorted([not(F(`s:${S}:regret`)), { kind: 'any', of: [quest('done'), quest('closed')] }, { kind: 'any', of: [F(`s:${S}:meet`), like(40)] }]))
  })

  it('選項：檢定分成功失敗、沒有檢定的只有一種結果（算成功）；不論成敗都要付的補金額門檻；登場的人照大綱的 who', () => {
    const { entries } = assemble()
    const meet = entryOf(entries, 'event', 'meet')
    expect(meet.options.map((o: Rec) => [o.id, o.text, o.check, o.need, Object.keys(o.outcomes)])).toEqual([
      ['o1', '幫他撬開信箱', ['negotiate', 13], { kind: 'money', wallet: 'cash', min: 30 }, ['success', 'fail']],
      ['o2', '替他付修理費', undefined, { kind: 'money', wallet: 'cash', min: 80 }, ['any']],
      ['o3', '聽他說完', undefined, undefined, ['any']],
    ])
    expect(meet.options[0].outcomes.success).toEqual(expect.arrayContaining([{ kind: 'affinity', key: HEBO, amount: 5 }, { kind: 'cash', amount: -30 }, { kind: 'flag', key: `s:${S}:meet:good`, value: true }]))
    expect(meet.options[0].outcomes.fail).toEqual(expect.arrayContaining([{ kind: 'cash', amount: -50 }, { kind: 'flag', key: `s:${S}:meet:bad`, value: true }]))
    expect(meet.options[0].outcomes.success).not.toContainEqual(expect.objectContaining({ key: `s:${S}:meet:bad` }))
    expect(meet.options[2].outcomes.any).toContainEqual({ kind: 'flag', key: `s:${S}:meet:good`, value: true })
    expect(entryOf(entries, 'event', 'shop').cast.map((c: Rec) => [c.role, c.npc])).toEqual([['a', HEBO], ['b', 'npc_lian']])
    expect(entryOf(entries, 'event', 'thanks').cast).toBeUndefined()
  })

  it('線索由前一件揭開：接在任務後面寫在那一種結局，接在事件後面寫在那一邊的結果；不動別的結局與結果', () => {
    const { ids, entries } = assemble()
    const clue = { kind: 'clue', lead: ids.leads.old }
    const [done, lost] = entryOf(entries, 'quest', 'find').endings as Rec[]
    expect(done!.reward.effects).toContainEqual(clue)
    expect(JSON.stringify(lost)).not.toContain('"clue"')
    const plan = json(PLAN)
    Object.assign(plan.items.find((x) => x.key === 'old')!, { after: ['meet'], on: 'bad' })
    const again = assemble(written({ plan })).entries
    expect(JSON.stringify(entryOf(again, 'quest', 'find'))).not.toContain('"clue"')
    const o1 = entryOf(again, 'event', 'meet').options[0]
    expect(o1.outcomes.fail).toContainEqual(clue)
    expect(JSON.stringify(o1.outcomes.success)).not.toContain('"clue"')
  })

  it('成人路由：選項的場景寫成 adult_scene，對象不在登場的人裡就補一位；when 是空的不寫；題材標籤寫在事件的 tags', () => {
    const d = written({ settings: ADULT })
    const scene = (o: Rec) => ({ when: 'success', nature: 'mutual', role: 'none', partner: '', partner_gender: '', ...o })
    d.events.meet!.options[0]!.scene = scene({ partner: HEBO }) as never
    d.events.meet!.options[1]!.scene = scene({ when: '' }) as never
    d.events.thanks!.options[0]!.scene = scene({ partner_gender: 'female' }) as never
    const { entries } = assemble(d)
    const meet = entryOf(entries, 'event', 'meet'), thanks = entryOf(entries, 'event', 'thanks')
    expect(meet.options[0].adult_scene).toEqual({ when: 'success', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', '$a']] })
    expect(meet.options[1]).not.toHaveProperty('adult_scene')
    expect(thanks.cast).toEqual([{ role: 'a', gen: { gender: 'female' } }])
    expect(thanks.options[0].adult_scene.circles).toEqual([['$pc', '$a']])
    for (const e of entries.filter((x) => x.kind === 'event')) expect((e.entry as Rec).tags).toEqual(['female_partner'])
    for (const e of assemble().entries.filter((x) => x.kind === 'event')) expect(JSON.stringify(e.entry)).not.toContain('adult_scene')
    expect(errorsIn(entries)).toEqual([])
  })

  it('還沒寫好的不在裡面（別件照樣接得起來）；指到已經有的任務線：不改那條線，前後照樣接', () => {
    const d = written()
    d.events = Object.fromEntries(Object.entries(d.events).filter(([k]) => k !== 'old'))
    const half = assemble(d).entries
    expect(half.map((e) => e.key)).not.toContain('old')
    expect(JSON.stringify(half)).not.toContain('"clue"')
    expect(errorsIn(half)).toEqual([])
    // 接在還沒寫好的那一件後面：先不看它，免得永遠遇不到
    const noMeet = written()
    noMeet.events = Object.fromEntries(Object.entries(noMeet.events).filter(([k]) => k !== 'meet'))
    expect(condsOf(entryOf(assemble(noMeet).entries, 'quest', 'find'))).toEqual([like(20)])

    const theirs = String(worldView().kinds.quest!.find((q) => JSON.stringify(q.layers.at(-1)!.entry).includes(HEBO))?.id ?? worldView().kinds.quest![0]!.id)
    const linked: SeriesDesign = { ...written(), quests: {}, links: { find: theirs }, plan: { ...json(PLAN), items: json(PLAN).items.filter((x) => x.key !== 'old') } }
    const r = assemble(linked)
    expect(r.ids.items.find).toBe(theirs)
    expect(r.entries.some((e) => e.kind === 'quest')).toBe(false)
    expect(entryOf(r.entries, 'series', null).members).toContainEqual(expect.objectContaining({ type: 'quest', id: theirs }))
    expect(condsOf(entryOf(r.entries, 'event', 'thanks'))).toContainEqual({ kind: 'quest', quest: theirs, status: 'done' })
    expect(errorsIn(r.entries)).toEqual([])
  })

  it('放過世界包的（ids 有了）：再組一次是同樣的 id，新加的那一件拿新的；沒放過的，撞到世界裡有的就換一個', () => {
    const d = written()
    const first = assemble(d)
    const placed = { ...worldView(), kinds: { ...worldView().kinds } }
    for (const [kind, list] of Object.entries(contentOf(first.entries))) {
      placed.kinds[kind] = [...(placed.kinds[kind] ?? []), ...list.map((entry) => ({ kind, id: entry.id, layers: [{ pack: PACK, builtin: false, entry, status: 'new' as const }] }))]
    }
    expect(sd6.assembleSeries(placed, { ...d, ids: first.ids })).toEqual(first)
    const other = sd6.assembleSeries(placed, d)
    const old = new Set(first.entries.map((e) => `${e.kind}/${e.entry.id}`))
    for (const e of other.entries) expect(old.has(`${e.kind}/${e.entry.id}`), String(e.entry.id)).toBe(false)
    expect(json(entryOf(other.entries, 'event', 'thanks').requires)).not.toEqual(entryOf(first.entries, 'event', 'thanks').requires) // 旗標與任務的 id 跟著換
  })

  it('不改傳進來的；同一份稿每次組出一樣的東西', () => {
    const d = written(), before = json(d)
    const a = assemble(d), b = assemble(d)
    expect(d).toEqual(before)
    expect(a).toEqual(b)
  })
})

describe('不變式 4919：組好的系列在遊戲裡真的走得完', () => {
  const S = 'hebo_letter'
  const { ids, entries } = (() => { try { return assemble() } catch { return { ids: null as never, entries: [] as SeriesPackEntry[] } } })()
  const play = (list = entries) => { assemble(); return playSeries(list) }
  const quest = (g: ReturnType<typeof playSeries>, status: string): boolean => holds(g, { kind: 'quest', quest: ids.items.find, status })

  it('第一件：第一次走進那個街區就遇到，答過之後不再出現；別的街區不會', () => {
    const g = play()
    expect(visit(g, 'tower')).not.toBe(ids.items.meet)
    if (eventView(g.k, g.state)) pick(g, eventView(g.k, g.state)!.options.find((o) => !o.locked)!.id)
    expect(visit(g, 'street')).toBe(ids.items.meet)
    pick(g, 'o3')
    expect(holds(g, F(`s:${S}:meet`))).toBe(true)
    expect(wander(g, 'street', 12)).not.toContain(ids.items.meet)
  })

  it('任務：第一件答過、好感 19 時不開始，20 就開始；第一件沒遇到，好感到 40 也開始', () => {
    const g = play()
    flag(g, `s:${S}:meet`)
    affinity(g, 19)
    expect(quest(g, 'active')).toBe(false)
    affinity(g, 20)
    expect(quest(g, 'active')).toBe(true)
    const h = play()
    affinity(h, 39)
    expect(quest(h, 'active')).toBe(false)
    affinity(h, 40)
    expect(quest(h, 'active')).toBe(true)
  })

  it('任務成功：成功之後的那一件在家裡遇到，線索也到手，照線索過去遇得到；失敗之後的那一件永遠不來', () => {
    const g = play()
    affinity(g, 40)
    expect(visit(g, 'home')).not.toBe(ids.items.thanks)
    wander(g, 'home', 1)
    finish(g, ids.items.find!, '說出來')
    expect(quest(g, 'done')).toBe(true)
    expect(holds(g, { kind: 'lead', id: ids.leads.old })).toBe(true)
    expect(visit(g, 'home')).toBe(ids.items.thanks)
    pick(g, 'o2')
    expect(visit(g, { lead: ids.leads.old! })).toBe(ids.items.old)
    pick(g, 'o2')
    expect(wander(g, 'street', 12)).not.toContain(ids.items.regret)
  })

  it('任務失敗：失敗之後的那一件遇得到；成功之後的那一件不來、線索不揭開', () => {
    const g = play()
    affinity(g, 40)
    finish(g, ids.items.find!, '不說')
    expect(quest(g, 'closed')).toBe(true)
    expect(holds(g, { kind: 'lead', id: ids.leads.old })).toBe(false)
    expect(wander(g, 'street', 3)).toContain(ids.items.regret)
    expect(wander(g, 'home', 6)).not.toContain(ids.items.thanks)
  })

  it('接在事件失敗之後：只有失敗那一邊的旗標才開；只在那一間店，別間不會', () => {
    const g = play()
    flag(g, `s:${S}:meet`)
    flag(g, `s:${S}:meet:good`)
    expect(wander(g, 'noodle', 3)).not.toContain(ids.items.shop)
    flag(g, `s:${S}:meet:bad`)
    expect(wander(g, 'grocery', 3)).not.toContain(ids.items.shop)
    expect(visit(g, 'noodle')).toBe(ids.items.shop)
  })

  it('身上沒錢：要付錢的選項鎖著，不花錢的選得了', () => {
    const g = play()
    broke(g)
    expect(visit(g, 'street')).toBe(ids.items.meet)
    const view = eventView(g.k, g.state)!
    expect(view.options.map((o) => [o.id, !!o.locked])).toEqual([['o1', true], ['o2', true], ['o3', false]])
    expect(view.cast.map((c) => c.name)).toEqual(['何伯'])
    pick(g, 'o3')
    expect(eventView(g.k, g.state)).toBeNull()
  })

  it('同一條任務可以單獨起草，也可以放在系列裡：內容一樣，只多開始的條件與揭開線索的效果', () => {
    const q = json(entryOf(assemble().entries, 'quest', 'find'))
    const alone = questDesign()
    expect(q.nodes.map((n: Rec) => n.title)).toEqual(alone.outline!.beats.map((b) => b.title))
    expect(q.start).toMatchObject({ kind: 'auto', notice: '何伯把信交給你。' })
    expect(Object.keys(q.start).sort()).toEqual(['kind', 'notice', 'requires'])
  })
})
