import type { ContentEntry, Feature } from '@engine/src'

/**
 * 示意世界包的輿論部分（M5-ui-opinion；dev/work/M5-ui-opinion.md 第 10 項）：一個議題（企業醜聞）、兩個公關對手（強度 1 的新手、強度 3 會追擊的老手）、
 * 一件三階段、主面是輿論的委託（第一階段可以選現實或輿論）。基本牌用引擎的預設（opinion_card 的 DEFAULT_CARDS），這裡不寫。
 * 格式是引擎的內容種類（topic、pr_opponent）與副本的 opinion_setup（DATA 9.1）：整份是資料，沒有規則；數字是示意的，不放進 engine/data。
 */
type Rec = Record<string, unknown>

/** 這件寫好的輿論委託的 id（阿蓮雜貨的後間每天都有它） */
export const DEMO_OP_OFFER = 'of_demo_op3'
export const DEMO_TOPIC = 'tp_demo_scandal'
export const DEMO_FOES = ['pr_demo_junior', 'pr_demo_chaser'] as const

const topic: Rec[] = [
  {
    id: DEMO_TOPIC, name: '企業醜聞', kind: 'ignite', grade: 2,
    // OPINION 3.2 的例子：大眾議題。萬華鏡 3、緋櫻映畫 2，其餘 0～1
    scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 },
    involves: { factions: ['hizakura'], people: [], types: ['醜聞', '罪證'] },
  },
]

const pr_opponent: Rec[] = [
  {
    id: 'pr_demo_junior', name: '小公司的公關', faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {},
    desc: '新手：只會發稿與否認，不追擊、不開價。',
    actions: [{ do: 'release', when: 'always' }, { do: 'deny', when: 'round >= 2' }],
  },
  {
    id: 'pr_demo_chaser', name: '老練的追擊手', faction: 'lonestar', strength: 3, start: 'opposite', cell_priority: {}, capture: true,
    desc: '老手：會追擊你剛佔下的格子、第三回合開價收買、後半場派人找上門。',
    actions: [{ do: 'chase', when: 'always' }, { do: 'release', when: 'always' }, { do: 'lawyer', when: 'round >= 3' }],
    once: [{ do: 'bribe', when: 'round >= 3', offer_per_grade: 800 }, { do: 'visit', when: 'round >= 5' }],
  },
]

const meatFace = (goal: string): Rec => ({
  map: 'map_office_small', encounter: [], goal: { kind: 'reach', at: goal },
  branches: [{ id: 'assault', kind: 'assault', entry: 'E2' }],
})
const opFace = (extra: Rec = {}): Rec => ({
  rounds: 4, opponent: { strength: 1 },
  branches: [{ id: 'assault', kind: 'assault' }, { id: 'talk', kind: 'talk', open: { voice: 1 } }],
  ...extra,
})

/**
 * 醜聞的後帳：三個階段，主面是輿論。
 * 1 造勢：現實（摸進去拿一份內部信，給「內線」）或輿論（小戰，4 回合，給「內線」）。2 對質：只有輿論。3 決戰：只有輿論（決定性的一步，6 回合，強度 3 的老手）。
 */
export const DEMO_OP_COMMISSION: Rec = {
  id: 'cm_demo_op3', name: '企業醜聞的後帳', kind: 'steal_data', main: 'opinion', scale: 'small', grade: 2, target_faction: 'hizakura', employer: 'lonestar', district: 'hive', conditions: [],
  opinion_setup: {
    topic: DEMO_TOPIC, opponent: { id: 'pr_demo_junior', strength: 1 }, base: { voice: 1 },
    from_links: [{ link: 'tip', voice: 2 }, { link: 'op_major', add_card: 'card_inside_scoop' }],
  },
  stages: [
    { name: '造勢', faces: { meat: meatFace('T3'), opinion: opFace({ gives: 'tip' }) } },
    { name: '對質', faces: { opinion: opFace({ rounds: 4 }) } },
    { name: '決戰', faces: { opinion: opFace({ rounds: 6, opponent: { id: 'pr_demo_chaser', strength: 3 } }) } },
  ],
  links: { tip: { type: 'open', name: '內線' } },
}

const OFFER: Rec = {
  id: DEMO_OP_OFFER, title: '企業醜聞的後帳', brief: '把緋櫻重工的醜聞推上檯面。開打前可以把素材與片帶進牌庫，也可以把一場外包給名冊上的人。', reward: 1500, min_rep: 0, commission: DEMO_OP_COMMISSION,
  unknowns: [{ id: 'u_op_foe', cat: 'guard', text: '最後一場的對手是老練的追擊手。', reveal: { stage: 3 }, face: 'opinion' }],
}

export function opinionContent(): Record<string, ContentEntry[]> {
  return { topic, pr_opponent } as unknown as Record<string, ContentEntry[]>
}

/** 掛上「阿蓮雜貨的後間今天有哪些委託」：多一件寫好的輿論委託（示意包的功能；測試不裝它） */
export function demoOpinionFeature(): Feature {
  return {
    id: 'demo_opinion',
    install(k) {
      k.hooks.on('fixer.offers', 'demo_opinion', ({ fixer }) => (fixer.id === 'fx_alian' ? [structuredClone(OFFER)] as never : undefined))
    },
  }
}
