// M7-lore 補的測試（不變式 1454～1458）：格式與世界包、狀態的順序與篩選、比對與變體、預算、提示詞組的覆寫與任務設定。
// 驗收測試是 M7-lore.test.ts；這裡直接問 ai.lore（answerLore），再用整份請求驗一次嚴格模式與組裝。
import { describe, expect, it } from 'vitest'
import type { LoreHit, LoreQuery } from '../../src'
import { foldZh, loreFeature } from '../../src/features/lore'
import { answerLore, applyOverrides, entryProblems, readEntry, readTaskLore } from '../../src/features/lore'
import { makeGame, makePack } from '../../src/testkit'

type Rec = Record<string, any>

const E = (uid: number, o: { key?: string[]; sec?: string[]; content?: string; order?: number; constant?: boolean; disable?: boolean; cpp?: Rec; top?: Rec } = {}): Rec => ({
  id: `l${uid}`, uid, comment: `條目${uid}`, key: o.key ?? [], keysecondary: o.sec ?? [], content: o.content ?? `TEXT${uid}`, order: o.order ?? 100,
  constant: o.constant ?? false, disable: o.disable ?? false, extensions: { cpp: { ...(o.cpp ?? {}) } }, ...(o.top ?? {}),
})

const setup = (entries: Rec[], o: { off?: string[]; sink?: number } = {}) => {
  const { game } = makeGame({
    features: [loreFeature], content: [{ id: 'lore_more', content: { lore_entry: entries as never } }],
    ...(o.off ? { patch: { rules: { contentOff: o.off } as never } } : {}),
  })
  if (o.sink !== undefined) game.state.actors[game.state.pc!]!.sink = o.sink
  const ask = (q: Partial<LoreQuery> = {}): LoreHit[] =>
    answerLore(game.k, { state: game.state, task: 'narrate', target: 'narrate', adult: false, scan: '', budget: 12000, explain: true, ...q })
  return { game, ask }
}
const st = (hits: readonly LoreHit[], id: string) => hits.find((h) => h.id === id)?.status

// ===================================================================================================================
describe('不變式 1454：lore_entry 的格式、預設的方式、世界包', () => {
  it('只有 uid 與 content 必填；別的欄位寫錯各報一句；district 要有區、layer 要有層', () => {
    expect(entryProblems({ uid: 1, content: '字' })).toEqual([])
    expect(entryProblems({ content: '字' })).toHaveLength(1)
    expect(entryProblems({ uid: 1.5, content: '字' })).toHaveLength(1)
    expect(entryProblems({ uid: 1, content: '字', key: ['', 'a'] })).toHaveLength(1)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { mode: 'district' } } }).join()).toMatch(/districts/)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { mode: 'layer' } } }).join()).toMatch(/layer/)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { layer: 'sky' } } })).toHaveLength(1)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { gate: { minSink: -1 } } } })).toHaveLength(1)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { variants: [{ flags: ['a'] }] } } })).toHaveLength(1)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { variants: [{ flags: ['a'], replace: [['x']] }] } } })).toHaveLength(1)
  })

  it('酒館匯來沒有 extensions 的條目：停用 → off、constant → constant、其餘 keyword；name 沒寫用 comment、再沒有用 id', () => {
    const base = { id: 'l', uid: 1, content: 'x', key: ['a'] }
    expect(readEntry({ ...base, disable: true }).mode).toBe('off')
    expect(readEntry({ ...base, constant: true }).mode).toBe('constant')
    expect(readEntry({ ...base }).mode).toBe('keyword')
    expect(readEntry({ ...base, disable: true, extensions: { cpp: { mode: 'constant' } } }).mode).toBe('off')
    expect(readEntry({ ...base, comment: '備註' }).name).toBe('備註')
    expect(readEntry({ ...base, comment: '備註', name: '名字' }).name).toBe('名字')
    expect(readEntry({ ...base }).name).toBe('l')
  })

  it('世界包的 content.lore_entry：同一個 id 整筆取代、remove 拿掉；包的 adult 不會讓條目變成人專用', () => {
    const rec = (e: Rec) => ({ ...e, extensions: { cpp: {} } })
    const pack = makePack('player', { lore_entry: [rec({ id: 'l1', uid: 1, content: '玩家改的', key: ['門'] }), rec({ id: 'l9', uid: 9, content: '新的', key: ['門'] })] }, { id: 'my_lore', adult: true })
    const { game } = makeGame({ features: [loreFeature], content: [{ id: 'b', content: { lore_entry: [E(1, { key: ['門'] }), E(2, { key: ['門'] })] as never } }], packs: [pack] })
    const ids = game.k.content.list('lore_entry').map((e) => e.id).sort()
    expect(ids).toEqual(['l1', 'l2', 'l9'])
    expect((game.k.content.get('lore_entry', 'l1') as Rec).content).toBe('玩家改的')
    const hits = answerLore(game.k, { state: game.state, task: 'narrate', target: 'narrate', adult: false, scan: '一扇門', budget: 12000, explain: true })
    expect(st(hits, 'l9')).toBe('triggered')
    const removed = makePack('player', {}, { id: 'rm', remove: { lore_entry: ['l2'] } })
    const g2 = makeGame({ features: [loreFeature], content: [{ id: 'b', content: { lore_entry: [E(1), E(2)] as never } }], packs: [removed] }).game
    expect(g2.k.content.list('lore_entry').map((e) => e.id)).toEqual(['l1'])
  })
})

// ===================================================================================================================
describe('不變式 1455：狀態的判斷順序與送出的範圍', () => {
  const entries = [
    E(1, { constant: true, cpp: { mode: 'constant' } }),
    E(2, { key: ['門'], cpp: { topics: ['tg_x'], gate: { minSink: 50 } } }),
    E(3, { key: ['門'], cpp: { mode: 'off', topics: ['tg_x'] } }),
    E(4, { key: ['門'], cpp: { adult: true, topics: ['tg_x'] } }),
    E(5, { key: ['門'], cpp: { adult: true } }),
    E(6, { key: ['門'], cpp: { tasks: ['judge'] } }),
    E(7, { key: ['門'], cpp: { tasks: ['narrate:pitch'] } }),
  ]

  it('順序：停用 → 題材被關 → 沒揭露 → 成人；限定別的任務的不回', () => {
    const { ask } = setup(entries, { off: ['tg_x'], sink: 0 })
    const h = ask({ scan: '一扇門' })
    expect(st(h, 'l1')).toBe('constant')
    expect(st(h, 'l2')).toBe('filtered') // 題材比揭露先
    expect(st(h, 'l3')).toBe('off') // 停用比題材先
    expect(st(h, 'l4')).toBe('filtered') // 題材比成人先
    expect(st(h, 'l5')).toBe('adult')
    expect(h.find((x) => x.id === 'l6')).toBeUndefined()
    expect(st(ask({ task: 'judge', target: 'judge', scan: '門' }), 'l6')).toBe('triggered')
  })

  it('揭露：沉溺到下限、旗標全部有才存在；成人路由成人的照常送', () => {
    const { game, ask } = setup([E(1, { key: ['門'], cpp: { gate: { minSink: 50, flags: ['a', 'b'] } } }), E(2, { key: ['門'], cpp: { adult: true } })], { sink: 50 })
    expect(st(ask({ scan: '門' }), 'l1')).toBe('gated')
    game.state.flags.a = true
    expect(st(ask({ scan: '門' }), 'l1')).toBe('gated')
    game.state.flags.b = 1
    expect(st(ask({ scan: '門' }), 'l1')).toBe('triggered')
    game.state.actors[game.state.pc!]!.sink = 49
    expect(st(ask({ scan: '門' }), 'l1')).toBe('gated')
    expect(st(ask({ scan: '門', adult: true }), 'l2')).toBe('triggered')
    expect(ask({ scan: '門', adult: true }).find((h) => h.id === 'l2')?.adult).toBe(true)
  })

  it('任務:槽 對文字槽與判讀算（text:槽、intent:槽）；別的槽不算', () => {
    const { ask } = setup(entries)
    expect(st(ask({ target: 'text:pitch', scan: '門' }), 'l7')).toBe('triggered')
    expect(st(ask({ target: 'intent:pitch', scan: '門' }), 'l7')).toBe('triggered')
    expect(ask({ target: 'text:other', scan: '門' }).find((h) => h.id === 'l7')).toBeUndefined()
    expect(ask({ task: 'judge', target: 'text:pitch', scan: '門' }).find((h) => h.id === 'l7')).toBeUndefined()
  })

  it('explain 是 false 時只回常駐與觸發的；有字的就是這兩種', () => {
    const { ask } = setup(entries, { off: ['tg_x'] })
    const h = ask({ scan: '門', explain: false })
    expect(h.map((x) => x.status).every((s) => s === 'constant' || s === 'triggered')).toBe(true)
    expect(h.map((x) => x.id)).toEqual(['l1'])
    for (const x of ask({ scan: '門' })) expect(x.text !== '').toBe(x.status === 'constant' || x.status === 'triggered')
  })

  it('同一份輸入同一個答案，也不改狀態', () => {
    const { game, ask } = setup(entries)
    const before = JSON.stringify(game.state)
    expect(ask({ scan: '門' })).toEqual(ask({ scan: '門' }))
    expect(JSON.stringify(game.state)).toBe(before)
  })
})

// ===================================================================================================================
describe('不變式 1456：比對、依區、依層、變體', () => {
  it('比對繁簡都算、不分大小寫；次關鍵字要再中一個；沒有關鍵字的不會中', () => {
    expect(foldZh('霓虹燈體')).toBe(foldZh('霓虹灯体'))
    const { ask } = setup([E(1, { key: ['廣告牌'] }), E(2, { key: ['门'], sec: ['夜'] }), E(3, { key: [] }), E(4, { key: ['NEON'] }), E(5, { key: ['關門'] })])
    const h = ask({ scan: '一塊广告牌，neon 在閃，關门了' })
    expect(st(h, 'l1')).toBe('triggered') // 廣告牌 ↔ 广告牌
    expect(st(h, 'l4')).toBe('triggered')
    expect(st(h, 'l5')).toBe('triggered')
    expect(st(h, 'l3')).toBe('idle')
    expect(st(ask({ scan: '一扇門' }), 'l2')).toBe('idle')
    expect(st(ask({ scan: '一扇門，夜裡' }), 'l2')).toBe('triggered')
  })

  it('依區：主角所在的區在清單裡才送；依層：在網內（有子網）送 net、不在網內送 meat', () => {
    const { game, ask } = setup([
      E(1, { cpp: { mode: 'district', districts: ['d_a', 'd_b'] } }),
      E(2, { cpp: { mode: 'layer', layer: 'net' } }),
      E(3, { cpp: { mode: 'layer', layer: 'meat' } }),
    ])
    game.state.location = { district: 'd_b' }
    let h = ask()
    expect([st(h, 'l1'), st(h, 'l2'), st(h, 'l3')]).toEqual(['triggered', 'idle', 'triggered'])
    game.state.location = { district: 'd_c', subnet: { id: 'sn', layer: 1 } }
    h = ask()
    expect([st(h, 'l1'), st(h, 'l2'), st(h, 'l3')]).toEqual(['idle', 'triggered', 'idle'])
  })

  it('變體：第一個旗標全部符合的生效；world: 是 state.flags 的鍵；filter:no_題材 看內容篩選；replace 換幾句、content 換整段', () => {
    const e = E(1, { constant: true, content: '勢力有三家，牠說話很慢。', cpp: { mode: 'constant', variants: [
      { flags: ['world:lockdown', 'second'], content: '全部換掉。' },
      { flags: ['world:lockdown'], content: '戒嚴中。', replace: [['戒', '誡']] },
      { flags: ['filter:no_tg_dom'], replace: [['牠說話很慢', '牠說話很快'], ['三', '四']] },
    ] } })
    const { game, ask } = setup([e])
    expect(ask()[0]!.text).toBe('勢力有三家，牠說話很慢。')
    game.state.flags['world:lockdown'] = true
    expect(ask()[0]!.text).toBe('誡嚴中。')
    game.state.flags.second = true
    expect(ask()[0]!.text).toBe('全部換掉。')
    const off = setup([e], { off: ['tg_dom'] })
    expect(off.ask()[0]!.text).toBe('勢力有四家，牠說話很快。')
    expect(setup([e], { off: ['tg_other'] }).ask()[0]!.text).toBe('勢力有三家，牠說話很慢。')
  })
})

// ===================================================================================================================
describe('不變式 1457：預算', () => {
  const big = (uid: number, n: number, cpp: Rec, o: Rec = {}) => E(uid, { content: '字'.repeat(n), cpp, ...o })

  // M7-context-features：預算降成 常駐 2,000／依區＋依層 1,000／關鍵字 3,000（PROMPTS 9.6，暫定）；數字照新的上限改
  it('依區＋依層 1,000、關鍵字 3,000 各自的上限；超出的 over_budget，後面的不挑小的補', () => {
    const r = setup([
      big(1, 600, { mode: 'district', districts: ['d'] }, { order: 1 }), big(2, 600, { mode: 'layer', layer: 'meat' }, { order: 2 }), big(3, 100, { mode: 'layer', layer: 'meat' }, { order: 3 }),
      ...[4, 5, 6].map((u) => big(u, 1500, {}, { key: ['門'], order: u })), big(7, 100, {}, { key: ['門'], order: 7 }),
    ])
    r.game.state.location = { district: 'd' }
    const h = r.ask({ scan: '門' })
    expect([st(h, 'l1'), st(h, 'l2'), st(h, 'l3')]).toEqual(['triggered', 'over_budget', 'over_budget'])
    expect([st(h, 'l4'), st(h, 'l5'), st(h, 'l6'), st(h, 'l7')]).toEqual(['triggered', 'triggered', 'over_budget', 'over_budget'])
  })

  it('關鍵字照 order（不再先看命中次數）；合計取 q.budget 與 taskLore.maxChars 較小的，常駐先、關鍵字後；成人常駐另計 2,000', () => {
    const r = setup([
      big(1, 3000, {}, { key: ['門'], order: 1 }), big(2, 3000, {}, { key: ['窗'], order: 2 }),
      big(3, 1500, { mode: 'constant' }, { constant: true, order: 1 }),
      big(4, 1900, { mode: 'constant', adult: true }, { constant: true, order: 1 }), big(5, 200, { mode: 'constant', adult: true }, { constant: true, order: 2 }),
    ])
    let h = r.ask({ scan: '窗 窗 門', adult: true })
    expect([st(h, 'l1'), st(h, 'l2')]).toEqual(['triggered', 'over_budget']) // order 小的先（窗中兩次也不先）；兩條 6,000 超過關鍵字的 3,000
    expect([st(h, 'l4'), st(h, 'l5')]).toEqual(['constant', 'over_budget']) // 成人常駐 2,000：1,900 + 200 放不下
    h = r.ask({ scan: '門', budget: 4000 })
    expect([st(h, 'l3'), st(h, 'l1')]).toEqual(['constant', 'over_budget']) // 合計 4,000：1,500 + 3,000 放不下
    h = r.ask({ scan: '門', budget: 4600 })
    expect(st(h, 'l1')).toBe('triggered')
    h = r.ask({ scan: '門', taskLore: { maxChars: 1000 } })
    expect([st(h, 'l3'), st(h, 'l1')]).toEqual(['over_budget', 'over_budget'])
    // 成人常駐不算進合計
    h = r.ask({ scan: '', adult: true, budget: 1500 })
    expect([st(h, 'l3'), st(h, 'l4')]).toEqual(['constant', 'constant'])
  })

  it('字數用變體換過之後的字算', () => {
    const r = setup([E(1, { content: '字'.repeat(1500), constant: true, cpp: { mode: 'constant', variants: [{ flags: ['world:short'], content: '短' }] } }), E(2, { content: '字'.repeat(1000), constant: true, order: 200, cpp: { mode: 'constant' } })])
    expect(st(r.ask(), 'l2')).toBe('over_budget') // 1,500 + 1,000 超過常駐的 2,000
    r.game.state.flags['world:short'] = true
    expect(r.ask().map((h) => h.text.length)).toEqual([1, 1000])
  })
})

// ===================================================================================================================
describe('不變式 1458：提示詞組的覆寫與新增、任務設定', () => {
  const base = [E(1, { key: ['門'], content: '原來的' }), E(2, { constant: true, cpp: { mode: 'constant' } })]

  it('overrides 用 uid 或 id 指到一筆、一欄一欄蓋掉（extensions.cpp 也是）；added 新增、id 相同整筆取代；壞的略過', () => {
    const { ask } = setup(base)
    const h = ask({
      scan: '窗', overrides: {
        overrides: [{ uid: 1, content: '玩家改的', key: ['窗'] }, { id: 'l2', extensions: { cpp: { mode: 'off' } } }, { uid: 99, content: '不存在' }, { uid: 1, order: 'x' }, 'junk'],
        added: [{ uid: 5, content: '新增', key: ['窗'] }, { uid: 6, content: 3 }, { content: '沒有 uid' }, { id: 'l2', uid: 2, content: '取代', constant: true }],
      },
    })
    expect(h.find((x) => x.id === 'l1')).toMatchObject({ status: 'triggered', text: '玩家改的' })
    expect(st(h, 'user_5')).toBe('triggered')
    expect(h.find((x) => x.id === 'l2')).toMatchObject({ status: 'constant', text: '取代' })
    expect(h.find((x) => x.id === 'user_6')).toBeUndefined()
    // 登錄表裡的條目沒被改到
    expect(ask({ scan: '門' }).find((x) => x.id === 'l1')?.text).toBe('原來的')
  })

  it('applyOverrides 保留登錄表那一筆的 name；沒有覆寫時原樣；格式不對的覆寫（改完 content 不是文字）略過那一項、那一筆照原樣', () => {
    const { game } = setup([{ ...E(1), name: '好名字' }])
    const raws = game.k.content.list('lore_entry') as unknown as Rec[]
    expect(applyOverrides(raws, undefined)[0]!.name).toBe('好名字')
    expect(applyOverrides(raws, { overrides: [{ uid: 1, content: '改' }] })[0]!.name).toBe('好名字')
    expect(applyOverrides(raws, { overrides: [{ uid: 1, content: 7 }] })[0]!.content).toBe('TEXT1')
  })

  it('taskLore：modes 限制收哪幾種方式（不在清單的回 idle，停用照舊 off）；格式不對的欄位略過', () => {
    expect(readTaskLore({ modes: ['constant', 'bogus'], match: ['brand', ''], maxChars: 2000.9 })).toEqual({ modes: ['constant'], match: ['brand'], maxChars: 2000 })
    expect(readTaskLore('x')).toEqual({})
    expect(readTaskLore({ maxChars: -1 })).toEqual({})
    const { ask } = setup([...base, E(3, { key: ['門'], cpp: { mode: 'off' } })])
    const h = ask({ scan: '門', taskLore: { modes: ['constant'] } })
    expect([st(h, 'l1'), st(h, 'l2'), st(h, 'l3')]).toEqual(['idle', 'constant', 'off'])
  })

  it('整份請求：覆寫與任務設定經過外殼送到掛點（嚴格模式下不改狀態）', async () => {
    const { FakeProvider } = await import('../../src')
    const { sectionOf } = await import('../../src/shell/ai/fakeProvider')
    const fake = new FakeProvider()
    const { game } = makeGame({
      fake, features: [loreFeature], content: [{ id: 'lore_more', content: { lore_entry: [E(1, { key: ['招牌'], content: 'ORIG' })] as never } }],
      // M7-context-core 第 4 項：世界書預設關，提示詞組的 tasks.narrate.lore.on 打開；觸發的條目進場景層（<worldbook> 拿掉）
      promptset: { format: 'cpp-promptset', version: 1, name: 't', tasks: { narrate: { lore: { on: true } } }, lore: { overrides: [{ uid: 1, content: 'EDITED' }], added: [{ uid: 2, key: ['招牌'], content: 'ADDED' }] } },
    })
    const r = await game.act({ kind: 'free', text: '我看那塊招牌' })
    expect(r.status).toBe('applied')
    const req = fake.requestsFor('narrate').at(-1)!
    expect(sectionOf(req, 'worldbook')).toBeNull()
    const wb = req.messages.map((m) => m.content).join('\n')
    expect(wb).toContain('EDITED')
    expect(wb).toContain('ADDED')
    expect(wb).not.toContain('ORIG')
  })
})
