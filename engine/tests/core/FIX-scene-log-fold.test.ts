// 核心：一段活動結束時把每一步的報告收掉（FIX-scene-log；dev/待修清單 0e；dev/adr/0082；不變式 2746、2747、2748（dev/invariants.md「FIX-scene-log」））。
// 規格：PROMPTS 5.5 節 scene_turn（完整的文字等整場結束才寫）、7.4 節第 2 點（整場寫一次）、11.1 節（AI 關時戰報、網內加「〔網〕」）；UI.md 3.2 節。
// 只測 L3 的變更與純函式；場景、輿論戰怎麼用它是 dev/work/FIX-scene-log.md 的事（tests/pending/FIX-scene-log.test.ts）。

import { describe, expect, it } from 'vitest'
import type { Change, Report, ReportDraft, TimelineBeat } from '../../src'
import {
  ChangeError, FOLD_KEEP, FOLD_OP, FOLD_TAG, NET_BEAT_MARK, TIMELINE_KEEP, commitReport, foldBeat, foldBeats, foldChange, foldDigest, foldKey, foldedOf, isFoldEnd,
} from '../../src'
import { NET_MARK } from '../../src/shell/ai/regex'
import { packSave, saveMeta, unpackSave } from '../../src/shell/save'
import { makeState, makeStateKernel, stateHash } from '../../src/testkit'

const beat = (text: string, o: Partial<TimelineBeat> = {}): TimelineBeat => ({ layer: 'meat', text, ...o })
const draft = (action: string, timeline: TimelineBeat[], o: Partial<ReportDraft> = {}, changes: Change[] = []): ReportDraft => ({
  kind: 'social', action, location: {}, party: [], timeline, changes, outcome: { result: 'ok', summary: `${action}。` }, ...o,
})
const KEY = foldKey('toy', 't1')

/** 開一段假活動：三步帶 fold，中間夾一份不相干的報告。 */
function play() {
  const k = makeStateKernel()
  const s = makeState()
  const steps: Report[] = []
  steps.push(commitReport(k, s, draft('toy.start', [beat('開始了。', { tag: 'toy.start', data: { n: 1 } })], { fold: KEY })))
  steps.push(commitReport(k, s, draft('toy.step', [beat('第一步。', { tag: 'crit', roll: undefined }), beat('', { tag: 'round' })], { fold: KEY })))
  const other = commitReport(k, s, draft('other.note', [beat('旁邊的事。')]))
  steps.push(commitReport(k, s, draft('toy.step', [beat('網內的一步。', { layer: 'net', actor: 'pc', twist: '但是', tag: 'x', data: { a: 1 } })], { fold: KEY })))
  return { k, s, steps, other }
}

describe('不變式 2746：report.fold 收掉帶同一個鍵的報告，結束那一份留著', () => {
  it('foldKey 是「種類:id」；foldedOf 照順序列出還在日誌裡、帶這個鍵的報告', () => {
    expect(KEY).toBe('toy:t1')
    const { s, steps } = play()
    expect(foldedOf(s, KEY).map((r) => r.id)).toEqual(steps.map((r) => r.id))
    expect(foldedOf(s, foldKey('toy', 't2'))).toEqual([])
  })

  it('結束那一份帶 foldChange：帶鍵的三份拿掉，不相干的那一份與結束那一份留著；結束那一份不帶 fold', () => {
    const { k, s, other } = play()
    const end = commitReport(k, s, draft('toy.end', [...foldBeats(s, KEY), beat('結束了。')], {}, [foldChange(KEY)]))
    expect(s.reports.map((r) => r.id)).toEqual([...s.reports.slice(0, -2).map((r) => r.id), other.id, end.id])
    expect(s.reports.some((r) => r.fold === KEY)).toBe(false)
    expect(end.fold).toBeUndefined()
    expect(end.changes).toEqual([{ op: FOLD_OP, key: KEY }])
    // 套用時這一份還沒進 reports：自己就算帶了同一個鍵也不會被收（功能不該這樣寫，核心也不會吃掉它）
    const k2 = play()
    const self = commitReport(k2.k, k2.s, draft('toy.end', [], { fold: KEY }, [foldChange(KEY)]))
    expect(k2.s.reports.at(-1)!.id).toBe(self.id)
  })

  it('沒有可收的也合法（一步就結束的活動）；key 不是非空字串整筆不收、狀態不變', () => {
    const k = makeStateKernel()
    const s = makeState()
    commitReport(k, s, draft('toy.end', [], {}, [foldChange(foldKey('toy', 'none'))]))
    const before = stateHash(s)
    for (const key of ['', '   ', 3, null, undefined]) {
      expect(() => commitReport(k, s, draft('toy.end', [], {}, [{ op: FOLD_OP, key }])), String(key)).toThrow(ChangeError)
    }
    expect(stateHash(s)).toBe(before)
  })

  it('帶 fold 的報告存讀一輪照樣在（存檔格式不變，只多一個選填欄位）', () => {
    const { s, steps } = play()
    const raw = packSave(s, saveMeta(s, 'manual', '2026-12-09T00:00:00Z'))
    const back = unpackSave(raw)
    expect(back.ok).toBe(true)
    if (!back.ok) return
    expect(foldedOf(back.file.state, KEY).map((r) => r.id)).toEqual(steps.map((r) => r.id))
  })
})

describe('不變式 2747：收進結束那一份的拍子（foldBeats）只留經過，聽事件的人不會再算一次', () => {
  it('每一拍只留層、誰、字、轉折，tag 換成 FOLD_TAG，沒有 data、roll；字是空的不收；only 可以只挑幾份', () => {
    const { s } = play()
    expect(FOLD_TAG).toBe('fold')
    expect(foldBeats(s, KEY)).toEqual([
      { layer: 'meat', text: '開始了。', tag: 'fold' },
      { layer: 'meat', text: '第一步。', tag: 'fold' },
      { layer: 'net', actor: 'pc', text: '網內的一步。', twist: '但是', tag: 'fold' },
    ])
    expect(foldBeats(s, KEY, { only: (r) => r.action === 'toy.start' })).toEqual([{ layer: 'meat', text: '開始了。', tag: 'fold' }])
    expect(foldBeat(beat('x', { roll: { natural: 20 } as never, data: { a: 1 }, tag: 'crit' }))).toEqual({ layer: 'meat', text: 'x', tag: 'fold' })
  })

  it('太多拍時留頭尾，中間一拍「（中間略過 n 拍）」；頭尾的數字和戰鬥的 TIMELINE_KEEP 一樣', () => {
    expect(FOLD_KEEP).toEqual(TIMELINE_KEEP)
    const k = makeStateKernel()
    const s = makeState()
    commitReport(k, s, draft('toy.step', Array.from({ length: 10 }, (_, i) => beat(`第 ${i + 1} 拍。`)), { fold: KEY }))
    const out = foldBeats(s, KEY, { keep: { head: 2, tail: 3 } })
    expect(out.map((b) => b.text)).toEqual(['第 1 拍。', '第 2 拍。', '（中間略過 5 拍）', '第 8 拍。', '第 9 拍。', '第 10 拍。'])
    expect(out.every((b) => b.tag === FOLD_TAG)).toBe(true)
    expect(foldBeats(s, KEY)).toHaveLength(10)
  })
})

describe('不變式 2748：AI 關著時的戰報（foldDigest）：收掉一段活動的結束那一份，一拍一行，網內的加「〔網〕」', () => {
  it('report.fold 與戰鬥的 battle fold 都算結束；別的報告是 null', () => {
    expect(isFoldEnd({ changes: [foldChange(KEY)] })).toBe(true)
    expect(isFoldEnd({ changes: [{ op: 'battle', state: null, fold: true }] })).toBe(true)
    expect(isFoldEnd({ changes: [{ op: 'battle', state: null }] })).toBe(false)
    expect(foldDigest({ changes: [], timeline: [beat('一拍。')] })).toBeNull()
  })

  it('一拍一行（空白的不收），網內的拍子前面加 NET_BEAT_MARK；外殼的 NET_MARK 是同一個字；沒有任何一拍是 null', () => {
    expect(NET_BEAT_MARK).toBe('〔網〕')
    expect(NET_MARK).toBe(NET_BEAT_MARK)
    const timeline = [beat('進門。', { tag: FOLD_TAG }), beat('  '), beat('連上線。', { layer: 'net', tag: FOLD_TAG }), beat('結束了。', { tag: 'toy.end' })]
    expect(foldDigest({ changes: [foldChange(KEY)], timeline })).toEqual(['進門。', '〔網〕連上線。', '結束了。'])
    expect(foldDigest({ changes: [{ op: 'battle', state: null, fold: true }], timeline: [beat('打完了。')] })).toEqual(['打完了。'])
    expect(foldDigest({ changes: [foldChange(KEY)], timeline: [beat(' ')] })).toBeNull()
  })
})
