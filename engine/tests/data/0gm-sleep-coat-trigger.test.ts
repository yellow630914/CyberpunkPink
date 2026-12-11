// 不變式 3063：ev_st_sleep_coat 只在露宿觸發（使用者 2026-12-11 裁決）。
// 驗收測試（待修 0gm；使用者 2026-12-11「改成露宿或在外面睡覺時才觸發」）：事件「有人替你蓋了外套」只在露宿醒來（sleep_out）時抽得到，
// 走路與走進街區（enter_block、walk）不再抽它。資料來源 docs/content/EVENTS_CITY.md 那一件的「在哪、條件」；正式包要重建（python3 tools/import/build_all.py）之後這條才會過，
// 過了就搬到 tests/data/。跑法：npx vitest run --config vitest.pending.config.ts 0gm-sleep-coat-trigger
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

describe('0gm：ev_st_sleep_coat 的觸發點', () => {
  const ev = PACK.content.event!.find((e) => e.id === 'ev_st_sleep_coat')!
  it('triggers 只有 sleep_out；地點限制（蜂巢、四十二番街、櫻町）照舊', () => {
    expect(ev.triggers).toEqual(['sleep_out'])
    expect([...ev.where.district].sort()).toEqual(['hive', 'kabuki42', 'sakuramachi'])
  })
  it('文字與選項沒動', () => {
    expect(ev.text).toContain('你醒來的時候身上多了一件舊外套')
    expect((ev.options as Rec[]).map((o) => o.id)).toEqual(['o1', 'o2', 'o3'])
  })
})
