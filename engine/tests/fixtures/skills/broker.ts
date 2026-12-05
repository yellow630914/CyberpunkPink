// 掮客：人面（SKILL_TREES 掮客一節的內海欄；M3-skill-net-b）。路數 id 是 fixer、技能 id 同 engine/data/rules/abilities.json（sk_fixer_<名字>）。現實欄與輿論欄是 null。
// 內海的掮客：指揮每回合最多讓 1 點（net.command）、叫人改成遠端叫名冊上帶 netrunner 路數的人（net.remote_call：快駭一個敵人、補我方一格防火牆、排感載；每場 1 次）。
// 測試規則表要有的狀態：focused（被集火：全隊打他命中 +1，到給的人下個回合開始）、suppressed。

import type { Status, Tree } from './util'
import type { OpinionSkill } from './streamer'
import { buff, treeOf } from './util'

const T = treeOf({
  id: 'fixer', name: '掮客', tree: '人面', category: 'social', signature: 'sk_fixer_face', domains: { meat: 'strong_support', net: 'mid', opinion: 'mid' },
  resonance: [
    { tier: 1, cells: 1, text: '名冊的容量多 1 個人。', effect: { stats: [{ stat: 'roster_cap', amount: 1 }] } },
    { tier: 2, cells: 1, text: '每場戰鬥第一次叫人不花行動點。', effect: { mods: [{ kind: 'action_ap', value: -1, tags_any: ['sk_fixer_face.call', 'sk_fixer_face.remote_call'], per_fight: 1 }] } },
    { tier: 3, cells: 1, text: '和你相鄰的隊友迴避 +1（現實與內海）。', effect: { mods: [{ kind: 'evade', value: 1, who: 'adjacent' }] } },
    { tier: 4, cells: 1, text: '輿論戰開場的手牌多 1 張。' },
    { tier: 5, cells: 1, text: '輔助面與派工的擲骰 +2。', effect: { stats: [{ stat: 'aux_roll', amount: 2 }, { stat: 'away_roll', amount: 2 }] } },
  ],
}, 'social')

const f = (id: string) => `sk_fixer_${id}`
const FA = 'sk_fixer_face'
const FACE_MARK = { op: 'status', status: 'focused', until: 'source_turn_start' }
const TALK_VS = { base: 10, per_grade: 2, elite: 2, boss: 4 }

// ================================ 1 階 ================================
T.skill(FA, '人面', 1, 'sig', 'passive', 3, 0, undefined,
  '指揮照用，每回合最多讓 1 點。叫人改成遠端叫名冊上一名潛網者：對一個敵人丟一次快駭（照他的程式），或替我方一格補一級防火牆；每場 1 次。', 'approx',
  '新鍵 net.command { max: 1 }（行動 <id>.command）、net.remote_call（行動 <id>.remote_call；pick runner 只列名冊上帶 netrunner 路數的人）；「照他的程式」寫不出來：他的甲板在名冊的資料裡，這裡用他的路數階數當檢定加值、固定 2d6 感載',
  { net: { command: { max: 1 }, remote_call: { options: ['hack', 'wall'], per_fight: 1, ap: 1, path: 'netrunner' } } })

T.skill(f('focus_fire'), '集火', 1, 'front', 'active', 1, 1, FA,
  '同左，加值是 +1。', 'done', '狀態 focused（命中 +1，到我方下一回合開始）落在目標',
  { use: { net: { ap: 1 } }, net: { target: 'enemy', do: [FACE_MARK] } })

T.skill(f('watch_out'), '小心後面！', 1, 'front', 'reaction', 1, 2, FA,
  '同左，迴避 +2。（1 行，上回合留下的；每回合 1）', 'done', '反應 attacked／ally（新格式），react.evade 2；每回合 1 次',
  { use: { net: { ap: 1, per_turn: 1 } }, net: { trigger: { on: 'attacked', who: 'ally' }, react: { evade: 2 } } })

T.gap(f('prep'), '戰前佈置', 1, 'front', 'prep', 1, 3, FA, { use: { per_fight: 1 } })

T.skill(f('swap'), '換位子', 1, 'back', 'active', 1, 1, f('focus_fire'),
  '讓兩名相鄰的隊友交換位置，不花他們的行動點。', 'done', 'free_move.swap_adjacent_pair',
  { use: { net: { ap: 1 } }, net: { target: 'ally', free_move: { swap_adjacent_pair: true } } })

T.skill(f('im_here'), '有我在', 1, 'back', 'passive', 2, 1, f('watch_out'),
  '和你相鄰的隊友抵抗壓制的定力檢定 +1。', 'done', '修正 save +1、who adjacent、tags resist:suppressed',
  { net: { mods: [{ kind: 'save', value: 1, who: 'adjacent', tags: ['resist:suppressed'] }] } })

T.skill(f('proxy'), '代理', 1, 'back', 'active', 1, 1, f('prep'),
  '三選一。花等級×300 C$ 買一份情報：這一場敵方全部單位的狀態攤開，敵方下一次攻擊的命中 −2。花等級×400 C$ 租一個守衛程式掛在我方一格 3 回合：同一格的隊友迴避 +2。花等級×200 C$ 讓一名隊友回填 RAM，不花他的行動點。', 'approx',
  '使用者 2026-12-05 改設計（「買憑證」換成「買情報」，只用戰鬥裡的機制）。做了：買情報（效果 reveal：敵方全部單位的狀態攤開，M7-skill-keys K3；「敵方下一次攻擊命中 −2」近似成敵方每個單位在他自己的下一個回合命中 −2）、租守衛程式（近似成我方那一格的人迴避 +2、3 回合的 buff）、回填 RAM（net.ram +3）。' +
    '三種價錢各寫在 choose[].use（×300、×400、×200；M7-skill-keys K2）。差的：目標寫 ally（和現實欄的 ally 同種），所以只能指隊友、不能指自己',
  {
    use: { net: { ap: 1 } },
    net: {
      target: 'ally', picks: [{ key: 'how', label: '買什麼', kind: 'choice', required: true }],
      choose: [
        { key: 'intel', label: '買情報', use: { cash: 'grade*300' }, do: [{ op: 'reveal' }, buff('proxy_intel', '買到的情報', { who: 'foes', until: 'next_attack', shared: true, mods: [{ kind: 'hit', value: -2 }] })] },
        { key: 'guard', label: '租守衛程式', use: { cash: 'grade*400' }, do: [buff('proxy_guard', '租來的守衛程式', { who: 'target', turns: 3, until: 'source_turn_start', mods: [{ kind: 'evade', value: 2 }] })] },
        { key: 'refill', label: '回填 RAM', use: { cash: 'grade*200' }, do: [{ op: 'net.ram', who: 'target', amount: 3 }] },
      ],
    },
  })

// ================================ 2 階 ================================
T.skill(f('talk_down'), '勸降', 2, 'front', 'active', 1, 2, f('focus_fire'),
  '對一個化身或有人格的蕾絲喊話，難度同左。成功的話它被壓制到它的下一回合結束。', 'done', '交涉對 10＋等級×2（精英 +2、首領 +4）；成功 suppressed',
  {
    use: { net: { ap: 2 } },
    net: { target: 'enemy', needs: { persona: true }, do: [{ op: 'check', attr: 'charm', skill: 'negotiate', vs: TALK_VS, tags: ['negotiate'], label: '勸降' }, { op: 'status', status: 'suppressed', until: 'own_turn_end', if: 'ok' }] },
  })

T.skill(f('block'), '擋', 2, 'front', 'reaction', 1, 3, f('watch_out'),
  '一名隊友要被破損（內海的重創）時觸發：改成一般的命中。（1 個小人情，或 1 編；每場 2 次）', 'done',
  '使用者 2026-12-05 改設計（原本是追蹤度跨過 90 時 −10，缺掛點）：和現實欄同寫法，trigger on hit／who ally／if wound，react no_wound；內海的破損聽 wound（netcombat/jam.ts），重創被改成一般的命中就不發 wound',
  { use: { net: { favor: 'small', per_fight: 2 } }, net: { trigger: { on: 'hit', who: 'ally', if: 'wound' }, react: { no_wound: true } } })

T.gap(f('buy_space'), '買版面', 2, 'front', 'active', 1, 2, f('proxy'), { use: { per_turn: 1 } })
T.gap(f('a_bit_more'), '加碼', 2, 'back', 'active', 1, 2, f('buy_space'), { use: { per_turn: 1 } })

T.skill(f('black_market'), '黑市門路', 2, 'back', 'passive', 3, 1.5, f('buy_space'),
  '代理租來的守衛程式多留 1 回合；代理的價錢 −20%。', 'done', '修正 cash_pct −20（tags 寫代理的 id；M7-skill-keys K7）；alter 代理的 choose.guard.do.0.turns 改成 4（alter 的路徑走得進陣列）',
  { net: { mods: [{ kind: 'cash_pct', value: -20, tags: [f('proxy')] }], alter: [{ ability: f('proxy'), set: { 'choose.guard.do.0.turns': 4 } }] } })

// ================================ 3 階 ================================
T.skill(f('bribe'), '收買', 3, 'front', 'active', 2, 6, f('talk_down'),
  '一個守衛程式或一隻雜兵蕾絲失去下一回合。', 'done', '目標 foe_any（敵方的人或敵方沒被擊落的一台；needs 只看人：雜兵蕾絲）；落在人身上 status lose_turn、落在一台上 drone.stun（停機一次，M7-skill-keys K8）',
  { use: { net: { ap: 2, cash: 'grade*500', per_fight: 1 } }, net: { target: 'foe_any', needs: { rank: ['minion'], tag: 'lace' }, do: [{ op: 'status', status: 'lose_turn' }, { op: 'drone.stun', text: '收了錢' }] } })

T.skill(f('bail'), '保釋', 3, 'front', 'reaction', 2, 7, f('block'),
  '一名隊友被釘住時觸發：釘子拆掉，他回到戰鬥。', 'done', '反應 out_before／ally，react.prevent how pinned；1 個中人情、每場 1 次',
  { use: { net: { ap: 0, favor: 'mid', per_fight: 1 } }, net: { trigger: { on: 'out_before', who: 'ally' }, react: { prevent: { how: ['pinned'] } } } })

T.gap(f('intel_net'), '情報網', 3, 'front', 'prep', 2, 6, f('black_market'), { use: { per_commission: 1 } })

T.skill(f('hit_him'), '打他打他！', 3, 'back', 'active', 2, 3, f('bribe'),
  '指定一個敵人，到你的下一回合為止：全隊打他命中 +1，傷害多 1d3。', 'done', '目標掛狀態 focused（命中 +1）；我方每個人掛 buff：damage_roll 1d3（對帶 focused 的）',
  {
    use: { net: { ap: 1 } },
    net: {
      target: 'enemy',
      do: [FACE_MARK, buff('hit_him', '打他打他！', { who: 'allies', until: 'source_turn_start', mods: [{ kind: 'damage_roll', value: '1d3', when: { other_status: 'focused' } }] })],
    },
  })

T.skill(f('dispatch_net'), '派工網', 3, 'back', 'passive', 4, 2, f('intel_net'),
  '叫人的每場次數 +1。', 'done', '新修正 remote_uses +1（內海欄擋掉現實的 call_uses）',
  { net: { mods: [{ kind: 'remote_uses', value: 1 }] } })

// ================================ 4 階 ================================
T.skill(f('reinforce'), '增援', 4, 'front', 'active', 2, 8, f('hit_him'),
  '遠端叫進一名名冊上的潛網者，進到我方一個空格，當我方的化身打 3 回合。', 'done', 'pick bench 加 path: netrunner（只列帶那條路數的人）＋ call_in turns 3（他自己的回合結束 3 次之後離場：核心的退出方式 dismissed；M7-skill-keys K9）',
  { use: { net: { ap: 2, per_fight: 1 } }, net: { picks: [{ key: 'bench', label: '叫進哪一位', kind: 'bench', path: 'netrunner' }], do: [{ op: 'call_in', turns: 3 }] } })

T.skill(f('formation'), '布陣', 4, 'front', 'stance', 2, 3, f('bail'),
  '開著時，和你相鄰的隊友迴避 +1。', 'done', '修正 evade +1、who adjacent',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'evade', value: 1, who: 'adjacent' }] } })

T.skill(f('big_picture'), '大局', 4, 'front', 'active', 2, 4, f('intel_net'),
  '把我方兩個人的先攻對調。', 'done', 'order（和選的隊友對調先攻順位）',
  { use: { net: { ap: 1 } }, net: { target: 'ally_or_self', picks: [{ key: 'with', label: '和誰對調', kind: 'ally', apart: true }], do: [{ op: 'order', with: 'with', act_next: true }] } })

T.skill(f('i_know_someone'), '我有認識的人', 4, 'back', 'passive', 5, 2.5, f('formation'),
  '叫人的選項多一種：替一名隊友排 8 點感載。', 'done', 'alter 人面的 remote_call.options 多 vent、remote_call.vent 8',
  { net: { alter: [{ ability: FA, set: { 'remote_call.options': ['hack', 'wall', 'vent'], 'remote_call.vent': 8 } }] } })

T.skill(f('lets_talk'), '有話好好說', 4, 'back', 'active', 2, 4, f('big_picture'),
  '對一個化身或有人格的蕾絲喊話，難度同左。成功的話它被壓制到它的下一回合結束。', 'done', '同勸降（難度 10＋等級×2、精英 +2、首領 +4）',
  {
    use: { net: { ap: 2 } },
    net: { target: 'enemy', needs: { persona: true }, do: [{ op: 'check', attr: 'charm', skill: 'negotiate', vs: TALK_VS, tags: ['negotiate'], label: '有話好好說' }, { op: 'status', status: 'suppressed', until: 'own_turn_end', if: 'ok' }] },
  })

// ================================ 5 階 ================================
T.skill(f('all_out'), '總攻令', 5, 'front', 'active', 3, 10, f('reinforce'),
  '你的每一名隊友拿回 1 點行動點。', 'done', 'ap who others +1', { use: { net: { ap: 2, per_fight: 1 } }, net: { target: 'none', do: [{ op: 'ap', who: 'others', amount: 1 }] } })

T.skill(f('hold_the_line'), '護盤', 5, 'front', 'active', 3, 10, f('formation'),
  '你的每一名隊友排 8 點感載；到你的下一回合開始前，你們過載時不閃斷。', 'done', 'vent who others 8；全隊 buff：新修正 no_flash（過載不閃斷：RAM 補回、閃斷拿掉）',
  {
    use: { net: { ap: 1, per_fight: 1 } },
    net: { target: 'none', do: [{ op: 'vent', who: 'others', amount: 8 }, buff('hold_the_line', '護盤', { who: 'allies', until: 'source_turn_start', mods: [{ kind: 'no_flash', value: 1 }] })] },
  })

T.skill(f('city_owes_me'), '全城欠我', 5, 'front', 'active', 3, 10, f('big_picture'),
  '開戰時用：敵方一名精英或兩名雜兵的蕾絲接到斷訊，失去第一回合；追蹤度 −15。', 'done',
  '使用者 2026-12-05 改設計（原本是閘門當成持有憑證，netrun 沒有接口）：和現實欄同一招（picks a、b、choose elite／minions、branch needs rank、status lose_turn；只打蕾絲）加 net.trace −15；開戰時用（use.net.first_round）',
  {
    use: { net: { ap: 0, favor: 'big', per_commission: 1, first_round: true } },
    net: {
      target: 'none',
      picks: [
        { key: 'a', label: '第一個目標', kind: 'foe' }, { key: 'b', label: '第二個目標（兩個雜兵時）', kind: 'foe', required: false }, { key: 'who', label: '誰接到斷訊', kind: 'choice' },
      ],
      choose: [
        { key: 'elite', label: '一名精英', do: [{ op: 'branch', who: 'pick:a', needs: { rank: ['elite'], tag: 'lace' }, do: [{ op: 'status', status: 'lose_turn' }] }] },
        {
          key: 'minions', label: '兩名雜兵',
          do: [
            { op: 'branch', who: 'pick:a', needs: { rank: ['minion'], tag: 'lace' }, do: [{ op: 'status', status: 'lose_turn' }] },
            { op: 'branch', who: 'pick:b', needs: { rank: ['minion'], tag: 'lace' }, do: [{ op: 'status', status: 'lose_turn' }] },
          ],
        },
      ],
      do: [{ op: 'net.trace', amount: -15 }],
    },
  })

T.skill(f('command'), '號令', 5, 'back', 'stance', 3, 3.5, f('all_out'),
  '開著時，拿到你行動點的隊友這一回合命中 +1。', 'done', 'on_give_ap：buff hit +1（指揮的內海版 .command 會做它）',
  { use: { net: { ap: 1 } }, net: { on_give_ap: [buff('command', '號令', { who: 'target', mods: [{ kind: 'hit', value: 1 }] })] } })

T.skill(f('connections'), '人脈', 5, 'back', 'passive', 6, 3, f('city_owes_me'),
  '叫人的每場次數 +1。', 'done', '修正 remote_uses +1', { net: { mods: [{ kind: 'remote_uses', value: 1 }] } })

export const BROKER: Tree = { path: T.path, abilities: T.abilities, notes: T.notes }

// ================================================================================================================================
// 輿論欄（M5-skill-opinion-b）：逐條照 SKILL_TREES「掮客：人面」的輿論欄與「預備與日常」寫成技能的 opinion 欄（做法同 streamer.ts：BROKER 一個字不動，輿論欄疊在 withOpinion 合出來的樹上）。
// 這棵樹在輿論戰是「中」：編輯點 2＋人面階數的一半（無條件捨去），各有兩三招，全部花錢或人情：
//   錢寫在 use.opinion.cash（整數，或 'grade*N'：等級乘 N，問招的那一刻照這一場輿論戰的等級算）；人情寫在 use.opinion.favor（small、mid、big）。
//   花的錢與人情都記成戰役外的後果（out：cash、favor_spend），戰役結算時一起套（認輸、被收買、被找上門也扣）。
// ================================================================================================================================

type Rec = Record<string, unknown>
const O = (text: string, status: Status, note: string, opinion: Rec | null, more: { use?: Rec; daily?: Rec } = {}): OpinionSkill => ({ text, status, note, opinion, ...more })
const NONE = (text = '—'): OpinionSkill => O(text, 'done', '輿論欄沒有效果（opinion: null）', null)

/** 技能 id → 輿論欄。 */
export const BROKER_OPINION: Record<string, OpinionSkill> = {
  [FA]: O('能坐編輯台。編輯點是 2＋人面的階數的一半（無條件捨去），照 OPINION 4.3b。', 'done', '編輯點由 opinion 讀路數（ep_paths：fixer 捨去）：階 1～5 是 2、3、3、4、4；沒有要寫的機制（opinion: null）', null),
  [f('focus_fire')]: NONE(),
  [f('watch_out')]: NONE(),
  [f('prep')]: NONE(),
  [f('swap')]: NONE(),
  [f('im_here')]: NONE(),
  [f('proxy')]: NONE(),
  [f('talk_down')]: NONE(),
  [f('block')]: O('對手用律師函、下架或降流時觸發：那個行動無效，它花的公關點照扣。', 'done',
    '反應 on [foe.lawyer, foe.takedown, foe.mute]：negate；use.opinion.either：花 1 個小人情，或預留 1 點編輯點（兩種付法是同一招，每場 2 次合算；人情的功能沒裝時只剩編輯點那一種）',
    { on: ['foe.lawyer', 'foe.takedown', 'foe.mute'], effects: [{ kind: 'negate' }] }, { use: { edit: 1, favor: 'small', either: true, per_war: 2 } }),
  [f('buy_space')]: O('這一回合的佔領不必和自己的格子相鄰。', 'done', 'free_adjacency { scope: turn }（效果多一個 scope）；編輯點 1＋等級×300 C$，每回合 1', { effects: [{ kind: 'free_adjacency', scope: 'turn' }] }, { use: { edit: 1, cash: 'grade*300', per_turn: 1 } }),
  [f('a_bit_more')]: O('花錢買推播：聲量 +2。', 'done', 'voice 2；不花編輯點，等級×200 C$，每回合 1', { effects: [{ kind: 'voice', amount: 2 }] }, { use: { edit: 0, cash: 'grade*200', per_turn: 1 } }),
  [f('black_market')]: NONE(),
  [f('bribe')]: O('收買對手的人：對手下一回合的公關點 −2。', 'done', 'foe_pr { −2, next }；編輯點 1＋等級×500 C$，每場 1（SKILL_TREES 寫「2 行＋錢，或 1 編＋同樣的錢」：輿論取 1 編）', { effects: [{ kind: 'foe_pr', amount: -2, scope: 'next' }] }, { use: { edit: 1, cash: 'grade*500', per_war: 1 } }),
  [f('bail')]: NONE(),
  [f('intel_net')]: O('—（預備，見「預備與日常」：後面有輿論面的話，開戰前就知道對手的強度與性格）', 'none',
    '寫不出來（差鍵）：同讀人——開場資料沒有「揭開對手的資訊」這一類（要 OpOpen 多一個 reveal，讓畫面在開戰前就列出對手的強度與性格）', null),
  [f('hit_him')]: NONE(),
  [f('dispatch_net')]: NONE(),
  [f('reinforce')]: O('名冊上一名記者或主播這場戰役每回合替你發一則稿：聲量 +1。', 'done',
    '現在聲量 +1，並 mark reporter（scope: war）＋ 反應 on turn.start（if_mark）：每個新回合聲量 +1；編輯點 2（消耗欄只寫「2 行；每場 1」，沒有寫編輯點：照行動點的數字當編輯點）。' +
      'need roster_has { paths: [streamer, idol] }（名冊上要有一名主播或偶像：「記者或主播」暫定讀成媒體型的兩條路數，M7-skill-keys K10、使用者題 U3）',
    { effects: [{ kind: 'voice', amount: 1 }, { kind: 'mark', key: 'reporter', scope: 'war' }], need: { kind: 'roster_has', paths: ['streamer', 'idol'] }, reacts: [{ on: 'turn.start', if_mark: 'reporter', effects: [{ kind: 'voice', amount: 1 }] }] }, { use: { edit: 2, per_war: 1 } }),
  [f('formation')]: NONE(),
  [f('big_picture')]: O('花 2 編：這一回合多佔一格，第二次佔領的那一格防守 −1。', 'done', 'capture_extra { n: 1, def: −1 }；編輯點 2', { effects: [{ kind: 'capture_extra', n: 1, def: -1 }] }, { use: { edit: 2 } }),
  [f('i_know_someone')]: NONE(),
  [f('lets_talk')]: O('花 1 編：對手下一回合的公關點 −1，風向 +1。', 'done', 'foe_pr { −1, next }、wind 1；編輯點 1', { effects: [{ kind: 'foe_pr', amount: -1, scope: 'next' }, { kind: 'wind', amount: 1 }] }, { use: { edit: 1 } }),
  [f('all_out')]: O('花 2 編：名冊上的人一起發聲，聲量 +4。', 'done', 'voice 4；編輯點 2，每場 1；need roster_has（名冊上要有人，M7-skill-keys K10）', { effects: [{ kind: 'voice', amount: 4 }], need: { kind: 'roster_has' } }, { use: { edit: 2, per_war: 1 } }),
  [f('hold_the_line')]: O('花 2 編：你所有的格子在這一回合與下一回合都不能被搶。', 'done', 'guard all（rounds 2）；編輯點 2，每場 1', { effects: [{ kind: 'guard', cells: 'all', rounds: 2 }] }, { use: { edit: 2, per_war: 1 } }),
  [f('city_owes_me')]: O('戰役開始時你就佔著任一格，不必相鄰，不扣聲量；對手第一回合的公關點 −2。', 'done',
    'take { cells: pick, if: empty }（玩家選一格沒人佔的）、foe_pr { −2, next }；moves 的 when: round <= 1（只能在戰役一開始用）；不花編輯點，1 個大人情（favor: big；人情的功能沒裝時灰掉：「這一招要用人情。」），每場 1（SKILL_TREES：每件委託 1）',
    { when: 'round <= 1', effects: [{ kind: 'take', cells: 'pick', if: 'empty' }, { kind: 'foe_pr', amount: -2, scope: 'next' }] }, { use: { edit: 0, favor: 'big', per_war: 1 } }),
  [f('command')]: NONE(),
  [f('connections')]: O('每回合的編輯點上限 +1。', 'done', 'ep_cap 1（SKILL_TREES 補充規則第 4 條：這棵樹唯一提高編輯點上限的被動）', { mods: [{ kind: 'ep_cap', amount: 1 }] }),
}

/** 共鳴（路數 resonance[i].opinion）：只有第 4 階有輿論效果。 */
export const BROKER_RESONANCE: Array<{ text: string; status: Status; opinion: Rec | null }> = [
  { text: '名冊的容量多 1 個人。', status: 'done', opinion: null },
  { text: '每場戰鬥第一次叫人不花行動點。', status: 'done', opinion: null },
  { text: '和你相鄰的隊友迴避 +1（現實與內海）。', status: 'done', opinion: null },
  { text: '輿論戰開場的手牌多 1 張。', status: 'done', opinion: { mods: [{ kind: 'open_hand', amount: 1 }] } },
  { text: '輔助面與派工的擲骰 +2。', status: 'done', opinion: null },
]
