// 白箱測試（M6 收尾・丙）：features/director 的 M6 新增部分——觸發點帶來的代號（tokens.ts）與事件的 where（model.ts 的 matchesWhere、存檔裡的代號）。
// 規格：DATA 第 4 節「事件指觸發點的東西」；dev/work/M6-data-seams.md 第 2、3 項（$faction、where 認布林與數字）；EVENTS 2.1 節（where 的鍵寫複數也認單數）。
// 補的是覆蓋率報告上沒走到的分支：沒有勢力這個內容種類、勢力沒有名字、指示的 faction 換不到、foes 裡不是物件的一筆、非 fight 的指示、where 的複數鍵退回單數、
// 觸發點沒有那個鍵時改看 location、存檔裡形狀不對的代號。都是純函式，不經過提交。

import { describe, expect, it } from 'vitest'
import { directorOf, matchesWhere, readTokens, settleTokens, tokenNames, tokensOf } from '../../src/features/director'
import { leftToken } from '../../src/features/director/tokens'

type Rec = Record<string, unknown>
const content = (factions: Record<string, Rec> | null) => ({
  content: {
    hasKind: (kind: string) => kind === 'faction' && factions !== null,
    get: (_kind: string, id: string) => factions?.[id],
  },
}) as never

describe('tokens.ts：代號（DATA 第 4 節；M6-data-seams 第 2 項）', () => {
  it('leftToken：整份結構往下找；只有整個字串剛好是 $小寫鍵 才算；「$500」「$Faction」「x $a」不算', () => {
    expect(leftToken('$faction')).toBe(true)
    expect(leftToken({ a: [{ b: ['ok', '$a'] }] })).toBe(true)
    for (const v of ['$500', '$Faction', 'x $a', '$', 5, null, undefined, true, [], {}]) expect(leftToken(v), String(v)).toBe(false)
  })

  it('tokensOf／readTokens：不是物件是 undefined；鍵要小寫英數與底線開頭是字母（_x、1x、Faction 不收）', () => {
    expect(tokensOf(null)).toBeUndefined()
    expect(tokensOf(['faction'])).toBeUndefined()
    expect(tokensOf({ _x: 'a', '1x': 'b', Faction: 'c', ok_1: 'd' })).toEqual({ ok_1: 'd' })
    expect(readTokens('faction')).toBeUndefined()
    expect(readTokens({ faction: 'f_a', n: 3 })).toEqual({ faction: 'f_a' })
  })

  it('tokenNames：值是勢力的 id 用勢力的名字；沒有勢力這個內容種類、查不到、名字是空的或不是字串都原樣；沒有代號是空的', () => {
    expect(tokenNames(content({ f_a: { id: 'f_a', name: '甲公司' } }), { faction: 'f_a', face: 'net' })).toEqual({ faction: '甲公司', face: 'net' })
    expect(tokenNames(content(null), { faction: 'f_a' })).toEqual({ faction: 'f_a' })
    expect(tokenNames(content({ f_a: { id: 'f_a', name: '' }, f_b: { id: 'f_b', name: 3 } }), { a: 'f_a', b: 'f_b' })).toEqual({ a: 'f_a', b: 'f_b' })
    expect(tokenNames(content({}), undefined)).toEqual({})
  })

  it('settleTokens：換不到的 fight 指示——自己的 faction 拿掉、敵人換成 none；foes 裡不是物件的、已經換好的照留；不是 fight 的指示原樣留著（鍵照舊）', () => {
    const isDirective = (e: Rec) => e.kind === 'fight' || e.kind === 'move'
    const isSeam = () => false
    const fight = { kind: 'fight', faction: ['$faction'], foes: ['raw', { from: 'enemy_pick', faction: 'f_b' }, { from: 'enemy_pick', faction: '$faction' }], place: '$block' }
    const move = { kind: 'move', to: '$block' }
    const [f, m] = settleTokens([fight, move], isDirective, isSeam)
    expect(f).toEqual({ kind: 'fight', foes: ['raw', { from: 'enemy_pick', faction: 'f_b' }, { from: 'enemy_pick', faction: 'none' }], place: '$block' })
    expect(m).toBe(move)
    // 傳進來的不改
    expect(fight.faction).toEqual(['$faction'])
    // fight 的 foes 不是陣列：照留
    expect(settleTokens([{ kind: 'fight', faction: '$faction', foes: 'x' }], isDirective, isSeam)).toEqual([{ kind: 'fight', foes: 'x' }])
  })
})

describe('matchesWhere（EVENTS 2.1 節；M6-data-seams 第 3 項）：鍵、location 與值的寫法', () => {
  it('沒有 where 一律成立；where 是空的物件也成立', () => {
    expect(matchesWhere(undefined, undefined, {})).toBe(true)
    expect(matchesWhere({}, undefined, {})).toBe(true)
  })

  it('鍵寫複數（blocks）時，觸發點與 location 只有單數（block）也認；兩個都有時用複數那個', () => {
    expect(matchesWhere({ blocks: ['b1', 'b2'] }, { block: 'b2' }, {})).toBe(true)
    expect(matchesWhere({ blocks: 'b1' }, undefined, { block: 'b1' })).toBe(true)
    expect(matchesWhere({ blocks: 'b1' }, { blocks: 'b9', block: 'b1' }, {})).toBe(false)
  })

  it('觸發點沒有這個鍵（或是 null）改看 location；兩邊都沒有不成立；觸發點有、對不上時不再看 location', () => {
    expect(matchesWhere({ district: 'd1' }, { face: 'net' }, { district: 'd1' })).toBe(true)
    expect(matchesWhere({ district: 'd1' }, { district: null }, { district: 'd1' })).toBe(true)
    expect(matchesWhere({ district: 'd1' }, {}, {})).toBe(false)
    expect(matchesWhere({ district: 'd1' }, { district: 'd2' }, { district: 'd1' })).toBe(false)
  })

  it('觸發點帶的是陣列：任一個對上就成立；陣列裡的物件、null 比不到（略過，不丟錯）', () => {
    expect(matchesWhere({ tag: 'x' }, { tag: [{ a: 1 }, null, 'x'] }, {})).toBe(true)
    expect(matchesWhere({ tag: 'x' }, { tag: [{ a: 1 }, null] }, {})).toBe(false)
    expect(matchesWhere({ depth: [1, 2] }, { depth: ['2'] }, {})).toBe(true)
    expect(matchesWhere({ on: false }, { on: false }, {})).toBe(true)
    expect(matchesWhere({ on: false }, { on: 0 }, {})).toBe(false)
  })

  it('NaN 與 Infinity 比不到（whereKey 只收有限的數字）', () => {
    expect(matchesWhere({ n: 1 }, { n: Number.NaN }, {})).toBe(false)
    expect(matchesWhere({ n: 1 }, { n: [Infinity, 1] }, {})).toBe(true)
  })
})

describe('directorOf：存檔裡排隊的代號（M6-data-seams 第 2 項：代號跟著排隊走）', () => {
  const queued = (tokens: unknown): Rec => ({ event: 'ev_a', scope: 's', trigger: 'trace', from: 0, until: 10, tokens })

  it('代號只留非空的字串值；一個都不剩就沒有 tokens 這個鍵；不是物件的整個拿掉、那一筆照留', () => {
    const d = directorOf({ ext: { director: { deferred: [queued({ faction: 'f_a', n: 3, e: '' }), queued({ n: 3 }), queued('f_a')], notices: [queued(null)] } } })
    expect(d.deferred).toHaveLength(3)
    expect(d.deferred[0]!.tokens).toEqual({ faction: 'f_a' })
    expect('tokens' in d.deferred[1]!).toBe(false)
    expect('tokens' in d.deferred[2]!).toBe(false)
    expect('tokens' in d.notices[0]!).toBe(false)
  })

  it('其他形狀不對的部分當成空的：scopes、seen、seeded、in_commission', () => {
    const d = directorOf({ ext: { director: {
      scopes: { a: { until: 1, day: 1, count: 1 }, b: { until: 'x' }, c: 3 },
      seen: { ev_a: 3, ev_b: 'x' },
      seeded: [{ id: 'ev_c', since: 5 }, { id: '', since: 1 }, 'x'],
      in_commission: { id: 'c1', events: 'ev_a' },
    } } })
    expect(Object.keys(d.scopes)).toEqual(['a'])
    expect(d.seen).toEqual({ ev_a: 3 })
    expect(d.seeded).toEqual([{ id: 'ev_c', since: 5 }])
    expect(d.in_commission).toBeUndefined()
    expect(directorOf({ ext: { director: { seeded: [{ id: 3 }] } } }).seeded).toBeUndefined()
  })
})
