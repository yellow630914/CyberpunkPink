// 主播：聚光燈（SKILL_TREES 主播一節的內海欄；M3-skill-net-b）。現實欄與輿論欄是 null（媒體型，現實沒有效果）。
// 導流階是衍生數值 flow_tier（abilities 定義，M5 的媒體功能加 provider 之前是 0）。灌流的傷害讀它（net.flow { cap: 3 }：公式的 tier 是導流階）；
// 洗版、圍觀、插播的 when.flow_min 1：沒有頻道（導流階 0）時灰掉，原因「還沒有頻道。」；曝光、灌流、直擊 0 階照用（數字照 0 階算）。
// 共鳴只在內海生效的寫在 resonance.net（媒體型現實沒有效果，resonance.effect 寫了會被擋）。測試規則表要有的狀態：focused、marked、jam_*。

import type { Status, Tree } from './util'
import { buff, treeOf } from './util'

const T = treeOf({
  id: 'streamer', name: '主播', tree: '主播：聚光燈', category: 'media', signature: 'sk_streamer_spotlight', domains: { meat: 'none', net: 'mid', opinion: 'strong' },
  resonance: [
    { tier: 1, cells: 1, text: '輿論戰的開場手牌 +1。' },
    { tier: 2, cells: 1, text: '每場內海戰鬥第一次用曝光時，不花 RAM。', net: { mods: [{ kind: 'ram_free', value: 1, tags: ['sk_streamer_expose'], per_fight: 1 }] } },
    { tier: 3, cells: 1, text: '每場輿論戰第一次佔沒人的格子時，那一格的防守當作 1。' },
    { tier: 4, cells: 1, text: '輿論戰每回合抽牌時多抽 1 張，再從手上棄掉 1 張。' },
    { tier: 5, cells: 1, text: '公信力 50 以上，「說法」牌的效果就 +1（原本要 60）。' },
  ],
}, 'media')

const s = (id: string) => `sk_streamer_${id}`
const SP = s('spotlight')
const MARK = { op: 'status', status: 'focused', until: 'source_turn_start' }

// ================================ 1 階 ================================
T.skill(SP, '聚光燈', 1, 'sig', 'passive', 3, 0, undefined,
  '能用本樹的導流技能（曝光、灌流、洗版、圍觀、插播、直擊）。導流階照 MEDIA 4.1 節算：訂閱的位數減 3，公信力 60 以上再 +1，沒有頻道是 0。', 'wait',
  '導流階的數字來源是頻道的訂閱與公信力（M5）：衍生數值 flow_tier 現在是 0，媒體的功能之後加 provider；這一欄只給標籤 flow',
  { net: { tags: ['flow'] } })

T.skill(s('expose'), '曝光', 1, 'front', 'active', 1, 1, SP,
  '標記一個敵人到你的下個回合，全隊打他命中 +1。隱形的敵人被標記之後，也可以被選為目標。', 'approx', '目標掛狀態 focused（命中 +1，到我方下個回合開始）；後半句「隱形的敵人被標記之後也可以被選為目標」：DATA-1 起有潛行（cloaked），標記的同時解除它（unstatus cloaked）',
  { use: { net: { ap: 1, ram: 1 } }, net: { target: 'enemy', do: [{ op: 'unstatus', status: 'cloaked' }, MARK] } })

T.skill(s('check_it'), '我查查看', 1, 'front', 'active', 1, 1, SP,
  '解除一名隊友身上的標記或干擾。', 'done', 'cleanse：標記（marked、focused）與三種干擾（jam_weapon、jam_defense、jam_tool）',
  {
    use: { net: { ap: 1 } },
    net: { target: 'ally_or_self', do: ['marked', 'focused', 'jam_weapon', 'jam_defense', 'jam_tool'].map((status) => ({ op: 'cleanse', status })) },
  })

T.gap(s('live_link'), '現場連線', 1, 'front', 'active', 1, 3, SP, { use: { ap: 0, per_fight: 1 } })
T.gap(s('edit_paste'), '剪接手', 1, 'back', 'passive', 2, 1, s('expose'))
T.gap(s('hold_back'), '留一手', 1, 'back', 'reaction', 1, 4, s('check_it'), { use: { ap: 0, per_fight: 1 } })
T.gap(s('go_live'), '開台囉～', 1, 'back', 'daily', 1, 1, s('live_link'))

// ================================ 2 階 ================================
T.skill(s('flood'), '灌流', 2, 'front', 'active', 1, 2, s('expose'),
  '用手上的武器構裝攻擊一個化身，傷害加上導流階（最多 +3）。也可以改打一個節點：命中時那個節點被干擾一回合。', 'approx',
  'net.flow { cap: 3 }：attack 的 damage 公式 tier 讀導流階（0 階加 0）；改打節點（MA1 (a)）：choose 二選一，節點那邊命中時 cover { levels: −2, rounds: 1 }（那一格的遮蔽暫時降 2 級一輪，數字留平衡），不加傷害',
  {
    use: { net: { ap: 2, ram: 2 } },
    net: {
      target: 'enemy', flow: { cap: 3 }, picks: [{ key: 'way', label: '打什麼', kind: 'choice', required: true }],
      choose: [
        { key: 'avatar', label: '打化身', do: [{ op: 'attack', damage: 'tier' }] },
        { key: 'node', label: '打節點', do: [{ op: 'attack', damage: 0 }, { op: 'cover', levels: -2, rounds: 1, if: 'hit' }] },
      ],
    },
  })

T.gap(s('host'), '主持', 2, 'front', 'stance', 1, 2, s('check_it'), { use: { ap: 1 } })

T.skill(s('spam'), '洗版', 2, 'front', 'active', 1, 2, s('live_link'),
  '用雜訊蓋住隊伍的痕跡，追蹤度 −10。（內海 1 行＋1 RAM，每場 2）', 'done', 'net.trace −10；新條件 when.flow_min 1（沒有頻道灰掉）',
  { use: { net: { ap: 1, ram: 1, per_fight: 2 } }, net: { target: 'none', when: { flow_min: 1 }, do: [{ op: 'net.trace', amount: -10 }] } })

T.gap(s('exclusive'), '獨家', 2, 'back', 'active', 1, 2, s('flood'), { use: { ap: 0 } })

T.skill(s('old_fans'), '老粉都在', 2, 'back', 'passive', 3, 1.5, s('host'),
  '導流階 +1（灌流的上限仍是 +3）。', 'done', '新鍵 net.flow_bonus 1（衍生數值 flow_tier 的 provider）；本來的導流階大於 0（有頻道、訂閱一千以上）才加（M5-abilities-opinion 定案）',
  { net: { flow_bonus: 1 } })

// ================================ 3 階 ================================
T.gap(s('scoop_king'), '爆料王', 3, 'front', 'passive', 4, 2, s('exclusive'))
T.gap(s('lead_rhythm'), '帶節奏', 3, 'front', 'stance', 2, 2.5, s('host'), { use: { ap: 1 } })

T.skill(s('bystanders'), '圍觀', 3, 'front', 'active', 2, 6, s('spam'),
  '把這場戰鬥變成全城在看的事，到戰鬥結束為止：企業的蕾絲不能釘住人（粉蕾絲改照白蕾絲的行為），其他敵人的釘住檢定 −4。代價是追蹤度立刻 +10。', 'done',
  'net.crowd { kind: watch, trace: 10 }（M5-crowd：netcombat 的群眾；圍觀開著的時候企業蕾絲的釘住被擋、粉蕾絲不攻擊，其他敵人的釘住檢定 −4；導流階 1 以上才用得了）',
  {
    use: { net: { ap: 2, per_fight: 1 } },
    net: { target: 'none', when: { flow_min: 1 }, do: [{ op: 'net.crowd', kind: 'watch', trace: 10 }] },
  })

T.gap(s('chase'), '追擊', 3, 'back', 'active', 2, 3, s('bystanders'), { use: { per_turn: 1 } })
T.gap(s('fake_workshop'), '假料工坊', 3, 'back', 'daily', 2, 2, s('scoop_king'))

// ================================ 4 階 ================================
T.gap(s('headline'), '頭條', 4, 'front', 'active', 2, 4, s('chase'), { use: { per_turn: 1 } })
T.gap(s('rebound'), '倒打一耙', 4, 'front', 'reaction', 2, 5, s('lead_rhythm'), { use: { per_turn: 1 } })

T.skill(s('cut_in'), '插播', 4, 'front', 'active', 2, 8, s('bystanders'),
  '敵方整排都被標記到你的下個回合，全隊打他們命中 +1；追蹤度 −5。（內海 2 行＋2 RAM，每場 1）', 'done', '敵方每個人掛 focused；net.trace −5；when.flow_min 1',
  { use: { net: { ap: 2, ram: 2, per_fight: 1 } }, net: { target: 'none', when: { flow_min: 1 }, do: [{ ...MARK, who: 'foes' }, { op: 'net.trace', amount: -5 }] } })

T.gap(s('traffic_code'), '流量密碼', 4, 'back', 'passive', 5, 2.5, s('headline'))

T.skill(s('strike'), '直擊', 4, 'back', 'active', 2, 4, s('cut_in'),
  '用手上的武器構裝攻擊一個被標記的敵人，傷害骰多 1 顆，無視 2 點防護。（內海 2 行＋1 RAM）', 'done', '目標要帶 marked 或 focused；attack dice +1、pierce 2',
  { use: { net: { ap: 2, ram: 1 } }, net: { target: 'enemy', needs: { status: ['marked', 'focused'] }, do: [{ op: 'attack', dice: 1, pierce: 2 }] } })

// ================================ 5 階 ================================
T.gap(s('extra'), '號外', 5, 'front', 'active', 3, 10, s('headline'), { use: { per_fight: 1 } })

T.skill(s('fix_tone'), '定調', 5, 'front', 'active', 3, 10, s('rebound'),
  '這一回合全隊用灌流、曝光、直擊不花 RAM。（內海 2 行，每場 1）', 'done', '全隊掛 buff（到我方下個回合開始）：新修正 ram_free（花掉的 RAM 做完退回來）',
  {
    use: { net: { ap: 2, per_fight: 1 } },
    net: {
      target: 'none',
      do: [buff('fix_tone', '定調', { who: 'allies', until: 'source_turn_start', mods: [{ kind: 'ram_free', value: 1, tags_any: [s('flood'), s('expose'), s('strike')] }] })],
    },
  })

T.gap(s('network_broadcast'), '全網聯播', 5, 'front', 'active', 3, 10, s('cut_in'), { use: { per_fight: 1 } })
T.gap(s('number_one'), '今天也第一名', 5, 'back', 'passive', 6, 3, s('extra'))

T.skill(s('cant_stop'), '還不能下播', 5, 'back', 'reaction', 3, 11, s('fix_tone'),
  '你過載時不閃斷：RAM 不歸零，反而回滿。（每場 1）', 'done', '反應 overload／self：react.flash { ram: full, end }',
  { use: { net: { ap: 0, per_fight: 1 } }, net: { trigger: { on: 'overload', who: 'self' }, react: { flash: { ram: 'full', end: true } } } })

export const STREAMER: Tree = { path: T.path, abilities: T.abilities, notes: T.notes }

// ================================================================================================================================
// 輿論欄（M5-skill-opinion-a）：逐條照 SKILL_TREES「主播：聚光燈」的輿論欄與「預備與日常」寫成技能的 opinion 欄。
// 另外放：M3 的 STREAMER 一個字不動（M3-skill-net-b 的測試原樣讀它，opinion 欄是 null）；輿論欄與 use.opinion、daily 疊在 withOpinion（index.ts）合出來的樹上。
// 每一條一個 OpinionSkill：text 是設計書輿論欄的原文、status 做得出來的程度（done、approx、none 寫不出來標 pending）、note 一句說明（近似在哪、差什麼）。
// 對照表（設計書的寫法 → 清單的鍵）在 tests/features/M5-skill-opinion-a.test.ts 開頭的註解。
// ================================================================================================================================

export interface OpinionSkill {
  /** 設計書輿論欄的原文（「—」是這一欄沒有效果） */
  text: string
  status: Status
  note: string
  /** 技能的 opinion 欄（沒有效果是 null；寫不出來的是 { pending: true, text }） */
  opinion: Rec | null
  /** use.opinion：{ edit, per_turn?, per_war? } */
  use?: Rec
  /** 日常的欄位（kind 與 stat） */
  daily?: Rec
}

type Rec = Record<string, unknown>
const O = (text: string, status: Status, note: string, opinion: Rec | null, more: { use?: Rec; daily?: Rec } = {}): OpinionSkill => ({ text, status, note, opinion, ...more })

/** 技能 id → 輿論欄。 */
export const STREAMER_OPINION: Record<string, OpinionSkill> = {
  [SP]: O('坐上編輯台時，每回合的編輯點是 2＋聚光燈的樹階的一半（無條件進位），照 OPINION 4.3b。能用本樹的輿論技能，也能把偽造素材剪成的片（假料）放進牌庫。', 'done',
    '編輯點由 opinion 讀路數（desk.ts）；能用輿論技能就是裝著；forged_ok；日常：素材品質 +1（footage_quality）、樹階 3 以上剪片時看點或可信擇一 +1（cut_pick：amount −2、per_tier 1、夾 0～1）',
    { mods: [{ kind: 'forged_ok' }] }, { daily: { kind: 'studio', stat: { footage_quality: 1, cut_pick: { amount: -2, per_tier: 1, min: 0, max: 1 } } } }),
  [s('expose')]: O('聲量 +3。', 'done', 'voice 3', { effects: [{ kind: 'voice', amount: 3 }] }, { use: { edit: 1 } }),
  [s('check_it')]: O('風向 +1，並抽 1 張牌。', 'done', 'wind 1、draw 1', { effects: [{ kind: 'wind', amount: 1 }, { kind: 'draw', n: 1 }] }, { use: { edit: 1 } }),
  [s('live_link')]: O('在委託副本裡：選這個副本前面階段拿到的一個連動，把它當場再用一次，換成聲量 +5。不在副本裡：擲一次表演對 13，成功聲量 +5，失敗聲量 +2。', 'done',
    'link_voice { amount: 5, pick: true, else: 表演對 13，成功 5、失敗 2 }：有連動就要選一個（input.link；選到的這一場不能再選）、聲量 +5；沒有連動（或都選過了）擲表演；每場 1',
    { effects: [{ kind: 'link_voice', amount: 5, pick: true, else: { skill: 'perform', dc: 13, pass: 5, fail: 2 } }] }, { use: { edit: 1, per_war: 1 } }),
  [s('edit_paste')]: O('每回合你打出的第一張「料」，數字 +1。', 'done', 'fuel_first 1', { mods: [{ kind: 'fuel_first', amount: 1 }] }),
  [s('hold_back')]: O('對手第一次對你用降流或下架時，那個手段無效，而且風向 +1。', 'done', '反應 on foe.mute／foe.takedown：negate、wind 1；每場 1（任何一種的第一次）',
    { on: ['foe.mute', 'foe.takedown'], effects: [{ kind: 'negate' }, { kind: 'wind', amount: 1 }] }, { use: { per_war: 1 } }),
  [s('go_live')]: O('—（日常，見「預備與日常」：開播的那一刻直播目標多抽一個再挑掉一個；收播存下的那則紀錄品質再 +1）', 'done', 'daily.stat：live_goal_extra 1、live_record_quality 1', null,
    { daily: { kind: 'live', stat: { live_goal_extra: 1, live_record_quality: 1 } } }),
  [s('flood')]: O('聲量 +3，對手的聲量 −1。', 'done', 'voice 3、foe_voice −1', { effects: [{ kind: 'voice', amount: 3 }, { kind: 'foe_voice', amount: -1 }] }, { use: { edit: 1 } }),
  [s('host')]: O('開著時，每回合你打出的第一張「說法」，風向多 +1。', 'done', '姿態：line_first 1；編輯台上換姿態用效果 stance（不花編輯點，每個人每回合一次）',
    { stance: true, mods: [{ kind: 'line_first', amount: 1 }] }),
  [s('spam')]: O('對手的聲量 −2，你的聲量 +1，並抽 1 張牌。', 'done', 'foe_voice −2、voice 1、draw 1', { effects: [{ kind: 'foe_voice', amount: -2 }, { kind: 'voice', amount: 1 }, { kind: 'draw', n: 1 }] }, { use: { edit: 1 } }),
  [s('exclusive')]: O('這回合你打出的下一張「料」，數字加倍（最多多 +4）。', 'done', 'card_mod { card: fuel, mult: 2, cap: 4, scope: next }',
    { effects: [{ kind: 'card_mod', card: 'fuel', mult: 2, cap: 4, scope: 'next' }] }, { use: { edit: 1 } }),
  [s('old_fans')]: O('開場聲量 +1。每回合第一次有格子被對手搶走時，你的聲量 +1。', 'done', 'open_voice 1；反應 cell.lost（每回合 1）：voice 1（被動欄的 reacts：M5-skill-opinion-a 加的鍵）',
    { mods: [{ kind: 'open_voice', amount: 1 }], reacts: [{ on: 'cell.lost', limit: { per: 'turn', n: 1 }, effects: [{ kind: 'voice', amount: 1 }] }] }),
  [s('scoop_king')]: O('編輯點的上限 +1。', 'done', 'ep_cap 1（SKILL_TREES 補充規則第 4 條：這棵樹唯一提高編輯點上限的被動）', { mods: [{ kind: 'ep_cap', amount: 1 }] }),
  [s('lead_rhythm')]: O('開著時，每回合你打出的第一張「說法」風向多 +1；對手的發稿每次只讓它的聲量 +1。', 'done', '姿態：line_first 1、foe_release 1', { stance: true, mods: [{ kind: 'line_first', amount: 1 }, { kind: 'foe_release', amount: 1 }] }),
  [s('bystanders')]: O('聲量 +3，風向 +1。到這場結束為止，你每回合第一次佔領時，那一格的防守 −1。', 'done', 'voice 3、wind 1、def_mod { amount: −1, scope: war, first_each_turn }',
    { effects: [{ kind: 'voice', amount: 3 }, { kind: 'wind', amount: 1 }, { kind: 'def_mod', amount: -1, scope: 'war', first_each_turn: true }] }, { use: { edit: 2, per_war: 1 } }),
  [s('chase')]: O('這回合多佔一格（照付聲量），這一次佔領的防守 −2（最少 0）。', 'done', 'capture_extra { n: 1, def: −2 }', { effects: [{ kind: 'capture_extra', n: 1, def: -2 }] }, { use: { edit: 1, per_turn: 1 } }),
  [s('fake_workshop')]: O('—（日常，見「預備與日常」：偽造擲介面 +2、偽造素材的品質 +1、用偽造素材剪的片風險 −3）', 'done', 'daily.stat：forge_bonus 2、forge_quality 1、forge_risk −3', null,
    { daily: { kind: 'forge', stat: { forge_bonus: 2, forge_quality: 1, forge_risk: -3 } } }),
  [s('headline')]: O('聲量 +5，這回合多佔一格（照付聲量）。', 'done', 'voice 5、capture_extra 1', { effects: [{ kind: 'voice', amount: 5 }, { kind: 'capture_extra', n: 1 }] }, { use: { edit: 2, per_turn: 1 } }),
  [s('rebound')]: O('對手打出否認或反爆料時，那一次的風向反過來，往你這邊推同樣的格數。', 'done', '反應 on foe.deny／foe.counter：reverse；從沒用完的編輯點扣 1，每回合 1',
    { on: ['foe.deny', 'foe.counter'], effects: [{ kind: 'reverse' }] }, { use: { edit: 1, per_turn: 1 } }),
  [s('cut_in')]: O('對手下一回合的公關點 −3，你的聲量 +2，並抽 2 張牌。', 'done', 'foe_pr { −3, next }、voice 2、draw 2', { effects: [{ kind: 'foe_pr', amount: -3, scope: 'next' }, { kind: 'voice', amount: 2 }, { kind: 'draw', n: 2 }] }, { use: { edit: 1, per_war: 1 } }),
  [s('traffic_code')]: O('每回合你打出的前兩張「料」，數字各 +1；開場聲量 +1。', 'done', 'fuel_first2 1、open_voice 1', { mods: [{ kind: 'fuel_first2', amount: 1 }, { kind: 'open_voice', amount: 1 }] }),
  [s('strike')]: O('聲量 +2，對手的聲量 −2；這回合你搶對手的一格時，防守再 −2（最少 0）。', 'done', 'voice 2、foe_voice −2、def_mod { −2, turn, vs: foe }',
    { effects: [{ kind: 'voice', amount: 2 }, { kind: 'foe_voice', amount: -2 }, { kind: 'def_mod', amount: -2, scope: 'turn', vs: 'foe' }] }, { use: { edit: 1 } }),
  [s('extra')]: O('終極（進攻）。聲量 +7，這回合多佔兩格（照付聲量），這回合的每一次佔領防守 −1（最少 0）。', 'done', 'voice 7、capture_extra 2、def_mod { −1, turn }',
    { effects: [{ kind: 'voice', amount: 7 }, { kind: 'capture_extra', n: 2 }, { kind: 'def_mod', amount: -1, scope: 'turn' }] }, { use: { edit: 3, per_war: 1 } }),
  [s('fix_tone')]: O('終極（防守）。風向 +3；你所有的格子這回合設防；對手這回合的否認與反爆料無效。', 'done', 'wind 3、guard all、mark tone；反應 on foe.deny／foe.counter 帶 if_mark tone：negate（主動欄的 reacts）',
    {
      effects: [{ kind: 'wind', amount: 3 }, { kind: 'guard', cells: 'all' }, { kind: 'mark', key: 'tone' }],
      reacts: [{ on: ['foe.deny', 'foe.counter'], if_mark: 'tone', effects: [{ kind: 'negate' }] }],
    }, { use: { edit: 3, per_war: 1 } }),
  [s('network_broadcast')]: O('終極（改變規則）。到這場結束為止，你每回合的編輯點 +1，而且你的佔領不必和自己的格子相鄰。這是本樹唯一會改到每回合編輯點的技能。', 'done', 'ep { 1, war }、free_adjacency（這棵樹唯一的 ep 效果）',
    { effects: [{ kind: 'ep', amount: 1, scope: 'war' }, { kind: 'free_adjacency', scope: 'war' }] }, { use: { edit: 2, per_war: 1 } }),
  [s('number_one')]: O('開場聲量 +2，開場手牌 +1。', 'done', 'open_voice 2、open_hand 1', { mods: [{ kind: 'open_voice', amount: 2 }, { kind: 'open_hand', amount: 1 }] }),
  [s('cant_stop')]: O('對手要搶你最後一個格子時，那一次佔領無效，而且風向 +2。', 'done', '反應 on foe.capture_last：negate、wind 2；每場 1', { on: 'foe.capture_last', effects: [{ kind: 'negate' }, { kind: 'wind', amount: 2 }] }, { use: { per_war: 1 } }),
}

/** 共鳴（路數 resonance[i].opinion）：沒有輿論效果的是 null（第 2 階只在內海生效）。 */
export const STREAMER_RESONANCE: Array<{ text: string; status: Status; opinion: Rec | null }> = [
  { text: '輿論戰的開場手牌 +1。', status: 'done', opinion: { mods: [{ kind: 'open_hand', amount: 1 }] } },
  { text: '每場內海戰鬥第一次用曝光時，不花 RAM。', status: 'done', opinion: null },
  { text: '每場輿論戰第一次佔沒人的格子時，那一格的防守當作 1。', status: 'done', opinion: { mods: [{ kind: 'def_first_empty', amount: 1 }] } },
  { text: '輿論戰每回合抽牌時多抽 1 張，再從手上棄掉 1 張。', status: 'done', opinion: { mods: [{ kind: 'draw_extra', amount: 1 }] } },
  { text: '公信力 50 以上，「說法」牌的效果就 +1（原本要 60）。', status: 'done', opinion: { mods: [{ kind: 'cred_line_at', amount: 50 }] } },
]
