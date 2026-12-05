// dev/work/M7-quiet-moves.md：日常小動作不叫 AI 寫正文（使用者 2026-12-05 試玩：每次進門、出門都寫一段）。不變式 1930～1937。
// 規格：AI_TASKS 3.2、3.4 節（移動、喘口氣）；dev/adr/0029 第一、三節（k.chainRoutes、不寫正文的鏈 rest_short）。
// 每一條：AI 開著（假的服務商）時，這些報告走 commitNarrated 不發 narrate 的請求、也不多一樓；沒改的（有劇情價值或拿不準的）照舊走 narrated、照舊發請求。
// 跑法：npx vitest run tests/features/M7-quiet-moves.test.ts

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Report, ReportDraft } from '../../src'
import { allFeatures } from '../../src/features'
import { CHANNEL_FUND_ACTION, CHANNEL_GEAR_ACTION } from '../../src/features/channel'
import { MEDIA_REC_ACTION, MEDIA_RETITLE_ACTION } from '../../src/features/media'
import { SEEN_ACTION } from '../../src/features/quest'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'

type Opts = { fake?: true }
const make = (o: Opts = {}) => makeGame({ features: allFeatures(), content: [CORE_PACK], ...o } as never)

const bare = (action: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'downtime', action, location: {}, party: [], timeline: [{ layer: 'meat', text: `${action} 的經過` }], changes: [],
  outcome: { result: 'ok', summary: `${action}。` }, narration: { results: [`${action} 的結果`] }, ...extra,
})

/** 這張工單改成不寫正文的報告 action（登記給 rest_short），與登記的功能。 */
const QUIET: Record<string, string[]> = {
  home: ['home.enter', 'home.exit'],
  npcs: ['npc.call', 'npc.watch', 'npc.memory', 'npc.rel', 'npc.life_rules'],
  bills: ['bill.set'],
  creation: ['creation.private'],
  quest: [SEEN_ACTION],
  media: [MEDIA_REC_ACTION, MEDIA_RETITLE_ACTION],
  channel: [CHANNEL_FUND_ACTION, 'channel.withdraw', CHANNEL_GEAR_ACTION],
}
const ALL_QUIET = Object.values(QUIET).flat()

/** 清點之後沒改的（有劇情價值或拿不準，建議見工單第四節）：照舊走 narrated。 */
const KEPT = [
  'npc.meet', 'home.rent', 'home.leave', 'home.buy', 'home.sell', 'home.move', 'home.upgrade', 'home.mod', 'home.arrears', 'home.staff', 'home.resident', 'home.guest',
  'shop.open', 'shop.close', 'shop.manager', 'shop.shift',
  'media.cam', 'media.convert', 'media.cut', 'media.recut', 'media.forge', 'media.upload', 'media.sell', 'media.deal',
  'channel.open', 'channel.episode', 'channel.hire', 'channel.dismiss', 'channel.sponsor_end',
  'quest.act', 'quest.node', 'quest.leave', 'quest.intro', 'quest.skip',
  'grid.use', 'grid.unlock', 'explore.loop', 'fixer.hire', 'fixer.unhire', 'fixer.drop', 'fixer.haggle', 'fixer.scout', 'fixer.buy_intel', 'fixer.go',
  'favor.use', 'social.post', 'curtain.taste', 'unreg.order', 'unreg.window', 'auction.ref', 'idol.guard', 'director.window',
]

const floorOf = (g: { state: { seq: { floor: number } } }) => g.state.seq.floor
const tail = (g: { state: { reports: Report[] } }): Report => g.state.reports[g.state.reports.length - 1]!

// =================================================================================================================================
describe('不變式 1930：進門、出門不寫正文、不算一樓（使用者試玩回報）', () => {
  it('home.enter、home.exit 走 rest_short（和喘口氣同一條）；AI 開著不發寫正文的請求，不多一樓', async () => {
    const { game, fake } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' }) // 先有一樓：沒有正文的鏈併進最新一樓
    const floor = floorOf(game)
    const asked = fake!.requestsFor('narrate').length
    expect(asked).toBe(1)
    for (const action of QUIET.home!) {
      expect(game.k.chainRoutes.of(action)?.chain, action).toBe('rest_short')
      expect(game.chainFor(bare(action)), action).toBe('rest_short')
      const r = await game.commitNarrated(bare(action), { mode: 'new' })
      expect(r.status, action).toBe('applied')
      expect(r.run.template.chain, action).toBe('rest_short')
      expect(r.run.steps.map((s) => s.id), action).toEqual(['apply'])
    }
    expect(fake!.requestsFor('narrate')).toHaveLength(asked)
    expect(floorOf(game)).toBe(floor)
  })

  it('進門的報告帶觸發點 home（居家事件）照舊：路由只管正文，不碰報告的內容', async () => {
    const { game } = make({ fake: true })
    const d = bare('home.enter', { triggers: [{ point: 'home', where: {} }] })
    const r = await game.commitNarrated(d, { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(tail(game).action).toBe('home.enter')
    expect(tail(game).triggers?.map((t) => t.point)).toEqual(['home'])
    expect(tail(game).narration?.text).toBeUndefined()
  })
})

// =================================================================================================================================
describe('不變式 1931：玩家改 NPC 的設定不寫正文（改稱呼、關注、改記憶、關係標籤、NPC 日子的規則）', () => {
  it.each(QUIET.npcs!)('%s：走 rest_short、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'social' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('rest_short')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('認識（npc.meet）有填表代辦、可能是劇情的開始：不改，照舊寫', async () => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare('npc.meet', { kind: 'social' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('narrated')
    expect(fake!.requestsFor('narrate')).toHaveLength(1)
  })
})

// =================================================================================================================================
describe('不變式 1932：設定頁與記帳式的報告不寫正文（帳單的付法、改私處、翻日誌）', () => {
  it.each(['bill.set', 'creation.private', SEEN_ACTION])('%s：走 rest_short、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'system' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('rest_short')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })
})

// =================================================================================================================================
describe('不變式 1933：媒體與頻道的設定、預算、裝備不寫正文', () => {
  it.each([...QUIET.media!, ...QUIET.channel!])('%s：走 rest_short、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'system' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('rest_short')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('剪片、上架、賣斷、談判、開頻道、開一集、編制、終止贊助：不改（有成果、有對象），照舊寫', () => {
    const { game } = make({ fake: true })
    for (const a of ['media.cut', 'media.upload', 'media.sell', 'media.deal', 'channel.open', 'channel.episode', 'channel.hire', 'channel.dismiss', 'channel.sponsor_end']) expect(game.chainFor(bare(a)), a).toBe('narrated')
  })
})

// =================================================================================================================================
describe('不變式 1934：開車過去走移動那一條（出發不寫、抵達新的街區才寫）', () => {
  it('vehicle.drive 走 move；出發那一份（沒換地方）不發請求、不多一樓；抵達另一個街區那一份寫正文、多一樓', async () => {
    const { game, fake } = make({ fake: true })
    game.state.location = { district: 'd1', block: 'b1' }
    expect(game.chainFor(bare('vehicle.drive'))).toBe('move')
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    const floor = floorOf(game)
    const asked = fake!.requestsFor('narrate').length
    const depart = await game.commitNarrated(bare('vehicle.drive', { changes: [{ op: 'time', minutes: 20 }] }), { mode: 'new' })
    expect(depart.run.steps.find((s) => s.id === 'text')?.status).toBe('skipped')
    expect(fake!.requestsFor('narrate')).toHaveLength(asked)
    expect(floorOf(game)).toBe(floor)
    const arrive = await game.commitNarrated(bare('vehicle.drive', { changes: [{ op: 'location', to: { district: 'd1', block: 'b2' } }] }), { mode: 'new' })
    expect(arrive.run.steps.find((s) => s.id === 'text')?.status).toBe('done')
    expect(fake!.requestsFor('narrate')).toHaveLength(asked + 1)
    expect(floorOf(game)).toBe(floor + 1)
  })
})

// =================================================================================================================================
describe('不變式 1935：AI 關著：套用的報告和沒登記路由時相同，只差任務鏈的紀錄；一樓只看報告、不看設定', () => {
  it('每一個不寫正文的 action：報告除了 chain 紀錄之外一樣；不多一樓', async () => {
    for (const action of ALL_QUIET) {
      const { game } = make()
      await game.commitNarrated(bare('toy.first'), { mode: 'new' })
      const floor = floorOf(game)
      const d = bare(action, { changes: [{ op: 'ext', key: 'quiet_mark', value: action }] })
      const r = await game.commitNarrated(structuredClone(d), { mode: 'new' })
      expect(r.status, action).toBe('applied')
      expect(game.state.ext.quiet_mark, action).toBe(action)
      expect(tail(game).narration?.text, action).toBeUndefined()
      expect(tail(game).narration?.results, action).toEqual(d.narration!.results)
      expect(floorOf(game), action).toBe(floor)
    }
  })
})

// =================================================================================================================================
describe('不變式 1936：沒改的（有劇情價值或拿不準）照舊走 narrated、照舊寫正文', () => {
  it('清點之後保留的 action：沒有登記路由', () => {
    const { game } = make({ fake: true })
    for (const action of KEPT) expect(game.chainFor(bare(action)), action).toBe('narrated')
  })

  it('AI 開著：照舊發一次 narrate 的請求、多一樓（抽幾個）', async () => {
    for (const action of ['home.rent', 'media.cut', 'quest.leave', 'grid.unlock', 'social.post']) {
      const { game, fake } = make({ fake: true })
      const floor = floorOf(game)
      await game.commitNarrated(bare(action), { mode: 'new' })
      expect(fake!.requestsFor('narrate'), action).toHaveLength(1)
      expect(floorOf(game), action).toBe(floor + 1)
    }
  })
})

// =================================================================================================================================
describe('不變式 1937：路由登記在自己的功能、每一個 action 都真的有人報（不寫錯字）', () => {
  it('每一個不寫正文的 action 的 owner 是它的功能；路由表裡 rest_short 只有這張單與先例（喘口氣）', () => {
    const { game } = make()
    for (const [owner, actions] of Object.entries(QUIET)) for (const action of actions) expect(game.k.chainRoutes.of(action)?.owner, action).toBe(owner)
    const quiet = game.k.chainRoutes.list().filter((r) => r.chain === 'rest_short').map((r) => r.action).sort()
    expect(quiet).toEqual([...ALL_QUIET, 'rest.breath', 'commission.breathe'].sort())
  })

  it('原始碼裡真的有人用這幾個 action 名字出報告（改名時這裡先紅）', () => {
    const src = (p: string) => readFileSync(new URL(`../../src/features/${p}`, import.meta.url), 'utf8')
    const where: Array<[string, string]> = [
      ['home/enter.ts', "'home.enter'"], ['home/enter.ts', "'home.exit'"],
      ['npcs/index.ts', "'npc.call'"], ['npcs/index.ts', "'npc.watch'"], ['npcs/memory.ts', "'npc.memory'"], ['npcs/rel.ts', "'npc.rel'"], ['npcs/life.ts', "'npc.life_rules'"],
      ['bills/settle.ts', "'bill.set'"], ['creation/lookPrivate.ts', "'creation.private'"], ['vehicles/drive.ts', "'vehicle.drive'"],
    ]
    for (const [file, literal] of where) expect(src(file), `${file} ${literal}`).toContain(literal)
  })
})

// 1938、1939：保留給 M7-quiet-moves 的後續，還沒用。
