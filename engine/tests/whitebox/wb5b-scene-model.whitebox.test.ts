// 白箱第 5b 批（W5b-22～W5b-23）：features/scene 的 model.ts 沒走到的分支：骰的讀法、文字、擲、範圍、升級；性經歷的紀錄（讀存檔、一場之後、多人、最喜歡的人、一句話、單人）。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：LEWD_SYSTEM 3.4、3.5 節（連接的骰、單人的一場第九點）；M7-small-1 IN2（骰的陣列）；dev/adr/0057 第一節；M4-scene-close（性質的次數、最喜歡的人、一句話）；0ku-2（對象的名字）。純函式。

import { describe, expect, it } from 'vitest'
import { NOTES_MAX, bumpDie, dieRange, dieText, favoriteOf, parseDice, parseDie, recordScene, recordSceneWith, recordSolo, rollDie, sexRecordOf } from '../../src/features/scene/model'

describe('W5b-22 骰：讀法、文字、擲、範圍、升級（LEWD_SYSTEM 3.4 節；M7-small-1 IN2；dev/adr/0057 第一節）', () => {
  it('讀一個骰：沒寫是沒有；整數與整數字串是固定值；d6 是一顆；顆數 1～20、面數 2～100 以外與亂寫是 null', () => {
    expect(parseDie(undefined)).toEqual({ sign: 1, n: 0, sides: 0, flat: 0 })
    expect(parseDie(-3)).toEqual({ sign: -1, n: 0, sides: 0, flat: 3 })
    expect(parseDie(' -2 ')).toEqual({ sign: -1, n: 0, sides: 0, flat: 2 })
    expect(parseDie('d6')).toEqual({ sign: 1, n: 1, sides: 6, flat: 0 })
    expect(parseDie('-2d8')).toEqual({ sign: -1, n: 2, sides: 8, flat: 0 })
    for (const bad of [1.5, '0d6', '21d6', '1d1', '1d101', '2x6', {}, true]) expect(parseDie(bad), JSON.stringify(bad)).toBeNull()
  })

  it('讀一串骰：空陣列、裡面有一個壞的是 null；只有一組沒有 plus；其餘幾組放進 plus', () => {
    expect(parseDice([])).toBeNull()
    expect(parseDice(['1d6', 'x'])).toBeNull()
    expect(parseDice(['1d6', null])).toBeNull()
    expect(parseDice(['1d6'])).toEqual({ sign: 1, n: 1, sides: 6, flat: 0 })
    expect(parseDice(['1d6', '-1d3', 2])).toEqual({ sign: 1, n: 1, sides: 6, flat: 0, plus: [{ sign: -1, n: 1, sides: 3, flat: 0 }, { sign: 1, n: 0, sides: 0, flat: 2 }] })
  })

  it('文字：沒有是 0；照序接起來、負的用「−」；第一組是 0 時從下一組起算不帶「+」', () => {
    expect(dieText(parseDice(0)!)).toBe('0')
    expect(dieText(parseDice(['2d6', '-1d3'])!)).toBe('2d6−1d3')
    expect(dieText(parseDice(['1d6', 2])!)).toBe('1d6+2')
    expect(dieText(parseDice([0, '1d3'])!)).toBe('1d3')
    expect(dieText(parseDie(-4)!)).toBe('−4')
  })

  it('擲：多的顆數只加在第一組有骰子的上面；負的組扣掉', () => {
    const seq = (faces: number[]) => { let i = 0; return { int: () => faces[i++]! } }
    expect(rollDie(seq([6, 6, 1]), parseDice([3, '1d6', '-1d3'])!, 1)).toBe(3 + 12 - 1)
    expect(rollDie(seq([]), parseDie(5)!, 2)).toBe(5) // 只有固定值：多的顆數沒地方加
  })

  it('範圍：負的組把上下限倒過來扣；多的顆數加在第一組有骰子的上面', () => {
    expect(dieRange(parseDice(['2d6', '-1d4'])!)).toEqual({ min: 2 - 4, max: 12 - 1, avg: 7 - 2.5 })
    expect(dieRange(parseDice([1, '1d6'])!, 1)).toEqual({ min: 3, max: 13, avg: 8 })
  })

  it('升級：照階梯升面數，已經最高不升；固定值不動；plus 的每一組都升', () => {
    expect(bumpDie(parseDie('1d6')!, 1)).toEqual({ sign: 1, n: 1, sides: 8, flat: 0 })
    expect(bumpDie(parseDie('1d20')!, 2)).toEqual({ sign: 1, n: 1, sides: 20, flat: 0 })
    expect(bumpDie(parseDie('1d5')!, 1).sides).toBe(6) // 不在階梯上的升到比它大的下一階
    expect(bumpDie(parseDice([2, '1d4'])!, 1)).toEqual({ sign: 1, n: 0, sides: 0, flat: 2, plus: [{ sign: 1, n: 1, sides: 6, flat: 0 }] })
  })
})

describe('W5b-23 性經歷的紀錄（LEWD_SYSTEM 3.5 節；M4-scene-close；0ku-2）', () => {
  it('讀存檔：形狀不對的欄位當 0 或空的；對象的人數取寫的與實際人數的大的；其他鍵原樣留著', () => {
    const r = sexRecordOf({ ext: { sex_record: { partners: 1, times: -3, service_times: 2.7, people: { a: 2, b: 0, c: 'x', d: 1.5 }, positions: ['p', 3], tags: 'x', solo_times: 4, custom: { a: 1 } } } } as never)
    expect(r).toMatchObject({ partners: 2, times: 0, service_times: 2, people: { a: 2, d: 1 }, positions: [], tags: [], solo_times: 4, custom: { a: 1 } })
    expect(sexRecordOf(undefined)).toEqual({ partners: 0, times: 0, service_times: 0, people: {}, positions: [], tags: [] })
  })

  it('一場之後：加一次、服務另外算、第一次只記一回、體位與標籤去重、性質的次數、對象的外觀與名字；建角給的人數不被蓋掉', () => {
    const base = { ...sexRecordOf(undefined), partners: 5 }
    const one = recordScene(base, { partner: 'a', partnerName: '阿', service: true, positions: ['p1'], tags: ['t1'], nature: 'trade', look: { body: 'fem' } })
    expect(one).toMatchObject({ times: 1, service_times: 1, partners: 5, people: { a: 1 }, first: { with: '阿', note: '' }, positions: ['p1'], tags: ['t1'], kinds: { trade: 1 }, looks: { a: { body: 'fem' } }, names: { a: '阿' } })
    const two = recordScene(one, { partner: 'b', partnerName: '', service: false, positions: ['p1', 'p2'], tags: ['t1'], look: {} })
    expect(two).toMatchObject({ times: 2, service_times: 1, people: { a: 1, b: 1 }, first: { with: '阿' }, positions: ['p1', 'p2'], tags: ['t1'], kinds: { trade: 1 } })
    expect(two.names).toEqual({ a: '阿' }) // 沒有名字不記
    expect(two.looks).toEqual({ a: { body: 'fem' } }) // 空的外觀不記
    expect(base.times).toBe(0) // 不改原本的
  })

  it('最喜歡的人：次數最多；一樣多看 tie，再一樣留原本的最愛，再一樣取先出現的；沒有人是 undefined', () => {
    expect(favoriteOf({ people: {} })).toBeUndefined()
    expect(favoriteOf({ people: { a: 1, b: 3, c: 2 } })).toBe('b')
    expect(favoriteOf({ people: { a: 2, b: 2 } })).toBe('a')
    expect(favoriteOf({ people: { a: 2, b: 2 }, favorite: 'b' })).toBe('b')
    expect(favoriteOf({ people: { a: 2, b: 2 }, favorite: 'b' }, (id) => (id === 'a' ? 1 : 0))).toBe('a')
  })

  it('多人的一場：每個對象各記一筆、名字與外觀；重新算最喜歡的人；沒有對象時只重算', () => {
    const rec = recordSceneWith(sexRecordOf(undefined), { partners: [{ id: 'a', name: '阿' }, { id: 'b', name: '貝', look: { look_gender: 'female' } }, { id: 'a', name: '阿' }], service: false, positions: [], tags: [], nature: 'mutual' })
    expect(rec).toMatchObject({ times: 1, people: { a: 2, b: 1 }, partners: 2, favorite: 'a', names: { a: '阿', b: '貝' }, looks: { b: { look_gender: 'female' } }, kinds: { mutual: 1 } })
    const none = recordSceneWith(rec, { partners: [], service: false, positions: [], tags: [] })
    expect(none.times).toBe(1)
    expect(none.favorite).toBe('a')
  })

  it('一句話：同一個人新的蓋掉舊的並排到最後；最多留 NOTES_MAX 筆，舊的先丟', () => {
    const notes: Record<string, string> = {}
    for (let i = 0; i < NOTES_MAX; i++) notes[`n${i}`] = `第${i}句`
    const start = { ...sexRecordOf(undefined), notes }
    const rec = recordSceneWith(start, { partners: [{ id: 'n0', name: '零' }], service: false, positions: [], tags: [], notes: { n0: '新的', z: '新人' } })
    const keys = Object.keys(rec.notes!)
    expect(keys).toHaveLength(NOTES_MAX)
    expect(keys.slice(-2)).toEqual(['n0', 'z'])
    expect(rec.notes!.n0).toBe('新的')
    expect(keys).not.toContain('n1') // 最舊的那一筆丟掉
  })

  it('單人：只加單人的次數、姿勢與標籤；次數、對象、第一次不動', () => {
    const base = { ...sexRecordOf(undefined), solo_times: 'x' as unknown, solo_poses: ['s1'] }
    const r = recordSolo(base as never, { poses: ['s1', 's2'], tags: ['t'] })
    expect(r).toMatchObject({ solo_times: 1, solo_poses: ['s1', 's2'], tags: ['t'], times: 0, partners: 0 })
    expect(r.first).toBeUndefined()
    expect(recordSolo(r, { poses: [], tags: ['t'] })).toMatchObject({ solo_times: 2, tags: ['t'] })
  })
})
