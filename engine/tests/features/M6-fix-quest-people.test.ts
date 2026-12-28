// M6 收尾修正批・丙（dev/work/M6-fix-review.md 丙組、dev/work/M6-fix-bugs.md）：任務、導演預覽、NPC、創角、夥伴的修正。
import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Feature, Kernel, Report, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, openExt } from '../../src'
import { SINK_ZONE_STEP, directorFeature, directorWarnings, eventRunFeature } from '../../src/features/director'
import { previewScope } from '../../src/features/director/flow'
import { M6_BLOCKS, M6_QUEST, M6_SETUPS, doStep6, makeGame } from '../../src/testkit'
import { FEATURES } from '../../src/features'
import { PRIVATE_ACTION, privateBlock, privateDraft } from '../../src/features/creation'
import { episodePreview, openChannel } from '../../src/features/channel'
import { meetNpc, npcsFeature, setLifeSettings } from '../../src/features/npcs'
import { actNode, boardPosts, convertRequires, questLog, questMarkers, questOrphans, questProblems, seeQuest, storyFlag, windowView } from '../../src/features/quest'

const flagDraft = (g: { state: { location: unknown } }, name: string): ReportDraft => ({
  kind: 'event', action: 'test.flag', location: structuredClone(g.state.location) as never, party: [], timeline: [], changes: [{ op: 'flag', key: storyFlag(name), value: true } as unknown as Change], outcome: { result: 'ok', summary: 'x' },
})

vi.setConfig({ testTimeout: 60_000 })

describe('B115 任務點結果的敘述不出「。。」；換裝到點結束就脫下', () => {
  it('quest_demo 的 gate：換裝到點結束，每一份報告的摘要沒有連續的句號、脫下的那句有', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    g.commit(flagDraft(g, 'oth_tw6_deal'))
    await doStep6(g, 'quest_open', { node: 'gate', at: 'F1' })
    const rs: Report[] = g.commit(actNode(g.k, g.state, '從後巷繞'))
    const all = rs.map((r) => r.outcome.summary)
    expect(all.join('')).toContain('你貼著牆根繞了過去')
    expect(all.join('')).toContain('脫下了')
    for (const t of all) expect(t).not.toContain('。。')
  })
})

describe('B072 start.rogue 查流竄 AI（rogue_ai）', () => {
  const line = (rogue: string) => ({
    id: 'oth_rg_probe', title: '門前', line: 'other', start: { kind: 'rogue', rogue },
    nodes: [{ id: 'a', title: '談', kind: 'story', at: { where: 'block', block: M6_BLOCKS.lane }, success: { complete: true } }],
  })

  it('門町的 rg_tw6_rel 載入得進來；查不到的 id 報「查不到流竄 AI」', () => {
    const { game: g } = M6_SETUPS.evergleam_door()
    expect(questProblems(g.k, line('rg_tw6_rel') as never).filter((x) => x.includes('rogue'))).toEqual([])
    expect(questProblems(g.k, line('npc_tw6_hebo') as never).some((x) => x.includes('查不到流竄 AI npc_tw6_hebo'))).toBe(true)
  })
})

describe('任務日誌：看過、地圖標記的格子、失效進度、視窗離開的原因', () => {
  it('quest.seen：新的條目 seeQuest 之後 new 變 false、seen 變 true；再看一次擋下；沒有這條線擋下', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    const entry = () => questLog(g.k, g.state).flatMap((x) => x.quests).find((q) => q.id === M6_QUEST)!
    expect(entry()).toMatchObject({ new: true, seen: false })
    const rs = g.commit(seeQuest(g.k, g.state, M6_QUEST))
    expect(rs[0]!.action).toBe('quest.seen')
    expect(entry()).toMatchObject({ new: false, seen: true })
    expect(() => seeQuest(g.k, g.state, M6_QUEST)).toThrow(ActionBlocked)
    expect(() => seeQuest(g.k, g.state, 'oth_nothing')).toThrow('找不到這條任務線。')
    // 存進 ext.quest：整份複製一次（存檔的形狀）還是看過
    const copy = structuredClone(g.state.ext.quest) as { log: Array<{ seen?: boolean }> }
    expect(copy.log.every((x) => x.seen === true)).toBe(true)
  })

  it('標記帶 at（地圖、圖、格子座標）：開著的回報點在街區的格子圖上', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    const ms = questMarkers(g.k, g.state, { block: M6_BLOCKS.lane, facility: 'F2' })
    const report = ms.filter((m) => m.role === 'report')
    expect(report.length).toBeGreaterThan(0)
    for (const m of report) {
      expect(m.at).toBeDefined()
      expect(typeof m.at!.map).toBe('string')
      expect(Number.isInteger(m.at!.x) && Number.isInteger(m.at!.y)).toBe(true)
    }
    // 別的街區沒有標記
    expect(questMarkers(g.k, g.state, { block: M6_BLOCKS.cafe }).filter((m) => m.role === 'report')).toEqual([])
  })

  it('questOrphans：失效進度一筆一句的資料（quest、node 或 null、from）', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    expect(questOrphans(g.state)).toEqual([])
    openExt(g.state, 'quest')
    const st = g.state.ext.quest as { orphans: unknown[] }
    st.orphans.push({ from: 'active', quest: 'oth_gone', data: null }, { from: 'done', quest: M6_QUEST, node: 'old', data: { state: 'done' } })
    expect(questOrphans(g.state)).toEqual([{ quest: 'oth_gone', node: null, from: 'active' }, { quest: M6_QUEST, node: 'old', from: 'done' }])
  })

  it('牆報貼文有 block（現在接不接得了的原因；接得了是 null）；原本的街區 id 改叫 pinned', () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const posts = boardPosts(g.k, g.state, { block: M6_BLOCKS.lane })
    for (const p of posts) { expect(p).toHaveProperty('block'); expect(p.block === null || typeof p.block === 'string').toBe(true) }
  })

  it('視窗 leaveBlock：沒有開出去的活動是 null；戰鬥開著是原因句；can_leave 與它一致', async () => {
    const { game: g } = M6_SETUPS.quest_demo()
    await doStep6(g, 'quest_talk')
    g.commit(flagDraft(g, 'oth_tw6_deal'))
    await doStep6(g, 'quest_open', { node: 'gate', at: 'F1' })
    expect(windowView(g.k, g.state)).toMatchObject({ can_leave: true, leaveBlock: null })
    g.commit(actNode(g.k, g.state, '硬闖過去'))
    const v = windowView(g.k, g.state)!
    expect(v.can_leave).toBe(false)
    expect(v.leaveBlock).toBe('這一步已經開出去了，先把它做完。')
  })
})

// ===================================================================================================================
// NPC 的日子與夥伴（ADR 0022 F14）：固定夥伴不會被挖走；同一個人補推多天只離開一次
// ===================================================================================================================

describe('roster_fixed 與 nl_poached：開場夥伴不會被挖走', () => {
  const roster = (s: { ext: Record<string, unknown> }): string[] => (s.ext.test_roster as string[] | undefined) ?? []
  const FEATURE: Feature = {
    id: 'test_fixed_roster',
    install(k: Kernel) {
      for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
      k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: (c, ctx) => roster(ctx.state).includes(c.who) })
      k.conditions.register<{ kind: string; who: string }>({ kind: 'roster_fixed', owner: 'test', validate: () => [], test: (c) => c.who === 'npc_ray' })
      k.conditions.register<{ kind: string; key: string; max?: number }>({ kind: 'loyalty', owner: 'test', validate: () => [], test: (c) => (c.max ?? 100) >= 20 })
      k.changes.register<Change & { who: string }>({
        op: 'roster.leave', owner: 'test',
        validate: (s, c) => (roster(s).includes(c.who) ? [] : [`${c.who} 不在名冊上`]),
        apply: (s, c) => { s.ext.test_roster = roster(s).filter((id) => id !== c.who) },
      })
      k.changes.register<Change & { ids: string[] }>({ op: 'test.roster.set', owner: 'test', validate: () => [], apply: (s, c) => { s.ext.test_roster = [...c.ids] } })
    },
  }
  const person = (id: string, name: string) => ({ id, name, kind: 'citizen', age: 28, wealth: 3, home: { district: 'd_a' }, haunts: [{ district: 'd_a' }] })
  const pack = (): ContentPack => ({
    id: 'fixed_poach',
    content: {
      faction: [{ id: 'f_x', name: '甲幫', short: '甲', class: 'street' }],
      district: [{ id: 'd_a', name: '甲區', grade: 1 }],
      block: [], path: [],
      name_pool: [{ id: 'np', family: ['陸'], given: ['守仁', '曉雯'] }],
      npc_gen: [{ id: 'ng_a', district: 'd_a', citizens: 0, runners: 0, occupations: [], factions: [], names: ['np'] }],
      npc: [person('npc_ray', '雷'), person('npc_xiaomai', '小麥')],
      npc_life_rule: [{ id: 'default', life: { job: { chance: 0, promote_chance: 0 }, injured: { chance: 0 }, arrest: { base: 0, per: 0 }, debt: { chance: 0 }, sink: { chance: 0 }, implant: { chance: 0 } }, roster: { chance: 0 } }],
      // 真資料的寫法（engine/data/world/npc_life.json nl_poached）：忠誠低而且不是固定夥伴；p 改 1 不靠運氣
      npc_life: [{ id: 'nl_poached', p: 1, who: ['npc_ray', 'npc_xiaomai'], requires: [{ kind: 'loyalty', key: '$self', max: 30 }, { kind: 'not', of: { kind: 'roster_fixed', who: '$self' } }], result: { leave: true } }],
    } as unknown as ContentPack['content'],
  })
  const draft = (changes: ReportDraft['changes'], action: string): ReportDraft => ({
    kind: 'action', action, location: { district: 'd_a' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
  })

  it('一個月的日子：固定夥伴一直在名冊上，沒有固定的被挖走（每人只離開一次）', () => {
    const g = makeGame({ features: [FEATURE, npcsFeature], content: [pack()], seed: 7, actors: [], patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' } } }).game
    g.commit(draft([{ op: 'test.roster.set', ids: ['npc_ray', 'npc_xiaomai'] } as Change], 'test.roster'))
    for (const id of ['npc_ray', 'npc_xiaomai']) g.commit(meetNpc(g.k, g.state, id))
    g.commit(setLifeSettings(g.k, g.state, { npcLifeEvery: 1 }))
    g.commit(draft([{ op: 'time', minutes: 30 * 1440 }], 'test.wait'))
    const leaves = g.state.reports.filter((r) => r.action === 'npc.life').flatMap((r) => r.changes.filter((c) => c.op === 'roster.leave').map((c) => (c as Change & { who: string }).who))
    expect(leaves).toEqual(['npc_xiaomai'])
    expect(roster(g.state)).toEqual(['npc_ray'])
  })

  it('真資料：nl_poached 帶 roster_fixed（not、$self），roster 的條件也真的註冊', () => {
    const g = M6_SETUPS.quest_demo().game
    const row = g.k.content.get('npc_life', 'nl_poached') as unknown as { requires?: Array<{ kind: string; of?: { kind: string } }> } | undefined
    expect(row?.requires?.some((c) => c.kind === 'not' && c.of?.kind === 'roster_fixed')).toBe(true)
    expect(g.k.conditions.kinds()).toContain('roster_fixed')
  })
})

// ===================================================================================================================
// 導演：載入警告、登場角色 with、唯讀預覽（director.preview）與 channel 的 episodePreview.events
// ===================================================================================================================

describe('導演（M6 收尾修正批・丙）', () => {
  type Fx = Record<string, unknown>
  const SCOPES = [{ id: 'street', triggers: { enter_block: 1, episode: 0.5 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }, { id: 'channel', triggers: { episode: 0.4 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }, { id: 'net', triggers: { enter_node: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }]
  const SINK: Feature = { id: 'sink_stub', install: (k: Kernel) => k.effects.register({ kind: 'sink', owner: 'sink_stub', ai: false, validate: () => [], toChanges: () => [], describe: () => '沉溺' }) }
  const opt = (id: string, text: string, o: Fx = {}): Fx => ({ id, text, outcomes: { any: [] }, ...o })
  const make = (events: Fx[], features: Feature[] = []) => makeGame({
    features: [directorFeature, eventRunFeature, ...features],
    content: [{ id: 'dir_fix', content: { event_scope: SCOPES, event: events } as unknown as ContentPack['content'] }],
    seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } },
  }).game
  const ev = (id: string, o: Fx = {}): Fx => ({ id, scope: 'street', triggers: ['enter_block'], text: `事件 ${id}。`, options: [opt('o1', '好。')], ...o })

  it('載入警告（不擋載入）：net 範圍沒寫 where；沉溺一次加超過 6', () => {
    const g = make([
      ev('ev_net_open', { scope: 'net', triggers: ['enter_node'] }),
      ev('ev_net_where', { scope: 'net', triggers: ['enter_node'], where: { kind: 'subnet' } }),
      ev('ev_sink_big', { options: [opt('o1', '好。', { outcomes: { any: [{ kind: 'sink', amount: SINK_ZONE_STEP + 1 }] } })] }),
      ev('ev_sink_ok', { options: [opt('o1', '好。', { outcomes: { any: [{ kind: 'sink', amount: SINK_ZONE_STEP }] } })] }),
    ], [SINK])
    const warn = directorWarnings(g.k)
    expect(warn.filter((w) => w.includes('沒寫 where')).map((w) => w.split('：')[0])).toEqual(['event/ev_net_open'])
    expect(warn.filter((w) => w.includes('沉溺')).length).toBe(1)
    expect(warn.some((w) => w.includes('ev_sink_big'))).toBe(true)
  })

  it('director.preview：問的範圍與觸發點現在的機率與候選（權重加起來 100）；沒有的範圍、觸發點是 chance 0；問了不改狀態', () => {
    const g = make([ev('ev_a', { weight: 3 }), ev('ev_b', { weight: 1 })])
    const before = JSON.stringify(g.state)
    const r = previewScope(g.k, g.state, 'street', 'enter_block')
    expect(r.chance).toBe(1)
    expect(r.events.map((e) => [e.id, e.weight_pct])).toEqual([['ev_a', 75], ['ev_b', 25]])
    expect(previewScope(g.k, g.state, 'nothing', 'enter_block')).toEqual({ chance: 0, events: [] })
    expect(previewScope(g.k, g.state, 'street', 'no_point')).toEqual({ chance: 0, events: [] })
    expect(JSON.stringify(g.state)).toBe(before)
    // 掛點也回答（別的功能用字串名字問）
    const asked = (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ result: unknown }>).call(g.k.hooks, 'director.preview', { state: g.state, scope: 'street', point: 'enter_block' })
    expect(asked.some((a) => (a.result as { chance?: number } | undefined)?.chance === 1)).toBe(true)
  })

  it('director.preview 的 where：寫了 where 的事件只在對得上的時候算進候選', () => {
    const g = make([ev('ev_any', { scope: 'channel', triggers: ['episode'] }), ev('ev_show', { scope: 'channel', triggers: ['episode'], where: { show: 'sh_x' } })])
    expect(previewScope(g.k, g.state, 'channel', 'episode', { show: 'sh_x' }).events.map((e) => e.id).sort()).toEqual(['ev_any', 'ev_show'])
    expect(previewScope(g.k, g.state, 'channel', 'episode', { show: 'sh_y' }).events.map((e) => e.id)).toEqual(['ev_any'])
  })

  it('登場角色 { trigger: "with" }：director.cast 拿到觸發點的 tokens，帶的人在 state.actors 裡才由導演回答', () => {
    const g = make([])
    g.state.actors.npc_mate = { ...structuredClone(g.state.actors[g.state.pc!]!), id: 'npc_mate', name: '夥伴', role: 'companion' } as never
    const ask = (tokens: Record<string, string>) => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: unknown }>).call(g.k.hooks, 'director.cast', { state: g.state, spec: { role: 'a', trigger: 'with' }, tokens }).filter((x) => x.result !== undefined && x.result !== null)
    expect(ask({ with: 'npc_mate' }).map((x) => x.result)).toEqual([{ actor: 'npc_mate' }])
    expect(ask({ with: 'npc_nobody' })).toEqual([])
    expect(ask({})).toEqual([])
  })

  it('cast.trigger 只收 with：寫別的值載入就擋', () => {
    expect(() => make([ev('ev_cast', { cast: [{ role: 'a', trigger: 'else' }] })])).toThrow(ContentError)
  })
})

describe('channel 的 episodePreview.events（問導演的 director.preview）', () => {
  const EVENTS = [
    { id: 'ev_ch_a', scope: 'channel', triggers: ['episode'], weight: 5, name: '突發', text: '開播前出了點事。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
    { id: 'ev_ch_b', scope: 'channel', triggers: ['episode'], weight: 3, where: { show: 'talk' }, text: '雜談專屬。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
    { id: 'ev_ch_c', scope: 'channel', triggers: ['episode'], weight: 2, where: { show: 'concert' }, text: '公演專屬。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }] },
  ]
  const mk = () => {
    const pack = { id: 'ch_prev', content: { event_scope: [{ id: 'channel', triggers: { episode: 0.4 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }], event: EVENTS } } as unknown as ContentPack
    const g = makeGame({ features: Object.values(FEATURES), content: [pack], seed: 5 }).game
    g.commit(openChannel(g.k, g.state, '測試頻道'))
    return g
  }

  it('events 是 { id, name, chance }：chance ＝ 範圍機率 × 權重比（百分比）；where 對不上的事件不算在候選裡；名字沒有就用文字', () => {
    const g = mk()
    const pv = episodePreview(g.k, g.state, { show: 'talk', materials: [] })
    expect(pv.events).toEqual([{ id: 'ev_ch_a', name: '突發', chance: 25 }, { id: 'ev_ch_b', name: '雜談專屬。', chance: 15 }])
    const other = episodePreview(g.k, g.state, { show: 'concert', materials: [] })
    expect(other.events.map((e) => e.id)).toEqual(['ev_ch_a', 'ev_ch_c'])
  })

  it('沒有選節目時 events 是空陣列；問了不改狀態', () => {
    const g = mk()
    const before = JSON.stringify(g.state)
    expect(episodePreview(g.k, g.state, { show: '', materials: [] }).events).toEqual([])
    episodePreview(g.k, g.state, { show: 'talk', materials: [] })
    expect(JSON.stringify(g.state)).toBe(before)
  })
})

describe('任務條件的白話、載入檢查（alt／goes／failed／combat.map）', () => {
  const base = () => {
    const { game: g } = M6_SETUPS.quest_demo()
    return g
  }
  const node = (o: Record<string, unknown>) => ({ id: 'a', title: '點', kind: 'story', at: { where: 'block', block: M6_BLOCKS.lane }, success: { complete: true }, ...o })
  const entry = (nodes: unknown[], o: Record<string, unknown> = {}) => ({ id: 'oth_load_probe', title: '載入', line: 'other', start: { kind: 'block', block: M6_BLOCKS.lane }, nodes, ...o })

  it('旗標與計數器條件給白話（text）：不露出內部的 story:、oth_ 前綴', () => {
    const g = base()
    const r = convertRequires(g.k, { flags: ['oth_tw6_key'], counters: { truth: { min: 1 } } }, { refs: false })
    expect(r.problems).toEqual([])
    const texts = r.conditions.map((c) => (c as { text?: string }).text ?? '')
    expect(texts.every((t) => t.length > 0 && t.length <= 80)).toBe(true)
    for (const t of texts) expect(t).not.toMatch(/story:|oth_|fd_/)
  })

  it('alt：選項的 goes 只能是 alt、而且要寫了 alt；check.alt_on 要是 critical／fumble 而且要寫了 alt', () => {
    const g = base()
    const probs = (n: Record<string, unknown>) => questProblems(g.k, entry([n]) as never)
    const opt = (o: Record<string, unknown>) => node({ kind: 'choice', success: undefined, options: [{ label: '甲', success: { complete: true }, ...o }, { label: '乙', success: {} }] })
    expect(probs(opt({ goes: 'alt', alt: { set_flags: ['oth_x'] } })).filter((x) => x.includes('goes'))).toEqual([])
    expect(probs(opt({ goes: 'alt' })).some((x) => x.includes('goes：寫了 alt 才導得過去'))).toBe(true)
    expect(probs(opt({ goes: 'else', alt: {} })).some((x) => x.includes('goes：只能是 alt'))).toBe(true)
    const chk = (alt_on: unknown, alt?: unknown) => node({ kind: 'check', check: { attr: 'charm', skill: 'negotiate', dc: 10, alt_on }, success: { complete: true }, ...(alt ? { alt } : {}) })
    expect(probs(chk('critical', { set_flags: ['oth_y'] })).filter((x) => x.includes('alt_on'))).toEqual([])
    expect(probs(chk('critical')).some((x) => x.includes('alt_on：寫了 alt 才導得過去'))).toBe(true)
    expect(probs(chk('success', {})).some((x) => x.includes('alt_on：要是 critical 或 fumble'))).toBe(true)
  })

  it('結局的 failed 要是布爾；combat.map 查得到才過', () => {
    const g = base()
    const n = node({ success: { complete: 'lost' } })
    expect(questProblems(g.k, entry([n], { endings: [{ id: 'lost', failed: true }] }) as never).filter((x) => x.includes('failed'))).toEqual([])
    expect(questProblems(g.k, entry([n], { endings: [{ id: 'lost', failed: 'yes' }] }) as never).some((x) => x.includes('endings[0].failed：要是 true 或 false'))).toBe(true)
    const fight = (map: string) => node({ kind: 'combat', combat: { foes: [{ en: 'en_tw_mook' }], map } })
    expect(questProblems(g.k, entry([fight('map_nowhere')]) as never).some((x) => x.includes('combat.map：查不到場地 map_nowhere'))).toBe(true)
  })
})

describe('好感度模板上限（F4）：玩家要求不夾值時也套，被夾住時有提醒', () => {
  it('affinity 量表登記 ceilAtFloor，提醒句帶人名與停住的值', () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const def = g.k.meters.get('affinity')!
    expect(def.ceilAtFloor).toBe(true)
    const note = def.ceilNotice!(g.state, 'npc_tw6_hebo', 20)
    expect(note).toContain('20')
    expect(note).toContain('停在')
  })
})

describe('創角：建角之後改私處（privateDraft）與舊格式的鍵', () => {
  it('privateDraft：照 privateBlock 檢查、寫進 actor.ext.profile.look.private；其他部位不動；清掉給 null', () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const pc = g.state.pc!
    g.state.actors[pc]!.gender = 'female'
    g.state.actors[pc]!.ext.profile = { look: { hair: '黑色短髮' } }
    const rs = g.commit(privateDraft(g.k, g.state, pc, { vulva: { size: '中', shape: '花瓣狀' }, detail: '自然', text: '一顆小痣' }))
    expect(rs[0]!.action).toBe(PRIVATE_ACTION)
    const look = (g.state.actors[pc]!.ext.profile as { look: Record<string, unknown> }).look
    expect(look.hair).toBe('黑色短髮')
    expect(look.private).toEqual({ vulva: { size: '中', shape: '花瓣狀' }, detail: '自然', text: '一顆小痣' })
    g.commit(privateDraft(g.k, g.state, pc, null))
    expect((g.state.actors[pc]!.ext.profile as { look: Record<string, unknown> }).look.private).toBeUndefined()
  })

  it('privateDraft 擋下：性別沒有那一組、沒有外觀資料、找不到人；超長的補充截斷並提醒', () => {
    const { game: g } = M6_SETUPS.quest_demo()
    const pc = g.state.pc!
    g.state.actors[pc]!.gender = 'female'
    g.state.actors[pc]!.ext.profile = { look: {} }
    expect(() => privateDraft(g.k, g.state, pc, { penis: { size: '大' } })).toThrow(ActionBlocked)
    expect(() => privateDraft(g.k, g.state, 'nobody', {})).toThrow('找不到這個角色。')
    delete g.state.actors[pc]!.ext.profile
    expect(() => privateDraft(g.k, g.state, pc, { detail: '自然' })).toThrow('這個角色沒有外觀的資料，不能改私處。')
    g.state.actors[pc]!.ext.profile = { look: {} }
    const d = privateDraft(g.k, g.state, pc, { text: '長'.repeat(200) })
    expect(d.clamps?.length).toBeGreaterThan(0)
  })

  it('B093：舊格式（有 options）夾帶別的鍵整份擋下，原因寫出多的鍵', () => {
    expect(privateBlock({ options: ['自然'], text: '', penis: { size: '大' } }, 'female')).toBe('私處沒有「penis」這個欄位。')
    expect(privateBlock({ options: ['自然'], text: '' }, 'female')).toBeNull()
  })
})
