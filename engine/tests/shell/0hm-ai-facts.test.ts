// 0hm（dev/work/0hm-ai-facts.md；使用者 2026-12-11 裁決②：AI 正文寫的事實和遊戲狀態不符時，在給 AI 的請求裡補上缺的事實資料，不加提示詞規則；補了仍寫錯就不追）。
// 每一項先查「請求有沒有帶這個事實」，缺的才補：
//   隊友與裝備（0fw K4、K21；0gc P10）  here 多「隊伍：…」（沒有隊友也寫）；寫正文的 report.people 帶隊伍（場景層才有隊友的外觀、穿著）；
//                                         主角與夥伴的場景層多一欄「隨身武器」（寫正文與判定都帶；一把都沒有寫「沒有帶武器，空手」）
//   副本裡的地點（0hf、0gc）            here 多「委託現場：…」（副本現在在哪一張圖；「在：」還是進副本前的街區與店）
//   內海戰鬥誰上場（0ea）               戰鬥結束的 report 多 fighters（上場的人與手上那一把）、foes、sitting_out（隊伍裡沒打這一場的人）；每回合的小段 context 同樣
//   上一位 NPC 的事接到下一位（0he）    continuity 的「上一段的結尾」標出那一段寫的是誰（對象不是這一次的人時）
//   記憶寫錯天數（0he）                 算關係的 report 多 time（第 N 天 HH:MM，時段）：引擎原本沒給，不是給錯
// 不變式 3090：①隊伍、②隨身武器、③委託現場、④戰鬥上場、⑤continuity 對象、⑥算關係的時刻。
// 內容一律用測試自帶的最小假資料；真的功能，假的服務商。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, ItemStack, ReportDraft } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { characterFeature } from '../../src/features/character'
import { battlePlaceOf, runPlaceOf } from '../../src/features/commission'
import { equip, gearFeature, heldOf } from '../../src/features/gear'
import { npcsFeature } from '../../src/features/npcs'
import { FakeProvider, inputOf } from '../../src/shell/ai/fakeProvider'
import { HERE_TEAM_NONE, hereRunRow, hereTeamRow } from '../../src/shell/ai/promptData'
import { HOLD_NONE, holdFor, profileFor, relateFrame } from '../../src/shell/ai/people'
import { battleLineup } from '../../src/shell/battle'
import { BATTLE_SETUPS, TEST_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const readJson = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url)), 'utf8')) as Rec

const SKILLS = ['firearms', 'brawl'].map((id) => ({ id, name: id, attr: id === 'firearms' ? 'reflex' : 'body', desc: `${id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const bp = (id: string, name: string, kind: string, more: Rec): Rec => ({ id, kind, name, desc: `${name}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const PACK: ContentPack = {
  id: 'hm_facts',
  content: {
    skill: SKILLS, weapon_class: WEAPONS,
    blueprint: [bp('bp_pistol', '入門手槍', 'weapon', { class: 'pistol', carry: 'side' }), bp('bp_whip', '電擊鞭', 'weapon', { class: 'pistol', carry: 'melee' })],
    part: [{ id: 'pt_barrel', name: '槍管', type: 'barrel', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new' }],
    special_map: [{
      id: 'map_hm_office', kind: 'office_small', size: [9, 7],
      sheets: [{
        id: 'office', name: '二樓的辦公室', size: [9, 7],
        layout: ['#########', '#E......#', '#.......#', '#...O...#', '#.......#', '#1.....2#', '#########'],
        cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }],
        spots: [{ id: '!1', at: [1, 5], cover: 'medium' }, { id: '!2', at: [7, 5], cover: 'medium' }],
      }],
    }],
  } as unknown as ContentPack['content'],
}
const made = (uid: string, blueprint: string): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts: { barrel: 'pt_barrel' } } })

interface Rig { fake?: boolean; companion?: boolean; npcs?: boolean }
function rig(o: Rig = {}) {
  const { game, fake } = makeGame({
    features: [characterFeature, gearFeature, TEST_COMBAT, ...(o.npcs ? [npcsFeature] : [])], content: [PACK], promptDefaults: PROMPT_DEFAULTS,
    pc: { ext: { profile: { look: { body: { bust_size: '中' } } } } } as never,
    actors: [
      ...(o.companion ? [makeActor({ id: 'cp_mio', name: '澪', role: 'companion', gender: 'female', ext: { profile: { look: { body: { bust_size: '小' } } } } })] : []),
      ...(o.npcs ? [makeActor({ id: 'npc_a', name: '金恩雅', role: 'npc' }), makeActor({ id: 'npc_b', name: '松本彩花', role: 'npc' })] : []),
    ],
    patch: { inventory: [made('p1', 'bp_pistol'), made('w1', 'bp_whip')], time: { day: 1, hour: 11, minute: 26 } } as never,
    ...(o.fake ? { fake: new FakeProvider() } : {}),
  } as never)
  return { game, fake: fake as FakeProvider | undefined }
}
type G = ReturnType<typeof rig>['game']

const userText = (req: AiRequest): string => req.messages.filter((m) => m.role === 'user').map((m) => m.content).join('\n')
const personLines = (req: AiRequest, id: string): string[] | null => {
  const m = new RegExp(`<person id="${id}" name="[^"]*">\\n([\\s\\S]*?)\\n</person>`).exec(userText(req))
  return m ? m[1]!.split('\n') : null
}
const hereBlock = (req: AiRequest): string[] => {
  const m = /<here>\n([\s\S]*?)\n<\/here>/.exec(userText(req))
  return m ? m[1]!.split('\n') : []
}
async function askFree(g: G, fake: FakeProvider, text = '看看四周'): Promise<void> {
  await g.act({ kind: 'free', text })
  await g.textIdle()
  expect(fake.requestsFor('narrate').length, '寫正文要問 AI').toBeGreaterThan(0)
}

// =================================================================================================================================
describe('不變式 3090：隊伍（誰是隊友）在請求裡', () => {
  it('here 有「隊伍：…」：有隊友列名字、沒有隊友寫「沒有隊友，只有你一個人」；寫正文與判定的請求都有', async () => {
    const withMate = rig({ fake: true, companion: true })
    await askFree(withMate.game, withMate.fake!)
    for (const task of ['narrate', 'judge']) expect(hereBlock(withMate.fake!.requestsFor(task).at(-1)!), task).toContain('隊伍：澪（跟著你一起行動）')
    const solo = rig({ fake: true })
    await askFree(solo.game, solo.fake!)
    expect(hereBlock(solo.fake!.requestsFor('narrate').at(-1)!)).toContain(HERE_TEAM_NONE)
    expect(hereTeamRow({ pc: undefined, party: [], actors: {} } as never)).toBeUndefined()
  })

  it('自由行動寫正文的 report.people 帶隊友（原本只有做的人與對象），場景層有隊友的 <person>', async () => {
    const { game, fake } = rig({ fake: true, companion: true })
    await askFree(game, fake!)
    const req = fake!.requestsFor('narrate').at(-1)!
    const people = (inputOf<{ report: { people?: Array<{ id: string }> } }>(req).report.people ?? []).map((p) => p.id)
    expect(people).toContain('cp_mio')
    expect(personLines(req, 'cp_mio')).not.toBeNull()
  })
})

describe('不變式 3090：主角與夥伴身上帶的武器（隨身武器）', () => {
  it('holdFor：沒帶武器是「沒有帶武器，空手」；帶了列「名字（攜帶格）」，照主武器、副武器、近戰的順序；沒有這個角色是空字串', () => {
    const { game } = rig({ companion: true })
    expect(holdFor(game.k, game.state, 'pc')).toBe(HOLD_NONE)
    expect(heldOf(game.k, game.state, 'pc')).toEqual([])
    game.commit(equip(game.k, game.state, 'pc', 'p1'))
    game.commit(equip(game.k, game.state, 'pc', 'w1'))
    expect(holdFor(game.k, game.state, 'pc')).toBe('入門手槍（副武器）、電擊鞭（近戰）')
    // 夥伴沒有裝備紀錄：戰鬥裡就是空手（核心的 unarmed），事實照寫
    expect(holdFor(game.k, game.state, 'cp_mio')).toBe(HOLD_NONE)
    expect(holdFor(game.k, game.state, 'nobody')).toBe('')
    expect(profileFor(game.k, game.state, 'pc').hold).toBe('入門手槍（副武器）、電擊鞭（近戰）')
  })

  it('沒裝裝備功能（讀不到攜帶格）：沒有這一欄，不把「沒有資料」寫成空手', () => {
    const { game } = makeGame({ features: [characterFeature], promptDefaults: PROMPT_DEFAULTS } as never)
    expect(holdFor(game.k, game.state, 'pc')).toBe('')
    expect(profileFor(game.k, game.state, 'pc').hold).toBeUndefined()
  })

  it('寫正文與判定的請求，主角與夥伴的 <person> 都有「隨身武器：…」；換了武器下一次跟著變', async () => {
    const { game, fake } = rig({ fake: true, companion: true })
    await askFree(game, fake!)
    for (const task of ['narrate', 'judge']) expect(personLines(fake!.requestsFor(task).at(-1)!, 'pc'), task).toContain(`隨身武器：${HOLD_NONE}`)
    expect(personLines(fake!.requestsFor('narrate').at(-1)!, 'cp_mio')).toContain(`隨身武器：${HOLD_NONE}`)
    game.commit(equip(game.k, game.state, 'pc', 'p1'))
    await askFree(game, fake!, '拍拍口袋')
    expect(personLines(fake!.requestsFor('narrate').at(-1)!, 'pc')).toContain('隨身武器：入門手槍（副武器）')
  })

  it('提示詞資料：narrate 與 judge 的配方帶 hold；版本沿用 0.3.26（0hn 已升，不再升）；只加欄位資料，沒有新增規則段落', () => {
    expect(readJson('tasks/narrate.json').recipe.find((r: Rec) => r.kind === 'person_desc').fields.pc).toEqual(['look', 'wear', 'hold'])
    expect(readJson('tasks/judge.json').recipe.find((r: Rec) => r.kind === 'person_desc').fields.pc).toEqual(['wear', 'hold'])
    expect(Object.keys(readJson('tasks/narrate.json').sections)).not.toContain('hold')
    const [a, b, c] = (readJson('version.json').version as string).split('.').map(Number) as [number, number, number]
    expect(a * 1_000_000 + b * 1_000 + c).toBeGreaterThanOrEqual(3_026)
  })
})

describe('不變式 3090：副本裡人在哪（委託現場）', () => {
  const runOf = (step: string, face: string): Rec => ({
    def: { id: 'fx_test', name: '押金', stages: [{ name: '上門', faces: { meat: { map: 'map_hm_office', branches: [] } } }] },
    stage: 1, step, face, origin: {}, setup: {}, links: [], route: [], alert: 0, peak: 0, trace: 0, net_peak: 0, alert_from: [], breathed: false,
  })

  it('現實面副本選好面之後（選路與玩的時候）回答那一張圖的名字；沒有在副本、內海面、還沒選面、沒有地圖都不回答', () => {
    const { game } = rig()
    expect(runPlaceOf(game.k, game.state)).toBeUndefined()
    expect(hereRunRow(game.k, game.state)).toBeUndefined()
    game.state.ext.commission = runOf('play', 'meat')
    expect(runPlaceOf(game.k, game.state)).toEqual({ commission: '押金', stage: 1, stageName: '上門', place: '二樓的辦公室' })
    expect(hereRunRow(game.k, game.state)).toContain('人在二樓的辦公室裡')
    expect(hereRunRow(game.k, game.state)).toContain('「押金」第 1 階段「上門」')
    game.state.ext.commission = runOf('branch', 'meat')
    expect(runPlaceOf(game.k, game.state)?.place).toBe('二樓的辦公室')
    game.state.ext.commission = runOf('face', 'meat')
    expect(runPlaceOf(game.k, game.state)).toBeUndefined()
    game.state.ext.commission = runOf('play', 'net')
    expect(runPlaceOf(game.k, game.state)).toBeUndefined()
    const noMap = runOf('play', 'meat')
    noMap.def.stages[0].faces.meat.map = 'map_gone'
    game.state.ext.commission = noMap
    expect(runPlaceOf(game.k, game.state)).toBeUndefined()
  })

  it('0ik⑩ 戰鬥結算頁的地點：打贏之後那一段已經結算掉，battlePlaceOf 還回答那一段的圖名；runPlaceOf 照舊不回答', () => {
    const { game } = rig()
    const settled = (step: string, face: string): Rec => ({ ...runOf(step, face), stage: 2, stage_log: [{ stage: 1, face, alert_from: 0, alert_to: 0, trace_from: 0, trace_to: 0 }] })
    game.state.ext.commission = runOf('play', 'meat')
    expect(battlePlaceOf(game.k, game.state)?.place).toBe('二樓的辦公室')
    // 結算掉之後（下一段選面、或最後一段做完）：還是那一段的圖名；階段寫剛做完的那一段
    for (const step of ['face', 'done']) {
      game.state.ext.commission = settled(step, 'meat')
      expect(runPlaceOf(game.k, game.state)).toBeUndefined()
      expect(battlePlaceOf(game.k, game.state)).toEqual({ commission: '押金', stage: 1, stageName: '上門', place: '二樓的辦公室' })
    }
    // 剛做完的是內海面、沒有副本：不回答（畫面退回所在地）
    game.state.ext.commission = settled('face', 'net')
    expect(battlePlaceOf(game.k, game.state)).toBeUndefined()
    game.state.ext.commission = undefined
    expect(battlePlaceOf(game.k, game.state)).toBeUndefined()
  })

  it('在副本裡的請求：here 寫委託現場；「在：」照舊是進副本前的街區（行不變，只多一行）', async () => {
    const { game, fake } = rig({ fake: true })
    game.state.ext.commission = runOf('play', 'meat')
    await game.act({ kind: 'free', text: '看看四周' })
    await game.textIdle()
    const reqs = fake!.requestsFor('narrate')
    expect(reqs.length, '寫正文要問 AI').toBeGreaterThan(0)
    expect(hereBlock(reqs.at(-1)!).some((l) => l.startsWith('委託現場：'))).toBe(true)
  })
})

describe('不變式 3090：戰鬥結束的請求帶誰上場、對面是誰、誰沒上場', () => {
  it('battleLineup：我方上場的人與手上那一把（沒帶武器是「空手」）、對面的名字、隊伍裡沒打這一場的人；沒有戰鬥是 undefined', () => {
    const { game } = rig({ companion: true })
    expect(battleLineup(game.state)).toBeUndefined()
    game.commit(equip(game.k, game.state, 'pc', 'p1'))
    game.startBattle({ ...BATTLE_SETUPS.encounter(), allies: [{ from: 'actor', id: 'pc' }] })
    const l = battleLineup(game.state)!
    expect(l.fighters).toHaveLength(1)
    expect(l.fighters[0]!.name).toBe(game.state.actors.pc!.name)
    expect(l.fighters[0]!.hold).toBeTruthy()
    expect(l.foes.length).toBeGreaterThan(0)
    expect(l.sitting_out).toEqual(['澪'])
    expect(l.actors).toContain('pc')
  })

  it('開戰時留在場外（out: absent）的我方單位不算上場，算沒上場', () => {
    const { game } = rig({ companion: true })
    game.startBattle({ ...BATTLE_SETUPS.encounter(), allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'cp_mio' }] })
    expect(battleLineup(game.state)!.sitting_out).toEqual([])
    const mio = Object.values(game.state.battle!.units).find((u) => u.actor === 'cp_mio')!
    mio.out = 'absent'
    const l = battleLineup(game.state)!
    expect(l.sitting_out).toEqual(['澪'])
    expect(l.fighters.map((f) => f.name)).not.toContain(mio.name)
  })

  it('打完寫正文的 report 有 fighters、foes、sitting_out 與 people（上場的人與隊伍）', async () => {
    const { game, fake } = rig({ fake: true, companion: true })
    game.startBattle({ ...BATTLE_SETUPS.encounter(), allies: [{ from: 'actor', id: 'pc' }] })
    let guard = 0
    while (game.battle && !game.battle.result) {
      if (++guard > 3000) throw new Error('戰鬥打不完')
      const r = game.battleNext({ anyone: true })
      if (r.status !== 'applied') throw new Error((r.reasons ?? []).join(' '))
    }
    await game.finishBattle()
    await game.textIdle()
    const req = fake!.requestsFor('narrate').at(-1)!
    const report = inputOf<{ report: Rec }>(req).report
    expect(report.fighters).toEqual([{ name: game.state.actors.pc!.name, hold: '空手' }].map((f) => expect.objectContaining({ name: f.name })))
    expect(report.sitting_out).toEqual(['澪'])
    expect(report.foes.length).toBeGreaterThan(0)
    expect((report.people as Array<{ id: string }>).map((p) => p.id)).toEqual(expect.arrayContaining(['pc', 'cp_mio']))
  })
})

describe('不變式 3090：continuity 標出上一段寫的是誰', () => {
  const prose = (g: G, target: string, text: string): void => {
    g.commit({
      kind: 'action', action: 'free', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '聊天' },
      args: { kind: 'chat', target }, narration: { text, results: [] },
    } as unknown as ReportDraft)
  }
  const rows = (g: G, who: string[]): string[] => g.k.prompts.data.get('continuity')!.rows(g.state, { task: 'narrate', target: 'narrate', who, adult: false, scan: '' })

  it('上一段是對 A 做的、這一次的人是 B：標「那一段寫的是金恩雅，不是這一次的人」；同一個人或沒有對象照舊', () => {
    const { game } = rig({ npcs: true })
    prose(game, 'npc_a', '你把手伸進口袋，熱飲的錢還欠著。')
    expect(rows(game, ['npc_b'])[0]).toBe('上一段的結尾（那一段寫的是金恩雅，不是這一次的人）：你把手伸進口袋，熱飲的錢還欠著。')
    expect(rows(game, ['npc_a'])[0]).toBe('上一段的結尾：你把手伸進口袋，熱飲的錢還欠著。')
    expect(rows(game, [])[0]).toContain('金恩雅')
  })

  it('上一段沒有對象（事件、休息……）照舊，不標', () => {
    const { game } = rig({ npcs: true })
    game.commit({ kind: 'event', action: 'x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '事件' }, narration: { text: '下雨了。', results: [] } } as unknown as ReportDraft)
    expect(rows(game, ['npc_b'])[0]).toBe('上一段的結尾：下雨了。')
  })
})

describe('不變式 3090：算關係的請求有時刻（記憶的天數不讓 AI 猜）', () => {
  it('relateFrame：第 N 天 HH:MM，時段；沒有時間沒有這個鍵', () => {
    expect(relateFrame({ time: { day: 1, hour: 9, minute: 26 } })).toEqual({ time: '第 1 天 09:26，上午' })
    expect(relateFrame({ time: { day: 12, hour: 3, minute: 5 } })).toEqual({ time: '第 12 天 03:05，清晨' })
    expect(relateFrame(undefined)).toEqual({})
  })

  it('自由行動的算關係請求 report.time 是這一次發生的時刻（第 1 天不是第 2 天）', async () => {
    const { game, fake } = rig({ fake: true, npcs: true })
    await game.act({ kind: 'free', text: '和金恩雅聊天', target: 'npc_a' } as never)
    await game.textIdle()
    const reqs = fake!.requestsFor('relate')
    expect(reqs.length, '算關係要問 AI').toBeGreaterThan(0)
    expect(inputOf<{ report: Rec }>(reqs.at(-1)!).report.time).toBe('第 1 天 11:26，中午')
  })
})
