// 給 cpp-feature 的驗收測試：dev/work/M7-chains-a.md（功能把自己的報告接到 AI_TASKS 第 3 節的鏈、回答 relate.cast）。不變式 1766～1768。
// 已經從 tests/pending/ 搬過來（M7-chains-a 做完）。
// 規格：AI_TASKS 3.2、3.3、3.4、3.11、3.12、3.13、3.17、3.18、3.21 節；dev/adr/0029 第一、二節。
// 跑法：npx vitest run tests/features/M7-chains-a.test.ts

import { describe, expect, it } from 'vitest'
import type { ReportDraft } from '../../src'
import { relateCastAnswers } from '../../src'
import { allFeatures } from '../../src/features'
import { makeActor, makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'

const fullGame = () => makeGame({ features: allFeatures(), content: [CORE_PACK] } as never).game

const bare = (action: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'downtime', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '。' }, ...extra,
})

// =================================================================================================================================
describe('不變式 1766：功能的報告走 AI_TASKS 第 3 節的鏈（k.chainRoutes）', () => {
  it('每一種報告 action 查得到對的鏈；沒列的照舊走 narrated', () => {
    const game = fullGame()
    const expected: Record<string, string> = {
      // 3.2 移動（world 與 transit 的每一種；只有走進新的街區或設施才寫正文）
      'world.arrive': 'move', 'world.pay': 'move', 'world.force': 'move', 'transit.trip': 'move', 'transit.board': 'move', 'transit.visit': 'move',
      // 3.3 交易
      'trade.checkout': 'trade', 'trade.long': 'trade', 'trade.escort': 'trade', 'trade.launder': 'trade',
      // 3.4 休息
      'rest.breath': 'daily', 'rest.sleep': 'rest_long',
      // 3.12 事件的選項（戰敗的後半、俘虜也是事件）
      'event.choose': 'event',
      // 3.11 輿論戰
      'opinion.start': 'pr_round', 'opinion.play': 'pr_round', 'opinion.capture': 'pr_round', 'opinion.turn': 'pr_round', 'opinion.end': 'pr_end',
      // 3.17 接委託（正文只有中間人的開場：散文槽 commission_pitch）
      'fixer.accept': 'commission_accept',
      // 3.18 委託的階段與結束；階段之間的喘口氣
      'commission.enter': 'gig_stage', 'commission.face': 'gig_stage', 'commission.branch': 'gig_stage', 'commission.milestone': 'gig_stage',
      'commission.finish': 'gig_end', 'commission.failed': 'gig_end', 'commission.breathe': 'daily',
      // 3.21 收播
      'live.end': 'stream_end',
      // 3.13 打工的一班
      'work.shift': 'work_shift',
    }
    const got = Object.fromEntries(Object.keys(expected).map((a) => [a, game.k.chainRoutes.of(a)?.chain ?? 'narrated']))
    expect(got).toEqual(expected)
    // 沒列的：照舊走通用的鏈
    for (const a of ['event.open', 'live.go', 'live.start', 'defeat.accept', 'work.promote', 'fixer.hire']) expect(game.chainFor(bare(a)), a).toBe('narrated')
  })

  it('輿論戰的認輸、收買、接受、外包：寫了 when，只有收掉戰役的那一份走 pr_end；沒收掉（例：沒有戰役、空的草稿）落回 pr_round', () => {
    const game = fullGame()
    for (const a of ['opinion.concede', 'opinion.bribe', 'opinion.accept', 'opinion.outsource']) {
      const r = game.k.chainRoutes.list().find((x) => x.action === a)
      expect(r?.chain, a).toBe('pr_end')
      expect(typeof r?.when, a).toBe('function')
      expect(game.chainFor(bare(a)), a).toBe('pr_round')
    }
  })

  it('每一條路由的 owner 是那個功能自己（不替別的功能登記）', () => {
    const game = fullGame()
    const owners = Object.fromEntries(game.k.chainRoutes.list().map((r) => [r.action, r.owner]))
    // 報告 action 的第一段就是功能的 id；事件的報告（event.*）是 director 的；M7-quiet-moves 加的幾個功能報告名字和 id 不同（npc→npcs、bill→bills、vehicle→vehicles）；M7-quiet-moves-2 再加 shop→home（店面在 home 功能裡）
    const ALIAS: Record<string, string> = { event: 'director', npc: 'npcs', bill: 'bills', vehicle: 'vehicles', shop: 'home', grid: 'explore' }
    const ownerOf = (action: string) => ALIAS[action.split('.')[0]!] ?? action.split('.')[0]
    for (const [action, owner] of Object.entries(owners)) expect(owner, action).toBe(ownerOf(action))
    // 十個是這張單原本的；M7-quiet-moves 再加 home、npcs、bills、creation、quest、media、channel、vehicles（日常小動作的 daily（原 rest_short）、開車的 move）；M7-quiet-moves-2 再加 curtain、roster、away；v0.1.7 F8 加 explore（grid.unlock：門沒打開不寫正文）
    expect(new Set(Object.values(owners))).toEqual(new Set(['world', 'transit', 'trade', 'rest', 'director', 'opinion', 'fixer', 'commission', 'live', 'work', 'home', 'npcs', 'bills', 'creation', 'quest', 'media', 'channel', 'vehicles', 'curtain', 'roster', 'away', 'explore']))
  })
})

// =================================================================================================================================
describe('不變式 1767：relate.cast 的回答（算關係要看誰）', () => {
  it('director、opinion、commission、work 各回答自己的報告', () => {
    const game = fullGame()
    expect(game.k.hooks.owners('relate.cast')).toEqual(expect.arrayContaining(['director', 'opinion', 'commission', 'work']))
  })

  it('不是自己的報告不回答；回答只讀（嚴格模式）', () => {
    const game = fullGame()
    for (const action of ['toy.none', 'trade.checkout', 'rest.sleep']) expect(relateCastAnswers(game.k, { state: game.state, action, draft: bare(action) }), action).toEqual([])
  })

  it('work：打工那一份（timeline 有 tag work.shift、data.job 的那一拍）回答那份工作的雇主（雇主是狀態裡的角色時才回答）', () => {
    const game = fullGame()
    const job = game.k.content.list<{ id: string; employer?: string }>('job').find((j) => typeof j.employer === 'string')
    if (!job) return // 內建的資料沒有寫雇主的工作：這一條由 cpp-feature 的測試用自帶的資料驗
    const shift = bare('work.shift', { timeline: [{ layer: 'meat', text: '上班', tag: 'work.shift', data: { job: job.id } }] })
    expect(relateCastAnswers(game.k, { state: game.state, action: 'work.shift', draft: shift })).toEqual([])
    game.state.actors[job.employer!] = makeActor({ id: job.employer!, name: '老闆', role: 'npc', age: 40 })
    expect(relateCastAnswers(game.k, { state: game.state, action: 'work.shift', draft: shift })).toEqual([job.employer])
  })
})

// =================================================================================================================================
describe('不變式 1768：接委託不寫兩次正文', () => {
  it('fixer.accept 走 commission_accept：鏈上沒有寫正文（正文只由散文槽 commission_pitch 寫一次）', () => {
    const game = fullGame()
    const chain = game.chains.get(game.chainFor(bare('fixer.accept')))!
    expect(chain.template.chain).toBe('commission_accept')
    expect(chain.template.steps.some((s) => s.task === 'narrate')).toBe(false)
    expect(game.k.texts.get('commission_pitch')).toBeTruthy()
  })
})
