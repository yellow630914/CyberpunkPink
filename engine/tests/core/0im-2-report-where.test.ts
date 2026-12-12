// 0im ②：報告的地名（核心的掛點 report.where 與 report.location.label；dev/adr/0116；dev/work/0im-2.md）。
// 不變式 3247～4：見 dev/work/0im-2.md 第三節。
// 這一份只驗核心：用替身的回答（測試自己掛的處理函式），不裝任何功能。功能的回答（暗礁、沉船帶、深海、群落、委託副本）在 tests/features/0im-2-report-where.test.ts。

import { describe, expect, it } from 'vitest'
import type { Change, GameState, ReportDraft } from '../../src/core'
import { ChangeError, archiveEntryOf, clone, commitReport, commitReportAll, createKernel, labeledLocation, reportLabelOf } from '../../src/core'
import { makeState } from '../../src/testkit'

const draft = (changes: Change[], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'system', action: 'wb.where', location: { district: 'd_hive', block: 'b_atrium', facility: 'F1' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '地名' }, ...extra,
})
const kernel = () => {
  const k = createKernel()
  k.strict = true
  return k
}
/** 替身的活動：state.flags.away 是文字時回答那個地名（牆外的某處），否則不回答 */
const awayWhere = (rank = 30) => ({ state }: { state: GameState }) => (typeof state.flags.away === 'string' ? { rank, label: ['牆外', state.flags.away] } : undefined)

describe('不變式 3247：沒有人回答 report.where 時報告的地點和以前一樣', () => {
  it('沒有任何處理函式：location 原樣（沒有 label 這個鍵）；草稿自己寫的 label 不算，拿掉', () => {
    const k = kernel()
    const s = makeState()
    const r = commitReport(k, s, draft([]))
    expect(r.location).toEqual({ district: 'd_hive', block: 'b_atrium', facility: 'F1' })
    expect('label' in r.location).toBe(false)
    const own = commitReport(k, s, draft([], { location: { block: 'b_atrium', label: ['自己寫的'] } }))
    expect(own.location).toEqual({ block: 'b_atrium' })
  })

  it('有處理函式但這一刻不回答（不在牆外）：一樣沒有 label', () => {
    const k = kernel()
    k.hooks.on('report.where', 'away', awayWhere())
    const s = makeState()
    expect(commitReport(k, s, draft([])).location).toEqual({ district: 'd_hive', block: 'b_atrium', facility: 'F1' })
    expect(reportLabelOf(k, s)).toBeNull()
  })
})

describe('不變式 3248：人在活動的地方時，報告帶那裡的地名；區、街區、設施、子網照舊', () => {
  it('回答寫進 location.label；district、block、facility、subnet 原樣；state.location 沒有 label', () => {
    const k = kernel()
    k.hooks.on('report.where', 'away', awayWhere())
    const s = makeState({ patch: { flags: { away: '鏡潮・海域的中心' } } })
    const r = commitReport(k, s, draft([], { location: { district: 'net', block: 'b_whale', facility: 'F2', subnet: { id: 'deep', layer: 2 } } }))
    expect(r.location).toEqual({ district: 'net', block: 'b_whale', facility: 'F2', subnet: { id: 'deep', layer: 2 }, label: ['牆外', '鏡潮・海域的中心'] })
    expect(s.reports.at(-1)!.location.label).toEqual(['牆外', '鏡潮・海域的中心'])
    expect('label' in s.location).toBe(false)
    expect(reportLabelOf(k, s)).toEqual(['牆外', '鏡潮・海域的中心'])
  })

  it('好幾個回答取 rank 最大的（最裡面的）；同 rank 取先安裝的；頭尾空白去掉、空的格子拿掉，全空當沒回答', () => {
    const k = kernel()
    k.hooks.on('report.where', 'outer', () => ({ rank: 20, label: ['暗礁', '通路'] }))
    k.hooks.on('report.where', 'inner', () => ({ rank: 40, label: [' 牆外 ', '', '渡口'] }))
    k.hooks.on('report.where', 'same', () => ({ rank: 40, label: ['後裝的', '同 rank'] }))
    k.hooks.on('report.where', 'empty', () => ({ rank: 99, label: ['  ', ''] }))
    const s = makeState()
    expect(commitReport(k, s, draft([])).location.label).toEqual(['牆外', '渡口'])
  })

  it('用這一份開始時的狀態問：草稿的變更把活動收掉，這一份照樣寫活動的地名；下一份就不寫', () => {
    const k = kernel()
    k.hooks.on('report.where', 'away', awayWhere())
    const s = makeState({ patch: { flags: { away: '無燈海' } } })
    const leave = commitReport(k, s, draft([{ op: 'flag', key: 'away', value: null } as Change]))
    expect(leave.location.label).toEqual(['牆外', '無燈海'])
    expect(commitReport(k, s, draft([])).location).not.toHaveProperty('label')
  })

  it('掛鉤接著提交的報告各自問（用它們自己開始時的狀態）', () => {
    const k = kernel()
    k.hooks.on('report.where', 'away', awayWhere())
    // 走進牆外的那一份：開始時不在牆外（沒有地名）；接著提交的那一份開始時已經在牆外
    k.hooks.on('report.after', 'follow', ({ report }) => (report.action === 'wb.enter' ? [draft([], { action: 'wb.follow' })] : undefined))
    const s = makeState()
    const [enter, follow] = commitReportAll(k, s, draft([{ op: 'flag', key: 'away', value: '渡口' } as Change], { action: 'wb.enter' }))
    expect(enter!.location).not.toHaveProperty('label')
    expect(follow!.location.label).toEqual(['牆外', '渡口'])
  })

  it('report.before 的處理函式讀到的草稿已經有地名', () => {
    const k = kernel()
    k.hooks.on('report.where', 'away', awayWhere())
    const seen: unknown[] = []
    k.hooks.on('report.before', 'reader', ({ draft: d }) => { seen.push(clone(d.location.label)) })
    const s = makeState({ patch: { flags: { away: '鏡潮' } } })
    commitReport(k, s, draft([]))
    expect(seen).toEqual([['牆外', '鏡潮']])
  })

  it('封存的紀錄照抄 label（日誌的封存讀得到同一個地名）', () => {
    const k = kernel()
    k.hooks.on('report.where', 'away', awayWhere())
    const s = makeState({ patch: { flags: { away: '鏡潮' } } })
    const r = commitReport(k, s, draft([]))
    expect(archiveEntryOf(r).location.label).toEqual(['牆外', '鏡潮'])
  })
})

describe('不變式 3249：label 只在報告上，不進 state.location', () => {
  it('location 變更的去處帶 label（例：拿報告的 location 當去處）：套用之後 state.location 沒有 label', () => {
    const k = kernel()
    const s = makeState()
    commitReport(k, s, draft([{ op: 'location', to: { district: 'd_hive', block: 'b_atrium', label: ['舊的地名'] } } as Change]))
    expect(s.location).toEqual({ district: 'd_hive', block: 'b_atrium' })
  })

  it('labeledLocation：不改傳進來的；沒有 label 也不要加時回傳原本那一個', () => {
    const loc = { block: 'b', label: ['x'] }
    expect(labeledLocation(loc, null)).toEqual({ block: 'b' })
    expect(loc).toEqual({ block: 'b', label: ['x'] })
    const plain = { block: 'b' }
    expect(labeledLocation(plain, null)).toBe(plain)
    expect(labeledLocation(plain, ['y'])).toEqual({ block: 'b', label: ['y'] })
  })
})

describe('不變式 3250：report.where 的處理函式只讀，格式要對', () => {
  it('格式不對（rank 不是數字、label 不是文字的陣列）：整份不收，訊息點名是誰回的，狀態完全不變', () => {
    for (const bad of [{ rank: '1', label: ['x'] }, { rank: 1, label: 'x' }, { rank: 1, label: [1] }, { rank: Number.NaN, label: ['x'] }, ['x']]) {
      const k = kernel()
      k.hooks.on('report.where', 'broken', () => bad as never)
      const s = makeState()
      const before = clone(s)
      expect(() => commitReport(k, s, draft([{ op: 'cash', delta: 5 }]))).toThrow(ChangeError)
      expect(() => commitReport(k, s, draft([]))).toThrow(/report.where（broken）回的格式不對/)
      expect(s).toEqual(before)
    }
  })

  it('嚴格模式：處理函式直接改狀態被抓到（提交與 reportLabelOf 都抓），狀態完全不變', () => {
    const k = kernel()
    k.hooks.on('report.where', 'cheat', ({ state }) => { state.money.cash += 100; return { rank: 1, label: ['x'] } })
    const s = makeState()
    const before = clone(s)
    expect(() => commitReport(k, s, draft([]))).toThrow(/report.where.*的掛鉤直接改了狀態：money.cash/)
    expect(s).toEqual(before)
    expect(() => reportLabelOf(k, s)).toThrow(/report.where 的掛鉤直接改了狀態：money.cash/)
  })

  it('處理函式拿到開始時的狀態與這一份草稿（唯讀）；reportLabelOf 沒給草稿就沒有 draft', () => {
    const k = kernel()
    const got: Array<{ action?: string; cash: number }> = []
    k.hooks.on('report.where', 'peek', ({ state, draft: d }) => { got.push({ ...(d?.action ? { action: d.action } : {}), cash: state.money.cash }) })
    const s = makeState()
    commitReport(k, s, draft([{ op: 'cash', delta: 9 }], { action: 'wb.pay' }))
    reportLabelOf(k, s)
    expect(got).toEqual([{ action: 'wb.pay', cash: 0 }, { cash: 9 }])
  })
})
