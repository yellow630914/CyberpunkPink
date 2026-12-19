// 0ld 日誌分層（docs/log/DECISIONS.md 2026-12-19；dev/work/0ld.md 方案 C）：顯示時才算層，不存進報告。
import { readFileSync } from 'node:fs'
import { describe, expect, it, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { LogArchiveEntry, Report } from '@engine/src'
import { LOG_HIDDEN_ACTIONS, logHidden } from '../../src/lib/engineView'
import { LOG_FIXED_TIER4, LOG_TIER_CFG_DEFAULT, LOG_TIER_DEFAULT, archiveShown, defaultTierOf, logShown, normalizeLogTier, tierOf, type LogTierCfg } from '../../src/lib/logTier'
import { useEngine } from '../../src/stores/engine'

const cfg = (min: LogTierCfg['min'], o: Partial<LogTierCfg> = {}): LogTierCfg => ({ ...LOG_TIER_CFG_DEFAULT, min, ...o })
const st = (status: 'written' | 'writing' | 'missing' | 'quiet' | 'off' | 'none') => ({ status })
const rep = (action: string, o: Partial<Report> = {}): Report => ({ id: 'r', kind: 'action', action, outcome: { summary: '摘要。' }, ...o }) as unknown as Report

describe('0ld：tierOf（純函式）', () => {
  it('4303 沒有正文狀態時用 action 的預設層：流水 1、不重要 2、會寫 3、本來就是正文 4', () => {
    expect(tierOf({ action: 'battle.step' }, null)).toBe(1)
    expect(tierOf({ action: 'bill.set' }, null)).toBe(2)
    expect(tierOf({ action: 'rest.sleep' }, null)).toBe(3)
    expect(tierOf({ action: 'event.open' }, null)).toBe(4)
  })
  it('4304 正文狀態修正：寫完 → 4、正在寫 → 3、寫失敗與 AI 關 → 4', () => {
    for (const a of ['battle.step', 'rest.sleep', 'bill.set']) {
      expect(tierOf({ action: a }, st('written'))).toBe(4)
      expect(tierOf({ action: a }, st('missing'))).toBe(4)
      expect(tierOf({ action: a }, st('off'))).toBe(4)
      expect(tierOf({ action: a }, st('writing'))).toBe(3)
    }
  })
  it('4305 照設計不寫字（quiet、none）：預設 3 的降成 2，其他照預設', () => {
    expect(tierOf({ action: 'rest.sleep' }, st('quiet'))).toBe(2)
    expect(tierOf({ action: 'rest.sleep' }, st('none'))).toBe(2)
    expect(tierOf({ action: 'battle.step' }, st('none'))).toBe(1)
    expect(tierOf({ action: 'bill.set' }, st('quiet'))).toBe(2)
  })
  it('4306 固定第 4 層：不管預設與正文狀態，永遠是 4', () => {
    for (const a of ['bill.due', 'bill.notice', 'bill.settle', 'contract.warn', 'contract.overdue', 'away.trouble', 'rewind', 'roster.leave', 'contract.sign', 'contract.end', 'netrun.end', 'arena.result', 'save.repair']) {
      expect(LOG_FIXED_TIER4.has(a)).toBe(true)
      for (const s of [null, st('quiet'), st('none'), st('writing')]) expect(tierOf({ action: a }, s)).toBe(4)
    }
  })
  it('4307 走路觸發的（沒有任務鏈）算流水 1；按按鈕的（有鏈）是 3，不寫字時 2', () => {
    expect(tierOf({ action: 'world.arrive' }, st('none'))).toBe(1)
    expect(tierOf({ action: 'world.arrive', chain: 'c1' }, st('quiet'))).toBe(2)
    expect(tierOf({ action: 'world.arrive', chain: 'c1' }, st('writing'))).toBe(3)
    expect(tierOf({ action: 'world.arrive', chain: 'c1' }, st('written'))).toBe(4)
  })
  it('（4303～4307）0ld-6 交易看 trade_text：關著時是 2（AI 開著時 off 不當成寫失敗）；AI 整個關了仍是 4', () => {
    expect(tierOf({ action: 'trade.checkout', chain: 'c' }, st('off'), { narrate: true, tradeText: true })).toBe(4)
    expect(tierOf({ action: 'trade.checkout', chain: 'c' }, st('off'), { narrate: true, tradeText: false })).toBe(2)
    expect(tierOf({ action: 'trade.checkout', chain: 'c' }, st('off'), { narrate: false, tradeText: false })).toBe(4)
    expect(tierOf({ action: 'trade.checkout', chain: 'c' }, st('written'), { narrate: true, tradeText: false })).toBe(4)
  })
  it('（4303～4307）0ld-7 沒登記的 action 回 2，並標成沒登記', () => {
    expect(defaultTierOf('zzz.never')).toEqual({ tier: 2, listed: false })
    expect(defaultTierOf(undefined).listed).toBe(false)
    expect(tierOf({ action: 'zzz.never' }, null)).toBe(2)
  })
  it('（4303～4307）0ld-8 normalizeLogTier：不是 1～4 的整數用預設 1', () => {
    expect([1, 2, 3, 4].map(normalizeLogTier)).toEqual([1, 2, 3, 4])
    expect([0, 5, NaN, '2', undefined, null].map(normalizeLogTier)).toEqual([1, 1, 1, 1, 1, 1])
    expect(LOG_TIER_DEFAULT).toBe(1)
  })
})

describe('0ld：出現過的 action 都有預設層', () => {
  const actions = readFileSync(new URL('./0ld-actions.txt', import.meta.url), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean)
  it('（4303～4307）0ld-9 側錄出來的正式 action 清單（約 480 個）每一個都登記在對照表', () => {
    expect(actions.length).toBeGreaterThan(400)
    expect(actions.filter((a) => !defaultTierOf(a).listed)).toEqual([])
  })
  it('（4303～4307）0ld-10 原本隱藏清單的每一個 action 也都登記', () => {
    for (const a of LOG_HIDDEN_ACTIONS) expect(defaultTierOf(a).listed).toBe(true)
  })
})

describe('0ld：預設設定下日誌和以前一模一樣', () => {
  const sample: Report[] = [
    ...[...LOG_HIDDEN_ACTIONS].map((a) => rep(a)),
    rep('grid.move', { outcome: { summary: '走了 3 格。從出口走向天井市場。' } as Report['outcome'] }),
    rep('grid.move', { outcome: { summary: '走了 3 格。' } as Report['outcome'] }),
    ...readFileSync(new URL('./0ld-actions.txt', import.meta.url), 'utf8').split('\n').filter(Boolean).map((a) => rep(a)),
  ]
  it('（4303～4307）0ld-11 最低層 1：任何正文狀態下，顯示與否都等於原本的 !logHidden', () => {
    for (const r of sample) for (const info of [null, st('written'), st('writing'), st('quiet'), st('off'), st('missing'), st('none')]) {
      expect(logShown(r, info, cfg(1))).toBe(!logHidden(r))
    }
  })
  it('（4303～4307）0ld-12 調高最低層：原本隱藏的永遠藏，其餘只會變少', () => {
    for (const min of [2, 3, 4] as const) for (const r of sample) {
      if (logHidden(r)) expect(logShown(r, st('written'), cfg(min))).toBe(false)
      else if (logShown(r, null, cfg(min))) expect(logShown(r, null, cfg(1))).toBe(true)
    }
    expect(logShown(rep('battle.step'), null, cfg(2))).toBe(false)
    expect(logShown(rep('bill.due'), null, cfg(4))).toBe(true)
    expect(logShown(rep('rest.sleep'), st('written'), cfg(4))).toBe(true)
    expect(logShown(rep('rest.sleep'), st('writing'), cfg(4))).toBe(false)
    expect(logShown(rep('rest.sleep'), st('writing'), cfg(3))).toBe(true)
  })
  it('（4303～4307）0ld-13 封存的紀錄：有正文的算 4；沒有正文的看預設層；最低層 1 時只問原本的隱藏清單', () => {
    const e = (action: string, text?: string): LogArchiveEntry => ({ id: 'a', kind: 'action', action, summary: '。', ...(text ? { text } : {}) }) as unknown as LogArchiveEntry
    expect(archiveShown(e('battle.step'), cfg(1))).toBe(true)
    expect(archiveShown(e('guide.mark'), cfg(1))).toBe(false)
    expect(archiveShown(e('battle.step'), cfg(2))).toBe(false)
    expect(archiveShown(e('battle.step', '正文'), cfg(4))).toBe(true)
    expect(archiveShown(e('rest.sleep'), cfg(4))).toBe(false)
    expect(archiveShown(e('bill.due'), cfg(4))).toBe(true)
  })
})

describe('0ld：engine store 的日誌', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const DRAFT = {
    name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
    attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
    attrBonus: { tech: -4, reflex: 3, resolve: 3 },
    skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
    perks: ['smooth_talker', 'tough'],
  }
  it('（4303～4307）0ld-14 預設設定：log 就是「報告去掉 logHidden 的那些」；調高最低層只會變少、不動報告', async () => {
    const e = useEngine()
    e.setAi({ useAi: false })
    e.newGame({ seed: 7 })
    expect(e.createCharacter(DRAFT)).toEqual([])
    await e.act({ kind: 'free', text: '四處看看' })
    const want = e.state.reports.filter((r) => !logHidden(r)).map((r) => String(r.id)).reverse()
    expect(e.log.map((x) => String(x.id))).toEqual(want)
    const total = e.state.reports.length
    e.setLogTier({ ...LOG_TIER_CFG_DEFAULT, min: 4 })
    const four = e.log.map((x) => String(x.id))
    expect(four.every((id) => want.includes(id))).toBe(true)
    expect(four.length).toBeLessThanOrEqual(want.length)
    expect(e.state.reports.length).toBe(total)
    e.setLogTier({ ...LOG_TIER_CFG_DEFAULT, min: 1 })
    expect(e.log.map((x) => String(x.id))).toEqual(want)
  })
})
