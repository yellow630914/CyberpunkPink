// M7-small-17：任務的效果可以指到「前公司」和「出身的中間人」（$pc.corp、$pc.fixer、$pc.fixer_npc）。
// 規格：DATA 14.4～14.6 節；ADR 0070 第三節（事件的做法）；ADR 0071（任務沿用同一套機制）；dev/work/M7-small-17.md；不變式 2682～2684。
// 內容：勢力與 NPC 用 CORE_PACK 裡有的（緋櫻、星旗兩家企業，野良街頭勢力，阿蓮、陸伯），自帶兩位中間人與一條只有一個任務點的線；主角的出身記號直接寫進 ext.origin（建角怎麼記見 M7-small-15 的測試）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Game, Report } from '../../src'
import { meterOf } from '../../src'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationFeature } from '../../src/features/creation'
import { fixerFeature } from '../../src/features/fixer'
import { questFeature, questProblems, storyFlag } from '../../src/features/quest'
import { questEntry } from '../../src/features/quest/model'
import { usesPcToken } from '../../src/features/quest/roles'
import { METER_CONTENT, makeGame, meterFeature, testMeter } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, unknown>

/** 一條線、一個劇情點（開頭 auto，不用地圖）：成功時給 effects（任務文件的寫法，位置參數或物件都行）。 */
const quest = (effects: unknown[]): Rec => ({
  id: 'org_t17', title: '前公司的來信', summary: '測試用的一條線。', line: 'origin',
  start: { kind: 'auto' },
  nodes: [{ id: 'n1', title: '收信', kind: 'story', success: { text: '信收下了。', effects, set_flags: ['org_t17_done'], complete: true } }],
  endings: [{ id: 'done', title: '完成' }],
})

/** 兩家企業、三位具名 NPC、兩位中間人、兩個出身（企業十二家選一的縮小版、舊港帶中間人；蜂巢出身與野良、紅唇兩個街頭勢力用 MINI_PACK 的，蜂巢不帶中間人）、一條線。 */
const pack = (effects: unknown[]): ContentPack => ({
  id: 'm7s17',
  content: {
    faction: [
      { id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' },
      { id: 'starbelle', name: '星旗', short: '星旗', class: 'corp' },
    ],
    npc: [{ id: 'npc_lian', name: '阿蓮' }, { id: 'npc_lubo', name: '陸伯' }, { id: 'npc_penny', name: '潘妮' }],
    perk: [{ id: 'origin_corp', name: '看得懂合約', category: 'origin', cost: 2, flaw: false, desc: '對企業的人，社交檢定 +2。' }],
    origin: [
      { id: 'corp', name: '企業', line: '社宅出身，離開了公司', skill_bonus: { negotiate: 1 }, status: 'citizen', home: '蜂巢四號塔的單位', favor: { choose_one: ['hizakura', 'starbelle'], value: 25 }, perk: 'origin_corp', fixer: 'fx_alian', roster: ['npc_penny', 'npc_ray'] },
      { id: 'harbor', name: '舊港', line: '碼頭與黑市的人', skill_bonus: { stealth: 1 }, status: 'unregistered', home: '舊港的倉庫隔間', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', fixer: 'fx_lubo', roster: ['npc_nana', 'npc_ray'] },
    ],
    fixer: [
      { id: 'fx_alian', name: '阿蓮', npc: 'npc_lian', district: 'hive', kinds: ['ct_x'], cut: 0.1 },
      { id: 'fx_lubo', name: '陸伯', npc: 'npc_lubo', district: 'oldport', kinds: ['ct_x'], cut: 0.1 },
    ],
    quest: [quest(effects)],
  } as unknown as ContentPack['content'],
})

const METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100 }),
]

const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'corp', originChoice: { favor: 'hizakura' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, perform: 3, mechanics: 2, stealth: 2 },
  perks: [],
  ...over,
})

/** 還沒建角的一局，帶任務功能；建角用真的 buildCreationReport，出身的記號就是建角寫的（M7-small-15）。 */
const mk = (effects: unknown[]): Game => makeGame({
  scenario: 'beforeCreation',
  features: [meterFeature(...METERS), characterFeature, creationFeature, fixerFeature, questFeature],
  content: [METER_CONTENT, MINI_PACK, pack(effects)], seed: 17,
} as never).game

const ORIGINS: Record<string, Partial<CreationDraft>> = {
  corp_starbelle: { origin: 'corp', originChoice: { favor: 'starbelle' } },
  corp_hizakura: { origin: 'corp', originChoice: { favor: 'hizakura' } },
  harbor: { origin: 'harbor', originChoice: { favor: 'rouge' } },
  hive: { origin: 'hive', originChoice: { favor: 'nora' } },
}

/** 建好角、還沒走任務的狀態：出身自己給好感（0ll-乙，選的那一家 +25），下面只看任務加了多少 */
const base = new WeakMap<Game, Game['state']>()

/** 照出身建好角、開始那條線、走完那個劇情點。 */
function play(effects: unknown[], who: keyof typeof ORIGINS | 'bare'): { g: Game; reports: Report[] } {
  const g = mk(effects)
  if (who === 'bare') {
    g.commit(buildCreationReport(g.k, g.state, draft(ORIGINS.hive)))
    delete (g.state.actors[g.state.pc!]!.ext as Rec).origin
  } else g.commit(buildCreationReport(g.k, g.state, draft(ORIGINS[who])))
  base.set(g, structuredClone(g.state))
  const start = g.k.effects.resolve([{ kind: 'start_quest', quest: 'org_t17' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(start.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: start.changes, outcome: { result: 'ok', summary: '測試' } })
  const reports = g.launch('quest', { quest: 'org_t17', node: 'n1' })
  return { g, reports }
}

const favor = (g: Game, key: string): number => meterOf(g.k, g.state, 'favor', key) - meterOf(g.k, base.get(g)!, 'favor', key)
const affinity = (g: Game, key: string): number => meterOf(g.k, g.state, 'affinity', key)
const done = (g: Game): boolean => g.state.flags[storyFlag('org_t17_done')] === true

describe('不變式 2682：任務的效果可以寫 $pc.corp，結算前換成主角的前公司', () => {
  const FX = [['favor', '$pc.corp', 3]]

  it('企業出身完成任務點：前公司（選的那一家）的好感變了，別家不動', () => {
    const { g } = play(FX, 'corp_starbelle')
    expect(done(g)).toBe(true)
    expect(favor(g, 'starbelle')).toBe(3)
    expect(favor(g, 'hizakura')).toBe(0)
  })

  it('選的是另一家，加在另一家身上（換的是主角自己的記號，不是寫死的 id）', () => {
    const { g } = play(FX, 'corp_hizakura')
    expect(favor(g, 'hizakura')).toBe(3)
    expect(favor(g, 'starbelle')).toBe(0)
  })

  it('物件寫法 { kind: favor, key: $pc.corp, amount } 同樣換；敵對值（hostility）也行', () => {
    const { g } = play([{ kind: 'favor', key: '$pc.corp', amount: 2 }, ['hostility', '$pc.corp', 4]], 'corp_starbelle')
    expect(favor(g, 'starbelle')).toBe(2)
    expect(meterOf(g.k, g.state, 'hostility', 'starbelle')).toBe(4)
  })

  it('非企業出身：同一筆效果整筆略過，不報錯、不動任何企業；同一份結果裡別的效果與旗標照常結算', () => {
    for (const who of ['harbor', 'hive', 'bare'] as const) {
      const before = (g: Game): number[] => ['hizakura', 'starbelle'].map((f) => favor(g, f))
      const { g, reports } = play([...FX, ['favor', 'nora', 1]], who)
      expect(done(g), who).toBe(true)
      expect(before(g), who).toEqual([0, 0])
      expect(favor(g, 'nora'), who).toBe(1)
      expect(reports.length).toBeGreaterThan(0)
      expect(reports.flatMap((r) => r.narration?.results ?? []).join(''), who).not.toContain('做不成')
    }
  })
})

describe('不變式 2683：任務的效果可以寫 $pc.fixer_npc，指到出身的中間人', () => {
  it('出身的中間人的親密度變了：企業出身是阿蓮、舊港出身是陸伯，另一位不動', () => {
    const fx = [['affinity', '$pc.fixer_npc', 5]]
    const a = play(fx, 'corp_starbelle').g
    expect(affinity(a, 'npc_lian')).toBe(5)
    expect(affinity(a, 'npc_lubo')).toBe(0)
    const b = play(fx, 'harbor').g
    expect(affinity(b, 'npc_lubo')).toBe(5)
    expect(affinity(b, 'npc_lian')).toBe(0)
  })

  it('同一份結果裡兩個代號一起寫：前公司的好感與中間人的親密度各加各的', () => {
    const { g } = play([['favor', '$pc.corp', 3], ['affinity', '$pc.fixer_npc', 1]], 'corp_starbelle')
    expect(favor(g, 'starbelle')).toBe(3)
    expect(affinity(g, 'npc_lian')).toBe(1)
  })

  it('沒有中間人的出身（蜂巢）與沒有記號的主角：那一筆整筆略過、不報錯', () => {
    for (const who of ['hive', 'bare'] as const) {
      const { g } = play([['affinity', '$pc.fixer_npc', 5]], who)
      expect(done(g), who).toBe(true)
      expect(affinity(g, 'npc_lian'), who).toBe(0)
      expect(affinity(g, 'npc_lubo'), who).toBe(0)
    }
  })
})

describe('不變式 2684：載入時含主角代號的效果不被當成「查不到勢力」；不認得的種類照舊擋', () => {
  it('questProblems：["favor", "$pc.corp", 3] 通過；沒人註冊的種類仍報錯；usesPcToken 只認 $pc 與 $pc.屬性', () => {
    const g = mk([['favor', '$pc.corp', 3]])
    expect(questProblems(g.k, questEntry(g.k, 'org_t17')! as never)).toEqual([])
    expect(() => mk([{ kind: 'no_such_effect', key: '$pc.corp', amount: 3 }])).toThrow(/no_such_effect/)
    expect(usesPcToken({ kind: 'favor', key: '$pc.corp' })).toBe(true)
    expect(usesPcToken({ kind: 'flag', key: 'story_x_$pc.fixer' })).toBe(true)
    expect(usesPcToken({ kind: 'feed', text: '你付了 $500' })).toBe(false)
    expect(usesPcToken({ kind: 'favor', key: '$a.faction' })).toBe(false)
  })

  it('沒用到主角代號的效果原樣結算（不問掛點、不略過）', () => {
    const { g } = play([['favor', 'nora', 2]], 'corp_starbelle')
    expect(favor(g, 'nora')).toBe(2)
  })
})
