// 白箱第 5c 批（W5c-44～W5c-48）：features/explore 沒走到的分支（地圖實例 ext 的容錯：守衛的組、遭遇卡、巡邏、警戒明細；
// 卡上的敵人名字與等級的退路；會快駭的人；不在格子地圖上時每一個動作的擋法）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：SITES 12.5 節（守衛、警戒、監視器、上鎖的門）；dev/adr/0111 第四、六節；dev/work/M2-explore.md「新的格式與鍵」；M7-netrun-ext 第二節（主控）；0hf（卡上的名字）。

import { describe, expect, it } from 'vitest'
import { ActionBlocked } from '../../src'
import { alertLogOf, alertSum, alertTail, clampGain, crossLine, withEntry } from '../../src/features/explore/alert'
import { askGuard, foeSummary, waitTurn } from '../../src/features/explore/contact'
import { contactOf, dcBase, extOf, gradeOf, groupsOf, guardOf, placeGuards, strList } from '../../src/features/explore/ext'
import { moverOf } from '../../src/features/explore/guards'
import { loopBlock, masterOf, seizeRoll, unlockBlock, useAt } from '../../src/features/explore/uses'
import { makeState } from '../../src/testkit'

const blocked = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}

describe('W5c-44 守衛的組（dev/adr/0111 第四節：壞掉的欄位當沒寫；同一個 G 只算前面那一組）', () => {
  it('groupsOf：沒有 guards 或不是物件是空的；沒有 foes 的組略過；members 壞的濾掉、count 壞了當 1；members 濾完是空的退回舊寫法', () => {
    expect(groupsOf(undefined)).toEqual([])
    expect(groupsOf({ guards: [] })).toEqual([])
    const g = groupsOf({
      guards: {
        bad: { foes: 'x' },
        g1: { foes: [{}, {}], members: [{ post: 'G1', count: 0 }, { post: 'G1' }, { post: '' }, 3, { post: 'G2', count: 2 }], name: '  ', why: '巡夜', faction: 'f1' },
        G2: { foes: [{}] },
        G3: { foes: [], members: [{ post: 'G1' }] },
      },
    })
    expect(g).toEqual([
      { id: 'g1', foes: [{}, {}], members: [{ post: 'G1', count: 1 }, { post: 'G2', count: 2 }], faction: 'f1', why: '巡夜' },
      // G2 已經被 g1 拿走了：舊寫法的 G2 沒有成員，略過；G3 的 members 濾完是空的，退回舊寫法（自己是 G3，人數至少 1）
      { id: 'G3', foes: [], members: [{ post: 'G3', count: 1 }] },
    ])
  })

  it('guardOf／extOf／placeGuards：查不到是 undefined 或空的；地圖實例不在丟錯', () => {
    expect(guardOf(undefined, 'G1')).toBeUndefined()
    expect(guardOf({ guards: { G1: { foes: 'x' } } }, 'G1')).toBeUndefined()
    expect(guardOf({ guards: { G1: { foes: [] } } }, 'G1')).toEqual({ foes: [] })
    const s = makeState()
    expect(extOf(s, 'm_none')).toEqual({})
    expect(() => placeGuards(s, 'm_none', {})).toThrow('沒有 m_none 這份地圖')
  })

  it('moverOf：位置不是兩個整數、leg 不是整數：當沒有；gone 只收 true', () => {
    expect(moverOf(null)).toBeUndefined()
    expect(moverOf({ at: [1, 1.5], leg: 0 })).toBeUndefined()
    expect(moverOf({ at: [1, 2], leg: '0' })).toBeUndefined()
    expect(moverOf({ at: [1, 2], leg: 3, gone: 'yes' })).toEqual({ at: [1, 2], leg: 3 })
    expect(moverOf({ at: [1, 2], leg: 3, gone: true })).toEqual({ at: [1, 2], leg: 3, gone: true })
  })
})

describe('W5c-45 遭遇卡、等級與 DC 基準（SITES 12.5 節：DC 基準 = 10 + 等級 × 2；壞掉的當沒寫）', () => {
  it('contactOf：缺欄位或 how 不認得當沒有；back 不是兩個整數拿掉；asked 只收 true', () => {
    expect(contactOf({ contact: { group: 'g', by: 'G1', how: 'shout', at: [1, 1] } })).toBeUndefined()
    expect(contactOf({ contact: { group: 'g', by: 'G1', how: 'near', at: [1] } })).toBeUndefined()
    expect(contactOf({ contact: { group: 'g', by: 'G1', how: 'near', at: [1, 1], back: [0, 'x'], asked: 1 } })).toEqual({ group: 'g', by: 'G1', how: 'near', at: [1, 1] })
    expect(contactOf({ contact: { group: 'g', by: 'G1', how: 'ask', at: [1, 1], back: [0, 1], asked: true } })).toEqual({ group: 'g', by: 'G1', how: 'ask', at: [1, 1], back: [0, 1], asked: true })
  })

  it('gradeOf／dcBase：數字夾在 1～5、羅馬數字也收、壞的沒寫；dc_base 有寫照用（四捨五入）、沒寫照等級算', () => {
    expect(gradeOf({ grade: 9 })).toBe(5)
    expect(gradeOf({ grade: 'IV' })).toBe(4)
    expect(gradeOf({ grade: 'VI' })).toBeUndefined()
    expect(gradeOf({ grade: Number.NaN })).toBeUndefined()
    expect(dcBase({ dc_base: 13.6 })).toBe(14)
    expect(dcBase({ grade: 'III' })).toBe(16)
    expect(dcBase({ dc_base: 'x' })).toBe(12)
    expect(strList(['a', 1, 'b'])).toEqual(['a', 'b'])
    expect(strList('a')).toEqual([])
  })

  it('foeSummary（0hf）：名字照 unit.name → ref.name → 位階的說法 → 「敵人」；位階不認得用原字；等級不是有限的數是 null；同名同級合併', () => {
    const out = foeSummary([
      { from: 'unit', unit: { name: '鼠型無人機', grade: 2 } },
      { from: 'unit', unit: { name: '鼠型無人機', grade: 2 } },
      { from: 'actor', name: '老闆' } as never,
      { from: 'enemy_pick', rank: 'elite', grade: Number.POSITIVE_INFINITY } as never,
      { from: 'enemy_pick', unit: { rank: 'captain' } } as never,
      { from: 'enemy_pick' } as never,
    ])
    expect(out).toEqual([
      { name: '鼠型無人機', grade: 2, count: 2 },
      { name: '老闆', grade: null, count: 1 },
      { name: '小隊長', grade: null, count: 1 },
      { name: 'captain', grade: null, count: 1 },
      { name: '敵人', grade: null, count: 1 },
    ])
    // 問得到真正的名字時用它
    expect(foeSummary([{ from: 'enemy_pick' } as never], () => '屋頂的信差')).toEqual([{ name: '屋頂的信差', grade: null, count: 1 }])
  })
})

describe('W5c-46 警戒的明細（dev/adr/0111 第六節；SITES 12.5 節：到 60 增援、到 100 最後一段升一級）', () => {
  it('alertLogOf：原因不認得、n 不是有限的數、沒有 text 的丟掉；sheet、zone、steps 壞了拿掉', () => {
    const log = alertLogOf({ alert_log: [{ why: 'camera', n: 2, text: '監視器', sheet: 1, zone: 'A', steps: Number.NaN }, { why: 'fire', n: 1, text: 'x' }, { why: 'seen', n: Infinity, text: 'x' }, { why: 'seen', n: 1 }, 7] })
    expect(log).toEqual([{ why: 'camera', n: 2, text: '監視器', zone: 'A' }])
    expect(alertLogOf({ alert_log: 'x' })).toEqual([])
    expect(alertSum([...log, { why: 'other', n: -1, text: '' }])).toBe(1)
  })

  it('alertTail 負的寫減號；clampGain 夾在 0～100；crossLine 同時跨過 60 與 100 只寫到頂那一句；沒跨過是空的', () => {
    expect(alertTail(-3)).toBe('（警戒 -3）')
    expect(alertTail(5)).toBe('（警戒 +5）')
    expect(clampGain(98, 5)).toBe(2)
    expect(clampGain(3, -5)).toBe(-3)
    expect(crossLine(50, 100)).toMatch(/^警戒到頂了/)
    expect(crossLine(59, 60)).toBe('警戒到了 60，下一場會有增援。')
    expect(crossLine(60, 99)).toBe('')
    const ext = { alert_log: [{ why: 'bad' }] }
    expect(withEntry(ext, { why: 'seen', n: 5, text: '被看到' })).toEqual({ alert_log: [{ why: 'seen', n: 5, text: '被看到' }] })
    expect(ext.alert_log).toHaveLength(1)
  })
})

describe('W5c-47 會快駭的人（M7-netrun-ext 第二節：master_tier 最高而且 ≥ 1，同分取隊伍前面；夾在 0～5，不是有限的數當 0）', () => {
  const state = () => {
    const s = makeState()
    s.party = ['pc', 'a', 'b', 'ghost']
    s.actors.a = { ...s.actors.pc!, id: 'a' }
    s.actors.b = { ...s.actors.pc!, id: 'b' }
    return s
  }
  const k = (tiers: Record<string, number> | null) => ({ stats: { hasStat: () => tiers !== null, stat: (_s: unknown, id: string) => tiers?.[id] ?? 0 } }) as never
  it('沒有人定義 master_tier 是 null；都是 0 是 null；NaN 當 0；同分取前面；超過 5 也只算 5（不會贏過真的 5 的前面的人）', () => {
    expect(masterOf(k(null), state())).toBeNull()
    expect(masterOf(k({ pc: 0, a: 0.5 }), state())).toBeNull()
    expect(masterOf(k({ pc: Number.NaN, a: 2, b: 2 }), state())).toBe('a')
    expect(masterOf(k({ pc: 5, a: 99 }), state())).toBe('pc')
  })
})

describe('W5c-48 不在格子地圖上（SITES 12.5 節：每一個格子上的動作都先問站在哪；不改狀態）', () => {
  const k = {} as never
  it('撬鎖、迴圈、接管、找守衛、等一拍：現在不在格子地圖上；撬鎖的手法不認得先擋；useAt 不認得的用途丟錯', () => {
    const s = makeState()
    const before = JSON.stringify(s)
    expect(unlockBlock(k, s, [1, 1], 'kick' as never)).toBe('只能撬鎖（pick）、破門（break）或駭開（hack）。')
    expect(unlockBlock(k, s, [1, 1], 'pick')).toBe('現在不在格子地圖上。')
    expect(loopBlock(k, s, 'S1')).toBe('現在不在格子地圖上。')
    expect(blocked(() => seizeRoll(k, s, 'C1'))).toBe('現在不在格子地圖上。')
    expect(blocked(() => askGuard(k, s, 'G1'))).toBe('現在不在格子地圖上。')
    expect(blocked(() => waitTurn(k, s))).toBe('現在不在格子地圖上。')
    expect(() => useAt(k, s, 'grid.fly')).toThrow('這一格沒有「grid.fly」可以做。')
    expect(JSON.stringify(s)).toBe(before)
  })
})
