// 偶像：應援（SKILL_TREES 偶像一節的內海欄；MEDIA 9.1 節；M3-skill-net-b）。現實欄與輿論欄是 null（媒體型，現實沒有效果）。
// 應援是招牌的 net.link（行動 <id>.link：接上最多樹階＋1 名隊友）；曲目是姿態（net.song：淺檔數字減半、when.sync_min 寫深檔以上那一條；mods 的 who: linked 是同步中的隊友）。
// 召集是群眾（M5-crowd：net.crowd）；合唱的協力要協力規則，沒有。共鳴只在內海生效的寫在 resonance.net。測試規則表要有的狀態：pacified（不攻擊）、dazed（脫鉤衝擊）。

import type { Status, Tree } from './util'
import type { OpinionSkill } from './streamer'
import { buff, treeOf } from './util'

type Rec = Record<string, unknown>

const T = treeOf({
  id: 'idol', name: '偶像', tree: '偶像：應援', category: 'media', signature: 'sk_idol_cheer_on', domains: { meat: 'none', net: 'mid', opinion: 'strong' },
  resonance: [
    { tier: 1, cells: 1, text: '每場內海戰鬥第一次用應援接上隊友時，不花行動點。', net: { mods: [{ kind: 'action_ap', value: -1, tags: ['sk_idol_cheer_on.link'], per_fight: 1 }] } },
    { tier: 2, cells: 1, text: '每場輿論戰第一次佔應援圈時，防守 −1（最少 0）。' },
    { tier: 3, cells: 1, text: '感載上限 +4。', net: { load_max: 4 } },
    { tier: 4, cells: 1, text: '輿論戰的開場手牌 +1。' },
    { tier: 5, cells: 1, text: '同步檔位的上限 +1 級（照 CORE_RULES 第 5 節，最高是全檔）。', net: { mods: [{ kind: 'sync_cap', value: 1 }] } },
  ],
}, 'media')

const s = (id: string) => `sk_idol_${id}`
const CH = s('cheer_on')
const LINKED = { tag: 'linked' }

// ================================ 1 階 ================================
T.skill(CH, '應援', 1, 'sig', 'passive', 3, 0, undefined,
  '花 1 行動點接上最多「樹階＋1」名隊友，之後每回合自動維持。被接上的隊友受到感載時，你可以替他承受一半。你過載時全部的同步斷開，每個被接上的隊友各吃一次脫鉤衝擊（NETRUNNING 第 3 節）。開著時追蹤度每回合 +1。曲目是姿態，同時只能開一首；你的同步檔位在淺檔時曲目的數字減半（無條件捨去），在深檔以上改用曲目寫的「深檔以上」那一條。', 'approx',
  '新鍵 net.link（行動 <id>.link）與 net.song；分擔是「事後對帳」（核心的加感載沒有掛點）：每個行動做完、每次攻擊結算完、每個回合與每一輪開頭比對隊友的感載增加，一半退給他、偶像承受；隊友在那一擊裡就過載的來不及攔；追蹤度 +1 用修正 trace_round',
  { use: { net: { ap: 1 } }, net: { link: true } })

T.skill(s('march'), '進行曲', 1, 'front', 'stance', 1, 1.5, CH,
  '曲目。開著時，同步中的隊友命中 +1；深檔以上，迴避也 +1。', 'done', 'song；mods who linked：hit +1、evade +1（when.sync_min deep）；淺檔 hit 減半成 0',
  { use: { net: { ap: 1 } }, net: { song: true, mods: [{ kind: 'hit', value: 1, who: 'linked' }, { kind: 'evade', value: 1, who: 'linked', when: { sync_min: 'deep' } }] } })

T.gap(s('stance'), '表態', 1, 'front', 'active', 1, 1, CH, { use: { ap: 0 } })
T.gap(s('support'), '聲援', 1, 'front', 'active', 1, 1, CH, { use: { ap: 0 } })

T.skill(s('lullaby'), '搖籃曲', 1, 'back', 'stance', 1, 1.5, s('march'),
  '曲目。開著時，同步中的隊友每回合多消退 3 點感載；深檔以上多消退 5 點。', 'done', 'song；mods who linked：decay +3（標準檔以下）、+5（when.sync_min deep）；淺檔減半成 1',
  {
    use: { net: { ap: 1 } },
    net: { song: true, mods: [{ kind: 'decay', value: 3, who: 'linked', when: { sync_max: 'standard' } }, { kind: 'decay', value: 5, who: 'linked', when: { sync_min: 'deep' } }] },
  })

T.skill(s('im_ok'), '我還可以！', 1, 'back', 'passive', 2, 1, s('stance'),
  '感載上限 +3；替隊友分擔感載時，你自己受到的再少 1 點。', 'done', 'pool.load max +3；新修正 link_relief 1',
  { net: { pool: { load: { max: 3 } }, mods: [{ kind: 'link_relief', value: 1 }] } })

T.gap(s('handshake'), '握握手', 1, 'back', 'daily', 1, 1, s('support'))

// ================================ 2 階 ================================
T.skill(s('encore'), '安可', 2, 'front', 'stance', 1, 2, s('march'),
  '曲目。開著時，同步中的隊友讓敵人過載，那名隊友退還 1 點行動點（全隊每回合一次）。深檔以上，換上這首歌的那一刻再給一名同步中的隊友 1 點行動點，只能在這一回合用（每場 1）。', 'done',
  'song；新鍵 net.on_link_overload（隊友讓敵人過載：行動點 +1，全隊每輪一次）；深檔的「換上那一刻給一名隊友」：stance_picks.on 選人（K16），do_on 用 branch { once } 包 ap { over_cap, who pick:mate }（每場一次）。選的人不限同步中',
  {
    use: { net: { ap: 1 } },
    net: {
      song: true, on_link_overload: [{ op: 'ap', amount: 1 }],
      stance_picks: { on: [{ key: 'mate', label: '給誰 1 點行動點', kind: 'ally' }] },
      do_on: [{ op: 'branch', when: { sync_min: 'deep' }, once: 'encore', do: [{ op: 'ap', who: 'pick:mate', amount: 1, over_cap: true }] }],
    },
  })

T.gap(s('rally'), '動員', 2, 'front', 'active', 1, 2, s('stance'), { use: { ap: 0 } })

T.skill(s('sing_to_me'), '聽我唱', 2, 'front', 'active', 1, 2, s('support'),
  '一名同步中的隊友這回合下一次攻擊命中 +2。', 'approx', '目標要帶 linked 標籤（同步中）；buff 命中 +2 到我的下個回合開始（「下一次」攻擊沒有：算到期限內每一次）',
  { use: { net: { ap: 1 } }, net: { target: 'ally', needs: LINKED, do: [buff('sing_to_me', '聽我唱', { who: 'target', until: 'source_turn_start', mods: [{ kind: 'hit', value: 2 }] })] } })

T.skill(s('soothe'), '安撫', 2, 'back', 'active', 1, 2, s('encore'),
  '對一個蕾絲或遺魂唱歌，擲表演對 10＋它的等級×2（精英再 +2）：成功的話，它下一回合不攻擊（還是會移動與用工具）。對黑蕾絲與首領無效。', 'done',
  '目標帶 persona 或 program 標籤、不是首領、沒有 lace:black；成功給狀態 pacified（測試規則表自帶），帶它的人的攻擊類行動（weapon_attack、hack）花費 +100，AI 列不出',
  {
    use: { net: { ap: 2, ram: 1 } },
    net: {
      target: 'enemy', needs: { any: [{ tag: 'persona' }, { tag: 'program' }], no_rank: ['boss'], no_tag: 'lace:black' },
      do: [{ op: 'check', attr: 'charm', skill: 'perform', vs: { base: 10, per_grade: 2, elite: 2 }, tags: ['soothe'], label: '安撫' }, { op: 'status', status: 'pacified', until: 'own_turn_end', if: 'ok' }],
    },
  })

T.gap(s('everyone_here'), '大家都在喔', 2, 'back', 'passive', 3, 1.5, s('rally'))

// ================================ 3 階 ================================
T.skill(s('chorus'), '合唱', 3, 'front', 'stance', 2, 2.5, s('encore'),
  '曲目。開著時，同步中的隊友打同一個敵人時，從第二個人起傷害 +1。', 'done',
  '曲目：on_link_hit（0km-W15）：同步中的隊友命中敵人時偶像給他 chorus_focus（受到的傷害 +1，到偶像下一回合開始）；第一下命中時還沒上身，所以第二個人起吃，不分檔（DATA-3 MA4 (b)：協力那一半設計書已經拿掉）',
  { use: { net: { ap: 1 } }, net: { song: true, on_link_hit: { do: [{ op: 'status', status: 'chorus_focus' }] } } })

T.gap(s('one_line'), '一句話', 3, 'front', 'passive', 4, 2, s('rally'))

T.skill(s('summon'), '召集', 3, 'front', 'active', 2, 6, s('sing_to_me'),
  '親衛隊的化身湧進來，到你的第二個回合結束：我方每一格的遮蔽升一級（暴露→半掩體→掩體），而且每回合對敵方第 1 格的人灌 4 點感載。追蹤度 +5。（人氣 40 以上，每場 1）', 'done',
  'net.crowd { kind: rally, rounds: 2, load: 4, trace: 5 }（M5-crowd：netcombat 的群眾，不是單位，是一格上的效果）；人氣 40 以上由效果自己擋下（讀量表 popularity，用不了的原因「親衛隊還叫不動這麼多人（人氣要 40）。」）',
  { use: { net: { ap: 2, per_fight: 1 } }, net: { target: 'none', do: [{ op: 'net.crowd', kind: 'rally', rounds: 2, load: 4, trace: 5 }] } })

T.gap(s('concert'), '公演', 3, 'back', 'active', 2, 3, s('one_line'), { use: { per_turn: 1 } })
T.gap(s('sing_out'), '唱出來', 3, 'back', 'daily', 2, 2, s('one_line'))

// ================================ 4 階 ================================
T.skill(s('swan_song'), '絕唱', 4, 'front', 'stance', 2, 3, s('chorus'),
  '曲目。開著時，你替隊友分擔感載改成全額承受。關掉或換掉這首歌的時候，把你目前的感載一次灌給一個敵人（最多 20 點，深檔以上最多 30 點），你的感載歸零並疊一層餘韻；這一下每場一次。', 'done',
  'song；link_full（全額分擔）；stance_picks.off（required）關掉時選一個敵人（K16）；do_off 用 branch { once } 包 link.dump（灌 max 20、深檔 30，歸零、餘韻 +1；每場一次）',
  { use: { net: { ap: 1 } }, net: { song: true, link_full: true, stance_picks: { off: [{ key: 'foe', label: '灌給誰', kind: 'foe', required: true }] }, do_off: [{ op: 'branch', once: 'swan_song', do: [{ op: 'link.dump', who: 'pick:foe', max: 20, deep_max: 30 }] }] } })

T.skill(s('ill_take_it'), '我來擋！', 4, 'front', 'reaction', 2, 5, s('one_line'),
  '同步中的隊友要被釘住時，你替他擋，那一次釘住的檢定 −5。（內海每場 1）', 'done', '反應 checked：同步中的隊友被釘住（trigger who linked、if pin）時，釘住的檢定 DC +5（react.dc 5，等於釘的人的檢定 −5，K9）；取代原本的「直接擋下」',
  { use: { net: { ap: 0, per_fight: 1 } }, net: { trigger: { on: 'checked', who: 'linked', if: 'pin' }, react: { dc: 5 } } })

T.gap(s('dome'), '巨蛋', 4, 'front', 'active', 2, 8, s('concert'), { use: { per_fight: 1 } })

T.skill(s('rest_a_bit'), '休息一下下', 4, 'back', 'active', 2, 4, s('swan_song'),
  '一名同步中的隊友排掉 8 點感載，並消一層餘韻。', 'done', '目標帶 linked；vent 8、afterglow −1',
  { use: { net: { ap: 2, ram: 1 } }, net: { target: 'ally', needs: LINKED, do: [{ op: 'vent', amount: 8 }, { op: 'afterglow', amount: -1 }] } })

T.gap(s('center'), 'C 位是我的', 4, 'back', 'passive', 5, 2.5, s('ill_take_it'))

// ================================ 5 階 ================================
T.skill(s('graduation'), '畢業公演', 5, 'front', 'active', 3, 10, s('dome'),
  '同步中的隊友各排掉 8 點感載，下一次攻擊的傷害骰多 1 顆。（內海 2 行，每場 1）', 'approx', '新效果 link.each：每個同步中的隊友 vent 8、掛 buff 傷害骰 +1 到我的下個回合開始（「下一次」攻擊沒有）',
  {
    use: { net: { ap: 2, per_fight: 1 } },
    net: { target: 'none', do: [{ op: 'link.each', do: [{ op: 'vent', amount: 8 }, buff('graduation', '畢業公演', { who: 'target', until: 'source_turn_start', mods: [{ kind: 'dice', value: 1 }] })] }] },
  })

T.skill(s('for_you'), '為你而唱', 5, 'front', 'active', 3, 10, s('ill_take_it'),
  '終極（支援）。同步中的隊友各消一層餘韻、排掉 8 點感載；到你的下個回合為止，他們不會被釘住。（內海 2 行，每場 1）', 'done', 'link.each：afterglow −1、vent 8、buff 新修正 no_pin（out.before 擋下釘住）到我的下個回合開始',
  {
    use: { net: { ap: 2, per_fight: 1 } },
    net: { target: 'none', do: [{ op: 'link.each', do: [{ op: 'afterglow', amount: -1 }, { op: 'vent', amount: 8 }, buff('for_you', '為你而唱', { who: 'target', until: 'source_turn_start', mods: [{ kind: 'no_pin', value: 1 }] })] }] },
  })

T.skill(s('all_sync'), '全員同步', 5, 'front', 'stance', 3, 3.5, s('swan_song'),
  '終極（改變規則），曲目。開著時，同步中的隊友套用你現在的同步檔位，照同步原則的四檔。隊友不看自己的同步基本功與敏感度，也不能自己換檔，跟著你換。全檔多回的那 1 點行動點，是本樹唯一會改到每回合回復行動點的效果。', 'approx',
  'song＋link_gear：隊友的命中與檢定、受到的感載、每回合行動點，用「偶像那一檔 − 他自己那一檔」的差補成偶像的檔位；「全檔過載沉溺 +2」沒補、「不能自己換檔」沒擋、不看自己的敏感度沒做',
  { use: { net: { ap: 1 } }, net: { song: true, link_gear: true } })

T.gap(s('legend'), '傳說', 5, 'back', 'passive', 6, 3, s('graduation'))

T.skill(s('dont_go'), '大家不要走', 5, 'back', 'reaction', 3, 11, s('for_you'),
  '你過載時，同步不斷開、被接上的隊友不吃脫鉤衝擊，而且你不閃斷（RAM 不歸零）。（每場 1）', 'done', '反應 overload／self：react.keep_link ＋ flash { ram: before, end }',
  { use: { net: { ap: 0, per_fight: 1 } }, net: { trigger: { on: 'overload', who: 'self' }, react: { keep_link: true, flash: { ram: 'before', end: true } } } })

export const IDOL: Tree = { path: T.path, abilities: T.abilities, notes: T.notes }

// ================================================================================================================================
// 輿論欄（M5-skill-opinion-a）：逐條照 SKILL_TREES「偶像：應援」的輿論欄與「預備與日常」寫成技能的 opinion 欄（做法同 streamer.ts：IDOL 一個字不動，輿論欄疊在 withOpinion 合出來的樹上）。
// 人氣門檻用 need：{ kind: 'popularity', key: '$actor', min }（'$actor' 換成用招的人；人氣是照人的量表，M5-idol 定義，測試用替身）。
// ================================================================================================================================

const O = (text: string, status: Status, note: string, opinion: Rec | null, more: { use?: Rec; daily?: Rec } = {}): OpinionSkill => ({ text, status, note, opinion, ...more })
const NONE = (text = '—'): OpinionSkill => O(text, 'done', '輿論欄沒有效果（opinion: null）', null)
const popAt = (min: number): Rec => ({ kind: 'popularity', key: '$actor', min })
const POP = (n: number): Rec => ({ kind: 'out', effect: { kind: 'popularity', key: '$actor', amount: n } })

/** 技能 id → 輿論欄。 */
export const IDOL_OPINION: Record<string, OpinionSkill> = {
  [CH]: O('坐上編輯台時，每回合的編輯點是 2＋應援的樹階的一半（無條件進位），照 OPINION 4.3b。能用本樹的輿論技能；本樹寫著人氣門檻的技能，看的是 MEDIA 9.2 節的人氣。', 'done',
    '編輯點由 opinion 讀路數（desk.ts）；能用輿論技能就是裝著；人氣門檻用 need 寫在各技能上；沒有要寫的機制（opinion: null）', null),
  [s('march')]: NONE(),
  [s('stance')]: O('風向 +2。這一場之後對手每用一次反爆料，你的人氣 −1（說錯話的代價）。', 'done',
    'wind 2；mark speak_out（scope: war，記到整場結束）＋ 反應 on foe.counter（if_mark，不限次數）→ out 人氣 −1（key 是 $actor：用表態的那個偶像）',
    { effects: [{ kind: 'wind', amount: 2 }, { kind: 'mark', key: 'speak_out', scope: 'war' }], reacts: [{ on: 'foe.counter', if_mark: 'speak_out', effects: [POP(-1)] }] }, { use: { edit: 1 } }),
  [s('support')]: O('親衛隊替你造勢，聲量 +2；人氣 40 以上改成聲量 +3。', 'done',
    'voice 2；再一筆 voice 1 帶 need（人氣 40 以上，$actor）：效果自己帶條件，條件成立才做', { effects: [{ kind: 'voice', amount: 2 }, { kind: 'voice', amount: 1, need: popAt(40) }] }, { use: { edit: 1 } }),
  [s('lullaby')]: NONE(),
  [s('im_ok')]: NONE(),
  [s('handshake')]: O('—（日常，見「預備與日常」：半天辦一場握手會，入口是 M5-idol）', 'done', 'daily { kind: handshake }：條件 ability { daily: handshake } 對裝著的人成立；握手會的效果由 idol 與 channel 接', null, { daily: { kind: 'handshake' } }),
  [s('encore')]: NONE(),
  [s('rally')]: O('親衛隊上場，一次替你的兩格設防，這回合對手不能搶。每次動員擲一次 d20，擲出 1～2 是親衛隊做過頭：你對目標勢力的敵對值 +1。', 'done',
    'guard 兩格（分數最高的兩格）；roll d20 dc 3：沒過（擲出 1～2）→ out 敵對值 +1（對手的勢力）',
    { effects: [{ kind: 'guard', cells: 2 }, { kind: 'roll', skill: 'd20', dc: 3, pass: [], fail: [{ kind: 'out', effect: { kind: 'hostility', key: '$foe_faction', amount: 1 } }] }] }, { use: { edit: 1 } }),
  [s('sing_to_me')]: O('聲量 +2，風向 +1。', 'done', 'voice 2、wind 1', { effects: [{ kind: 'voice', amount: 2 }, { kind: 'wind', amount: 1 }] }, { use: { edit: 1 } }),
  [s('soothe')]: NONE(),
  [s('everyone_here')]: O('開場手牌 +1。你設防的格子在設防結束後的下一回合，對手搶它的防守再 +1。', 'done',
    'open_hand 1；def_after_guard 1（這一格上一回合設過防：guard 記的回合數等於現在的回合數 −1，對手搶它的防守 +1）', { mods: [{ kind: 'open_hand', amount: 1 }, { kind: 'def_after_guard', amount: 1 }] }),
  [s('chorus')]: NONE(),
  [s('one_line')]: O('每回合你第一次讓風向往你這邊推時，多推 1。表態害你掉的人氣減半（無條件捨去）。', 'done',
    'wind_first 1；out_half { what: popularity }（戰役外記的人氣損失減半，無條件捨去；表態的人氣損失 1 減半是 0）', { mods: [{ kind: 'wind_first', amount: 1 }, { kind: 'out_half', what: 'popularity' }] }),
  [s('summon')]: O('聲量 +4，風向 +1，並替你的一格設防。', 'done', 'need 人氣 40 以上（$actor）；voice 4、wind 1、guard 1 格（分數最高的一格）；每場 1',
    { need: popAt(40), effects: [{ kind: 'voice', amount: 4 }, { kind: 'wind', amount: 1 }, { kind: 'guard', cells: 1 }] }, { use: { edit: 1, per_war: 1 } }),
  [s('concert')]: O('應援圈，以及和它相鄰的帶子街與夜鶯直播，凡是你的格子這回合都設防；聲量 +1。', 'done', 'guard [應援圈、帶子街、夜鶯直播]（只對你的格子）、voice 1；每回合 1',
    { effects: [{ kind: 'guard', cells: ['fanclub', 'tape', 'nightingale'] }, { kind: 'voice', amount: 1 }] }, { use: { edit: 2, per_turn: 1 } }),
  [s('sing_out')]: O('—（日常，見「預備與日常」：花一個時段與一支片，把片唱成歌發布，入口是 M5-idol）', 'done', 'daily { kind: sing }：條件 ability { daily: sing } 對裝著的人成立；唱出來的效果由 idol 接', null, { daily: { kind: 'sing' } }),
  [s('swan_song')]: NONE(),
  [s('ill_take_it')]: O('對手要搶你的格子時，那一次佔領無效（對手不扣聲量），而且風向 +1。', 'done', '反應 on foe.capture：negate、wind 1；從沒用完的編輯點扣 1（結束回合時預留），每回合 1',
    { on: 'foe.capture', effects: [{ kind: 'negate' }, { kind: 'wind', amount: 1 }] }, { use: { edit: 1, per_turn: 1 } }),
  [s('dome')]: O('一場大公演。帶子街、應援圈、夜鶯直播三格裡沒人的，你直接佔下（不必相鄰、不花聲量）；是對手的，那一格這回合的防守當作 0。', 'done', 'need 人氣 60 以上（$actor）；take [帶子街、應援圈、夜鶯直播] if empty、foe_def_zero；每場 1',
    { need: popAt(60), effects: [{ kind: 'take', cells: ['tape', 'fanclub', 'nightingale'], if: 'empty', foe_def_zero: true }] }, { use: { edit: 3, per_war: 1 } }),
  [s('rest_a_bit')]: NONE(),
  [s('center')]: O('對手搶你的格子時，防守 +1。每場第一次被下架丟掉手牌時，抽 1 張。', 'done',
    'def_own 1；反應 on foe.takedown_done（每場 1）：draw 1（觸發點在那張牌丟掉「之後」）', { mods: [{ kind: 'def_own', amount: 1 }], reacts: [{ on: 'foe.takedown_done', limit: { per: 'war', n: 1 }, effects: [{ kind: 'draw', n: 1 }] }] }),
  [s('graduation')]: O('終極（進攻）。聲量 +6，風向 +2，這回合多佔兩格（照付聲量）。', 'done', 'voice 6、wind 2、capture_extra 2；每場 1',
    { effects: [{ kind: 'voice', amount: 6 }, { kind: 'wind', amount: 2 }, { kind: 'capture_extra', n: 2 }] }, { use: { edit: 3, per_war: 1 } }),
  [s('for_you')]: O('你所有的格子這回合與下一回合都設防；風向 +2。', 'done', 'guard all（兩個回合）、wind 2；每場 1', { effects: [{ kind: 'guard', cells: 'all', rounds: 2 }, { kind: 'wind', amount: 2 }] }, { use: { edit: 2, per_war: 1 } }),
  [s('all_sync')]: NONE(),
  [s('legend')]: O('編輯點的上限 +1；開場手牌 +1。', 'done', 'ep_cap 1（SKILL_TREES 補充規則第 4 條：這棵樹唯一提高編輯點上限的被動）、open_hand 1', { mods: [{ kind: 'ep_cap', amount: 1 }, { kind: 'open_hand', amount: 1 }] }),
  [s('dont_go')]: O('你的格子被對手搶走的那一刻，親衛隊立刻搶回來，那一格回到你手上。', 'done', '反應 on cell.lost：retake；每場 1', { on: 'cell.lost', effects: [{ kind: 'retake' }] }, { use: { per_war: 1 } }),
}

/** 共鳴：第 1、3、5 階只在內海生效。 */
export const IDOL_RESONANCE: Array<{ text: string; status: Status; opinion: Rec | null }> = [
  { text: '每場內海戰鬥第一次用應援接上隊友時，不花行動點。', status: 'done', opinion: null },
  { text: '每場輿論戰第一次佔應援圈時，防守 −1（最少 0）。', status: 'done', opinion: { mods: [{ kind: 'def_cell', cell: 'fanclub', amount: -1, once: true }] } },
  { text: '感載上限 +4。', status: 'done', opinion: null },
  { text: '輿論戰的開場手牌 +1。', status: 'done', opinion: { mods: [{ kind: 'open_hand', amount: 1 }] } },
  { text: '同步檔位的上限 +1 級（照 CORE_RULES 第 5 節，最高是全檔）。', status: 'done', opinion: null },
]
