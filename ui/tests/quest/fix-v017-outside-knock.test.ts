// 測試：群落的「敲門」（大量實玩 Q3，2026-12-26）：牆外的頁面以前把任務線的項目交給 colony.use，它不認得，按了開不了線。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')
beforeEach(() => setActivePinia(createPinia()))

describe('不變式 4790：列得出任務線項目的地圖頁，按下去都交給任務', () => {
  it('敲門、任務點、牆報的 id 都認得；別的 id 不是任務的', () => {
    const e = useEngine()
    expect(e.quest.useOf('quest.knock:rg_mommy')).toEqual({ kind: 'knock', quest: 'rg_mommy' })
    expect(e.quest.useOf('colony.dive')).toBeNull()
  })
  it('街區、要地、牆外三頁都先問 useOf，再交給自己的 use', () => {
    for (const f of ['MainScreen', 'SiteScreen', 'OutsideScreen']) {
      const s = src(`screens/${f}.vue`)
      expect(s, f).toContain('e.quest.useOf(id)')
      expect(s, f).toContain('e.quest.knock(qu.quest)')
    }
    const out = src('screens/OutsideScreen.vue')
    expect(out.indexOf('e.quest.useOf(id)')).toBeLessThan(out.indexOf('e.colony.use(id)'))
  })
})
