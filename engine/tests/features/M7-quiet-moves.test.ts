// dev/work/M7-quiet-moves.md：日常小動作不叫 AI 寫正文（使用者 2026-12-05 試玩：每次進門、出門都寫一段）。不變式 1930～1937；續單（第五節）1938、1939、1970～1978。
// 規格：AI_TASKS 3.2、3.4 節（移動、喘口氣）；dev/adr/0029 第一、三節（k.chainRoutes、不寫正文的鏈 daily（原 rest_short））。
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

/** 這張工單改成不寫正文的報告 action（登記給 daily（日常；原 rest_short，dev/adr/0033）），與登記的功能。 */
const QUIET: Record<string, string[]> = {
  home: ['home.enter', 'home.exit'],
  npcs: ['npc.call', 'npc.watch', 'npc.memory', 'npc.rel', 'npc.life_rules'],
  bills: ['bill.set'],
  creation: ['creation.private'],
  quest: [SEEN_ACTION],
  media: [MEDIA_REC_ACTION, MEDIA_RETITLE_ACTION],
  channel: [CHANNEL_FUND_ACTION, 'channel.withdraw', CHANNEL_GEAR_ACTION],
}
/** 續單（M7-quiet-moves-2；M7-plan 9.29 的 DX）再接過去的：key 是登記的功能。 */
const QUIET2: Record<string, string[]> = {
  home: ['home.arrears', 'home.mod', 'shop.manager'],
  media: ['media.recut', 'media.cam'],
  channel: ['channel.hire', 'channel.dismiss'],
  quest: ['quest.leave', 'quest.skip'],
  fixer: ['fixer.drop', 'fixer.unhire'],
  curtain: ['curtain.taste'],
  roster: ['roster.muster', 'roster.leave', 'roster.meet'],
  away: ['away.assign', 'away.recall'],
}
const ALL_QUIET2 = Object.values(QUIET2).flat()
const ALL_QUIET = [...Object.values(QUIET).flat(), ...ALL_QUIET2]

/** 清點之後沒改的（有劇情價值或拿不準，建議見工單第四節）：照舊走 narrated。 */
const KEPT = [
  'npc.meet', 'home.rent', 'home.leave', 'home.buy', 'home.sell', 'home.move', 'home.upgrade', 'home.staff', 'home.resident', 'home.guest',
  'shop.open', 'shop.close', 'shop.shift',
  'media.convert', 'media.cut', 'media.forge', 'media.upload', 'media.sell', 'media.deal',
  'channel.open', 'channel.episode', 'channel.sponsor_end',
  'quest.act', 'quest.node', 'quest.intro', 'quest.open',
  'grid.use', 'grid.unlock', 'explore.loop', 'fixer.hire', 'fixer.haggle', 'fixer.scout', 'fixer.buy_intel', 'fixer.go',
  'favor.use', 'social.post', 'unreg.order', 'unreg.window', 'auction.ref', 'idol.guard', 'director.window',
]

/** 有路由、但只有一種結果走日常的（路由的 when）：門沒打開（v0.1.7 F8；不變式 4803）；打開的照舊寫，所以同時在 KEPT。 */
const PARTLY = ['grid.unlock']

const floorOf = (g: { state: { seq: { floor: number } } }) => g.state.seq.floor
const tail = (g: { state: { reports: Report[] } }): Report => g.state.reports[g.state.reports.length - 1]!

// =================================================================================================================================
describe('不變式 1930：進門、出門不寫正文、不算一樓（使用者試玩回報）', () => {
  it('home.enter、home.exit 走 daily（日常）（和喘口氣同一條）；AI 開著不發寫正文的請求，不多一樓', async () => {
    const { game, fake } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' }) // 先有一樓：沒有正文的鏈併進最新一樓
    const floor = floorOf(game)
    const asked = fake!.requestsFor('narrate').length
    expect(asked).toBe(1)
    for (const action of QUIET.home!) {
      expect(game.k.chainRoutes.of(action)?.chain, action).toBe('daily')
      expect(game.chainFor(bare(action)), action).toBe('daily')
      const r = await game.commitNarrated(bare(action), { mode: 'new' })
      expect(r.status, action).toBe('applied')
      expect(r.run.template.chain, action).toBe('daily')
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
  it.each(QUIET.npcs!)('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'social' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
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
  it.each(['bill.set', 'creation.private', SEEN_ACTION])('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'system' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })
})

// =================================================================================================================================
describe('不變式 1933：媒體與頻道的設定、預算、裝備不寫正文', () => {
  it.each([...QUIET.media!, ...QUIET.channel!])('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'system' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('剪片、上架、賣斷、談判、開頻道、開一集、終止贊助：不改（有成果、有對象），照舊寫', () => {
    const { game } = make({ fake: true })
    for (const a of ['media.cut', 'media.upload', 'media.sell', 'media.deal', 'channel.open', 'channel.episode', 'channel.sponsor_end']) expect(game.chainFor(bare(a)), a).toBe('narrated')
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
    await game.textIdle()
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
    for (const action of ['home.rent', 'media.cut', 'quest.intro', 'grid.unlock', 'social.post']) {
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
  it('每一個不寫正文的 action 的 owner 是它的功能；路由表裡 daily 只有這兩張單與先例（喘口氣）', () => {
    const { game } = make()
    for (const [owner, actions] of [...Object.entries(QUIET), ...Object.entries(QUIET2)]) for (const action of actions) expect(game.k.chainRoutes.of(action)?.owner, action).toBe(owner)
    const quiet = game.k.chainRoutes.list().filter((r) => r.chain === 'daily').map((r) => r.action).sort()
    expect(quiet).toEqual([...ALL_QUIET, ...PARTLY, 'rest.breath', 'commission.breathe'].sort())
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


// =================================================================================================================================
// 續單 M7-quiet-moves-2（dev/work/M7-quiet-moves.md 第五節；M7-plan 9.29 的 DX）：1938、1939、1970～1978；1979 保留。
// 之後外殼另開「小動作」鏈（DY）時，這些路由一起換過去；M7-engine-followups-3 已換成 daily（日常）。

describe('不變式 1938：住處的補繳、改裝與店面的指定店長不寫正文', () => {
  it.each(QUIET2.home!)('%s：走 daily（日常）、AI 開著不發請求、不多一樓', async (action) => {
    const { game, fake } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    const floor = floorOf(game)
    const asked = fake!.requestsFor('narrate').length
    const r = await game.commitNarrated(bare(action, { kind: 'deal' }), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(asked)
    expect(floorOf(game)).toBe(floor)
  })

  it('租、搬、買斷、賣掉、升級、退租、開店關店、換班與住戶：照舊寫', () => {
    const { game } = make({ fake: true })
    for (const a of ['home.rent', 'home.leave', 'home.buy', 'home.sell', 'home.move', 'home.upgrade', 'home.resident', 'home.guest', 'home.staff', 'shop.open', 'shop.close', 'shop.shift']) expect(game.chainFor(bare(a)), a).toBe('narrated')
  })
})

describe('不變式 1939：媒體的重剪與架鏡頭、收鏡頭不寫正文；剪片、偽造、轉檔照舊', () => {
  it.each(QUIET2.media!)('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('剪片、偽造、轉檔：照舊（剪片還有散文槽 clip_caption 等著寫標題）', () => {
    const { game } = make({ fake: true })
    for (const a of ['media.cut', 'media.forge', 'media.convert']) expect(game.chainFor(bare(a)), a).toBe('narrated')
  })
})

describe('不變式 1970：頻道的編制（請人坐上、請走）不寫正文；關係照算', () => {
  it.each(QUIET2.channel!)('%s：走 daily（日常）、AI 開著不發請求、不多一樓', async (action) => {
    const { game, fake } = make({ fake: true })
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    const floor = floorOf(game)
    const asked = fake!.requestsFor('narrate').length
    const r = await game.commitNarrated(bare(action, { kind: 'broadcast' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(asked)
    expect(floorOf(game)).toBe(floor)
  })

  it('關係不是靠寫正文那一段算的：narrated 本來就沒有算關係（relate）那一步，頻道也沒有回答 relate.cast；編制的變更照套', async () => {
    const { game } = make()
    // 通用的 narrated：只有寫正文與套用兩步，沒有 relate
    const kept = await game.commitNarrated(bare('home.rent'), { mode: 'new' })
    expect(kept.run.template.steps.map((s) => s.id)).toEqual(['text', 'apply'])
    expect(game.k.hooks.owners('relate.cast')).not.toContain('channel')
    // 編制的報告帶的變更（人的狀態）一個不少地套上
    const id = 'quiet_hire_probe'
    game.state.actors[id] = { ...Object.values(game.state.actors)[0]!, id, name: '編制探針' }
    const r = await game.commitNarrated(bare('channel.hire', { kind: 'broadcast', changes: [{ op: 'actor.condition', id, condition: 'busy', by: 'channel', note: '坐上了位子' }] as never }), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(game.state.actors[id]!.conditions?.some((c: { id?: string; condition?: string }) => (c.id ?? c.condition) === 'busy')).toBe(true)
  })
})

describe('不變式 1971：任務的「先放著」與「現在不管」不寫正文；開場與本體照舊', () => {
  it.each(QUIET2.quest!)('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: action === 'quest.skip' ? 'event' : 'downtime' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('quest.intro（接下來）、quest.act、quest.node、quest.open：照舊', () => {
    const { game } = make({ fake: true })
    for (const a of ['quest.intro', 'quest.act', 'quest.node', 'quest.open']) expect(game.chainFor(bare(a)), a).toBe('narrated')
  })
})

describe('不變式 1972：委託板的放棄委託、退人不寫正文；接、踩點、買情報、出發、交涉照舊', () => {
  it.each(QUIET2.fixer!)('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('fixer.accept 仍是 commission_accept；hire、haggle、scout、buy_intel、go 照舊', () => {
    const { game } = make({ fake: true })
    expect(game.chainFor(bare('fixer.accept'))).toBe('commission_accept')
    for (const a of ['fixer.hire', 'fixer.haggle', 'fixer.scout', 'fixer.buy_intel', 'fixer.go']) expect(game.chainFor(bare(a)), a).toBe('narrated')
  })
})

describe('不變式 1973：簾後館的口味單不寫正文；變更照套', () => {
  it('curtain.taste：走 daily（日常）、AI 開著不發請求；口味單的變更照套', async () => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare('curtain.taste', { kind: 'action', changes: [{ op: 'ext', key: 'quiet_taste', value: ['x'] }] }), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
    expect(game.state.ext.quiet_taste).toEqual(['x'])
  })
})

describe('不變式 1974：名冊的召集、拿出名冊不寫正文', () => {
  it.each(QUIET2.roster!)('%s：走 daily（日常）、AI 開著不發請求', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'social' }), { mode: 'new' })
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
  })

  it('每週結算的離開（忠誠太低、沉溺）是 time.passed 掛點直接交的報告，不經寫正文的鏈：路由登記不影響它', () => {
    const src = readFileSync(new URL('../../src/features/roster/index.ts', import.meta.url), 'utf8')
    expect(src).toContain("k.hooks.on('time.passed'")
    expect(src).toContain('weeklyDrafts(k, state, from, to)')
    expect(src).not.toContain('commitNarrated')
  })
})

describe('不變式 1975：名冊上的人的派工與叫回來不寫正文', () => {
  it.each(QUIET2.away!)('%s：走 daily（日常）、AI 開著不發請求；報告的變更照套', async (action) => {
    const { game, fake } = make({ fake: true })
    const r = await game.commitNarrated(bare(action, { kind: 'social', changes: [{ op: 'ext', key: 'quiet_away', value: action }] }), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(r.run.template.chain).toBe('daily')
    expect(fake!.requestsFor('narrate')).toHaveLength(0)
    expect(game.state.ext.quiet_away).toBe(action)
  })
})

describe('不變式 1976：續單的每一個 action，AI 關著：報告除了 chain 紀錄之外一樣；不多一樓', () => {
  it.each(ALL_QUIET2)('%s', async (action) => {
    const { game } = make()
    await game.commitNarrated(bare('toy.first'), { mode: 'new' })
    const floor = floorOf(game)
    const d = bare(action, { changes: [{ op: 'ext', key: 'quiet_mark', value: action }] })
    const r = await game.commitNarrated(structuredClone(d), { mode: 'new' })
    expect(r.status).toBe('applied')
    expect(r.run.steps.map((s) => s.id)).toEqual(['apply'])
    expect(game.state.ext.quiet_mark).toBe(action)
    expect(tail(game).narration?.text).toBeUndefined()
    expect(tail(game).narration?.results).toEqual(d.narration!.results)
    expect(floorOf(game)).toBe(floor)
  })
})

describe('不變式 1977：續單沒改的照舊走 narrated，照舊寫', () => {
  it('KEPT（含這張單沒碰的 home.rent 等與 quest.intro）沒有路由；AI 開著發一次、多一樓', async () => {
    const { game } = make({ fake: true })
    for (const action of KEPT.filter((a) => !PARTLY.includes(a))) expect(game.k.chainRoutes.of(action), action).toBeUndefined()
    for (const action of ['shop.open', 'channel.open', 'fixer.go', 'quest.act']) {
      const g = make({ fake: true })
      const floor = floorOf(g.game)
      await g.game.commitNarrated(bare(action), { mode: 'new' })
      expect(g.fake!.requestsFor('narrate'), action).toHaveLength(1)
      expect(floorOf(g.game), action).toBe(floor + 1)
    }
  })

  it('這張單與上一張的 action 沒有重複登記，也沒有哪個 action 同時在 KEPT', () => {
    const all = [...Object.values(QUIET).flat(), ...ALL_QUIET2]
    expect(new Set(all).size).toBe(all.length)
    for (const a of all) expect(KEPT, a).not.toContain(a)
  })
})

describe('不變式 1978：續單的路由登記在自己的功能，action 名字真的有人報（改名時先紅）', () => {
  it('owner 與 daily 的全表', () => {
    const { game } = make()
    for (const [owner, actions] of Object.entries(QUIET2)) for (const action of actions) expect(game.k.chainRoutes.of(action)?.owner, action).toBe(owner)
    expect(game.k.chainRoutes.list().filter((r) => r.chain === 'daily').map((r) => r.action).sort()).toEqual([...ALL_QUIET, ...PARTLY, 'rest.breath', 'commission.breathe'].sort())
  })

  it('原始碼裡有人用這些名字出報告', () => {
    const src = (p: string) => readFileSync(new URL(`../../src/features/${p}`, import.meta.url), 'utf8')
    const where: Array<[string, string]> = [
      ['home/ops.ts', "'home.arrears'"], ['home/ops.ts', "'home.mod'"], ['home/shopModel.ts', "'shop.manager'"],
      ['media/model.ts', "'media.recut'"], ['media/model.ts', "'media.cam'"],
      ['channel/staff.ts', "'channel.hire'"], ['channel/staff.ts', "'channel.dismiss'"],
      ['quest/run.ts', "'quest.leave'"], ['quest/triggers.ts', "'quest.skip'"],
      ['fixer/board.ts', "'fixer.drop'"], ['fixer/hire.ts', "'fixer.unhire'"], ['curtain/model.ts', "'curtain.taste'"],
      ['roster/ops.ts', "'roster.muster'"], ['roster/ops.ts', "'roster.leave'"], ['roster/index.ts', "'roster.meet'"], ['away/model.ts', "'away.assign'"], ['away/model.ts', "'away.recall'"],
    ]
    for (const [file, literal] of where) expect(src(file), `${file} ${literal}`).toContain(literal)
  })
})

// 1979：保留給 M7-quiet-moves 的後續，還沒用。
