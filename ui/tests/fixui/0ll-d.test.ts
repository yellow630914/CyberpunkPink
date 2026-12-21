// 0ll-D（r46 小建議 2、6、7；r44 藏流水）：
//   ① 搭車到了目的地：主按鈕是「下車」，還沒到時是等車／坐一站
//   ② 技能樹的「夜課」排在「已學會」下面（不是最後一項）
//   ③ 開場小窗開著：出口與「這裡」選項的灰掉原因，開場那一大段只在底下寫一行，不在每一個選項各寫一遍
//   ④ 日誌「藏流水」：進出店、進出門、喘口氣是流水（第 1 層）；按鈕或走路觸發都一樣
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import AbilityTreeView from '../../src/components/AbilityTreeView.vue'
import { ridePrimary } from '../../src/lib/rideUses'
import { LOG_TIER_CFG_DEFAULT, logShown, tierOf, type LogTierCfg } from '../../src/lib/logTier'
import type { Report } from '@engine/src'
import { html, setup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

const src = (p: string): string => readFileSync(p, 'utf8')

describe('0ll-D-1 搭車到了目的地：主按鈕是「下車」', () => {
  it('有目的地而且離它 0 站：下車是主按鈕，等車與坐一站不是', () => {
    const arrived = { dest: { id: 's', name: '站' }, toDest: null }
    expect(ridePrimary('transit.alight', arrived)).toBe(true)
    expect(ridePrimary('transit.advance', arrived)).toBe(false)
    expect(ridePrimary('transit.wait', arrived)).toBe(false)
  })
  it('還沒到、或沒選目的地：維持等車、坐一站是主按鈕，下車不是', () => {
    for (const r of [{ dest: { id: 's', name: '站' }, toDest: { stops: 2, minutes: 6 } }, { dest: null, toDest: null }]) {
      expect(ridePrimary('transit.alight', r)).toBe(false)
      expect(ridePrimary('transit.advance', r)).toBe(true)
      expect(ridePrimary('transit.wait', r)).toBe(true)
    }
    expect(ridePrimary('transit.dest', { dest: null, toDest: null })).toBe(false)
  })
  it('RidePanel 用 ridePrimary 決定主按鈕', () => {
    expect(src('src/components/RidePanel.vue')).toContain(':pri="ridePrimary(u.id, ride)"')
  })
})

describe('0ll-D-2 技能樹：夜課在「已學會」下面', () => {
  it('左欄順序：已學會、夜課、其他的樹', async () => {
    const s = await setup({ begin: false, insight: 5 })
    const h = await html(s.pinia, AbilityTreeView)
    const learned = h.indexOf('data-learned-tab')
    const night = h.indexOf('data-night-tab')
    const firstTree = h.indexOf('data-tree=')
    expect(learned).toBeGreaterThan(-1)
    expect(night).toBeGreaterThan(learned)
    expect(firstTree).toBeGreaterThan(night)
  })
})

describe('0ll-D-3 開場小窗開著：說明合成一行', () => {
  it('出口：每個出口只寫自己被擋的原因（x.blocked）；開場那一大段在出口清單上面寫一行', () => {
    const t = src('src/screens/MainScreen.vue')
    expect(t).toMatch(/<p v-if="introWhy" class="exit-why exit-intro" data-exits-intro>\{\{ introWhy \}\}<\/p>/)
    expect(t).toMatch(/<small v-if="x\.blocked" class="exit-why" data-exit-why>\{\{ x\.blocked \}\}<\/small>/)
    expect(t).not.toContain('{{ x.blocked ?? introWhy }}')
  })
  it('這裡的選項：每個灰掉的選項只寫自己的原因；開場那一句在選單底下寫一次（data-opt-intro）；提示與點下去的 toast 仍帶整句', () => {
    const t = src('src/components/HereOptions.vue')
    expect(t).toContain('data-opt-why>{{ o.reason }}</small>')
    expect(t).toMatch(/<small v-if="introOnce" class="hopt-intro" data-opt-intro>\{\{ introNote \}\}<\/small>/)
    expect(t).toContain(':title="whyOf(o) || undefined"')
    expect(t).toContain('shown(o.reason)') // whyOf（title、toast）照舊帶整句
  })
})

describe('0ll-D-4 日誌「藏流水」：進出店、進出門、喘口氣是流水', () => {
  const cfg = (min: LogTierCfg['min']): LogTierCfg => ({ ...LOG_TIER_CFG_DEFAULT, min })
  const rep = (action: string, o: Partial<Report> = {}): Report => ({ id: 'r', kind: 'action', action, outcome: { summary: '摘要。' }, ...o }) as unknown as Report
  const quiet = { status: 'quiet' as const }

  it('第 1 層：不論有沒有任務鏈（按按鈕或走路）', () => {
    for (const a of ['world.enter', 'world.leave', 'home.enter', 'home.exit', 'home.left', 'rest.breath']) {
      expect(tierOf({ action: a }, quiet)).toBe(1)
      expect(tierOf({ action: a, chain: 'c1' }, quiet)).toBe(1)
      expect(tierOf({ action: a, chain: 'c1' }, { status: 'none' })).toBe(1)
    }
  })
  it('「藏流水」（第 2 層起）藏掉它們；「全部」都在；寫了正文的（written）照樣顯示', () => {
    for (const a of ['world.leave', 'home.exit', 'rest.breath']) {
      expect(logShown(rep(a, { chain: 'c1' } as never), quiet, cfg(2))).toBe(false)
      expect(logShown(rep(a, { chain: 'c1' } as never), quiet, cfg(1))).toBe(true)
      expect(logShown(rep(a, { chain: 'c1' } as never), { status: 'written' }, cfg(2))).toBe(true)
    }
  })
  it('睡一覺、事件結果不受影響（照舊 3）', () => {
    expect(tierOf({ action: 'rest.sleep' }, null)).toBe(3)
    expect(tierOf({ action: 'event.close' }, null)).toBe(3)
  })
})
