// 白箱 S1（dev/work/long-run-2026-12-23.md 第二節）：shell/packs.ts、shell/arrival.ts 的退路與壞輸入（DATA 15.2、15.3、15.5；dev/adr/0024 D2、D10）。
// 不變式 4430。內容用測試自帶的最小假資料；世界包照原樣交給引擎，這裡只看它不丟錯、寫得出原因。
// 找到的錯寫在 dev/reports/whitebox/S1.md；it.fails 的名字帶報告裡的編號。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, ReportDraft } from '../../src'
import { ContentError, Game, previewWorld } from '../../src'
import { compareSavePacks } from '../../src/shell/packs'
import { arrivalState, destination, entersNewPlace } from '../../src/shell/arrival'
import { makeGame, makePack, makeState, stateHash } from '../../src/testkit'

const OWNER = 's1_packs'
const KINDS: Feature = {
  id: OWNER,
  install(k) {
    k.content.defineKind({ kind: 't_item', owner: OWNER, validate: (e) => (typeof e.name === 'string' ? [] : ['name 要是文字']) })
  },
}
const base = (): ContentPack => ({ id: 'core', content: { t_item: [{ id: 'it_a', name: '甲' }] } })
const mine = (id = 'mine', over: Record<string, unknown> = {}) => ({ ...makePack('player', { t_item: [{ id: `it_${id}`, name: id }] }, { id }), ...over })
const JUNK: unknown[] = [null, 5, 'x', true, [], {}, [null], { t_item: null }, { t_item: [null] }, { t_item: {} }]

describe('S1 壞掉的世界包（不變式 4430；DATA 15.3「玩家的包怎麼錯都不丟，寫在報告裡」）', () => {
  it('整包不是物件、每一個欄位換成別的型別：不丟錯，報告照樣一包一列', () => {
    const packs: unknown[] = [null, 5, 'abc', [], {}, ...['content', 'remove', 'needs', 'name', 'version', 'role', 'author', 'adult', 'format', 'id'].flatMap((f) => JUNK.map((j) => mine('mine', { [f]: j })))]
    for (const pack of packs) {
      const r = previewWorld([pack, mine('other')], { features: [KINDS], content: [base()] })
      expect(r.report.packs, JSON.stringify(pack)).toHaveLength(3)
      const row = r.report.packs[1]!
      if (row.status === 'rejected') expect(row.problems.length).toBeGreaterThan(0)
      // 壞的那一包不影響後面的
      expect(r.report.packs[2]!.status, JSON.stringify(pack)).toBe('ok')
      expect(r.applied.map((x) => x.id)).toContain('other')
    }
  })

  it('不是物件的包：id 用第幾個代替，名字照它', () => {
    const r = previewWorld([null, 'abc'], { features: [KINDS], content: [base()] })
    expect(r.report.packs.slice(1).map((x) => [x.id, x.name, x.status])).toEqual([['#1', '#1', 'rejected'], ['#2', '#2', 'rejected']])
  })

  it('內容種類、id 是物件原型上的名字：當一般的名字處理', () => {
    const pack = JSON.parse(JSON.stringify(mine()).replace('"t_item"', '"__proto__"')) as unknown
    const r = previewWorld([pack, mine('p2', { content: { constructor: [{ id: 'a', name: 'a' }] } }), mine('p3', { content: { t_item: [{ id: 'constructor', name: '乙' }] } })], { features: [KINDS], content: [base()] })
    expect(r.report.packs.slice(1).map((x) => x.status)).toEqual(['rejected', 'rejected', 'ok'])
    expect(({} as Record<string, unknown>).id).toBeUndefined()
  })

  it('作者與成人標示放進報告；什麼都不給也試得起來', () => {
    const r = previewWorld([mine('mine', { author: '某人', adult: true })], { features: [KINDS], content: [base()] })
    expect(r.report.packs[1]).toMatchObject({ author: '某人', adult: true, status: 'ok' })
    expect(r.report.packs[0]).not.toHaveProperty('author')
    expect(previewWorld([])).toMatchObject({ applied: [], report: { packs: [], warnings: [], rounds: 1 } })
  })

  it('存檔沒有記包：比對是空的', () => {
    expect(compareSavePacks(undefined, [{ id: 'a', version: 1 }])).toEqual({ missing: [], changed: [] })
  })
})

// 換包失敗的替身：旗標開著、那個包不在時，讀檔修復丟錯（進行中的戰鬥對不上新的內容也走同一條失敗的路）
const picky: Feature = { id: 's1_picky', install: (k) => k.hooks.on('save.loaded', 's1_picky', ({ state }) => { if (state.flags.s1_need && !k.content.has('t_item', 'it_mine')) throw new Error('少了 it_mine') }) }
const flagged: ReportDraft = { kind: 'system', action: 's1.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: 's1_need', value: true }], outcome: { result: 'ok', summary: '記一下。' } }

describe('S1 換包、帶包開局失敗（不變式 4430；DATA 15.5「失敗什麼都不換」）', () => {
  it('setPacks 失敗：回原因；kernel、任務表、套上的包、載入報告、狀態、回退都和之前一樣，還玩得下去', () => {
    const game = new Game({ features: [KINDS, picky], content: [base()], packs: [mine()] })
    game.newGame({ seed: 1 })
    game.commit(flagged)
    const was = { k: game.k, tasks: game.tasks, report: game.loadReport, hash: stateHash(game.state) }
    expect(game.setPacks([mine('other')])).toMatch(/少了 it_mine/)
    expect(game.k).toBe(was.k)
    expect(game.tasks).toBe(was.tasks)
    expect(game.loadReport).toBe(was.report)
    expect(game.packs.map((p) => p.id)).toEqual(['mine'])
    expect(stateHash(game.state)).toBe(was.hash)
    expect(game.undo.size).toBe(1)
    expect(game.undoSteps()).toBe(true)
  })

  it('帶包開局、建角丟錯：原本那一局與那一組包原樣留著', () => {
    const game = new Game({ features: [KINDS], content: [base()], packs: [mine()] })
    game.newGame({ seed: 1 })
    const k = game.k, hash = stateHash(game.state)
    let seen = false
    expect(() => game.newGame({ seed: 2, packs: [mine('other')], setup: (_s, kernel) => { seen = kernel.content.has('t_item', 'it_other'); throw new Error('建角被擋下') } })).toThrow('建角被擋下')
    expect(seen).toBe(true)
    expect(game.k).toBe(k)
    expect(stateHash(game.state)).toBe(hash)
    expect(game.packs.map((p) => p.id)).toEqual(['mine'])
  })

  it('內建的包 manifest 壞掉：開不起來就丟 ContentError（內建的錯不吞掉）', () => {
    expect(() => new Game({ content: [{ ...makePack('base', {}), version: 0 }] })).toThrow(ContentError)
  })

  it.fails('S1-7：讀過一份少了包的存檔之後開新局：新的一局不再說「存檔記的包不見了」', () => {
    const old = new Game({ features: [KINDS], content: [base()], packs: [mine()] })
    old.newGame({ seed: 1 })
    const game = new Game({ features: [KINDS], content: [base()] })
    expect(game.load(old.save())).toBeNull()
    expect(game.loadReport.save!.missing).toEqual([{ id: 'mine', version: 1 }])
    game.newGame({ seed: 2 })
    expect(game.state.packs).toBeUndefined()
    expect(game.loadReport.save?.missing ?? []).toEqual([])
  })
})

describe('S1 走進新的地方（不變式 4393、4399；AI_TASKS 3.2 節第 3 步）', () => {
  const to = (loc: Record<string, unknown> | undefined, more: ReportDraft['changes'] = []): ReportDraft => ({
    kind: 'action', action: 's1.go', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '走。' }, changes: [...more, ...(loc ? [{ op: 'location', to: loc } as never] : [])],
  })
  const at = { district: 'd1', block: 'b1', facility: 'f1' }

  it('最後一個 location 變更算數；沒有、寫壞的不算', () => {
    expect(destination(to(undefined))).toBeNull()
    expect(destination(to(undefined, [{ op: 'location', to: 'x' } as never]))).toBeNull()
    expect(destination(to({ block: 'b2' }, [{ op: 'location', to: { block: 'b9' } } as never]))).toEqual({ block: 'b2' })
  })

  it('換設施、街區、區才算；走出店回到同一塊街區不算', () => {
    const s = makeState({ patch: { location: at } })
    expect(entersNewPlace(s, to({ ...at, facility: 'f2' }))).toBe(true)
    expect(entersNewPlace(s, to({ district: 'd1', block: 'b2' }))).toBe(true)
    expect(entersNewPlace(s, to({ district: 'd2' }))).toBe(true)
    expect(entersNewPlace(s, to({ district: 'd1', block: 'b1' }))).toBe(false)
    expect(entersNewPlace(s, to(at))).toBe(false)
  })

  it('到了之後的狀態：同一份草稿只算一次；變更套不起來退回只換位置；都不動真正的狀態', () => {
    const { game } = makeGame()
    const hash = stateHash(game.state)
    const go = to({ district: 'd2', block: 'b2' }, [{ op: 'cash', delta: 5 } as never])
    const there = arrivalState(game.k, game.state, go)!
    expect(there.location.block).toBe('b2')
    expect(arrivalState(game.k, game.state, go)).toBe(there)
    const broke = arrivalState(game.k, game.state, to({ district: 'd2', block: 'b2' }, [{ op: 'no_such_op' } as never]))!
    expect(broke.location).toEqual({ district: 'd2', block: 'b2' })
    expect(broke.money).toEqual(game.state.money)
    expect(arrivalState(game.k, game.state, to(undefined))).toBeNull()
    expect(stateHash(game.state)).toBe(hash)
  })
})
