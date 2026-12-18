// 名媛：入戲（SKILL_TREES 名媛一節的內海欄；M3-skill-net-b）。id 照 M1b-skill-social 的（sk_socialite_<名字>）。現實欄與輿論欄是 null。
// 內海的名媛：誘惑攻擊是內海版（net.lure：距離 3 以內、傷害 2d6 ＋ mod(魅力)、目標要有人格 needs.persona）、面具是 net.masked（戰鬥結束的報告標 data.masked）。
// 戰鬥外的事（偽裝、被看穿、閘門把你當成誰）沒有可以讀技能的接口，寫不出來。測試規則表要有的狀態：suppressed、drowsy（下回合行動點 −1）。

import type { Status, Tree } from './util'
import type { OpinionSkill } from './streamer'
import { buff, treeOf } from './util'

const T = treeOf({
  id: 'socialite', name: '名媛', tree: '名媛：入戲', category: 'social', signature: 'sk_socialite_in_character', domains: { meat: 'weak', net: 'mid', opinion: 'mid' },
  resonance: [
    { tier: 1, cells: 1, text: '誘惑與表演的檢定 +2。', effect: { mods: [{ kind: 'save', value: 2, tags: ['tease'] }] } },
    { tier: 2, cells: 1, text: '感載上限 +4。', effect: { load_max: 4 } },
    { tier: 3, cells: 1, text: '每場戰鬥第一次換位不花行動點（現實與內海）。', effect: { free_move: { per_fight: 1 } } },
    { tier: 4, cells: 1, text: '輿論戰開場的手牌多 1 張。' },
    { tier: 5, cells: 1, text: '誘惑攻擊的命中 +1（現實與內海）。', effect: { mods: [{ kind: 'tease_hit', value: 1 }] } },
  ],
}, 'social')

const s = (id: string) => `sk_socialite_${id}`
const IC = s('in_character')
/** 誘惑攻擊的消耗：2 行、每回合 1 次、同一組（tease）。 */
const TEASE_USE = { net: { ap: 2, per_turn: 1, group: 'tease' } }
const PERSONA_NEED = { persona: true as const }

// ================================ 1 階 ================================
T.skill(IC, '入戲', 1, 'sig', 'passive', 3, 0, undefined,
  '化身戴著面具時，敵對值與豔名不連到本人。誘惑攻擊照用，距離 3 以內，傷害照網內的規則加上魅力的調整值；有人格的蕾絲（粉色的精英與首領）也打得到。誘惑與表演的檢定 +1。', 'approx',
  '新鍵 net.lure（誘惑攻擊的內海版，被動多一個基本行動）、net.masked（面具；戰鬥結束的報告標 data.masked）、needs.persona；「敵對值與豔名不連到本人」要戰鬥結束時「留下痕跡」的變更，這一批沒有來源，只標旗標',
  { net: { masked: true, lure: {}, mods: [{ kind: 'save', value: 1, tags: ['tease'] }], action_tags: ['tease'] } })

T.skill(s('look_here'), '看這邊♡', 1, 'front', 'active', 1, 1, IC,
  '做一次誘惑攻擊，命中 +1；目標這一回合攻擊過你的話，再 +1。', 'approx', '誘惑攻擊命中 +1；「目標這一回合攻擊過你再 +1」要記「這一回合誰攻擊過我」，沒有',
  { use: TEASE_USE, net: { lure: { hit: 1 }, action_tags: ['tease'] } })

T.skill(s('stand_in'), '替身', 1, 'front', 'reaction', 1, 4, IC,
  '整場任何一回合：你第一次被命中時，這一擊打在誘餌化身上，你不受感載；不能換位。', 'done', '反應 hit／self，react.negate；每場一次；內海欄不寫 then_move（不能換位）',
  { use: { net: { ap: 0, per_fight: 1 } }, net: { trigger: { on: 'hit', who: 'self' }, react: { negate: true } } })

// 0km-CV：讀人改成被動（現實與輿論的效果在正式資料；內海沒有效果）
T.gap(s('read_people'), '讀人', 1, 'front', 'passive', 2, 3, IC)

T.skill(s('poke'), '戳戳你', 1, 'back', 'active', 1, 1, s('look_here'),
  '對距離 3 以內一個有橋的化身或蕾絲灌 6 點快感感載，不擲骰。', 'done', 'load 6、type pleasure、exact；每回合 1 次',
  { use: { net: { ap: 1, per_turn: 1 } }, net: { target: 'enemy', range: [1, 3], needs: { bridged: true }, do: [{ op: 'load', amount: 6, type: 'pleasure', exact: true }], action_tags: ['pleasure'] } })

T.skill(s('sober'), '我很清醒', 1, 'back', 'passive', 2, 1, s('stand_in'),
  '抵抗粉蕾絲的勸降與釘住的檢定 +1。', 'done', '修正 resist +1（K9：別人對你擲的檢定，DC 加 1；釘住、制伏、效果 check 對人擲都帶 other），標籤 persuade、pin。勸降要寫成粉蕾絲對你擲（效果 check，tags persuade），這個修正才吃得到（MA6）',
  { net: { mods: [{ kind: 'resist', value: 1, tags_any: ['persuade', 'pin'] }] } })

T.skill(s('tell_me'), '說來聽聽', 1, 'back', 'active', 1, 1, s('read_people'),
  '對距離 3 以內一個化身或有人格的蕾絲擲交涉，難度同左；成功的話它被標記到你的下一回合，加值是 +1。', 'done', '交涉對意志（vs will）；成功掛 buff：hit_against +1，到我方下一回合開始（source_turn_start）',
  {
    use: { net: { ap: 1 } },
    net: {
      target: 'enemy', range: [1, 3], needs: PERSONA_NEED,
      do: [
        { op: 'check', attr: 'charm', skill: 'negotiate', vs: 'will', tags: ['negotiate'], label: '交涉' },
        buff('tell_me', '說來聽聽', { if: 'ok', who: 'target', until: 'source_turn_start', mods: [{ kind: 'hit_against', value: 1 }] }),
      ],
    },
  })

// ================================ 2 階 ================================
T.skill(s('stay'), '留下來', 2, 'front', 'active', 1, 2, s('look_here'),
  '做一次誘惑攻擊；命中的話，目標被壓制到他下一回合結束（不能換位，攻擊 −2）。', 'done', 'lure.on_ok 加壓制狀態（suppressed）',
  { use: TEASE_USE, net: { lure: { on_ok: [{ op: 'status', status: 'suppressed', until: 'own_turn_end' }] }, action_tags: ['tease'] } })

T.skill(s('disguise'), '偽裝', 2, 'front', 'stance', 1, 2, s('stand_in'),
  '化身冒充一個身分（員工、管理員、某一隻蕾絲）：白蕾絲不拉警報，閘門把你當成那個身分。要看穿你得擲調查，對 10＋你的表演＋入戲的階數。你攻擊之後這個身分就被看穿。', 'approx',
  '0km-AP 近似（使用者 2026-12-18）：不做「偽裝身分」，開打時還開著的話，第一回合的第一次攻擊命中 +2（不看有沒有被識破）；冒充過門禁與看穿的調查在 features/netrun，交給 AI 敘事',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'hit', value: 2, when: { first_round: true, first_attack: true } }] } })

T.gap(s('false_identity'), '假身分', 2, 'front', 'active', 1, 2, s('read_people'), { use: { ap: 0 } })
T.gap(s('honey_pot'), '蜜罐', 2, 'back', 'active', 1, 2, s('false_identity'), { use: { ap: 0 } })

T.skill(s('good_actor'), '演技派', 2, 'back', 'passive', 3, 1.5, s('disguise'),
  '偽裝被看穿的難度 +2；戴著面具時表演 +1。', 'approx', '做了表演 +1（save，tags perform；內海面具整場戴著）；「偽裝被看穿的難度」同偽裝，寫不出來',
  { net: { mods: [{ kind: 'save', value: 1, tags: ['perform'] }] } })

// ================================ 3 階 ================================
T.skill(s('charm_pose'), '媚態', 3, 'front', 'stance', 2, 2.5, s('stay'),
  '開著時，你造成的快感傷害多 1d6。', 'done', '修正 dealt_bonus 1d6，標籤 pleasure（K21：你造成的每一筆快感傷害，受傷之前加；誘惑攻擊與戳戳你都算）',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'dealt_bonus', value: '1d6', tags: ['pleasure'] }] } })

T.skill(s('new_face'), '換臉', 3, 'front', 'active', 2, 3, s('disguise'),
  '換一個身分：你身上的標記與鎖定全部解除；到你的下一回合開始前，敵人不以你為目標，除非你是唯一的目標；這個身分被看穿，效果不跟著失效，照時間跑完。', 'approx',
  '拿掉標記（marked、focused）、掛 buff mask（敵人挑目標時不挑她）到她的下一回合開始；「鎖定」沒有對應的狀態',
  {
    use: { net: { ap: 1, not_first_round: true } },
    net: { target: 'self', do: [{ op: 'unstatus', who: 'self', status: 'marked' }, { op: 'unstatus', who: 'self', status: 'focused' }, { op: 'buff', who: 'self', id: 'new_face', name: '換臉', turns: 1, until: 'own_turn_start', mask: true }] },
  })

T.skill(s('persuade_lace'), '說服蕾絲', 3, 'front', 'active', 2, 6, s('false_identity'),
  '對距離 3 以內一隻有人格的蕾絲擲誘惑或交涉，對 10＋它的等級×2（精英再 +2，首領再 +4，黑蕾絲再 +6）。成功的話它失去下一回合；在戰鬥之外成功，它替你開一道閘門。', 'approx',
  '玩家選誘惑或交涉（choose）；DC 照 base 10、per_grade 2、elite 2、boss 4；黑蕾絲 +6 與戰鬥之外開閘門沒有',
  {
    use: { net: { ap: 2, per_fight: 1 } },
    net: {
      target: 'enemy', range: [1, 3], needs: { tag: 'persona' },
      picks: [{ key: 'how', label: '用哪一種', kind: 'choice', required: true }],
      choose: [
        { key: 'seduce', label: '誘惑', do: [{ op: 'check', attr: 'charm', skill: 'seduce', vs: { base: 10, per_grade: 2, elite: 2, boss: 4 }, tags: ['persuade'], label: '說服蕾絲' }, { op: 'status', status: 'lose_turn', if: 'ok' }] },
        { key: 'negotiate', label: '交涉', do: [{ op: 'check', attr: 'charm', skill: 'negotiate', vs: { base: 10, per_grade: 2, elite: 2, boss: 4 }, tags: ['persuade'], label: '說服蕾絲' }, { op: 'status', status: 'lose_turn', if: 'ok' }] },
      ],
    },
  })

T.skill(s('swoon'), '銷魂', 3, 'back', 'active', 2, 3, s('charm_pose'),
  '做一次誘惑攻擊，傷害多 1d6；這一下讓目標過載的話，他多疊一層餘韻。', 'done', 'lure.bonus 1d6、on_overload 餘韻 +1',
  { use: TEASE_USE, net: { lure: { bonus: '1d6', on_overload: [{ op: 'afterglow', amount: 1 }] }, action_tags: ['tease'] } })

T.skill(s('second_face'), '第二張臉', 3, 'back', 'passive', 4, 2, s('new_face'),
  '戴著面具時迴避 +1。', 'done', '修正 evade +1（內海面具整場戴著）',
  { net: { mods: [{ kind: 'evade', value: 1 }] } })

// ================================ 4 階 ================================
T.skill(s('dizzy'), '暈乎乎', 4, 'front', 'active', 2, 4, s('swoon'),
  '做一次誘惑攻擊，傷害多 1d6；命中的目標下一回合行動點 −1。', 'done', 'lure.bonus 1d6、on_ok 狀態 drowsy（測試規則表自帶：下個自己的回合開始行動點 −1，一次）',
  { use: TEASE_USE, net: { lure: { bonus: '1d6', on_ok: [{ op: 'status', status: 'drowsy' }] }, action_tags: ['tease'] } })

T.skill(s('deep_in_role'), '入骨', 4, 'front', 'passive', 5, 2.5, s('new_face'),
  '偽裝被看穿的難度 +4；戴著面具時表演、交涉、誘惑的檢定 +2。', 'approx', '做了表演、交涉、誘惑的檢定 +2（save，tags_any）；被看穿的難度寫不出來（同偽裝）',
  { net: { mods: [{ kind: 'save', value: 2, tags_any: ['perform', 'negotiate', 'tease'] }] } })

T.skill(s('stand_in_for'), '頂替', 4, 'front', 'active', 2, 4, s('persuade_lace'),
  '冒充這個子網的管理員：追蹤度 −10；到這場戰鬥結束前，這一層的閘門把你當成管理員，不必破解。被看穿的難度照偽裝。', 'approx', '追蹤度 −10（net.trace）；閘門把你當管理員在 netrun，沒有接口',
  { use: { net: { ap: 2 } }, net: { target: 'none', do: [{ op: 'net.trace', amount: -10 }] } })

T.skill(s('payback'), '討債', 4, 'back', 'reaction', 2, 5, s('dizzy'),
  '同左，距離 3 以內。（1 行；現實每場 2 次，內海每回合 1 次）', 'done', '反應 after／self，by 有橋、距離 1～3，效果 tease 落在攻擊的人；每回合 1 次',
  { use: { net: { ap: 1, per_turn: 1 } }, net: { trigger: { on: 'after', who: 'self', by: { needs: { bridged: true }, range: [1, 3] } }, do: [{ op: 'tease', who: 'attacker' }] } })

T.skill(s('thousand_faces'), '千面', 4, 'back', 'prep', 2, 8, s('deep_in_role'),
  '進副本前一個時段，整個副本有效：每一場內海戰鬥，第一次有人想看穿你的偽裝時自動失敗。', 'none', '看穿偽裝的檢定在 netrun（探索），沒有接口；預備只留格式',
  { use: { slot: 1 }, prep: { slot: 1, scope: 'commission', text: '進副本前備好三張面具。' } })

// ================================ 5 階 ================================
T.skill(s('city_fall'), '傾城', 5, 'front', 'active', 3, 10, s('dizzy'),
  '敵方每一個有橋的單位（含蕾絲）受到 2d6＋mod(魅力) 快感傷害，不擲命中。這一場裡被傾城打到過載的敵人，承受層數 −1。', 'done',
  'branch who foes_bridged（needs bridged）：每一個各自 damage（2d6＋mod:charm、pleasure），打到過載的（if overloaded）layers_max −1（M7-engine-followups-3 第 2 項）',
  { use: { net: { ap: 3, per_fight: 1 } }, net: { target: 'none', do: [{ op: 'branch', who: 'foes_bridged', needs: { bridged: true }, do: [{ op: 'damage', amount: '2d6+mod:charm', type: 'pleasure' }, { op: 'layers_max', amount: -1, if: 'overloaded' }] }], action_tags: ['pleasure'] } })

T.skill(s('curtain_call'), '謝幕', 5, 'front', 'active', 3, 10, s('deep_in_role'),
  '全隊換上假身分：追蹤度 −10；到你的下一回合開始前，敵人攻擊你方任何人命中 −3。', 'done', 'net.trace −10；我方每個人掛 buff：hit_against −3，到我方下一回合開始（source_turn_start）',
  {
    use: { net: { ap: 2, per_fight: 1 } },
    net: { target: 'none', do: [{ op: 'net.trace', amount: -10 }, buff('curtain_call', '謝幕', { who: 'allies', until: 'source_turn_start', mods: [{ kind: 'hit_against', value: -3 }] })] },
  })

T.skill(s('everyone'), '眾生相', 5, 'front', 'active', 3, 10, s('stand_in_for'),
  '不花行動點與編輯點；每場 1。這場戰鬥裡你的偽裝被看穿時，自動換成下一個身分，最多兩次，不花行動點。每換一次，你身上的標記與干擾全部解除；到你的下一回合開始前，敵人不以你為目標，除非你是他打得到的唯一目標。', 'approx',
  '0km-AP 近似（使用者 2026-12-18）：不做「偽裝被看穿時換身分」，內海照現實欄：第一回合讓一個有橋的敵人失去回合，每場一次',
  { use: { net: { ap: 0, per_fight: 1, first_round: true } }, net: { target: 'enemy', needs: { bridged: true }, do: [{ op: 'status', status: 'lose_turn' }] } })

T.skill(s('silk'), '繞指柔', 5, 'back', 'stance', 3, 3.5, s('city_fall'),
  '開著時，誘惑攻擊每回合可以用 2 次（多一次攻擊）；第二次的傷害少 1d6。', 'done', '修正 turn_extra（tags 寫組的名字 tease：每回合次數加 1）；第二次少 1d6：修正 dealt_bonus 1d6*-1（少 1d6）（標籤 pleasure），when.turn_use { group tease, min 2 }（K14：use.per_turn 的技能才計數，組名 tease）',
  { use: { net: { ap: 1 } }, net: { mods: [{ kind: 'turn_extra', value: 1, tags: ['tease'] }, { kind: 'dealt_bonus', value: '1d6*-1', tags: ['pleasure'], when: { turn_use: { group: 'tease', min: 2 } } }] } })

T.skill(s('the_real_me'), '這才是真的我', 5, 'back', 'passive', 6, 3, s('curtain_call'),
  '感載上限 +8；偽裝被看穿的那一回合，你過載時不閃斷。', 'approx', 'pool.load max +8；「被看穿那一回合不閃斷」同偽裝，寫不出來',
  { net: { pool: { load: { max: 8 } } } })

export const SOCIALITE: Tree = { path: T.path, abilities: T.abilities, notes: T.notes }

// ================================================================================================================================
// 輿論欄（M5-skill-opinion-b）：逐條照 SKILL_TREES「名媛：入戲」的輿論欄與「預備與日常」寫成技能的 opinion 欄（做法同 streamer.ts：SOCIALITE 一個字不動，輿論欄疊在 withOpinion 合出來的樹上）。
// 這棵樹在輿論戰是「中」：編輯點 2＋入戲階數的一半（無條件捨去），各有兩三招。對照表在 tests/features/M5-skill-opinion-b.test.ts 開頭的註解。
// 假身分 → card_mod（下一張說法風向 +1）＋ bust_shield（第一次被拆穿時不扣公信力、風向也不反推）；蜜罐、頂替 → foe_pr（對手下一回合的公關點）；入骨 → bust_narrow（拆穿的範圍縮小）。
// ================================================================================================================================

type Rec = Record<string, unknown>
const O = (text: string, status: Status, note: string, opinion: Rec | null, more: { use?: Rec; daily?: Rec } = {}): OpinionSkill => ({ text, status, note, opinion, ...more })
const NONE = (text = '—'): OpinionSkill => O(text, 'done', '輿論欄沒有效果（opinion: null）', null)

/** 技能 id → 輿論欄。 */
export const SOCIALITE_OPINION: Record<string, OpinionSkill> = {
  [IC]: O('能坐編輯台。編輯點是 2＋入戲的階數的一半（無條件捨去），照 OPINION 4.3b。', 'done', '編輯點由 opinion 讀路數（ep_paths：socialite 捨去）：階 1～5 是 2、3、3、4、4；沒有要寫的機制（opinion: null）', null),
  [s('look_here')]: NONE(),
  [s('stand_in')]: NONE(),
  [s('read_people')]: O('—（預備，見「預備與日常」：讀的是對手的公關時，輿論戰第一回合開始前，你知道它這一回合會用哪兩種行動）', 'none',
    '寫不出來（差鍵）：openOf 的開場資料只有聲量、風向、格子、手牌、公關點、牌，沒有「揭開對手的資訊」這一類；要 OpOpen 多一個 reveal（讓畫面在第一回合開始前列出對手會用的行動），而且對手的行動表要能回報「這一回合會用哪兩種」', null),
  [s('poke')]: NONE(),
  [s('sober')]: NONE(),
  [s('tell_me')]: O('花 1 編：抽 1 張牌，再把 1 張手牌換掉。', 'done', 'draw { n: 2, then_discard: 1 }（抽 1 張，再換掉 1 張：多抽的那一張補上被換掉的那一張）；編輯點 1', { effects: [{ kind: 'draw', n: 2, then_discard: 1 }] }, { use: { edit: 1 } }),
  [s('stay')]: NONE(),
  [s('disguise')]: NONE(),
  [s('false_identity')]: O('扮成員工、當事人或路人放話：這一回合你出的下一張「說法」牌風向多 +1。這場戰役裡你的牌第一次因為擲骰被拆穿時，掉的是這個假身分：不扣公信力，風向也不反推。', 'done',
    'card_mod { card: line, amount: 1, scope: next }；bust_shield { n: 1, mode: first }（這一場只給一次；水軍與假料被拆穿時，反噬整個不發生，牌照樣無效）；編輯點 1',
    { effects: [{ kind: 'card_mod', card: 'line', amount: 1, scope: 'next' }, { kind: 'bust_shield', n: 1, mode: 'first' }] }, { use: { edit: 1 } }),
  [s('honey_pot')]: O('用一個假身分約對手的人出來：對手下一回合的公關點 −2。', 'done', 'foe_pr { −2, next }；編輯點 1，每場 2 次', { effects: [{ kind: 'foe_pr', amount: -2, scope: 'next' }] }, { use: { edit: 1, per_war: 2 } }),
  [s('good_actor')]: NONE(),
  [s('charm_pose')]: NONE(),
  [s('new_face')]: O('不花編輯點：被拆穿的假身分換一個新的，假身分的保護在這場戰役裡可以再用一次。', 'done',
    'bust_shield { n: 1, mode: regain }（只補回用掉的保護；沒用掉過就沒有東西可補）；編輯點 0', { effects: [{ kind: 'bust_shield', n: 1, mode: 'regain' }] }, { use: { edit: 0 } }),
  [s('persuade_lace')]: NONE(),
  [s('swoon')]: NONE(),
  [s('second_face')]: O('開場的手牌多 1 張。', 'done', 'open_hand 1', { mods: [{ kind: 'open_hand', amount: 1 }] }),
  [s('dizzy')]: NONE(),
  [s('deep_in_role')]: O('水軍與假料被拆穿的範圍縮小 2（例如水軍從 5 以下變成 3 以下）。', 'done', 'bust_narrow 2（水軍與假料的 d20 門檻都減 2，最少 0）', { mods: [{ kind: 'bust_narrow', amount: 2 }] }),
  [s('stand_in_for')]: O('花 2 編：扮成對手內部的人放話，風向 +1，對手下一回合的公關點 −1。', 'done', 'wind 1、foe_pr { −1, next }；編輯點 2', { effects: [{ kind: 'wind', amount: 1 }, { kind: 'foe_pr', amount: -1, scope: 'next' }] }, { use: { edit: 2 } }),
  [s('payback')]: NONE(),
  [s('thousand_faces')]: NONE('—'),
  [s('city_fall')]: O('花 2 編：聲量 +4，風向 +1。', 'done', 'voice 4、wind 1；編輯點 2，每場 1（SKILL_TREES：每場 1）', { effects: [{ kind: 'voice', amount: 4 }, { kind: 'wind', amount: 1 }] }, { use: { edit: 2, per_war: 1 } }),
  [s('curtain_call')]: O('花 2 編：你所有的格子這一回合不能被搶。', 'done', 'guard all（這一回合）；編輯點 2，每場 1', { effects: [{ kind: 'guard', cells: 'all' }] }, { use: { edit: 2, per_war: 1 } }),
  [s('everyone')]: O('你同時掛著三個假身分放話。到這場戰役結束：每回合你打出的第一張「說法」牌，風向多 +1；假身分的保護（被拆穿時不扣公信力，風向也不反推）在這場戰役裡多兩次。', 'done',
    'card_mod { card: line, amount: 1, scope: war, first_each_turn: true }；bust_shield { n: 2 }；不花編輯點，每場 1；不動禁止的三樣（沒有 ep 效果）',
    { effects: [{ kind: 'card_mod', card: 'line', amount: 1, scope: 'war', first_each_turn: true }, { kind: 'bust_shield', n: 2 }] }, { use: { edit: 0, per_war: 1 } }),
  [s('silk')]: NONE(),
  [s('the_real_me')]: O('每回合的編輯點上限 +1。', 'done', 'ep_cap 1（SKILL_TREES 補充規則第 4 條：這棵樹唯一提高編輯點上限的被動）', { mods: [{ kind: 'ep_cap', amount: 1 }] }),
}

/** 共鳴（路數 resonance[i].opinion）：只有第 4 階有輿論效果。 */
export const SOCIALITE_RESONANCE: Array<{ text: string; status: Status; opinion: Rec | null }> = [
  { text: '誘惑與表演的檢定 +2。', status: 'done', opinion: null },
  { text: '感載上限 +4。', status: 'done', opinion: null },
  { text: '每場戰鬥第一次換位不花行動點（現實與內海）。', status: 'done', opinion: null },
  { text: '輿論戰開場的手牌多 1 張。', status: 'done', opinion: { mods: [{ kind: 'open_hand', amount: 1 }] } },
  { text: '誘惑攻擊的命中 +1（現實與內海）。', status: 'done', opinion: null },
]
