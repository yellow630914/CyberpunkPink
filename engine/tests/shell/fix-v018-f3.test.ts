// v0.1.8 F3（dev/adr/0149；NPC_SYSTEM 6.2；PROMPTS 3.5）：
//   1. 重寫、續寫的請求和第一次寫的一樣齊；網內的地點與跨界記在報告上（ReportNarration.net）
//   2. 人在室內、對方在同一塊的街上：說他在外面；話裡提到、不在場的人寫現在在哪；固定 NPC 的住處與出沒都找得到人
//   3. 地點概況那一句不在 <place> 與 <lore> 各送一次
//   4. 留在內海外面的隊友：場景層不帶他的 <person> 與世界書
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { clone, standCells } from '../../src'
import type { Change, Report } from '../../src'
import { facilityRoomDef } from '../../src/core/grid/facility'
import { Sheet } from '../../src/core/grid/model'
import { allFeatures } from '../../src/features'
import { diveOptions, enter, exit, go, goBlock } from '../../src/features/dive'
import { nearBlock, nowAtText } from '../../src/features/npcs/cells'
import { hauntBlocks, npcOf } from '../../src/features/npcs/model'
import { enterFacility } from '../../src/features/world'
import type { AiRequest } from '../../src/shell/ai/provider'
import { sectionOf } from '../../src/shell/ai/fakeProvider'
import { narrateInputOfReport } from '../../src/shell/pastNarrate'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }

/** 主角與梅有橋、奈奈沒有橋，站在潛艙店裡。 */
function world(mates = true) {
  const t = makeGame({
    seed: 5, features: allFeatures(), content: CONTENT, promptDefaults: PROMPT_DEFAULTS, fake: {} as never,
    pc: { attrs: STATS as never, ext: { bridge: BRIDGE } } as never,
    actors: [['nana', '奈奈', null], ['mei', '梅', BRIDGE]].map(([id, name, bridge]) => makeActor({ id: id as string, name: name as string, role: 'companion', attrs: STATS as never, ext: { bridge, profile: { look: { hair: `${name as string}的頭髮` } } } })),
  })
  const g = t.game
  g.commit({ kind: 'event', action: 'event.f3', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'cash', delta: 100000 }] as Change[], outcome: { result: 'ok', summary: '測試' } })
  g.state.party = mates ? [g.state.pc!, 'nana', 'mei'] : [g.state.pc!]
  const types = C.facility_type!.filter((x) => ((x.functions ?? []) as string[]).includes('dive')).map((x) => x.id as string)
  for (const b of C.block!) for (const [marker, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) {
    if (!types.includes(f.type as string)) continue
    g.state.location = { district: b.district, block: b.id, facility: marker } as never
    if (diveOptions(g.k, g.state).ok) return { ...t, g }
  }
  throw new Error('找不到能潛入的潛艙店')
}
type W = ReturnType<typeof world>
/** 寫一份、等正文寫完；回傳報告與那一次的請求。 */
async function write(w: W, draft: unknown): Promise<{ r: Report; req: AiRequest }> {
  w.fake!.requests.length = 0
  const out = await w.g.commitNarrated(draft as never, { mode: 'new' })
  expect(out.status, out.reason).toBe('applied')
  await w.g.textIdle()
  return { r: w.g.state.reports.find((x) => x.id === out.reports[0]!.id)!, req: w.fake!.requestsFor('narrate')[0]! }
}
const dive = (w: W) => write(w, enter(w.g.k, w.g.state))
const surface = (w: W) => write(w, exit(w.g.k, w.g.state))
const street = (w: W, summary = '你們在潛艙店門口站了一會。') => write(w, { kind: 'event', action: 'event.f3_street', location: clone(w.g.state.location), party: [], timeline: [{ layer: 'meat', text: summary }], changes: [], outcome: { result: 'ok', summary } })
async function rewrite(w: W, id: string): Promise<AiRequest> {
  w.fake!.requests.length = 0
  expect(w.g.rewriteText(id)).toBeNull()
  await w.g.textIdle()
  return w.fake!.requestsFor('narrate')[0]!
}
const reload = (w: W, edit?: (s: Rec) => void): void => {
  const s = JSON.parse(w.g.save('manual', 'f3')) as Rec
  edit?.(s.state as Rec)
  expect(w.g.load(JSON.stringify(s))).toBeNull()
}
/** 過了三天、走到另一個區的街上。 */
function later(w: W): void {
  const b = C.block!.find((x) => x.district !== w.g.state.location.district && !C.district!.find((d) => d.id === x.district)?.net)!
  w.g.commit({ kind: 'event', action: 'event.f3_later', location: clone(w.g.state.location), party: [], timeline: [], changes: [{ op: 'time', minutes: 4321 }, { op: 'location', to: { district: b.district, block: b.id } }] as Change[], outcome: { result: 'ok', summary: '過了三天。' } })
  expect(w.g.state.location.block).toBe(b.id)
}
const reportOf = (q: AiRequest): Rec => JSON.parse(sectionOf(q, 'report')!) as Rec
const textOf = (q: AiRequest): string => q.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n')
/** 身邊的人以外的整份訊息（身邊的人換過地方就不寫；測試是直接站進店裡的，第一次寫還沒有格子）。 */
const steady = (q: AiRequest): string => textOf(q).replace(/<bystanders>[\s\S]*?<\/bystanders>/, '').split('\n').filter((x) => x.trim() !== '' && !x.startsWith('身邊：')).join('\n')
const hereOf = (q: AiRequest): string[] => (sectionOf(q, 'here') ?? '').split('\n').filter((x) => !x.startsWith('身邊：'))

describe('不變式 5109：重寫、續寫的請求和第一次寫的一樣齊', () => {
  it('潛入、網內走到別的街區、登出、街上：馬上重寫，整份訊息和第一次逐字相同', async () => {
    const w = world()
    const all = [await street(w), await dive(w)]
    const site = C.net_site!.find((s) => s.kind === 'block' && goBlock(w.g.k, w.g.state, s.id as string) === null)!
    all.push(await write(w, go(w.g.k, w.g.state, site.id as string)))
    all.push(await surface(w))
    for (const { r, req } of all) {
      expect(r.narration?.net !== undefined, r.action).toBe(r.action !== 'event.f3_street')
      const back = await rewriteAfterReload(w, r.id)
      expect(reportOf(back), r.action).toEqual(reportOf(req))
      expect(hereOf(back), r.action).toEqual(hereOf(req))
      expect(steady(back), r.action).toBe(steady(req))
    }
  })
  /** 讀檔之後重寫（記憶體裡的任務鏈沒了，照報告重組）。 */
  const rewriteAfterReload = (w: W, id: string): Promise<AiRequest> => { reload(w); return rewrite(w, id) }

  it('過了三天、人在別的區：<report>、here、地點的場景層都還是那一份的；day 不是現在的', async () => {
    const w = world()
    const all = [await street(w), await dive(w), await surface(w)]
    later(w)
    for (const { r, req } of all) {
      const back = await rewriteAfterReload(w, r.id)
      expect(reportOf(back), r.action).toEqual(reportOf(req))
      expect(reportOf(back).day).toBe(r.time.start.day)
      expect(hereOf(back), r.action).toEqual(hereOf(req))
      expect(steady(back), r.action).toBe(steady(req))
    }
  })

  it('自由行動：在內海裡做的，登出之後重寫照樣有行動名、成敗、地點與主角', async () => {
    const w = world()
    await dive(w)
    w.fake!.requests.length = 0
    const out = await w.g.act({ kind: 'beg', text: '跟路過的人討一點零錢。' } as never)
    await w.g.textIdle()
    const req = w.fake!.requestsFor('narrate')[0]!
    const id = out.reports[0]!.id
    await surface(w)
    const back = await rewriteAfterReload(w, id)
    expect(reportOf(back)).toEqual(reportOf(req))
    expect(reportOf(back).net.where.length).toBeGreaterThan(0)
    expect(hereOf(back)).toEqual(hereOf(req))
  })

  it('之後才入隊的人不寫進場；事件選項那一份帶得到登場的人', async () => {
    const w = world(false)
    const open = await write(w, { kind: 'event', action: 'event.open', location: clone(w.g.state.location), party: [], timeline: [{ layer: 'meat', text: '梅攔住你。', tag: 'event.open', data: { event: 'f3_event', version: 1, cast: { who: 'mei' } } }], changes: [], outcome: { result: 'open', summary: '梅攔住你。' } })
    const pick = await write(w, { kind: 'event', action: 'event.choose', location: clone(w.g.state.location), party: [], timeline: [{ layer: 'meat', text: '你點頭。', tag: 'event.choose', data: { event: 'f3_event', option: 'yes' } }], changes: [], outcome: { result: 'yes', summary: '你答應了。' } })
    w.g.commit({ kind: 'social', action: 'event.f3_join', location: clone(w.g.state.location), party: [], timeline: [], changes: [{ op: 'roster.join', who: 'nana', since: { ...w.g.state.time }, reliability: 50, pay: 'share' }, { op: 'party', id: 'nana' }] as unknown as Change[], outcome: { result: 'ok', summary: '奈奈加入了。' } })
    expect(w.g.state.party).toContain('nana')
    const people = (id: string): string[] => (narrateInputOfReport(w.g.k, w.g.state, w.g.state.reports.find((x) => x.id === id)!, 'new').report.people as Rec[]).map((p) => p.id as string)
    expect(people(pick.r.id)).toEqual([w.g.state.pc, 'mei'])
    expect(people(open.r.id)).toEqual([w.g.state.pc])
    expect(sectionOf(await rewrite(w, open.r.id), 'here')).toContain('隊伍：沒有隊友，只有你一個人')
  })

  it('續寫也一樣齊，另帶已經寫好的正文', async () => {
    const w = world()
    const { r, req } = await dive(w)
    await surface(w)
    reload(w)
    w.fake!.requests.length = 0
    expect((await w.g.moreText(r.id, { mode: 'continue' })).status).toBe('applied')
    const back = w.fake!.requestsFor('narrate')[0]!
    expect(reportOf(back)).toEqual(reportOf(req))
    expect(sectionOf(back, 'written')).toBeTruthy()
  })
})

describe('不變式 5110：網內的地點與跨界記在報告上', () => {
  it('潛入記 enter、登出記 leave；沒有隊友也記；街上、AI 關著、寫正文關著沒有這個鍵', async () => {
    const w = world(false)
    const into = (await dive(w)).r, out = (await surface(w)).r
    expect(into.narration?.net).toMatchObject({ edge: 'enter' })
    expect(out.narration?.net).toMatchObject({ edge: 'leave' })
    expect(into.narration?.net?.where[0]!.name).toBeTruthy()
    expect((await street(w)).r.narration).not.toHaveProperty('net')
    for (const off of [{ ai: false }, { narrate: false }]) {
      const v = world()
      v.g.setAiSettings(off as never)
      const r = await v.g.commitNarrated(enter(v.g.k, v.g.state), { mode: 'new' })
      expect(Object.keys(r.reports[0]!.narration ?? {}), JSON.stringify(off)).not.toContain('net')
    }
  })

  it('回退步數、重寫寫回之後還在', async () => {
    const w = world()
    const { r } = await dive(w)
    const net = clone(r.narration!.net)
    await surface(w)
    reload(w)
    await rewrite(w, r.id)
    expect(w.g.state.reports.find((x) => x.id === r.id)!.narration?.net).toEqual(net)
  })

  it('舊存檔沒有這個鍵：看得出在網內的補通用的「內海」，不送現實的地點；街上的照舊是現實', async () => {
    const w = world()
    const shop = await street(w)
    const into = await dive(w)
    const out = await surface(w)
    later(w)
    reload(w, (s) => { for (const x of s.reports as Rec[]) { delete x.narration?.net; if (x.id === into.r.id || x.id === out.r.id) for (const b of x.timeline as Rec[]) b.layer = 'net' } })
    for (const { r } of [into, out]) {
      const back = await rewrite(w, r.id)
      expect(reportOf(back).net.where, r.action).toEqual(['內海：網路空間：意識在網內，身體留在現實'])
      expect(hereOf(back), r.action).toContain('在網內：內海')
      expect(hereOf(back).some((x) => x.startsWith('在：')), r.action).toBe(false)
      expect(textOf(back), r.action).not.toContain('<place ')
    }
    const back = await rewrite(w, shop.r.id)
    expect(reportOf(back)).not.toHaveProperty('net')
    expect(hereOf(back)).toEqual(hereOf(shop.req))
  })
})

describe('不變式 5111：留在內海外面的隊友，場景層不帶他的人物設定', () => {
  it('潛入：奈奈沒有 <person>，here、cast 照寫；跟進去的梅有；街上兩個都有', async () => {
    const w = world()
    const out = await street(w)
    for (const n of ['奈奈', '梅']) expect(textOf(out.req)).toContain(`name="${n}"`)
    const { r, req } = await dive(w)
    for (const q of [req, await (async () => { await surface(w); reload(w); return rewrite(w, r.id) })()]) {
      expect(textOf(q)).not.toContain('name="奈奈"')
      expect(textOf(q)).toContain('name="梅"')
      expect(sectionOf(q, 'here')).toContain('奈奈沒有橋，留在內海外面')
      expect(sectionOf(q, 'cast')).toContain('nana：奈奈（')
      expect(reportOf(q).people.map((p: Rec) => p.id)).toContain('nana')
    }
  })
})

describe('不變式 5112：地點概況同一句只送一次', () => {
  it('世界書那一條的第一句和 <place> 的概況一字不差時拿掉，其餘照送', async () => {
    const w = world()
    let seen = 0
    for (const e of C.lore_entry!) {
      const ds = (e.extensions?.cpp?.districts ?? []) as string[]
      const d = C.district!.find((x) => ds.includes(x.id as string) && x.name === e.name && !x.net)
      const b = d && C.block!.find((x) => x.district === d.id)
      if (!b) continue
      w.g.state.location = { district: d!.id, block: b.id } as never
      const { req } = await street(w, `站在${d!.name as string}的街上。`)
      const place = new RegExp(`<place [^>]*name="${d!.name as string}">\n([\\s\\S]*?)\n</place>`).exec(textOf(req))?.[1]?.split('\n') ?? []
      const lore = new RegExp(`<lore name="${d!.name as string}">\n([\\s\\S]*?)\n</lore>`).exec(textOf(req))?.[1]?.split('\n') ?? []
      if (place.length === 0 || lore.length === 0) continue
      seen++
      for (const l of place) { const body = l.slice(l.indexOf('：') + 1); expect(lore.filter((x) => x === l || x === `${d!.name as string}：${body}`), d!.name as string).toEqual([]) }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

describe('不變式 5113：人就在這一塊時說得出他在哪', () => {
  it('槿在社宅群的街上、主角在宿舍棟裡：說她在外面的街上；話裡提到她，relations 寫現在在哪、再寫不在場', () => {
    const { g } = world()
    g.commit({ kind: 'event', action: 'event.f3_meet', location: clone(g.state.location), party: [], timeline: [], changes: g.k.effects.resolve([{ kind: 'meet', npc: 'npc_mukuge' }] as never, { state: g.state, source: 'builtin', stats: g.k.stats, timeRules: g.k.timeRules } as never).changes, outcome: { result: 'ok', summary: '認識了' } })
    const home = C.npc!.find((n) => n.id === 'npc_mukuge')!.home as { block: string }
    const block = C.block!.find((b) => b.id === home.block)!
    const room = Object.keys(block.facilities as Rec).find((m) => facilityRoomDef(g.k, block.id as string, m))!
    g.state.location = { district: block.district, block: block.id } as never
    g.commit(enterFacility(g.k, g.state, room))
    expect(g.state.location.facility).toBe(room)
    expect(nowAtText(g.k, g.state, 'npc_mukuge')).toBe(`現在在${C.district!.find((d) => d.id === block.district)!.name as string}・${block.name as string}的街上`)
    const rows = (g.k.prompts.data.get('relations') as unknown as { rows(s: unknown, q: unknown): string[] }).rows(g.state, { task: 'narrate', target: 'narrate', who: [], adult: false, said: '我問槿在不在。' })
    expect(rows.find((x) => x.startsWith('槿：'))).toMatch(/；現在在.*的街上；不在場$/)
    expect(nearBlock(g.k, g.state, { id: 'npc_mukuge', name: '槿' })).toBe('槿在外面的街上：走出去找找。')
  })
})

describe('固定 NPC 的住處與出沒：每一個落點都走得到、看得到', () => {
  it('街上的候選格、設施門口、室內的站位', () => {
    const { g } = world()
    const k = g.k
    const around = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const
    const infos = new Map<string, { sheet: Sheet; reach: Set<string>[]; cells: Array<[number, number]> } | null>()
    const info = (id: string) => {
      if (!infos.has(id)) {
        const def = (k.content.get('special_map', id) as Rec | undefined)?.sheets[0]
        const sheet = def ? new Sheet(def) : null
        const starts = sheet ? [...(def.cells ?? []).filter((c: Rec) => c.mark === 'E').map((c: Rec) => c.at), ...(def.links ?? []).flatMap((l: Rec) => l.at)] as Array<[number, number]> : []
        infos.set(id, sheet ? { sheet, reach: starts.map(([x, y]) => sheet.reachable({ x, y })), cells: standCells(sheet) } : null)
      }
      return infos.get(id)!
    }
    const bad: string[] = []
    let seen = 0
    for (const e of C.npc!) {
      const rows = [...(npcOf(k, g.state, e.id as string)?.haunts ?? []), ...(e.home?.block ? [e.home] : [])] as Rec[]
      for (const h of rows) for (const b of (h.block ? [h.block] : hauntBlocks(k, h as never)) as string[]) {
        seen++
        const block = k.content.get('block', b) as Rec | undefined
        const i = block?.map ? info(block.map as string) : null
        const at = `${e.name as string}（${e.id as string}）${b} ${h.facility ?? '街上'}`
        if (!i) { bad.push(`${at}：沒有圖`); continue }
        const ok = (x: number, y: number): boolean => i.reach.some((r) => r.has(`${x},${y}`))
        if (h.facility === undefined) {
          if (i.cells.length === 0 || !i.cells.every(([x, y]) => around.some(([dx, dy]) => ok(x + dx, y + dy) && i.sheet.visibleFrom({ x: x + dx, y: y + dy }, 2).has(`${x},${y}`)))) bad.push(`${at}：走不到旁邊或看不到`)
          continue
        }
        const doors = ((i.sheet.def.cells ?? []) as Rec[]).filter((m) => m.mark === 'F' && (m.id === h.facility || block!.facilities?.[m.id]?.type === h.facility))
        if (doors.length === 0) bad.push(`${at}：圖上沒有這一間`)
        for (const f of doors) {
          if (!around.some(([dx, dy]) => ok(f.at[0] + dx, f.at[1] + dy))) bad.push(`${at}：門口走不到`)
          const room = facilityRoomDef(k, b, f.id as string)
          if (room && standCells(new Sheet((room.map as unknown as Rec).sheets[0])).length === 0) bad.push(`${at}：室內沒有站位`)
        }
      }
    }
    expect(seen).toBeGreaterThan(300)
    expect(bad).toEqual([])
  })
})
