// v0.1.7 F8（E-13「越玩越慢」）。不變式 4866：封存的紀錄畫成的列只在封存、下一則的地點、內容包或分層設定變了才重算，結果和每次重算一樣；
// 同一份狀態裡所在地（world.view）只問引擎一次；做一步、回退之後畫面的日誌與所在地都是新的。
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { Change, LogArchiveEntry } from '@engine/src'
import { useEngine } from '../../src/stores/engine'

beforeEach(() => { setActivePinia(createPinia()) })

const entry = (id: string, extra: Partial<LogArchiveEntry> = {}): LogArchiveEntry => ({
  id, kind: 'action', action: 'free', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 10, minute: 0 } }, location: { district: 'hive' }, summary: `摘要 ${id}`, ...extra,
} as LogArchiveEntry)
const draft = (n: number): { summary: string; action: string; changes: Change[] } => ({ summary: `第 ${n} 件事。`, action: 'free', changes: [{ op: 'time', minutes: 5 }] })
function start(ids: string[]): ReturnType<typeof useEngine> {
  const e = useEngine()
  e.setAi({ useAi: false })
  const file = JSON.parse(e.save()) as { state: { logArchive: { entries: LogArchiveEntry[] } } }
  file.state.logArchive.entries = ids.map((id) => entry(id))
  expect(e.load(JSON.stringify(file))).toBeNull()
  return e
}

describe('封存的列只在封存變了才重算（不變式 4866）', () => {
  it('做事與回退不重算；讀進別的存檔、改分層設定就是新的', () => {
    const e = start(['a1', 'a2'])
    e.commit(draft(1))
    const rows = e.archivedRows
    expect(rows.map((r) => r.id)).toEqual(['a2', 'a1'])
    e.commit(draft(2))
    expect(e.archivedRows).toBe(rows)
    expect(e.log[0]!.summary).toBe('第 2 件事。')
    e.undo()
    expect(e.log[0]!.summary).toBe('第 1 件事。')
    expect(e.archivedRows.map((r) => r.id)).toEqual(['a2', 'a1'])
    const file = JSON.parse(e.save()) as { state: { logArchive: { entries: LogArchiveEntry[] } } }
    file.state.logArchive.entries.push(entry('a3'))
    expect(e.load(JSON.stringify(file))).toBeNull()
    expect(e.archivedRows.map((r) => r.id)).toEqual(['a3', 'a2', 'a1'])
  })
  it('所在地：同一份狀態是同一個物件，做一步之後是新的', () => {
    const e = start([])
    const v = e.world.view()
    expect(e.world.view()).toBe(v)
    e.commit(draft(1))
    expect(e.world.view()).not.toBe(v)
    expect(e.world.view()).toEqual(v)
  })
})
