// 驗收：dev/work/NPC-GEN-1.md（cpp-architect）；dev/adr/0053；不變式 2526～2535。
// 規格：NPC_SYSTEM 4.2、4.3、4.6、13.1～13.11；DISTRICTS 第 2 節（獸化態度、主場風格）；LIFE 5.4 節（風格的單品）。
// 內容是測試自帶的假資料（四個區、幾個勢力、四個名字池，照 13.8 的寫法），規則表用規則包的真資料 engine/data/rules/npc_rules.json（文字表由 tools/import/npc_gen.py 從設計書產生）。
// 比例的測試用固定種子抽 1000 人，誤差給 ±5 個百分點左右（二項分布的三倍標準差以上）。
// 舊的寫法（[名字, 權重]、只有 given 的池）用改版前的程式產生過一次（40feba6^），這裡比對雜湊：一模一樣。

import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Game, GameState, Kernel, ReportDraft } from '../../src'
import { Rng } from '../../src'
import type { Npc } from '../../src/features/npcs'
import { bucketsOf, drawNick, genderWeights, generateNpc, npcLookText, npcOutfit, npcView, npcsFeature, planRoster, readNpcs, DEFAULT_NPC_RULES } from '../../src/features/npcs'
import { genProblems, poolProblems, ruleProblems } from '../../src/features/npcs/model'
import { makeGame } from '../../src/testkit'
import NPC_RULES from '../../data/rules/npc_rules.json'

// ---- 假資料 ----

const STUBS: Feature = { id: 'test_stubs', install(k: Kernel) { for (const kind of ['district', 'block', 'path']) k.content.defineKind({ kind, owner: 'test', validate: () => [] }) } }
type Rec = Record<string, unknown>
const RULES = (NPC_RULES as Rec[])[0]!
const G30 = { female: 35, male: 35, femboy: 10.5, trans_f: 10.5, futa: 9 }

const POOLS = [
  { id: 'np_zh', name: '華', family: ['陳', '劉', '楊', '黃'], given_f: ['曉雯', '佳怡', '淑惠', '雅婷'], given_m: ['志明', '建國', '俊傑', '冠宇'], given: ['子安', '若水', '一凡'], order: 'family_first', call_ah: true },
  { id: 'np_ja', name: '日', family: ['佐藤', '鈴木', '高橋'], given_f: ['美咲', '葵', '紗良'], given_m: ['健太', '拓海', '大和'], given: ['千尋', '光希'], order: 'family_first', factions: ['hizakura'] },
  { id: 'np_west', name: '歐美', family: ['坎貝爾', '史密斯'], given_f: ['艾蜜莉', '娜塔莉'], given_m: ['傑克', '艾略特'], given: ['喬丹'], order: 'given_first', factions: ['starbelle', 'lonestar'], call_family: { factions: ['starbelle', 'lonestar'], chance: 0.4 } },
  { id: 'np_rover', name: '車族', given_f: ['莎蒂', '洛蒂'], given_m: ['布克', '魯本'], given: ['阿沙'], factions: ['rose'] },
]
const FEMALE = new Set(POOLS.flatMap((p) => p.given_f))
const MALE = new Set(POOLS.flatMap((p) => p.given_m))
const NEUTRAL = new Set(POOLS.flatMap((p) => p.given))
const FAMILIES = POOLS.flatMap((p) => p.family ?? []).sort((a, b) => b.length - a.length)
/** 名字的「名」那一段：名在前的切「·」，姓在前的拿掉姓，車族整個是名。 */
const givenOf = (name: string): string => {
  if (name.includes('·')) return name.split('·')[0]!
  for (const f of FAMILIES) {
    const rest = name.slice(f.length)
    if (name.startsWith(f) && (FEMALE.has(rest) || MALE.has(rest) || NEUTRAL.has(rest))) return rest
  }
  return name
}
const poolOf = (name: string): string | undefined => POOLS.find((p) => [...p.given_f, ...p.given_m, ...p.given].includes(givenOf(name)) && (p.family === undefined || p.family.some((f) => name.includes(f))))?.id

const row = (name: string, weight: number, kind: 'citizen' | 'runner', cyber: string, status: string[], factions?: Array<[string, number]>): Rec => ({ name, weight, kind, cyber, status, ...(factions ? { factions } : {}) })

const NEW_PACK: ContentPack = {
  id: 'npc_gen_1',
  content: {
    district: [{ id: 'd_kabuki', name: '番街', grade: 1 }, { id: 'd_hive', name: '蜂巢', grade: 1 }, { id: 'd_glass', name: '玻璃岸', grade: 1 }, { id: 'd_rust', name: '鏽帶', grade: 1 }],
    block: [],
    path: [],
    faction: [
      ['hizakura', 'corp'], ['starbelle', 'corp'], ['eden', 'corp'], ['honey', 'street'], ['lonestar', 'street'], ['nora', 'street'], ['maids', 'street'], ['rose', 'street'],
    ].map(([id, cls]) => ({ id, name: id, short: id, class: cls })),
    name_pool: POOLS,
    npc_rule: [RULES],
    npc_gen: [
      {
        id: 'ng_kabuki', name: '番街', district: 'd_kabuki', citizens: 12, runners: 10, gender: G30, beast: 'welcome', styles: ['歡場', '霓虹龐克'],
        names: [['np_zh', 30], ['np_ja', 35], ['np_west', 25], ['np_rover', 5]],
        factions: [['none', 6], ['eden', 4], ['honey', 3]], runner_factions: [['honey', 3], ['eden', 3], ['none', 3]],
        occupations: [
          row('人偶', 12, 'citizen', '人偶、舞者', ['市民的服務業', '契約人'], [['eden', 1], ['honey', 1], ['none', 1]]),
          row('店家與廚工', 8, 'citizen', '一般街坊', ['市民'], [['none', 1]]),
          row('保鑣', 4, 'runner', '一般街坊', ['市民'], [['honey', 1], ['none', 1]]),
          row('掮客', 3, 'runner', '一般街坊', ['市民']),
        ],
      },
      {
        id: 'ng_hive', name: '蜂巢', district: 'd_hive', citizens: 14, runners: 6, beast: 'normal', styles: ['工裝'], call_ah: 0.3,
        names: [['np_zh', 45], ['np_ja', 20], ['np_west', 25], ['np_rover', 5]],
        factions: [['none', 10], ['hizakura', 3], ['nora', 2], ['lonestar', 1]], runner_factions: [['none', 4], ['lonestar', 3], ['nora', 3]],
        occupations: [
          row('社畜', 14, 'citizen', '社畜', ['社員', '派遣'], [['hizakura', 1], ['none', 1]]),
          row('碼頭工', 12, 'citizen', '一般街坊', ['無籍的零工'], [['none', 1]]),
          row('屋頂村的拾荒者', 7, 'citizen', '一般街坊', ['無籍'], [['nora', 1]]),
          row('東側的巡守', 3, 'runner', '孤星連', ['市民'], [['lonestar', 1]]),
          row('接委託的邊緣行者', 4, 'runner', '一般街坊', ['市民', '無籍']),
        ],
      },
      {
        id: 'ng_glass', name: '玻璃岸', district: 'd_glass', citizens: 6, runners: 4, gender: G30, beast: { bio: 'welcome', mech: 'hostile' }, styles: ['高訂', '哥德'],
        names: [['np_west', 55], ['np_zh', 15], ['np_ja', 25]], factions: [['none', 5], ['maids', 3]],
        occupations: [row('管家與女僕', 12, 'citizen', '一般街坊', ['派遣'], [['maids', 1], ['none', 1]]), row('夜宴社的社員', 3, 'runner', '一般街坊', ['市民'], [['none', 1]])],
      },
      {
        id: 'ng_rust', name: '鏽帶', district: 'd_rust', citizens: 6, runners: 6, beast: 'hostile', styles: ['工裝', '荒地'],
        names: [['np_rover', 35], ['np_west', 35], ['np_zh', 15]], factions: [['rose', 4], ['none', 3], ['starbelle', 1]],
        occupations: [
          row('車族', 10, 'citizen', '無橋', ['無籍'], [['rose', 1]]), row('星旗基地的雜工', 4, 'citizen', '孤星連', ['派遣'], [['starbelle', 1]]),
          row('卡車司機', 6, 'citizen', '一般街坊', ['市民'], [['none', 1]]), row('騎手', 4, 'runner', '無橋', ['無籍'], [['rose', 1]]),
        ],
      },
    ],
  } as unknown as ContentPack['content'],
}

/** 改版前的寫法（和 40feba6^ 產生雜湊時用的一模一樣）。 */
const OLD_PACK: ContentPack = {
  id: 'old_fmt',
  content: {
    district: [{ id: 'd_o', name: '舊區', grade: 1 }],
    block: [],
    path: [],
    faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp' }, { id: 'f_beta', name: '貝塔幫', short: '貝塔', class: 'street' }],
    name_pool: [
      { id: 'np_o1', name: '舊池一', family: ['陸', '周', '王'], given: ['守仁', '曉雯', '志明', '小芬'] },
      { id: 'np_o2', name: '舊池二', order: 'given_first', family: ['瑞德', '柯爾'], given: ['黛比', '傑克', '娜塔莉'] },
    ],
    npc_gen: [{ id: 'ng_o', name: '舊區的名單', district: 'd_o', citizens: 4, runners: 2, occupations: [['攤販', 2], ['社畜', 1]], factions: [['none', 2], ['f_alpha', 1], ['f_beta', 1]], names: [['np_o1', 2], ['np_o2', 1]] }],
  } as unknown as ContentPack['content'],
}

const world = (seed = 5, pack: ContentPack = NEW_PACK): Game => makeGame({ features: [STUBS, npcsFeature], content: [pack], seed, actors: [], patch: { location: { district: 'd_hive' } } }).game
const off = (state: GameState, tags: string[]): GameState => ({ ...state, rules: { ...state.rules, contentOff: tags } })

/** 一區抽 n 個（每三個一個行者；每個人自己的已用名字，比例不受重抽影響）。 */
function many(g: Game, district: string, n = 1000, o: { state?: GameState; kind?: 'citizen' | 'runner'; faction?: string } = {}): Npc[] {
  const out: Npc[] = []
  for (let i = 1; i <= n; i++) {
    const kind = o.kind ?? (i % 3 === 0 ? 'runner' : 'citizen')
    const npc = generateNpc(g.k, o.state ?? g.state, district, i, { kind, ...(o.faction ? { faction: o.faction } : {}) })
    if (npc) out.push(npc)
  }
  return out
}
const share = <T>(xs: readonly T[], pred: (x: T) => boolean): number => xs.filter(pred).length / xs.length
const near = (v: number, want: number, tol = 0.05): void => { expect(v).toBeGreaterThan(want - tol); expect(v).toBeLessThan(want + tol) }

/** 現有的禁字掃描（ui 的 creation.look.test、M7-ts-data）合起來，加上懷孕與血腥的字（只掃生成的句子與內建詞庫，不在執行時掃；問題 Q1）。 */
const BANNED = /幼|稚|蘿莉|童|少女|未成年|學生|兒童|小孩|孩子|懷孕|孕|鮮血|流血|血跡|傷口|內臟|斷肢|切開|手術刀|縫合/
const TS_SET = new Set(['femboy', 'trans_f', 'futa'])

// ---- 舊的寫法 ----

describe('NPC-GEN-1：舊的寫法抽到的人和改版前一模一樣（不變式 2526）', () => {
  it('種子 11、12 各 60 人＋一個事件指定的臨時角色：整份 JSON 的雜湊等於改版前', () => {
    const out: unknown[] = []
    for (const seed of [11, 12]) {
      const g = makeGame({ features: [STUBS, npcsFeature], content: [OLD_PACK], seed, actors: [], patch: { location: { district: 'd_o' } } }).game
      const taken = new Set<string>()
      for (let i = 1; i <= 60; i++) out.push(generateNpc(g.k, g.state, 'd_o', i, { kind: i % 3 === 0 ? 'runner' : 'citizen', taken }))
      out.push(generateNpc(g.k, g.state, 'd_o', 'tmp:x', { kind: 'citizen', faction: 'f_beta', genders: ['femboy'], occupation: '畫師', wealthMin: 3, age: [40, 50] }))
    }
    expect(createHash('sha256').update(JSON.stringify(out)).digest('hex')).toBe('194c9ae6318fb265cad147d5484d97c8c79fb77297e8f68313c558f492dbced5')
  })

  it('舊的寫法沒有綽號、身分、義體與外貌的句子（規則包帶了詞庫也一樣）', () => {
    const g = world(3, { ...OLD_PACK, content: { ...OLD_PACK.content, npc_rule: [RULES] } as unknown as ContentPack['content'] })
    for (const n of many(g, 'd_o', 60)) {
      expect(n.nick).toBeUndefined()
      expect(n.status).toBeUndefined()
      expect(n.cyberware).toBeUndefined()
      expect(Object.keys(n.look).sort()).toEqual(['body', 'figure'])
      expect(npcLookText(g.k, g.state, n)).toEqual({ body: '', outfit: '' })
    }
  })
})

// ---- 名字 ----

describe('NPC-GEN-1：名字照性別（13.1；不變式 2527）', () => {
  it('每種性別從女名／男名／中性名抽的比例；池裡沒有的那一份不算；只有中性名的池不擲', () => {
    const rules = DEFAULT_NPC_RULES.names
    const full = { id: 'p', given_f: ['甲'], given_m: ['乙'], given: ['丙'] }
    const w = (g: string, pool: Rec = full): number[] => bucketsOf(rules, pool as never, g).map(([, x]) => x)
    expect(w('female')).toEqual([80, 20])
    expect(w('male')).toEqual([80, 20])
    expect(w('femboy')).toEqual([40, 20, 40])
    expect(w('trans_f')).toEqual([80, 20])
    expect(w('futa')).toEqual([80, 20])
    expect(bucketsOf(rules, { id: 'p', given_f: ['甲'], given_m: ['乙'] } as never, 'female').map(([l]) => l)).toEqual([['甲']])
    expect(bucketsOf(rules, { id: 'p', given: ['丙'] } as never, 'male').map(([l]) => l)).toEqual([['丙']])
    // 這個性別想要的份池裡都沒有：還是取得到名字
    expect(bucketsOf(rules, { id: 'p', given_m: ['乙'] } as never, 'female')).toEqual([[['乙'], 1]])
  })

  it('1000 人：女性、TS、扶他只用女名與中性名，男性只用男名與中性名；女名約 80%、男名約 80%', () => {
    const g = world()
    const all = [...many(g, 'd_hive'), ...many(g, 'd_kabuki')]
    for (const n of all) {
      const given = givenOf(n.name)
      if (n.gender === 'male') expect(MALE.has(given) || NEUTRAL.has(given), `${n.name}（${n.gender}）`).toBe(true)
      else if (n.gender !== 'femboy') expect(FEMALE.has(given) || NEUTRAL.has(given), `${n.name}（${n.gender}）`).toBe(true)
      else expect(FEMALE.has(given) || MALE.has(given) || NEUTRAL.has(given)).toBe(true)
    }
    near(share(all.filter((n) => n.gender === 'female'), (n) => FEMALE.has(givenOf(n.name))), 0.8)
    near(share(all.filter((n) => n.gender === 'male'), (n) => MALE.has(givenOf(n.name))), 0.8)
    const femboys = all.filter((n) => n.gender === 'femboy')
    expect(femboys.length).toBeGreaterThan(100)
    near(share(femboys, (n) => FEMALE.has(givenOf(n.name))), 0.4, 0.1)
    near(share(femboys, (n) => MALE.has(givenOf(n.name))), 0.2, 0.1)
  })

  it('勢力先於區：緋櫻的人約 80%＋20%×區的日系比例用日系的池；沒有自己池的勢力照區的表', () => {
    const g = world()
    const hiz = many(g, 'd_hive', 600, { kind: 'citizen', faction: 'hizakura' })
    near(share(hiz, (n) => poolOf(n.name) === 'np_ja'), 0.8 + 0.2 * (20 / 95), 0.06)
    const nora = many(g, 'd_hive', 600, { kind: 'citizen', faction: 'nora' })
    near(share(nora, (n) => poolOf(n.name) === 'np_zh'), 45 / 95, 0.06)
    // 野薔薇用車族：單名，沒有姓
    const rose = many(g, 'd_hive', 300, { kind: 'citizen', faction: 'rose' })
    near(share(rose, (n) => poolOf(n.name) === 'np_rover'), 0.8 + 0.2 * (5 / 95), 0.06)
  })

  it('區的比例：蜂巢的名字池照 13.1 的權重（華 45／日 20／歐美 25／車族 5）', () => {
    const g = world()
    const none = many(g, 'd_hive', 1000).filter((n) => n.faction === undefined)
    near(share(none, (n) => poolOf(n.name) === 'np_zh'), 45 / 95)
    near(share(none, (n) => poolOf(n.name) === 'np_west'), 25 / 95)
  })

  it('保留名不抽（全名或名）', () => {
    const rules = { ...RULES, names: { ...(RULES.names as Rec), reserved: ['曉雯', '佳怡', '淑惠'] } }
    const g = world(5, { ...NEW_PACK, content: { ...NEW_PACK.content, npc_rule: [rules] } as unknown as ContentPack['content'] })
    for (const n of many(g, 'd_hive', 300)) expect(['曉雯', '佳怡', '淑惠']).not.toContain(givenOf(n.name))
  })
})

describe('NPC-GEN-1：綽號與叫法（13.2、13.4、13.7；不變式 2528）', () => {
  const nick = (RULES.names as { nick: { street: string[]; job: string[] } }).nick
  const words = new Set([...nick.street, ...nick.job])

  it('行者約 50% 有綽號；街頭勢力的街坊也是；女僕公會不算幫派；一般街坊沒有綽號', () => {
    const g = world()
    const runners = many(g, 'd_hive', 900, { kind: 'runner' })
    near(share(runners, (n) => n.nick !== undefined && words.has(n.nick)), 0.5)
    const nora = many(g, 'd_hive', 600, { kind: 'citizen', faction: 'nora' })
    near(share(nora, (n) => n.nick !== undefined && words.has(n.nick)), 0.5, 0.07)
    const maids = many(g, 'd_glass', 300, { kind: 'citizen', faction: 'maids' })
    expect(maids.some((n) => n.nick !== undefined && words.has(n.nick))).toBe(false)
    const corp = many(g, 'd_kabuki', 300, { kind: 'citizen', faction: 'eden' })
    expect(corp.some((n) => n.nick !== undefined)).toBe(false)
  })

  it('職業對得上的職業詞權重 ×3（碼頭工抽到「吊車」）', () => {
    const rules = RULES.names as never
    const count = (occ: string): number => {
      const rng = new Rng(7)
      let hit = 0
      for (let i = 0; i < 20000; i++) if (drawNick(rng, rules, occ, new Set()) === '吊車') hit++
      return hit
    }
    const ratio = count('碼頭工') / count('攤販')
    expect(ratio).toBeGreaterThan(2.3)
    expect(ratio).toBeLessThan(3.5)
  })

  it('蜂巢的街坊約 30% 叫「阿」＋名的最後一個字（只有華的池）；星旗與孤星連的人約 40% 只叫姓', () => {
    const g = world()
    const zh = many(g, 'd_hive', 1500, { kind: 'citizen' }).filter((n) => n.faction === undefined && poolOf(n.name) === 'np_zh')
    expect(zh.length).toBeGreaterThan(300)
    const ah = zh.filter((n) => n.nick !== undefined && n.nick.startsWith('阿'))
    near(ah.length / zh.length, 0.3, 0.06)
    for (const n of ah) expect(n.nick).toBe(`阿${[...n.name].at(-1)!}`)
    // 歐美的池、日系的池不叫阿
    expect(many(g, 'd_hive', 600, { kind: 'citizen' }).filter((n) => poolOf(n.name) !== 'np_zh').some((n) => n.nick?.startsWith('阿') && !words.has(n.nick))).toBe(false)
    const lone = many(g, 'd_hive', 900, { kind: 'citizen', faction: 'lonestar' }).filter((n) => poolOf(n.name) === 'np_west' && !(n.nick !== undefined && words.has(n.nick)))
    expect(lone.length).toBeGreaterThan(200)
    const fam = lone.filter((n) => n.nick !== undefined && n.name.endsWith(`·${n.nick}`))
    near(fam.length / lone.length, 0.4, 0.07)
  })
})

// ---- 性別比例 ----

describe('NPC-GEN-1：各區的性別比例（總指揮暫定；不變式 2529）', () => {
  it('npc_gen.gender 蓋掉 npc_rule.gender 的那幾格；沒寫的照規則表', () => {
    const g = world()
    expect(genderWeights(DEFAULT_NPC_RULES, g.state, undefined, { gender: { femboy: 10.5 } })).toEqual([40, 40, 10.5, 7, 6])
    expect(genderWeights(DEFAULT_NPC_RULES, off(g.state, ['femboy_partner']), undefined, { gender: G30 })).toEqual([35, 35, 0, 10.5, 9])
  })

  it('1000 人：四十二番街與玻璃岸的男娘＋TS＋扶他約 30%，蜂巢與鏽帶約 20%；女男各半', () => {
    const g = world()
    for (const d of ['d_kabuki', 'd_glass']) {
      const all = many(g, d)
      near(share(all, (n) => TS_SET.has(n.gender!)), 0.3)
      near(share(all, (n) => n.gender === 'female'), 0.35)
      near(share(all, (n) => n.gender === 'male'), 0.35)
    }
    for (const d of ['d_hive', 'd_rust']) near(share(many(g, d), (n) => TS_SET.has(n.gender!)), 0.2)
  })

  it('內容篩選關掉的性別不出現，其餘照比例重新分配', () => {
    const g = world()
    const noFemboy = many(g, 'd_kabuki', 1000, { state: off(g.state, ['femboy_partner']) })
    expect(noFemboy.some((n) => n.gender === 'femboy')).toBe(false)
    near(share(noFemboy, (n) => n.gender === 'female'), 35 / 89.5)
    near(share(noFemboy, (n) => n.gender === 'trans_f' || n.gender === 'futa'), 19.5 / 89.5)
    const binary = many(g, 'd_kabuki', 1000, { state: off(g.state, ['femboy_partner', 'trans_partner', 'futa_partner']) })
    expect(binary.every((n) => n.gender === 'female' || n.gender === 'male')).toBe(true)
    near(share(binary, (n) => n.gender === 'female'), 0.5)
    expect(many(g, 'd_kabuki', 50, { state: off(g.state, ['male_partner', 'female_partner', 'femboy_partner', 'trans_partner', 'futa_partner']) })).toEqual([])
  })

  it('年紀全部 18 歲以上', () => {
    const g = world()
    for (const d of ['d_kabuki', 'd_hive', 'd_glass', 'd_rust']) for (const n of many(g, d, 500)) expect(n.age).toBeGreaterThanOrEqual(18)
  })
})

// ---- 13.8 的職業、勢力、義體 ----

describe('NPC-GEN-1：13.8 先抽職業、再照職業的勢力欄抽勢力；4.6 的義體（不變式 2530、2531）', () => {
  it('街坊只抽街坊的列、行者只抽行者的列；職業的勢力欄有寫的從那幾個抽，沒寫的照那一區那一類的勢力行', () => {
    const g = world()
    const cit = many(g, 'd_hive', 600, { kind: 'citizen' })
    expect(new Set(cit.map((n) => n.occupation))).toEqual(new Set(['社畜', '碼頭工', '屋頂村的拾荒者']))
    for (const n of cit.filter((x) => x.occupation === '碼頭工')) expect(n.faction).toBeUndefined()
    for (const n of cit.filter((x) => x.occupation === '屋頂村的拾荒者')) expect(n.faction).toBe('nora')
    for (const n of cit.filter((x) => x.occupation === '社畜')) expect([undefined, 'hizakura']).toContain(n.faction)
    const run = many(g, 'd_hive', 600, { kind: 'runner' })
    expect(new Set(run.map((n) => n.occupation))).toEqual(new Set(['東側的巡守', '接委託的邊緣行者']))
    // 邊緣行者的勢力欄沒寫：照行者那一行（無 4、孤星連 3、野良 3）
    const edge = run.filter((n) => n.occupation === '接委託的邊緣行者')
    near(share(edge, (n) => n.faction === undefined), 0.4, 0.08)
    near(share(edge, (n) => n.faction === 'nora'), 0.3, 0.08)
  })

  it('事件指定了勢力：只從勢力欄寫了它（或沒寫勢力欄）的列抽', () => {
    const g = world()
    for (const n of many(g, 'd_hive', 200, { kind: 'citizen', faction: 'nora' })) expect(n.occupation).toBe('屋頂村的拾荒者')
  })

  it('身分從那一列抽；義體件數、牌子、等級、沉溺照義體列；無橋的列與野薔薇沒有橋、沒有義體', () => {
    const g = world()
    const rows = (RULES.cyber as { rows: Record<string, { count: [number, number]; sink?: [number, number] }> }).rows
    for (const n of many(g, 'd_hive', 600)) {
      const occRow = { 社畜: '社畜', 碼頭工: '一般街坊', 屋頂村的拾荒者: '一般街坊', 東側的巡守: '孤星連', 接委託的邊緣行者: '一般街坊' }[n.occupation as string]!
      const r = rows[occRow]!
      expect(n.status).toBeDefined()
      expect(n.cyberware!.length).toBeGreaterThanOrEqual(n.bridge ? r.count[0] : 0)
      expect(n.cyberware!.length).toBeLessThanOrEqual(r.count[1])
      if (n.bridge) {
        expect(n.sink).toBeGreaterThanOrEqual(r.sink![0])
        expect(n.sink).toBeLessThanOrEqual(r.sink![1])
      }
      for (const [, brand, grade] of n.cyberware!) {
        expect([1, 2]).toContain(grade)
        if (occRow === '社畜') expect(brand).toBe(n.faction === 'hizakura' ? 'hizakura' : 'orihime')
        if (occRow === '孤星連') expect(brand).toBe('starbelle')
        if (occRow === '一般街坊') expect(brand).toBe('orihime')
      }
      const slots = new Map<string, number>()
      for (const [slot] of n.cyberware!) slots.set(slot, (slots.get(slot) ?? 0) + 1)
      for (const [slot, c] of slots) expect(c).toBeLessThanOrEqual((RULES.cyber as { slots: Record<string, number> }).slots[slot]!)
    }
    for (const n of many(g, 'd_rust', 300)) {
      if (n.faction === 'rose' || n.occupation === '車族' || n.occupation === '騎手') {
        expect(n.bridge).toBeNull()
        expect(n.sink).toBe(0)
        expect(n.cyberware).toEqual([])
      }
    }
    const statuses = new Set(many(g, 'd_kabuki', 300, { kind: 'citizen' }).filter((n) => n.occupation === '人偶').map((n) => n.status))
    expect(statuses).toEqual(new Set(['市民的服務業', '契約人']))
  })

  it('名單（planRoster）照人數生成，種子相同名單相同', () => {
    const a = world(9)
    const b = world(9)
    const ca = planRoster(a.k, a.state, 'd_hive', []) as unknown as { gen: Npc[] }
    const cb = planRoster(b.k, b.state, 'd_hive', []) as unknown as { gen: Npc[] }
    expect(ca.gen).toHaveLength(20)
    expect(ca.gen.filter((n) => n.kind === 'runner')).toHaveLength(6)
    expect(cb.gen).toEqual(ca.gen)
    expect(new Set(ca.gen.map((n) => n.name)).size).toBe(20)
  })
})

// ---- 外貌 ----

const looks = RULES.looks as {
  parts: Record<string, Record<string, string[]>>
  age: { lines: string[] }
  beard: { lines: string[] }
  cyber: { names: Record<string, string>; brands: Record<string, string> }
}
const fill = (s: string, he: string): string => s.replace(/^〔[^〕]*〕/, '').replaceAll('{他}', he)
const partSet = (part: string, he: string, mark?: string): Set<string> => new Set(Object.values(looks.parts[part]!).flat().filter((s) => mark === undefined || s.startsWith(mark)).map((s) => fill(s, he)))
const HE: Record<string, string> = { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' }

describe('NPC-GEN-1：外貌的句子（13.9～13.11；不變式 2532、2533）', () => {
  const g = world()
  const all = [...many(g, 'd_kabuki', 600), ...many(g, 'd_hive', 600), ...many(g, 'd_glass', 400), ...many(g, 'd_rust', 400)]

  it('每個人都有部位的句子：從身高開始，代名詞照性別，沒有留下的 {鍵} 與標記；身高在性別的範圍裡', () => {
    const height = (RULES.looks as { height: Record<string, [number, number]> }).height
    for (const n of all) {
      const parts = n.look.parts!
      expect(parts.length).toBeGreaterThanOrEqual(10)
      expect(parts[0]!.startsWith(`${HE[n.gender!]}身高`)).toBe(true)
      const h = Number(/身高(\d+)公分/.exec(parts[0]!)![1])
      expect(h).toBeGreaterThanOrEqual(height[n.gender!]![0])
      expect(h).toBeLessThanOrEqual(height[n.gender!]![1])
      for (const s of parts) expect(s).not.toMatch(/[{}〔〕]/)
      expect(typeof n.look.style).toBe('string')
    }
  })

  it('胸：女性、TS、扶他是〔乳〕；男性與平胸的男娘是〔平〕；有胸的男娘是做過的那一句', () => {
    for (const n of all) {
      const he = HE[n.gender!]!
      const chest = n.look.parts!.find((s) => partSet('chest', he).has(s))
      expect(chest, n.id).toBeDefined()
      if (n.gender === 'male' || (n.gender === 'femboy' && n.look.body!.bust_size === '平')) expect(partSet('chest', he, '〔平〕').has(chest!)).toBe(true)
      else if (n.gender === 'femboy') expect(chest).toContain('做過')
      else expect(partSet('chest', he, '〔乳〕').has(chest!)).toBe(true)
    }
  })

  it('年紀：男性 35 歲以上、其他 50 歲以上才有一句；鬍子只有男性，約 40%', () => {
    const males: Npc[] = []
    for (const n of all) {
      const he = HE[n.gender!]!
      const ageLines = new Set(looks.age.lines.map((s) => fill(s, he)))
      const beard = new Set(looks.beard.lines.map((s) => fill(s, he)))
      const got = n.look.parts!.filter((s) => ageLines.has(s)).length
      expect(got, `${n.gender} ${n.age}`).toBe(n.age >= (n.gender === 'male' ? 35 : 50) ? 1 : 0)
      if (n.gender !== 'male') expect(n.look.parts!.some((s) => beard.has(s))).toBe(false)
      else males.push(n)
    }
    near(share(males, (n) => n.look.parts!.some((s) => new Set(looks.beard.lines.map((x) => fill(x, '他'))).has(s))), 0.4, 0.07)
  })

  it('疤、刺青、痣：同一個人的部位句子裡同一種最多出現一次', () => {
    for (const n of all) {
      const he = HE[n.gender!]!
      const partLines = n.look.parts!.filter((s) => Object.keys(looks.parts).some((p) => partSet(p, he).has(s)))
      for (const m of ['疤', '刺青', '痣']) expect(partLines.filter((s) => s.includes(m)).length, `${n.id} ${m}`).toBeLessThanOrEqual(1)
    }
  })

  it('外露的義體最多一句，牌子有外觀的才寫；眼換掉臉那一句', () => {
    const brandName = new RegExp(`的(左眼|右眼|雙眼|喉嚨|左耳|右耳|左臂|右臂|右手|軀幹|左腿|右腿|雙腿|左腳)是(${Object.values(looks.cyber.names).join('|')})的`)
    let shown = 0
    for (const n of all) {
      const lines = n.look.parts!.filter((s) => brandName.test(s))
      expect(lines.length).toBeLessThanOrEqual(1)
      const visible = (n.cyberware ?? []).some(([slot, brand]) => looks.cyber.brands[brand] !== undefined && ['eye', 'ear_throat', 'arm', 'torso', 'leg'].includes(slot))
      expect(lines.length).toBe(visible ? 1 : 0)
      if (lines[0] && /的(左眼|右眼|雙眼)是/.test(lines[0])) expect(n.look.parts!.some((s) => partSet('face', HE[n.gender!]!).has(s))).toBe(false)
      if (lines.length) shown++
    }
    expect(shown).toBeGreaterThan(100)
  })

  it('獸化依區的態度：歡迎約 30%、普通約 12%、找麻煩約 4%；野良一律；玻璃岸生體派歡迎、機械派失禮', () => {
    const g2 = world(21)
    near(share(many(g2, 'd_kabuki', 1000), (n) => n.look.beast !== null), 0.3)
    near(share(many(g2, 'd_hive', 1000).filter((n) => n.faction !== 'nora'), (n) => n.look.beast !== null), 0.12, 0.04)
    near(share(many(g2, 'd_rust', 1000), (n) => n.look.beast !== null), 0.04, 0.03)
    for (const n of many(g2, 'd_hive', 300, { faction: 'nora' })) expect(n.look.beast).not.toBeNull()
    const glass = many(g2, 'd_glass', 1000).filter((n) => n.look.beast)
    near(share(glass, (n) => n.look.beast!.school === 'bio'), 0.3 / 0.34, 0.08)
    // 獸化的人：髮後面有耳、臀後面有尾
    for (const n of many(g2, 'd_hive', 100, { faction: 'nora' })) {
      const b = n.look.beast!
      expect(n.look.parts!.some((s) => s.includes(`一對${b.line}耳`))).toBe(true)
      expect(n.look.parts!.some((s) => s.includes(`一條${b.line}尾`))).toBe(true)
    }
  })

  it('句子與穿著過禁字掃描；規則包的詞庫本身也過', () => {
    for (const n of all) {
      for (const s of n.look.parts!) expect(s, n.id).not.toMatch(BANNED)
      expect(npcOutfit(g.k, g.state, n)).not.toMatch(BANNED)
    }
    const texts: string[] = []
    const walk = (v: unknown): void => { if (typeof v === 'string') texts.push(v); else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') Object.values(v).forEach(walk) }
    walk(RULES.looks)
    walk((RULES.names as Rec).nick)
    for (const t of texts) expect(t).not.toMatch(BANNED)
  })
})

describe('NPC-GEN-1：風格與每週的穿著（13.11；不變式 2534）', () => {
  const g = world()
  it('風格：職業先、勢力其次、再來是區的主場', () => {
    const style = (n: Npc): unknown => n.look.style
    for (const n of many(g, 'd_kabuki', 300, { kind: 'citizen' }).filter((x) => x.occupation === '人偶')) expect(style(n)).toBe('歡場')
    for (const n of many(g, 'd_kabuki', 300, { kind: 'runner' }).filter((x) => x.occupation === '保鑣' && x.faction === 'honey')) expect(style(n)).toBe('歡場')
    for (const n of many(g, 'd_hive', 300, { kind: 'citizen' })) {
      if (n.occupation === '社畜') expect(style(n)).toBe('企業')
      if (n.occupation === '碼頭工') expect(style(n)).toBe('工裝')
    }
    for (const n of many(g, 'd_rust', 300, { kind: 'citizen' }).filter((x) => x.occupation === '車族')) expect(style(n)).toBe('荒地')
    for (const n of many(g, 'd_glass', 300, { kind: 'runner' })) expect(['高訂', '哥德']).toContain(style(n))
  })

  it('同一週看到的一樣，換週會換；社畜帶著終端機與員工證；描述與人物卡讀得到', () => {
    const n = many(g, 'd_hive', 60, { kind: 'citizen' }).find((x) => x.occupation === '社畜')!
    const week = (w: number): string => npcOutfit(g.k, g.state, n, { day: 1 + 7 * w, hour: 12, minute: 0 })
    expect(week(2)).toBe(week(2))
    expect(new Set([0, 1, 2, 3, 4, 5, 6, 7].map(week)).size).toBeGreaterThan(1)
    expect(week(1)).toContain('公司配的終端機與員工證')
    expect(week(1)).toMatch(/^他今天穿著|^她今天穿著/)
    const text = npcLookText(g.k, g.state, n)
    expect(text.body).toBe(n.look.parts!.join(''))
    expect(text.outfit).toBe(npcOutfit(g.k, g.state, n))
  })

  it('名單裡的人：人物卡（npcView）有外貌兩段', () => {
    // 走進蜂巢（報告帶 location）：功能自己建名單
    const report: ReportDraft = { kind: 'action', action: 'test.step', location: { district: 'd_hive' }, party: [], timeline: [], changes: [{ op: 'location', to: { district: 'd_hive' } } as never], outcome: { result: 'ok', summary: '測試' } }
    g.commit(report)
    const id = readNpcs(g.state).rosters.d_hive!.ids.find((x) => x.startsWith('gen_'))!
    const v = npcView(g.k, g.state, id)!
    expect(v.look!.body.length).toBeGreaterThan(50)
    expect(v.look!.outfit).toMatch(/今天穿著/)
  })
})

// ---- 格式 ----

describe('NPC-GEN-1：格式檢查（不變式 2535）', () => {
  it('名字池：三份至少一份；call_family 要有姓；npc_gen 的新欄位；規則表的三段', () => {
    expect(poolProblems({ id: 'p' })).toEqual(['given、given_f、given_m 至少要寫一個（中性名、女名、男名）'])
    expect(poolProblems({ id: 'p', given_f: ['甲'] })).toEqual([])
    expect(poolProblems({ id: 'p', given: ['甲'], call_family: { factions: ['a'], chance: 0.4 } }).join()).toMatch(/要有姓/)
    expect(genProblems({ district: 'd', citizens: 1, runners: 0, occupations: [{ name: '甲', weight: 1, kind: 'staff' }], factions: [], names: [] }).join()).toMatch(/kind 要是 citizen/)
    expect(genProblems({ district: 'd', citizens: 1, runners: 0, occupations: [], factions: [], names: [], beast: 'love' }).join()).toMatch(/beast/)
    expect(genProblems({ district: 'd', citizens: 1, runners: 0, occupations: [], factions: [], names: [], gender: { robot: 1 } }).join()).toMatch(/gender/)
    expect(ruleProblems({ id: 'default', names: { gender: { female: { x: 1 } } } }).join()).toMatch(/names\.gender\.female/)
    expect(ruleProblems({ id: 'default', cyber: { rows: { 甲: { count: [3, 1], brands: [] } } } }).join()).toMatch(/count/)
    expect(ruleProblems({ id: 'default', looks: { styles: { 工裝: { wear: ['a'], shoes: [] , extras: ['c'] } } } }).join()).toMatch(/looks\.styles\.工裝/)
    expect(ruleProblems({ id: 'default', looks: { parts: { tail: {} } } }).join()).toMatch(/部位只有/)
    expect(ruleProblems(RULES)).toEqual([])
  })

  it('載入時查引用：職業的義體列、主場風格、池的勢力都要在', () => {
    const bad = (edit: (c: Record<string, Rec[]>) => void): (() => unknown) => () => {
      const content = JSON.parse(JSON.stringify(NEW_PACK.content)) as Record<string, Rec[]>
      edit(content)
      return world(1, { id: 'bad', content: content as ContentPack['content'] })
    }
    expect(bad((c) => { (c.npc_gen![0]!.occupations as Rec[])[0]!.cyber = '不存在的列' })).toThrow(/義體列 不存在的列/)
    expect(bad((c) => { c.npc_gen![0]!.styles = ['太空裝'] })).toThrow(/主場風格 太空裝/)
    expect(bad((c) => { c.name_pool![0]!.factions = ['f_none'] })).toThrow(/勢力 f_none 不存在/)
  })
})
