// M7-core-pack：世界包的格式、疊法、逐筆剔除、來源索引、載入報告、存檔記下用了哪些包（dev/work/M7-core-pack.md；dev/adr/0024 D2、D10；DATA 第 15 節）。
// 內容用測試自帶的最小假資料：四個內容種類（物品、人物、引用物品的配方、在 ready 才查人物的委託）與一張規則表。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel } from '../../src'
import {
  CONTENT_FORMAT, ContentError, Game, NEEDS_NEWER, NOTHING_APPLIED, Probe, SAVE_VERSION, createKernel, isWorldPack, manifestProblems, packOpCount, parseProblem, problemOf,
  readyFeatures, sanitizePackRefs, unpackSave,
} from '../../src'
import { questFeature, questOrphans } from '../../src/features/quest'
import { makeGame, makePack, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>
const OWNER = 'pack_test'
const text = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0

/** 四個內容種類與一張規則表。t_recipe 用 refs 引用物品；t_job 在 ready 才查人物（訊息照「t_job/<id>：」），boom 是一句歸屬不了的錯。 */
const KINDS: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: 't_item', owner: OWNER, validate: (e) => (text(e.name) ? [] : ['name 要是不空的文字']) })
    k.content.defineKind({ kind: 't_char', owner: OWNER, validate: (e) => (text(e.name) ? [] : ['name 要是不空的文字']) })
    k.content.defineKind<{ id: string; item: string }>({
      kind: 't_recipe', owner: OWNER, validate: (e) => (text(e.item) ? [] : ['item 要是物品的 id']), refs: (e) => [['t_item', e.item]],
    })
    k.content.defineKind({ kind: 't_rule', owner: OWNER, overridable: true, validate: (e) => (typeof e.mult === 'number' ? [] : ['mult 要是數字']) })
    k.content.defineKind({ kind: 't_job', owner: OWNER, overridable: true, validate: (e) => (text(e.npc) ? [] : ['npc 要是人物的 id']) })
  },
  ready(k) {
    const p: string[] = []
    for (const job of k.content.list<{ id: string; npc: string; boom?: boolean }>('t_job')) {
      if (!k.content.has('t_char', job.npc)) p.push(`t_job/${job.id}：npc ${job.npc} 不存在`)
      if (job.boom) p.push('委託的整體檢查不過（沒有指名是哪一筆）')
    }
    if (p.length) throw new ContentError(p)
  },
}

const base = (): ContentPack => ({
  id: 'core',
  content: {
    t_item: [{ id: 'it_a', name: '甲' }, { id: 'it_b', name: '乙' }],
    t_char: [{ id: 'c_base', name: '基', age: 30 }],
    t_recipe: [{ id: 'rc_a', item: 'it_a' }],
    t_rule: [{ id: 'default', mult: 1 }],
    t_job: [{ id: 'j_base', npc: 'c_base' }],
  },
})

const game = (packs: unknown[], o: { content?: ContentPack[]; probe?: Probe; features?: Feature[] } = {}): Game =>
  new Game({ features: o.features ?? [KINDS], content: o.content ?? [base()], packs, ...(o.probe ? { probe: o.probe } : {}) })
const row = (g: Game, id: string) => g.loadReport.packs.find((p) => p.id === id)!
const p = (id: string, content: Rec = {}, extra: Rec = {}) => makePack('player', content as Record<string, unknown[]>, { id, ...extra })

// ===================================================================================================================
describe('格式（第 1 項）', () => {
  it('manifest 的每一種錯誤各一句；合格的是空的；isWorldPack 只認合格的', () => {
    const ok = p('my_pack')
    expect(manifestProblems(ok)).toEqual([])
    expect(isWorldPack(ok)).toBe(true)
    expect(isWorldPack({ id: 'core', content: {} })).toBe(false)
    expect(CONTENT_FORMAT).toBe(1)
    const cases: Array<[Rec | unknown, RegExp]> = [
      [null, /世界包要是一個物件/],
      [{ ...ok, format: 'other' }, /format 要是 cpp-worldpack/],
      [{ ...ok, id: 'Bad-Id' }, /id 要是小寫英文、數字與底線/],
      [{ ...ok, id: 'a.b' }, /id 要是小寫英文、數字與底線/],
      [{ ...ok, id: 'base' }, /保留給內建的包/],
      [{ ...ok, name: ' ' }, /name 要是不空的文字/],
      [{ ...ok, version: 0 }, /version 要是正整數/],
      [{ ...ok, version: 1.5 }, /version 要是正整數/],
      [{ ...ok, role: 'mod' }, /role 要是 rules、base、player 之一/],
      [{ ...ok, author: 3 }, /author 要是文字/],
      [{ ...ok, adult: 'yes' }, /adult 要是 true 或 false/],
      [{ ...ok, needs: [] }, /needs 要是/],
      [{ ...ok, needs: { format: 0 } }, /needs\.format 要是正整數/],
      [{ ...ok, needs: { packs: ['Base'] } }, /needs\.packs 要是包 id 的陣列/],
      [{ ...ok, content: undefined }, /content 要是/],
      [{ ...ok, content: { t_item: {} } }, /content\.t_item 要是一個陣列/],
      [{ ...ok, remove: [] }, /remove 要是/],
      [{ ...ok, remove: { t_item: ['ok', 'Not Ok'] } }, /remove\.t_item 要是 id 的陣列/],
    ]
    for (const [raw, re] of cases) {
      const probs = manifestProblems(raw)
      expect(probs.some((m) => re.test(m)), `${JSON.stringify(raw)} → ${probs.join(' / ')}`).toBe(true)
      expect(isWorldPack(raw)).toBe(false)
    }
    // 內建的包可以用保留的 id
    expect(manifestProblems(makePack('base', {}))).toEqual([])
  })

  it('manifest 錯的、角色不是 player 的、id 重複的：整包 rejected，原因句對；其餘的包照套', () => {
    const g = game([
      { ...p('broken'), version: 0 },
      makePack('rules', {}, { id: 'not_player' }),
      p('dup', { t_item: [{ id: 'it_dup1', name: '一' }] }),
      p('dup', { t_item: [{ id: 'it_dup2', name: '二' }] }),
      p('core'),
      p('fine', { t_item: [{ id: 'it_new', name: '新' }] }),
    ])
    expect(row(g, 'broken')).toMatchObject({ status: 'rejected', applied: 0, problems: ['version 要是正整數。'] })
    expect(row(g, 'not_player')).toMatchObject({ status: 'rejected', problems: ['玩家的包的 role 要是 player。'] })
    const dups = g.loadReport.packs.filter((r) => r.id === 'dup')
    expect(dups.map((r) => r.status)).toEqual(['ok', 'rejected'])
    expect(dups[1]!.problems).toEqual(['已經有一個 id 是 dup 的包疊在前面了。'])
    expect(g.loadReport.packs.find((r) => r.id === 'core' && r.role === 'player')!.problems[0]).toMatch(/保留給內建的包/)
    expect(g.k.content.has('t_item', 'it_dup1')).toBe(true)
    expect(g.k.content.has('t_item', 'it_dup2')).toBe(false)
    expect(row(g, 'fine').status).toBe('ok')
  })

  it('needs.format 太新：整包不套，「這個世界包要較新的遊戲版本。」', () => {
    const g = game([p('future', { t_item: [{ id: 'it_f', name: '未來' }] }, { needs: { format: CONTENT_FORMAT + 1 } })])
    expect(row(g, 'future')).toMatchObject({ status: 'rejected', applied: 0, problems: [NEEDS_NEWER] })
    expect(NEEDS_NEWER).toBe('這個世界包要較新的遊戲版本。')
    expect(g.k.content.has('t_item', 'it_f')).toBe(false)
  })

  it('needs.packs 沒載入：整包不套，「這個世界包要先疊上：<名字>。」；排在後面的包不算；core 算有 base 與 rules', () => {
    const g = game([
      p('needs_later', { t_item: [{ id: 'it_x', name: 'x' }] }, { needs: { packs: ['later'] } }),
      p('later', {}, { name: '後面的包' }),
      p('needs_ghost', {}, { needs: { packs: ['ghost', 'later'] } }),
      p('needs_base', { t_item: [{ id: 'it_y', name: 'y' }] }, { needs: { packs: ['base', 'rules', 'later'] } }),
    ])
    expect(row(g, 'needs_later')).toMatchObject({ status: 'rejected', problems: ['這個世界包要先疊上：後面的包。'] })
    expect(row(g, 'needs_ghost')).toMatchObject({ status: 'rejected', problems: ['這個世界包要先疊上：ghost。'] })
    expect(row(g, 'needs_base').status).toBe('ok')
    expect(g.k.content.has('t_item', 'it_x')).toBe(false)
    expect(g.k.content.has('t_item', 'it_y')).toBe(true)
  })
})

// ===================================================================================================================
describe('疊（第 2、4 項）', () => {
  it('玩家的包整筆取代內建的一筆（內容類與規則表）、加新的、remove 拿掉；來源索引照順序', () => {
    const g = game([
      p('p1', { t_item: [{ id: 'it_a', name: '甲改' }, { id: 'it_new', name: '新' }], t_rule: [{ id: 'default', mult: 2 }] }, { remove: { t_item: ['it_b'] } }),
      p('p2', { t_item: [{ id: 'it_a', name: '甲再改' }] }),
    ])
    const c = g.k.content
    expect(c.get('t_item', 'it_a')).toEqual({ id: 'it_a', name: '甲再改' })
    expect(c.get('t_rule', 'default')).toEqual({ id: 'default', mult: 2 })
    expect(c.has('t_item', 'it_new')).toBe(true)
    expect(c.has('t_item', 'it_b')).toBe(false)
    expect(c.sourcesOf('t_item', 'it_a')).toEqual(['core', 'p1', 'p2'])
    expect(c.originOf('t_item', 'it_a')).toBe('p2')
    expect(c.sourcesOf('t_item', 'it_new')).toEqual(['p1'])
    expect(c.sourcesOf('t_rule', 'default')).toEqual(['core', 'p1'])
    expect(c.removedBy('t_item', 'it_b')).toBe('p1')
    expect(c.originOf('t_item', 'it_b')).toBeUndefined()
    expect(c.sourcesOf('t_item', 'it_b')).toEqual(['core'])
    expect(c.originOf('t_char', 'c_base')).toBe('core')
    expect(c.removedBy('t_item', 'it_a')).toBeUndefined()
    expect(row(g, 'p1')).toMatchObject({ status: 'ok', applied: 4, excluded: [], problems: [] })
    expect(row(g, 'p2')).toMatchObject({ status: 'ok', applied: 1 })
    expect(row(g, 'core')).toMatchObject({ role: 'rules', status: 'ok', applied: 6 })
  })

  it('拿掉之後後面的包又寫回來：不再算被拿掉，來源接著記', () => {
    const g = game([p('p1', {}, { remove: { t_item: ['it_b'] } }), p('p2', { t_item: [{ id: 'it_b', name: '乙回來' }] })])
    expect(g.k.content.get('t_item', 'it_b')).toEqual({ id: 'it_b', name: '乙回來' })
    expect(g.k.content.removedBy('t_item', 'it_b')).toBeUndefined()
    expect(g.k.content.sourcesOf('t_item', 'it_b')).toEqual(['core', 'p2'])
  })

  it('同一個包又拿掉又寫同一筆：寫的算數（先 remove 再 set）', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_a', name: '新甲' }] }, { remove: { t_item: ['it_a'] } })])
    expect(g.k.content.get('t_item', 'it_a')).toEqual({ id: 'it_a', name: '新甲' })
    expect(row(g, 'p1')).toMatchObject({ status: 'ok', applied: 2 })
  })

  it('沒有玩家的包：只有內建的列、一輪、狀態沒有 packs 欄位', () => {
    const g = game([])
    expect(g.loadReport.packs.map((r) => [r.id, r.status])).toEqual([['core', 'ok']])
    expect(g.loadReport.rounds).toBe(1)
    g.newGame({ seed: 3 })
    expect('packs' in g.state).toBe(false)
    expect(g.packs).toEqual([])
  })
})

// ===================================================================================================================
describe('逐筆剔除（第 5 項）', () => {
  it('一筆格式錯：只有那一筆被排除，其餘照套，partial；原因是 validate 的那一句', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_ok', name: '好' }, { id: 'it_bad', name: '' }, { id: 'it_ok2', name: '也好' }] })])
    expect(row(g, 'p1')).toMatchObject({
      status: 'partial', applied: 2, problems: [],
      excluded: [{ kind: 't_item', id: 'it_bad', op: 'set', problems: ['t_item/it_bad：name 要是不空的文字'] }],
    })
    expect(g.k.content.has('t_item', 'it_ok')).toBe(true)
    expect(g.k.content.has('t_item', 'it_bad')).toBe(false)
  })

  it('id 不合格、不是物件、id 重複、沒有這個種類：那幾筆被排除（id 不合格的寫成「[第幾筆]」）', () => {
    const g = game([p('p1', {
      t_item: [{ id: 'Bad Id', name: 'x' }, 'oops', { id: 'it_twice', name: '一' }, { id: 'it_twice', name: '二' }, { id: 'it_fine', name: '好' }],
      t_nothing: [{ id: 'x1' }],
    })])
    const r = row(g, 'p1')
    expect(r.status).toBe('partial')
    expect(r.applied).toBe(1)
    expect(r.excluded.map((e) => [e.kind, e.id, e.op])).toEqual([['t_item', '[0]', 'set'], ['t_item', '[1]', 'set'], ['t_item', 'it_twice', 'set'], ['t_nothing', 'x1', 'set']])
    expect(r.excluded[0]!.problems[0]).toMatch(/^t_item\[0\]\.id：要是小寫英文/)
    expect(r.excluded[2]!.problems).toEqual(['t_item[3].id：it_twice 重複'])
    expect(r.excluded[3]!.problems).toEqual(['t_nothing：沒有這個內容種類'])
    expect(g.k.content.has('t_item', 'it_twice')).toBe(false)
  })

  it('一筆引用不存在的東西：那一筆被排除（refs 階段）', () => {
    const g = game([p('p1', { t_recipe: [{ id: 'rc_x', item: 'it_none' }, { id: 'rc_ok', item: 'it_b' }] })])
    expect(row(g, 'p1')).toMatchObject({ status: 'partial', applied: 1, excluded: [{ kind: 't_recipe', id: 'rc_x', op: 'set', problems: ['t_recipe/rc_x：引用了不存在的 t_item/it_none'] }] })
  })

  it('連鎖：A 引用 B、B 格式錯 → B 被排除；A 引用不到 B → A 也被排除', () => {
    const g = game([p('pa', { t_recipe: [{ id: 'rc_c', item: 'it_c' }] }), p('pb', { t_item: [{ id: 'it_c', name: '' }] })])
    expect(row(g, 'pb').excluded.map((e) => e.id)).toEqual(['it_c'])
    expect(row(g, 'pa').excluded).toEqual([{ kind: 't_recipe', id: 'rc_c', op: 'set', problems: ['t_recipe/rc_c：引用了不存在的 t_item/it_c'] }])
    // 兩個包都一筆不剩：整包算沒套上
    expect(row(g, 'pa')).toMatchObject({ status: 'rejected', problems: [NOTHING_APPLIED] })
    expect(g.k.content.has('t_recipe', 'rc_c')).toBe(false)
  })

  it('還原：玩家的包取代了內建的 X、新版的 X 有錯 → 排除之後 X 回到內建的版本，引用它的照常，遊戲照常', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_a', name: '' }, { id: 'it_side', name: '旁' }], t_job: [{ id: 'j_base', npc: 'c_nobody' }] })])
    expect(g.k.content.get('t_item', 'it_a')).toEqual({ id: 'it_a', name: '甲' })
    expect(g.k.content.originOf('t_item', 'it_a')).toBe('core')
    expect(g.k.content.get('t_job', 'j_base')).toEqual({ id: 'j_base', npc: 'c_base' })
    expect(row(g, 'p1').excluded.map((e) => [e.kind, e.id])).toEqual([['t_item', 'it_a'], ['t_job', 'j_base']])
    expect(row(g, 'p1').status).toBe('partial')
    g.newGame({ seed: 1 })
    expect(g.state.packs).toEqual([{ id: 'p1', version: 1 }])
    expect(() => g.commit({ kind: 'system', action: 'test.noop', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' } })).not.toThrow()
  })

  it('remove 了內建內容引用的東西 → 那個 remove 被排除，那一筆還在', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_new', name: '新' }] }, { remove: { t_item: ['it_a', 'it_b'] } })])
    expect(g.k.content.has('t_item', 'it_a')).toBe(true)
    expect(g.k.content.has('t_item', 'it_b')).toBe(false)
    expect(row(g, 'p1')).toMatchObject({
      status: 'partial', applied: 2,
      excluded: [{ kind: 't_item', id: 'it_a', op: 'remove', problems: ['t_recipe/rc_a：引用了不存在的 t_item/it_a'] }],
    })
  })

  it('remove 了沒有的東西、沒有的種類：那個 remove 被排除', () => {
    const g = game([p('p1', {}, { remove: { t_item: ['it_ghost'], t_none: ['x'] } })])
    expect(row(g, 'p1').excluded).toEqual([
      { kind: 't_item', id: 'it_ghost', op: 'remove', problems: ['t_item/it_ghost：沒有這一筆，拿不掉。'] },
      { kind: 't_none', id: 'x', op: 'remove', problems: ['t_none：沒有這個內容種類'] },
    ])
  })

  it('功能 ready 的錯（訊息是「t_job/<id>：」）→ 那一筆被排除', () => {
    const g = game([p('p1', { t_job: [{ id: 'j_new', npc: 'c_none' }, { id: 'j_ok', npc: 'c_base' }] })])
    expect(row(g, 'p1')).toMatchObject({ status: 'partial', applied: 1, excluded: [{ kind: 't_job', id: 'j_new', op: 'set', problems: ['t_job/j_new：npc c_none 不存在'] }] })
  })

  it('ready 的連鎖：內建的一筆在 ready 才查的人物被玩家的包拿掉 → 那個 remove 被排除', () => {
    const g = game([p('p1', { t_char: [{ id: 'c_new', name: '新' }] }, { remove: { t_char: ['c_base'] } })])
    expect(g.k.content.has('t_char', 'c_base')).toBe(true)
    expect(row(g, 'p1').excluded).toEqual([{ kind: 't_char', id: 'c_base', op: 'remove', problems: ['t_job/j_base：npc c_base 不存在'] }])
  })

  it('歸屬不了的 ready 錯 → 整個包被排除，「這個包讓內建的內容出錯：」；別的包照套', () => {
    const g = game([p('good', { t_item: [{ id: 'it_g', name: '好' }] }), p('boom', { t_job: [{ id: 'j_boom', npc: 'c_base', boom: true }], t_item: [{ id: 'it_x', name: 'x' }] })])
    expect(row(g, 'boom')).toMatchObject({ status: 'rejected', applied: 0, problems: ['這個包讓內建的內容出錯：委託的整體檢查不過（沒有指名是哪一筆）'] })
    expect(row(g, 'good').status).toBe('ok')
    expect(g.k.content.has('t_item', 'it_x')).toBe(false)
    expect(g.k.content.has('t_item', 'it_g')).toBe(true)
  })

  it('依賴的包整包被排除：疊在它後面、needs 它的包也不套', () => {
    const g = game([p('boom', { t_job: [{ id: 'j_boom', npc: 'c_base', boom: true }] }, { name: '炸彈' }), p('after', {}, { needs: { packs: ['boom'] } })])
    expect(row(g, 'boom').status).toBe('rejected')
    expect(row(g, 'after')).toMatchObject({ status: 'rejected', problems: ['這個世界包要先疊上：炸彈。'] })
  })

  it('年齡低於 18 的那一筆被排除（照舊擋下，但只擋那一筆）', () => {
    const g = game([p('p1', { t_char: [{ id: 'c_young', name: '小', age: 16 }, { id: 'c_adult', name: '大', age: 20 }] })])
    expect(row(g, 'p1').excluded).toEqual([{ kind: 't_char', id: 'c_young', op: 'set', problems: ['t_char/c_young：age 不能低於 18：所有人物都是成年人'] }])
    expect(g.k.content.has('t_char', 'c_adult')).toBe(true)
    expect(g.k.content.has('t_char', 'c_young')).toBe(false)
  })

  it('每一輪至少排除一樣東西：輪數不超過動作數加包數再加一；每一輪發 packs.round，最後發 packs.loaded', () => {
    const probe = new Probe()
    probe.start()
    const packs = [p('pa', { t_recipe: [{ id: 'rc_c', item: 'it_c' }] }), p('pb', { t_item: [{ id: 'it_c', name: '' }], t_job: [{ id: 'j_x', npc: 'c_none' }] })]
    const g = game(packs, { probe })
    const events = probe.stop()
    const limit = packs.reduce((n, x) => n + packOpCount(x), 0) + packs.length
    expect(g.loadReport.rounds).toBeLessThanOrEqual(limit + 1)
    const rounds = events.filter((e) => e.source === 'shell/game' && e.type === 'packs.round')
    expect(rounds).toHaveLength(g.loadReport.rounds)
    for (const r of rounds.slice(0, -1)) expect((r.data as { excluded: number }).excluded).toBeGreaterThan(0)
    const loaded = events.filter((e) => e.type === 'packs.loaded')
    expect(loaded).toHaveLength(1)
    expect(loaded[0]!.data).toEqual({
      rounds: g.loadReport.rounds,
      packs: [{ id: 'core', status: 'ok', applied: 6, excluded: 0 }, { id: 'pa', status: 'rejected', applied: 0, excluded: 1 }, { id: 'pb', status: 'rejected', applied: 0, excluded: 2 }],
    })
    // 探針是同一個：game.k.probe 就是傳進去的
    expect(g.k.probe).toBe(probe)
    expect(g.probe).toBe(probe)
  })

  it('規則表的問題只寫種類（「t_rule：…」）：那一種裡只有一筆是玩家的包寫的，就是那一筆', () => {
    const RULE_READY: Feature = {
      id: 'rule_ready', install() {},
      ready(k) {
        const r = k.content.get<{ id: string; mult: number }>('t_rule', 'default')
        if (r && r.mult < 0) throw new ContentError(['t_rule：mult 不能是負的'])
      },
    }
    const g = game([p('p1', { t_rule: [{ id: 'default', mult: -1 }], t_item: [{ id: 'it_n', name: '新' }] })], { features: [KINDS, RULE_READY] })
    expect(row(g, 'p1').excluded).toEqual([{ kind: 't_rule', id: 'default', op: 'set', problems: ['t_rule：mult 不能是負的'] }])
    expect(g.k.content.get('t_rule', 'default')).toEqual({ id: 'default', mult: 1 })
  })
})

// ===================================================================================================================
describe('內建包（照舊整批擋下）', () => {
  const directError = (pack: ContentPack): string => {
    const k = createKernel([KINDS])
    try {
      k.content.loadPack(pack)
    } catch (e) {
      return (e as Error).message
    }
    return ''
  }

  it('內建的包有格式錯：丟 ContentError，訊息和 loadPack 的一字不差（有玩家的包也一樣）', () => {
    const bad = base()
    bad.content.t_item = [{ id: 'it_a', name: '' }]
    const msg = directError(bad)
    expect(msg).toMatch(/t_item\/it_a：name 要是不空的文字/)
    expect(() => game([], { content: [bad] })).toThrow(ContentError)
    expect(() => game([], { content: [bad] })).toThrow(msg)
    expect(() => game([p('p1', { t_item: [{ id: 'it_z', name: 'z' }] })], { content: [bad] })).toThrow(msg)
  })

  it('內建的引用斷了：照舊丟「內容的引用斷了」；ready 錯照舊丟 ContentError（有玩家的包也最後丟出）', () => {
    const dangling = base()
    dangling.content.t_recipe = [{ id: 'rc_a', item: 'it_zzz' }]
    expect(() => game([], { content: [dangling] })).toThrow(/內容的引用斷了：t_recipe\/rc_a：引用了不存在的 t_item\/it_zzz/)
    const readyBad = base()
    readyBad.content.t_job = [{ id: 'j_base', npc: 'c_zzz' }]
    expect(() => game([], { content: [readyBad] })).toThrow(ContentError)
    expect(() => game([p('p1', { t_item: [{ id: 'it_z', name: 'z' }] })], { content: [readyBad] })).toThrow(/t_job\/j_base：npc c_zzz 不存在/)
  })

  it('內建的包寫成世界包格式：manifest 合格照載（記成自己的 id）；manifest 錯、role 是 player、有 remove：丟 ContentError', () => {
    const rules = makePack('rules', { t_rule: [{ id: 'default', mult: 3 }] })
    const world = makePack('base', base().content as Record<string, unknown[]>)
    const g = new Game({ features: [KINDS], content: [world, rules] })
    expect(g.k.content.get('t_rule', 'default')).toEqual({ id: 'default', mult: 3 })
    expect(g.k.content.sourcesOf('t_rule', 'default')).toEqual(['base', 'rules'])
    expect(g.loadReport.packs.map((r) => [r.id, r.role, r.status])).toEqual([['base', 'base', 'ok'], ['rules', 'rules', 'ok']])
    expect(() => new Game({ features: [KINDS], content: [{ ...world, version: 0 }] })).toThrow(ContentError)
    expect(() => new Game({ features: [KINDS], content: [makePack('player', {})] })).toThrow(/內建的包的 role 要是 rules 或 base/)
    expect(() => new Game({ features: [KINDS], content: [makePack('base', {}, { remove: { t_item: ['it_a'] } })] })).toThrow(/內建的包不能 remove/)
  })
})

// ===================================================================================================================
describe('結構化的問題（第 3 項）', () => {
  it('parseProblem 認「kind/id：」「kind/id.欄位：」「kind/id[…]：」與只有「kind：」的', () => {
    expect(parseProblem('quest/fx_lian：nodes[2]：沒有')).toEqual({ kind: 'quest', id: 'fx_lian' })
    expect(parseProblem('npc_life/nl_poached.requires[0]：x')).toEqual({ kind: 'npc_life', id: 'nl_poached' })
    expect(parseProblem('t_item/it_a[3]：x')).toEqual({ kind: 't_item', id: 'it_a' })
    expect(parseProblem('evergleam_rule：sediment[0] 的物品不在內容裡')).toEqual({ kind: 'evergleam_rule' })
    expect(parseProblem('t_item[0].id：要是小寫英文')).toEqual({ kind: 't_item' })
    expect(parseProblem('委託的整體檢查不過')).toEqual({})
    expect(problemOf('ready', 'quest/q1：x')).toEqual({ stage: 'ready', msg: 'quest/q1：x', kind: 'quest', id: 'q1' })
  })

  it('validateEntries、refProblems 的訊息和 validate、checkRefs 一字不差；帶 kind、id、pack、ref', () => {
    const k = createKernel([KINDS])
    const entries = [{ id: 'it_a', name: '' }, 'x', { id: 'it_a', name: 'y', age: 3 }]
    const structured = k.content.validateEntries('t_item', entries, 'p9')
    expect(structured.map((x) => x.msg)).toEqual(k.content.validate('t_item', entries))
    expect(structured.every((x) => x.stage === 'load' && x.pack === 'p9' && x.kind === 't_item')).toBe(true)
    expect(structured.filter((x) => x.id === 'it_a')).toHaveLength(3)
    k.content.load('t_recipe', [{ id: 'rc_x', item: 'it_none' }])
    expect(k.content.refProblems()).toEqual([{ stage: 'refs', msg: 't_recipe/rc_x：引用了不存在的 t_item/it_none', kind: 't_recipe', id: 'rc_x', ref: ['t_item', 'it_none'] }])
    expect(k.content.checkRefs()).toEqual(['t_recipe/rc_x：引用了不存在的 t_item/it_none'])
  })

  it('readyFeatures 收集模式：不丟、回問題；預設照舊丟 ContentError；功能丟一般的錯記成「<功能>：…」', () => {
    const CRASH: Feature = { id: 'crash', install() {}, ready() { throw new TypeError('讀不到 x') } }
    const make = (): Kernel => {
      const k = createKernel([KINDS, CRASH])
      k.content.load('t_char', [{ id: 'c1', name: '一' }])
      k.content.load('t_job', [{ id: 'j1', npc: 'c_none' }])
      return k
    }
    expect(() => readyFeatures(make())).toThrow(ContentError)
    const k = make()
    const got = readyFeatures(k, { collect: true })
    expect(got).toEqual([{ stage: 'ready', msg: 't_job/j1：npc c_none 不存在', kind: 't_job', id: 'j1' }, { stage: 'ready', msg: 'crash：讀不到 x' }])
    expect(k.pendingReady).toEqual([])
  })
})

// ===================================================================================================================
describe('存檔（第 7 項）', () => {
  it('開新局記下實際套上的玩家包（ok 與 partial，照順序）；整包沒套的不記；內建不記', () => {
    const g = game([p('p_ok', { t_item: [{ id: 'it_1', name: '一' }] }, { version: 3 }), { ...p('p_bad'), version: -1 }, p('p_part', { t_item: [{ id: 'it_2', name: '二' }, { id: 'it_3', name: '' }] })])
    g.newGame({ seed: 1 })
    expect(g.state.packs).toEqual([{ id: 'p_ok', version: 3 }, { id: 'p_part', version: 1 }])
    expect(g.packs).toEqual(g.state.packs)
    const back = unpackSave(g.save())
    expect(back.ok && back.file.state.packs).toEqual([{ id: 'p_ok', version: 3 }, { id: 'p_part', version: 1 }])
    expect(back.ok && back.file.version).toBe(SAVE_VERSION)
  })

  it('拿掉一個包之後讀檔：save.missing 有它，不崩；quest 的孤兒照舊搬走（一條假的線）', () => {
    const STUBS: Feature = {
      id: 'quest_stubs',
      install(k) { for (const kind of ['enemy', 'commission', 'block', 'district', 'event', 'rogue_ai']) k.content.defineKind({ kind, owner: 'quest_stubs', validate: () => [] }) },
    }
    const LINE = {
      id: 'fx_pack', title: '包裡的線', summary: '世界包帶來的一條線。', line: 'fixer', start: { kind: 'auto' },
      nodes: [{ id: 'n1', title: '去看看', kind: 'story', success: { complete: 'end' } }], endings: [{ id: 'end', title: '看過了' }],
    }
    const features = [STUBS, questFeature]
    const withPack = makeGame({ features, packs: [p('quests', { quest: [LINE] }, { version: 2 })] }).game
    expect(withPack.loadReport.packs.at(-1)!.status).toBe('ok')
    withPack.newGame({ seed: 5 })
    expect(withPack.state.packs).toEqual([{ id: 'quests', version: 2 }])
    withPack.state.ext.quest = { active: { fx_pack: { since: 0, via: 'auto', nodes: { n1: 'open' }, picks: {}, clocks: {}, picked: {} } }, done: {}, closed: {}, log: [], counter_log: [], orphans: [] }
    const raw = withPack.save()

    const without = makeGame({ features }).game
    expect(without.load(raw)).toBeNull()
    expect(without.loadReport.save).toEqual({ missing: [{ id: 'quests', version: 2 }], changed: [] })
    // 0jh：找不到的包記錄留著（之後匯回來再讀套得回去）；現在套上的包看 Game.packs
    expect(without.state.packs).toEqual([{ id: 'quests', version: 2 }])
    expect(without.packs).toEqual([])
    expect(questOrphans(without.state).map((o) => [o.quest, o.from])).toEqual([['fx_pack', 'active']])

    // 版本不同：changed
    const newer = makeGame({ features, packs: [p('quests', { quest: [LINE] }, { version: 3 })] }).game
    expect(newer.load(raw)).toBeNull()
    expect(newer.loadReport.save).toEqual({ missing: [], changed: [{ id: 'quests', from: 2, to: 3 }] })
    expect(newer.state.packs).toEqual([{ id: 'quests', version: 3 }])
    expect(questOrphans(newer.state)).toEqual([])
  })

  it('存檔的 packs 壞了：壞的筆丟掉、不擋讀檔；全壞就拿掉這個欄位', () => {
    expect(sanitizePackRefs([{ id: 'a', version: 1 }, { id: '', version: 1 }, { id: 'b', version: 0 }, 'x', { id: 'a', version: 2 }, { id: 'c', version: 2 }])).toEqual([{ id: 'a', version: 1 }, { id: 'c', version: 2 }])
    expect(sanitizePackRefs('nope')).toEqual([])
    const g = game([])
    g.newGame({ seed: 1 })
    const file = JSON.parse(g.save()) as { state: Rec }
    file.state.packs = [{ id: 'kept', version: 1 }, { id: 3 }]
    const one = unpackSave(JSON.stringify(file))
    expect(one.ok && one.file.state.packs).toEqual([{ id: 'kept', version: 1 }])
    file.state.packs = 'garbage'
    const none = unpackSave(JSON.stringify(file))
    expect(none.ok && 'packs' in none.file.state).toBe(false)
  })

  it('玩到一半換包（setPacks）：同一份狀態重建 kernel、跑讀檔修復、比對、記下新的包；回退清空；探針不換', () => {
    const g = game([p('p1', { t_item: [{ id: 'it_one', name: '一' }] })])
    g.newGame({ seed: 2 })
    g.commit({ kind: 'system', action: 'test.noop', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' } })
    expect(g.undo.size).toBe(1)
    const oldK = g.k
    const seq = g.state.seq.report
    expect(g.setPacks([p('p2', { t_item: [{ id: 'it_two', name: '二' }] }, { version: 4 })])).toBeNull()
    expect(g.k).not.toBe(oldK)
    expect(g.k.probe).toBe(oldK.probe)
    expect(g.k.content.has('t_item', 'it_one')).toBe(false)
    expect(g.k.content.has('t_item', 'it_two')).toBe(true)
    expect(g.state.packs).toEqual([{ id: 'p2', version: 4 }])
    expect(g.loadReport.save).toEqual({ missing: [{ id: 'p1', version: 1 }], changed: [] })
    expect(g.loadReport.packs.map((r) => r.id)).toEqual(['core', 'p2'])
    expect(g.undo.size).toBe(0)
    expect(g.state.seq.report).toBe(seq)
    expect(g.tasks.ids().length).toBeGreaterThan(0)
    // 換回沒有玩家的包：packs 欄位拿掉
    expect(g.setPacks([])).toBeNull()
    expect('packs' in g.state).toBe(false)
  })
})

// ===================================================================================================================
describe('重播與警告', () => {
  it('同一組包、同一個種子：載入報告與狀態一樣', () => {
    const packs = () => [p('pa', { t_recipe: [{ id: 'rc_c', item: 'it_c' }], t_item: [{ id: 'it_ok', name: '好' }] }), p('pb', { t_item: [{ id: 'it_c', name: '' }] })]
    const run = () => {
      const g = game(packs())
      g.newGame({ seed: 11 })
      g.commit({ kind: 'system', action: 'test.noop', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' } })
      return { report: JSON.stringify(g.loadReport), hash: stateHash(g.state) }
    }
    expect(run()).toEqual(run())
  })

  it('警告帶是哪個包造成的（originOf）', () => {
    const WARN: Feature = { id: 'warn', install() {}, warnings: (k) => k.content.list('t_item').filter((e) => e.name === '可疑').map((e) => `t_item/${e.id}：名字可疑`).concat(['沒有指名的提醒']) }
    const g = game([p('p1', { t_item: [{ id: 'it_sus', name: '可疑' }] })], { features: [KINDS, WARN] })
    expect(g.loadReport.warnings).toEqual([{ msg: 't_item/it_sus：名字可疑', kind: 't_item', id: 'it_sus', pack: 'p1' }, { msg: '沒有指名的提醒' }])
  })
})
