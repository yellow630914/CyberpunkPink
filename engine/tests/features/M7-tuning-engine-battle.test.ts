// M7-tuning-engine 的戰鬥收尾（原本在 tests/pending；M7-tuning-core 做完、搬到 tests/features/，dev/work/M7-tuning-core.md；出處 dev/work/M7-tuning-engine.md 第 4.3 節、dev/adr/0059 第四節）。
// M7-tuning-engine 做的時候 core/battle/** 正由 M7-skill-mech-a 改動，所以有兩件先放在功能裡，這裡驗它們搬回核心：
// - 誘惑攻擊 tease → resist_lure：現在是 features/combat/ops.ts 的 RESIST_TAGS_EXTRA；搬進 core/battle/rules.ts 的 RESIST_TAGS，RESIST_TAGS_EXTRA 拿掉。
// - afterglow_none：現在是 features/tuning/battle.ts 的戰鬥修正把正面效果抵掉；改成核心的 BattleRun.afterglowPer 認得它（帶 afterglow_none 的正數一律 0，
//   優先於 afterglow_double；負數照舊），tuning 的那一段修正拿掉（兩邊都在會抵兩次：tests/features/M7-tuning-engine.test.ts「2617」會紅）。
// 做完之後這個檔全綠，搬到 tests/features/。行為的驗收照舊在 tests/features/M7-tuning-engine.test.ts「2615」「2617」（搬的前後都要綠）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AFTERGLOW_DOUBLE, AFTERGLOW_NONE, RESIST_LURE, RESIST_TAGS, TEASE_TAG } from '../../src'
import { TEST_NET_COMBAT, laceUnit, netAvatar, partyUnit, enemyUnit } from '../../src/testkit'
import { arena, duel, netDuel } from '../helpers/battle'

const SRC = fileURLToPath(new URL('../../src/', import.meta.url))
const source = (path: string): string => readFileSync(`${SRC}${path}`, 'utf8')

describe('M7-tuning-engine（戰鬥收尾）：誘惑攻擊的抵抗標籤在核心', () => {
  it('core 的 RESIST_TAGS 收 tease → resist_lure（和 persuade 同一個）', () => {
    expect(RESIST_TAGS[TEASE_TAG]).toBe(RESIST_LURE)
    expect(RESIST_TAGS.persuade).toBe(RESIST_LURE)
  })

  it('features/combat/ops.ts 不再有自己的那一張表（RESIST_TAGS_EXTRA）', () => {
    expect(source('features/combat/ops.ts')).not.toContain('RESIST_TAGS_EXTRA')
  })
})

describe('M7-tuning-engine（戰鬥收尾）：核心的 afterglowPer 認得 afterglow_none', () => {
  it('內海：帶 afterglow_none 的單位，每層餘韻的正面效果是 0（加倍的也是 0）；負的照舊', () => {
    const a = arena(netDuel([netAvatar(0, 1, { tags: [AFTERGLOW_NONE], layers: 2 } as never), netAvatar(1, 1, { tags: [AFTERGLOW_NONE, AFTERGLOW_DOUBLE], layers: 2 } as never)], [laceUnit()]), [TEST_NET_COMBAT])
    const run = a.run()
    expect(run.afterglowPer(a.ally(1), 1)).toBe(0)
    expect(run.afterglowPer(a.ally(2), 1)).toBe(0)
    expect(run.afterglowPer(a.ally(1), 10)).toBe(0)
    expect(run.afterglowPer(a.ally(1), -1)).toBe(-1)
    // 沒有 afterglow_none 的照舊：加倍的正數 ×2
    const b = arena(netDuel([netAvatar(0, 1, { tags: [AFTERGLOW_DOUBLE], layers: 2 } as never)], [laceUnit()]), [TEST_NET_COMBAT])
    expect(b.run().afterglowPer(b.ally(1), 1)).toBe(2)
  })

  it('沒裝 tuning 也成立：內海命中的「餘韻」那一項在帶 afterglow_none 時不出現（或是 0）', () => {
    const hit = (tags: string[]) => {
      const a = arena(netDuel([netAvatar(0, 1, { tags, layers: 2 } as never)], [laceUnit()]), [TEST_NET_COMBAT])
      return a.run().mods('hit', a.ally(1)).filter((p) => p.source === 'afterglow').reduce((s, p) => s + p.value, 0)
    }
    expect(hit([])).toBeGreaterThan(0)
    expect(hit([AFTERGLOW_NONE])).toBe(0)
  })

  it('現實的餘韻（負面）照算', () => {
    const a = arena(duel([partyUnit(1, 1, { tags: [AFTERGLOW_NONE], layers: 2 } as never)], [enemyUnit('minion', 1)]))
    expect(a.run().afterglowPer(a.ally(1), -1)).toBe(-1)
  })

  it('features/tuning/battle.ts 不再自己抵 afterglow_none（核心做了，兩邊都在會抵兩次）', () => {
    expect(source('features/tuning/battle.ts')).not.toMatch(/includes\(AFTERGLOW_NONE\)/)
  })
})
