// 驗收測試：0cs-3E 系列的編輯器與檢查工具（engine/src/studio/world/series.ts）。
// 工單：dev/work/0cs-3-series.md「3E」與「介面（0cs 第 0 波定）」第 7 點；SERIES 第 9 節、DATA 第 20 節。
// 不變式 3683：系列的編輯器工具只讀、只報，不改任何內容（listSeries、seriesMembers、seriesFlags 不改傳進來的世界；exportSeries 回傳複製品）。
// 小的世界用測試自帶的手寫假資料（一個委託系列「帳本」加一條任務線）；讀正式包的版本在 engine/tests/pending/0cs-3-series.pack.test.ts 的「3E」那一組（等 3C 進包）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, WorldContext, WorldPack } from '../../src'
import { buildUsage, buildView, checkWorld, exportSeries, listSeries, packToJson, parsePackJson, seriesFlags, seriesMembers, usageOf } from '../../src'
import { FIELD_TABLES } from '../../data/schemas'
import { seriesFeature } from '../../src/features/series'

type Rec = Record<string, unknown>

// ---- 假世界：只有 series 功能與幾個空殼的內容種類（任務線、委託、事件、線索、中間人；NPC 是核心的種類） ----

const SHELL_KINDS = ['quest', 'commission', 'event', 'lead', 'fixer'] as const
const SHELL: Feature = {
  id: 'series_studio_shell',
  install(k) {
    for (const kind of SHELL_KINDS) k.content.defineKind({ kind, owner: 'series_studio_shell', validate: () => [] })
  },
}
const FEATURES: Feature[] = [SHELL, seriesFeature]

const flag = (key: string): Rec => ({ kind: 'flag', key, value: true })
const reads = (key: string): Rec => ({ kind: 'flag', key })

const LEDGER: Rec = {
  id: 'ledger', name: '帳本', kind: 'commission_series',
  journal: { title: '帳本', summary: '一本帳引出來的幾件事。' },
  members: [
    { type: 'commission', id: 'c_one', issuer: { fixer: 'fx_lu' }, on_done: [flag('s:ledger:one_done')], on_fail: [flag('s:ledger:one_failed')] },
    { type: 'event', id: 'e_dock' },
    { type: 'lead', id: 'l_where' },
    { type: 'commission', id: 'c_two', issuer: { fixer: 'fx_lu' }, requires: reads('s:ledger:warehouse_known'), on_done: [flag('s:ledger:raid_done')] },
    { type: 'commission', id: 'c_three', issuer: { npc: 'npc_vendor' } },
  ],
  sections: [{ title: '第一段', members: ['c_one', 'l_where', 'e_dock'] }, { title: '第二段', members: ['c_two'] }],
  done_when: reads('s:ledger:raid_done'),
}
const BASE_ENTRIES: Record<string, Rec[]> = {
  series: [LEDGER],
  commission: [
    { id: 'c_one', name: '偷帳本', series: 'ledger' },
    { id: 'c_two', name: '清空倉庫', series: 'ledger' },
    { id: 'c_three', name: '攤主託的事', series: 'ledger' },
    { id: 'c_q', name: '線上的那件', series: 'fx_q' },
    { id: 'c_other', name: '別的委託' },
  ],
  event: [
    // 讀 one_done；寫 carrier_asked（沒有人讀）與 hallway（外面的事件會讀）
    { id: 'e_dock', title: '碼頭上的人', requires: { flags_any: ['s:ledger:one_done', 's:ledger:one_failed'] }, outcomes: { set_flags: ['s:ledger:carrier_asked', 's:ledger:hallway'] } },
    // 系列以外的事件：讀系列的旗標、寫別的旗標
    { id: 'e_outside', title: '外面的事件', requires: { flags: ['s:ledger:hallway'] }, outcomes: { set_flags: ['s:ledger:one_failed'] } },
  ],
  lead: [
    // 讀 carrier_asked 或 one_done；得知時寫 warehouse_known；過期時寫 nobody_reads
    { id: 'l_where', hint: '倉庫在哪。', requires: { flags_any: ['s:ledger:carrier_asked', 's:ledger:one_done'] }, on_known: { set_flags: ['s:ledger:warehouse_known'] }, on_expire: { set_flags: ['s:ledger:nobody_reads'] } },
  ],
  quest: [{ id: 'fx_q', title: '測試線', summary: '一條測試用的線。', line: 'fixer', nodes: [{ id: 'a', title: '第一步', success: { set_flags: ['fx_q_a'] } }] }],
  fixer: [{ id: 'fx_lu', name: '陸伯' }],
  npc: [{ id: 'npc_vendor', name: '攤主' }],
}
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const baseWith = (patch: (c: Record<string, Rec[]>) => void): ContentPack => {
  const content = clone(BASE_ENTRIES)
  patch(content)
  return { id: 'base', content } as unknown as ContentPack
}
const ctxOf = (base: ContentPack = baseWith(() => {}), packs: WorldPack[] = []): WorldContext => ({
  tables: { series: FIELD_TABLES.series }, features: FEATURES, builtin: [base], packs,
})

// ---- listSeries／seriesMembers ----

describe('listSeries：資料寫的系列與任務線推出來的故事系列', () => {
  it('資料的在前（照 id）、推出來的在後；成員數與引用不存在的數', () => {
    const rows = listSeries(ctxOf())
    expect(rows.map((r) => [r.id, r.kind, r.derived, r.members, r.missing])).toEqual([
      ['ledger', 'commission_series', false, 5, 0],
      ['fx_q', 'story', true, 2, 0],
    ])
    expect(rows[0]!.name).toBe('帳本')
    expect(rows[1]!.name).toBe('測試線')
  })

  it('資料裡寫了同 id 的系列以資料為準（故事系列加分段）；line 是 legend 的是傳奇', () => {
    const base = baseWith((c) => {
      c.series!.push({ id: 'fx_q', name: '測試線（資料）', kind: 'story', members: [{ type: 'quest', id: 'fx_q' }] })
      c.quest!.push({ id: 'fx_l', title: '傳說', summary: '傳說線。', line: 'legend', nodes: [] })
    })
    const rows = listSeries(ctxOf(base))
    expect(rows.map((r) => [r.id, r.kind, r.derived])).toEqual([['fx_q', 'story', false], ['ledger', 'commission_series', false], ['fx_l', 'legend', true]])
    expect(rows[0]!.name).toBe('測試線（資料）')
    expect(rows[0]!.members).toBe(1)
  })

  it('沒有 series 這個種類的世界也行（只有任務線）', () => {
    const base = baseWith((c) => void delete c.series)
    expect(listSeries(ctxOf(base)).map((r) => r.id)).toEqual(['fx_q'])
  })
})

describe('seriesMembers：成員清單依分段排好', () => {
  it('分段的順序、段內的順序；沒分到段的接在最後；每個成員有顯示名、包與發出人', () => {
    const m = seriesMembers(ctxOf(), 'ledger')!
    expect(m.sections.map((s) => [s.title, s.members.map((x) => x.id)])).toEqual([
      ['第一段', ['c_one', 'l_where', 'e_dock']], ['第二段', ['c_two']], [null, ['c_three']],
    ])
    expect(m.members.map((x) => x.id)).toEqual(['c_one', 'l_where', 'e_dock', 'c_two', 'c_three'])
    const one = m.members[0]!
    expect(one).toMatchObject({ type: 'commission', id: 'c_one', name: '偷帳本', exists: true, pack: 'base', section: '第一段', issuer: { fixer: 'fx_lu' } })
    expect(m.members[2]).toMatchObject({ type: 'event', name: '碼頭上的人' })
    expect(m.members[4]).toMatchObject({ section: null, issuer: { npc: 'npc_vendor' } })
  })

  it('成員不存在：exists 是 false、名字是 id；成員被玩家的包拿掉也一樣', () => {
    const player: WorldPack = { format: 'cpp-worldpack', id: 'mine', name: '我的', version: 1, role: 'player', content: {}, remove: { lead: ['l_where'] } } as unknown as WorldPack
    const m = seriesMembers(ctxOf(undefined, [player]), 'ledger')!
    const lead = m.members.find((x) => x.id === 'l_where')!
    expect(lead).toMatchObject({ exists: false, name: 'l_where', pack: null })
    expect(listSeries(ctxOf(undefined, [player]))[0]!.missing).toBe(1)
  })

  it('玩家的包蓋掉成員：顯示名與包照生效的那一筆', () => {
    const player: WorldPack = { format: 'cpp-worldpack', id: 'mine', name: '我的', version: 1, role: 'player', content: { commission: [{ id: 'c_one', name: '偷帳本（改）', series: 'ledger' }] } } as unknown as WorldPack
    const m = seriesMembers(ctxOf(undefined, [player]), 'ledger')!
    expect(m.members[0]).toMatchObject({ name: '偷帳本（改）', pack: 'mine' })
  })

  it('故事系列：成員是那條線與 series 等於它的委託；沒有的系列回 null', () => {
    const m = seriesMembers(ctxOf(), 'fx_q')!
    expect(m).toMatchObject({ derived: true, kind: 'story', name: '測試線' })
    expect(m.members.map((x) => `${x.type}/${x.id}`)).toEqual(['quest/fx_q', 'commission/c_q'])
    expect(seriesMembers(ctxOf(), 'nope')).toBeNull()
  })
})

// ---- seriesFlags ----

describe('seriesFlags：依系列列出旗標的讀寫', () => {
  const r = seriesFlags(ctxOf(), 'ledger')!
  const flagOf = (name: string) => r.flags.find((f) => f.name === name)!
  const where = (list: Array<{ kind: string; id: string; path: string }>): string[] => list.map((x) => `${x.kind}/${x.id}`).sort()

  it('列出系列自己的條件與效果（members 的 requires、on_done、on_fail，done_when）與成員內容的讀寫', () => {
    expect(r.flags.map((f) => f.name)).toEqual([
      's:ledger:carrier_asked', 's:ledger:hallway', 's:ledger:nobody_reads', 's:ledger:one_done', 's:ledger:one_failed', 's:ledger:raid_done', 's:ledger:warehouse_known',
    ])
    const done = flagOf('s:ledger:one_done')
    expect(where(done.writers)).toEqual(['series/ledger'])
    expect(done.writers[0]!.path).toBe('members[0].on_done[0]')
    expect(where(done.readers)).toEqual(['event/e_dock', 'lead/l_where'])
    // done_when 也算讀（只被 done_when 讀的 raid_done 不是孤兒）
    const raid = flagOf('s:ledger:raid_done')
    expect(raid.readers.map((x) => x.path)).toEqual(['done_when.key'])
    expect(raid.writers.map((x) => x.path)).toEqual(['members[3].on_done[0]'])
    // 成員的 requires 讀、內容的 on_known 寫
    expect(where(flagOf('s:ledger:warehouse_known').readers)).toEqual(['series/ledger'])
    expect(flagOf('s:ledger:warehouse_known').readers[0]!.path).toBe('members[3].requires.key')
    expect(where(flagOf('s:ledger:warehouse_known').writers)).toEqual(['lead/l_where'])
  })

  it('系列以外的內容讀寫它的地方列在 outside（不算在系列的讀寫裡）', () => {
    const hall = flagOf('s:ledger:hallway')
    expect(where(hall.writers)).toEqual(['event/e_dock'])
    expect(hall.readers).toEqual([])
    expect(where(hall.outside.readers)).toEqual(['event/e_outside'])
    expect(where(flagOf('s:ledger:one_failed').outside.writers)).toEqual(['event/e_outside'])
  })

  it('孤兒：寫了沒人讀（整個世界都沒有），讀了沒人寫；系列以外有人讀、有人寫的不算', () => {
    // carrier_asked：事件寫、線索讀（有人讀）；hallway：外面的事件讀（有人讀）；nobody_reads：線索過期寫、沒人讀
    expect(r.orphans.writtenNoReader).toEqual(['s:ledger:nobody_reads'])
    expect(r.orphans.readNoWriter).toEqual([])
    expect(r.missing).toEqual([])
  })

  it('讀了沒人寫：拿掉寫它的成員之後出現；外面的內容寫它就不算孤兒', () => {
    const noWriter = baseWith((c) => {
      c.event![0]!.outcomes = { set_flags: ['s:ledger:hallway'] }
    })
    expect(seriesFlags(ctxOf(noWriter), 'ledger')!.orphans.readNoWriter).toEqual(['s:ledger:carrier_asked'])
    const outsideWrites = baseWith((c) => {
      c.event![0]!.outcomes = { set_flags: ['s:ledger:hallway'] }
      c.event![1]!.outcomes = { set_flags: ['s:ledger:carrier_asked'] }
    })
    expect(seriesFlags(ctxOf(outsideWrites), 'ledger')!.orphans.readNoWriter).toEqual([])
  })

  it('引用不存在的成員：missing 列出 <type>/<id>（照成員的順序）；不存在的成員不算讀寫', () => {
    const base = baseWith((c) => {
      c.event = c.event!.filter((e) => e.id !== 'e_dock')
      c.lead = []
    })
    const m = seriesFlags(ctxOf(base), 'ledger')!
    expect(m.missing).toEqual(['event/e_dock', 'lead/l_where'])
    expect(m.flags.map((f) => f.name)).not.toContain('s:ledger:carrier_asked')
  })

  it('系列不存在回 null；任務線推出來的故事系列也能查（成員是那條線與它的委託）', () => {
    expect(seriesFlags(ctxOf(), 'nope')).toBeNull()
    const q = seriesFlags(ctxOf(), 'fx_q')!
    expect(q.flags.map((f) => f.name)).toEqual(['fx_q_a'])
    expect(q.orphans).toEqual({ readNoWriter: [], writtenNoReader: ['fx_q_a'] })
    expect(q.missing).toEqual([])
  })

  it('玩家的包寫的內容也算（疊完生效的那一筆）', () => {
    const player: WorldPack = {
      format: 'cpp-worldpack', id: 'mine', name: '我的', version: 1, role: 'player',
      content: { event: [{ id: 'e_mine', title: '我加的', requires: { flags: ['s:ledger:nobody_reads'] } }] },
    } as unknown as WorldPack
    const m = seriesFlags(ctxOf(undefined, [player]), 'ledger')!
    expect(m.orphans.writtenNoReader).toEqual([])
    expect(m.flags.find((f) => f.name === 's:ledger:nobody_reads')!.outside.readers.map((x) => x.id)).toEqual(['e_mine'])
  })
})

describe('用在哪：系列的 visible_when、done_when 算條件（讀）', () => {
  it('usageOf 的 reads 列得出 done_when 與 visible_when 的旗標', () => {
    const base = baseWith((c) => void (c.series![0]!.visible_when = reads('s:ledger:seen_it')))
    const c = ctxOf(base)
    const idx = buildUsage(buildView(c), c.tables)
    const u = usageOf(idx, 'series', 'ledger')!
    expect(u.reads.flags.find((f) => f.name === 's:ledger:raid_done')!.paths).toContain('done_when.key')
    expect(u.reads.flags.find((f) => f.name === 's:ledger:seen_it')!.paths).toEqual(['visible_when.key'])
  })
})

// ---- exportSeries ----

describe('exportSeries：系列本身加成員的內容', () => {
  it('一個玩家的包：series 一筆、成員的內容照原樣（含世界包的格式）；不帶不是成員的內容', () => {
    const pack = exportSeries(ctxOf(), 'ledger')!
    expect(pack).toMatchObject({ format: 'cpp-worldpack', id: 'series_ledger', name: '系列：帳本', version: 1, role: 'player' })
    expect(Object.keys(pack.content).sort()).toEqual(['commission', 'event', 'lead', 'series'])
    expect(pack.content.series).toEqual([LEDGER])
    expect(pack.content.commission!.map((e) => e.id)).toEqual(['c_one', 'c_two', 'c_three'])
    expect(pack.content.event!.map((e) => e.id)).toEqual(['e_dock'])
    expect(pack.content.lead!.map((e) => e.id)).toEqual(['l_where'])
    // 複製品：改它不動世界
    pack.content.series![0]!.name = '被改了'
    expect(exportSeries(ctxOf(), 'ledger')!.content.series![0]!.name).toBe('帳本')
  })

  it('疊在規則包與基本世界上檢查：這個包 0 個錯誤', () => {
    const c0 = ctxOf()
    const pack = exportSeries(c0, 'ledger')!
    const c = checkWorld({ ...c0, packs: [pack] })
    expect(c.loadError).toBeUndefined()
    expect(c.problems.filter((p) => p.pack === pack.id && p.level === 'error')).toEqual([])
    expect(c.packs.find((r) => r.id === pack.id)).toMatchObject({ status: 'ok', entries: 6 })
  })

  it('匯出再匯入：JSON 來回一樣；匯入後的包照樣 0 個錯誤', () => {
    const c0 = ctxOf()
    const pack = exportSeries(c0, 'ledger')!
    const back = parsePackJson(packToJson(pack))
    expect(back.ok).toBe(true)
    expect(back.pack!.content).toEqual(pack.content)
    expect(checkWorld({ ...c0, packs: [back.pack!] }).problems.filter((p) => p.level === 'error')).toEqual([])
  })

  it('疊在只有成員以外東西的世界：成員的內容是包帶來的（中間人、NPC 要世界裡有）', () => {
    const pack = exportSeries(ctxOf(), 'ledger')!
    const bare = baseWith((c) => {
      c.series = []
      c.commission = []
      c.event = []
      c.lead = []
    })
    const c = checkWorld({ ...ctxOf(bare), packs: [pack] })
    expect(c.problems.filter((p) => p.level === 'error')).toEqual([])
    // 沒有中間人：引用不存在，這個包的系列那一筆被擋下（載入檢查）
    const noFixer = baseWith((c2) => {
      c2.series = []
      c2.commission = []
      c2.event = []
      c2.lead = []
      c2.fixer = []
    })
    const bad = checkWorld({ ...ctxOf(noFixer), packs: [pack] })
    expect(bad.problems.some((p) => p.pack === pack.id && p.level === 'error' && /fx_lu/.test(p.msg))).toBe(true)
  })

  it('缺的成員略過；任務線推出來的故事系列沒有 series 那一筆；沒有的系列回 null', () => {
    const base = baseWith((c) => void (c.lead = []))
    const p = exportSeries(ctxOf(base), 'ledger')!
    expect(p.content.lead).toBeUndefined()
    expect(p.content.commission).toHaveLength(3)
    const q = exportSeries(ctxOf(), 'fx_q')!
    expect(q.id).toBe('series_fx_q')
    expect(q.content.series).toBeUndefined()
    expect(q.content.quest!.map((e) => e.id)).toEqual(['fx_q'])
    expect(q.content.commission!.map((e) => e.id)).toEqual(['c_q'])
    expect(exportSeries(ctxOf(), 'nope')).toBeNull()
  })

  it('不變式 4894（SD-3）：帶上用到的新人物（登場、親密度的鍵、發包的人、新人物認識的新人物），照原樣；內建的人物、沒用到的新人物不帶', () => {
    const maiden = { id: 'npc_wakana', name: '若菜', age: 26, kind: 'runner', background: '玩家寫的，原樣。', knows: [{ npc: 'npc_cousin', rel: '表妹' }] }
    const mine = {
      format: 'cpp-worldpack', id: 'mine', name: '我的', version: 1, role: 'player',
      content: {
        npc: [maiden, { id: 'npc_cousin', name: '表妹' }, { id: 'npc_reward', name: '收信的人' }, { id: 'npc_boss', name: '老闆' }, { id: 'npc_unused', name: '路人' }, { id: 'npc_vendor', name: '改過的攤主' }],
        event: [{ id: 'e_new', title: '冒煙的引擎', cast: [{ role: 'a', npc: 'npc_wakana' }], outcomes: { affinity: { npc_reward: 2 } } }],
        series: [{ id: 's_new', name: '若菜與失蹤的船', kind: 'life', journal: { title: '船', summary: '一艘船。' }, members: [{ type: 'event', id: 'e_new' }, { type: 'commission', id: 'c_three', issuer: { npc: 'npc_boss' } }, { type: 'commission', id: 'c_two', issuer: { npc: 'npc_vendor' } }] }],
      },
    } as unknown as WorldPack
    const world = ctxOf(baseWith(() => {}), [mine])
    const before = JSON.stringify(mine)
    const pack = exportSeries(world, 's_new')!
    expect(pack.content.npc!.map((e) => e.id)).toEqual(['npc_wakana', 'npc_cousin', 'npc_reward', 'npc_boss'])
    expect(pack.content.npc![0]).toEqual(maiden)
    expect(JSON.stringify(mine)).toBe(before)
    // 給別人的世界（沒有我的包）疊：0 個錯誤
    expect(checkWorld({ ...ctxOf(), packs: [pack] }).problems.filter((p) => p.pack === pack.id && p.level === 'error')).toEqual([])
    // 只用內建人物的系列：沒有 npc 這一種
    expect(exportSeries(world, 'ledger')!.content.npc).toBeUndefined()
  })
})
