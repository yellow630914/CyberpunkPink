import { describe, it, expect } from 'vitest'
import { CUSTOM_COEF_RANGE, CUSTOM_DC_OFFSET_RANGE, CUSTOM_PR_OFFSET_RANGE, DIFFICULTY_DC_OFFSET, DIFFICULTY_ENEMY_COEF, DIFFICULTY_PR_OFFSET } from '@engine/src'
import * as diff from './difficulty'
import { DIFF_PRESETS, copyPreset, clampCoef, clampInt, enemyCoefOf, DC_RANGE, PR_RANGE, COEF_RANGE } from './difficulty'

const ID = { 故事: 'story', 簡單: 'easy', 普通: 'normal', 困難: 'hard', 傳奇: 'legend' } as const

describe('難度的畫面（BALANCE 7.2、7.3 節；數字是引擎的）', () => {
  it('介面的預設表和引擎的常數一樣（係數、DC 偏移、公關點偏移）', () => {
    for (const [name, id] of Object.entries(ID) as Array<[keyof typeof ID, (typeof ID)[keyof typeof ID]]>) {
      const t = DIFF_PRESETS[name]
      expect(enemyCoefOf(t), name).toEqual(DIFFICULTY_ENEMY_COEF[id])
      expect(t.dc, name).toBe(DIFFICULTY_DC_OFFSET[id])
      expect(t.pr, name).toBe(DIFFICULTY_PR_OFFSET[id])
    }
  })
  it('自訂的範圍是引擎的常數', () => {
    expect([COEF_RANGE.lo, COEF_RANGE.hi]).toEqual([...CUSTOM_COEF_RANGE])
    expect([DC_RANGE.lo, DC_RANGE.hi]).toEqual([...CUSTOM_DC_OFFSET_RANGE])
    expect([PR_RANGE.lo, PR_RANGE.hi]).toEqual([...CUSTOM_PR_OFFSET_RANGE])
  })
  it('自訂從預設複製，改了不影響預設', () => {
    const t = copyPreset('困難')
    t.boss.hp = 2
    expect(DIFF_PRESETS.困難.boss.hp).toBe(1.15)
  })
  it('夾值：係數 0.25～5、公關點 −3～+3、DC −4～+4', () => {
    expect(clampCoef(0.1)).toBe(0.25)
    expect(clampCoef(9)).toBe(5)
    expect(clampCoef(1.234)).toBe(1.23)
    expect(clampInt(7, DC_RANGE)).toBe(4)
    expect(clampInt(-9, PR_RANGE)).toBe(-3)
  })
  it('介面沒有規則函式（敵人乘係數、公關點、DC 偏移是引擎的）', () => {
    for (const name of ['scaleEnemy', 'prPoints', 'dcWith', 'applyDifficulty', 'tableFor']) expect(name in diff, name).toBe(false)
  })
})
