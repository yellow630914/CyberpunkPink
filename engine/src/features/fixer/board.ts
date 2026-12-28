// L6 功能 fixer 的第一拍：中間人手上的委託、簡報、怎麼付、那一輪交涉、接案、放棄。
// 規格：FIXER 第 2 節①；COMMISSIONS 4 節最後兩條；LIFE 1.1 節；UI 7.1 節；dev/adr/0016 G18；dev/work/M2-fixer.md。
//
// 每個入口都是純函式：讀狀態、回傳報告草稿或畫面要的資料；不成立丟 ActionBlocked（原因是給玩家看的完整句子，一條一個條件）。

import type { Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, DEGREE_NAME, REPORT_SELF, clone, formatAmount, gridHere, inFacilityRoom, isRecord, meterOf, toMinutes } from '../../core'
import type { Degree, FixerEntry, FixerRules, Job, Offer, PayKind, Rating, RewardExtra, TableEntry, UnknownItem } from './model'
import { CAT_NAME, GEN_FORM, HOSTILITY_TIER_BOUNTY, PITCH_SLOT, abandonRepOf, KIND, PAY_KINDS, PAY_NAME, factionName, favorSizeOf, fixerRules, gradeOf, hostilityAtLeast, jobsOf, offerProblems, readFixer, repBlock, rollBest, stageCount, tableOf } from './model'
import { splitOf } from './pay'
import { repChanges } from './rep'
import { atShopOf, presenceHoursText, shopClosedReason, shopHoursText } from './shop'

declare module '../../core' {
  interface HookMap {
    /**
     * 這個中間人今天有哪些委託（FIXER 第 2 節①）。委託的生成（M2-commission-gen）與之後的特殊任務回答；回傳的 Offer 要有 id、commission、title、brief、reward、unknowns。
     * fixer 是中間人的內容（id、npc、district、kinds、cut……），day 是現在的日子（state.time.day）。同一天問幾次要回答一樣的東西。
     */
    'fixer.offers': [{ state: GameState; fixer: FixerEntry; day: number }, Offer[] | void]
    /**
     * 報酬欄要不要多一樣東西、結算時要不要多給一樣（FIXER 第 2 節①「報酬的另一種類型」；dev/work/M4-part-sources.md）。
     * phase 'offer'：fixer 的生成每生成一件委託問一次（state 是亂數游標固定在 0 的那一份，seed 是那一件的種子，同一天問幾次都一樣）；
     *   回答 { by, label, cash_pct?, effects }：label 寫進簡報的報酬欄、報酬先乘 cash_pct（0～1）、effects 在結算時用內建的來源跑。經 fixer.offers 由別的功能給的委託不問。
     * phase 'payout'：做完（不含失敗與撤退）而且這件委託的報酬欄沒有多的東西時問一次，帶這一趟的評價；回答的 effects 照跑、不扣現金、不受付法與抽成影響（cash_pct 不看）。
     * 第一個回答的算，其餘不看；格式不合的略過。commission 是委託的摘要：id、kind（委託類型）、grade（1～5）、employer（委託人的勢力，沒寫就沒有）、reward（現金報酬；phase offer 才帶，乘 cash_pct 之前的；M7-economy-gaps）。
     */
    'fixer.reward': [
      { state: GameState; phase: 'offer' | 'payout'; fixer: string; commission: { id: string; kind?: string; grade: number; employer?: string; reward?: number }; seed: string; rating?: Rating },
      RewardExtra | void,
    ]
  }
}

const SIZE_NAME = { small: '小', mid: '中' } as const

function draft(state: GameState, action: string, result: string, summary: string, changes: Change[], extra: Partial<ReportDraft> = {}): ReportDraft {
  return {
    kind: 'gig', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [], timeline: [], changes,
    outcome: { result, summary }, ...extra,
  }
}
export { draft as fixerDraft }

export function fixerEntry(k: Pick<Kernel, 'content'>, id: string): FixerEntry {
  const f = k.content.get<FixerEntry>(KIND, id)
  if (!f) throw new ActionBlocked(`沒有 ${id} 這位中間人。`)
  return f
}

// ---- 簡報 ----

export const FACE_NAME: Record<string, string> = { meat: '現實', net: '內海', opinion: '輿論' }
const MAIN_TEXT: Record<string, string> = { meat: '這是一件要動手的委託。', net: '這是一件要進內海的委託。', opinion: '這是一件要打輿論戰的委託。' }
/** 主面的第二句提示（M5-fixer-opinion）：輿論戰開打前可以把手上的素材與片帶進去當牌 */
const MAIN_HINT: Record<string, string> = { opinion: '輿論戰開打前，可以帶素材或片進去，它們會變成牌庫裡的牌。' }

export interface BriefStageRow {
  n: number
  name: string
  /** 最後一個階段（主面，決定性的一步）：一定看得到 */
  last: boolean
  /** 看得到可選的面嗎（最後一個階段、或「階段」類的未知揭開了） */
  known: boolean
  /** 可選的面（id）；不知道是 null（畫面寫「？」） */
  faces: string[] | null
}

export interface BriefView {
  title: string
  brief: string
  grade: number
  scale: string | null
  stages: number
  target_faction: string | null
  target_name: string | null
  district: string | null
  main: string | null
  main_name: string | null
  /** 「這是一件要動手的委託」 */
  main_text: string | null
  /** 主面的提示：主面是輿論時寫「可以帶素材或片進去」；其他主面是 null */
  main_hint: string | null
  conditions: string[]
  rows: BriefStageRow[]
  /** 報酬欄多的那一句（有才有；現金只剩 cash_pct 那一部分，報酬數字已經是乘過的） */
  extra_label?: string
}

/** 簡報（UI 7.1 節）：只看得到最後一個階段，其餘階段在「階段」類的未知揭開之前是問號。revealedStages 是揭開了的階段（1 起算）。 */
export function briefOf(k: Pick<Kernel, 'content'>, offer: Pick<Offer, 'title' | 'brief' | 'commission'> & { extra?: RewardExtra }, revealedStages: readonly number[] = []): BriefView {
  const c = offer.commission
  const total = stageCount(c)
  const rows: BriefStageRow[] = c.stages.map((st, i) => {
    const n = i + 1
    const last = n === total
    const known = last || revealedStages.includes(n)
    return { n, name: st.name ?? `第 ${n} 階段`, last, known, faces: known ? Object.keys(st.faces) : null }
  })
  const target = typeof c.target_faction === 'string' && c.target_faction !== 'none' ? c.target_faction : null
  const main = typeof c.main === 'string' ? c.main : null
  return {
    title: offer.title, brief: offer.brief, grade: gradeOf(c), scale: typeof c.scale === 'string' ? c.scale : null, stages: total,
    target_faction: target, target_name: target ? factionName(k, target) : null, district: typeof c.district === 'string' ? c.district : null,
    main, main_name: main ? (FACE_NAME[main] ?? main) : null, main_text: main ? (MAIN_TEXT[main] ?? null) : null, main_hint: main ? (MAIN_HINT[main] ?? null) : null,
    conditions: Array.isArray(c.conditions) ? [...c.conditions] : [], rows,
    ...(offer.extra ? { extra_label: offer.extra.label } : {}),
  }
}

/** 揭開了的「階段」類未知對到哪幾個階段（簡報用）。 */
export function revealedStages(job: Pick<Job, 'unknowns' | 'revealed'>): number[] {
  const out: number[] = []
  for (const u of job.unknowns) if (job.revealed.includes(u.id) && typeof (u.reveal as { stage?: number }).stage === 'number') out.push((u.reveal as { stage: number }).stage)
  return out
}

// ---- 怎麼付 ----

export interface PayOption {
  id: PayKind
  name: string
  /** 用哪種錢 */
  wallet: 'cash' | 'cred'
  /** 照這種付法付多少（報酬是現在談好的；還沒扣抽成、出場費與分紅） */
  amount: number
  /** 主角估計實拿多少：照現在的隊伍、評價 B 分帳（pay.ts 的 splitOf，和入帳同一個算法）；報酬不夠付出場費、要自己補時是負數 */
  net: number
  /** 換人情：多一個人情 */
  favor?: { size: 'small' | 'mid'; who: string }
  /** 匯進帳戶：入帳時目標勢力的敵對值加多少（有人註冊 hostility 才有） */
  hostility?: { faction: string; amount: number }
  /** 代價（給玩家看的完整句子） */
  cost: string
  /** 選不了的原因；選得了是 null */
  block: string | null
}

/**
 * 三種付法各自付多少、代價是什麼（FIXER 第 2 節①的表）。沒有人註冊那一種付法要的效果就不列
 * （匯進帳戶要 cred、換人情要 owed_to_pc；人情的功能沒裝時只有現金與帳戶）。
 */
export function payOptions(k: Kernel, offer: Pick<Offer, 'commission' | 'reward'>, npc: string, rules: FixerRules = fixerRules(k)): Array<Omit<PayOption, 'net'>> {
  const reward = offer.reward
  const out: Array<Omit<PayOption, 'net'>> = []
  if (k.effects.has('cash')) {
    out.push({ id: 'cash', name: PAY_NAME.cash, wallet: 'cash', amount: reward, cost: '查不到；要付帳戶的帳單得先洗錢。', block: null })
  }
  if (k.effects.has('cred')) {
    const target = typeof offer.commission.target_faction === 'string' && offer.commission.target_faction !== 'none' ? offer.commission.target_faction : null
    const hostile = target !== null && rules.hostility_cred > 0 && k.effects.has('hostility')
    out.push({
      id: 'cred', name: PAY_NAME.cred, wallet: 'cred', amount: Math.round(reward * rules.pay_cred),
      ...(hostile ? { hostility: { faction: target!, amount: rules.hostility_cred } } : {}),
      cost: hostile ? `留下紀錄：這是一筆髒交易，${factionName(k, target!)}的敵對值入帳時 +${rules.hostility_cred}。` : '留下紀錄：這是一筆髒交易。', block: null,
    })
  }
  if (k.effects.has('owed_to_pc')) {
    const size = favorSizeOf(offer.commission)
    out.push({
      id: 'favor', name: PAY_NAME.favor, wallet: 'cash', amount: Math.round(reward * rules.pay_favor), favor: { size, who: npc },
      cost: `多一個${SIZE_NAME[size]}人情，記在中間人名下；換成人情的部分中間人不抽成。`, block: null,
    })
  }
  return out
}

// ---- 這位中間人今天的委託 ----

/** 主面是內海的委託給畫面的提醒（M3-fixer-net）。 */
export interface NetNote {
  /** 一句話：這件委託的最後一步一定在網內做 */
  text: string
  /** 「要有甲板」的提醒：隊上沒有人有甲板（衍生數值 deck_grade 都是 0）才有；沒有人定義 deck_grade（甲板的功能沒裝）時不看，是 null */
  deck_warn: string | null
}

export interface BoardRow {
  id: string
  fixer: string
  /** 報酬已經是交涉之後的 */
  offer: Offer
  /** 門檻（委託自己的與中間人的取大；沒有是 0） */
  min_rep: number
  /** 接不了的原因；接得了是 null */
  block: string | null
  /** 交涉過沒有、結果 */
  haggled: Degree | null
  /** 不能再談的原因；還能談是 null */
  haggle_block: string | null
  brief: BriefView
  pay: PayOption[]
  /** 主面是內海才有；其餘是 null */
  net: NetNote | null
  /** 報酬欄多的那一句（有才有） */
  extra_label?: string
}

export interface BoardView {
  fixer: string
  name: string
  /** 代名詞（他／她；查不到性別是「對方」）：畫面寫到這位中間人時用 */
  pronoun: string
  /** 肯不肯見你（信譽不夠就不肯，沒有委託可以看） */
  open: boolean
  reason: string | null
  rep: number
  offers: BoardRow[]
  /** 掛點回傳的委託格式不對、或 id 重複而被略過的（一條一句） */
  problems: string[]
}

/** 掛點的原始回答（還沒扣掉接走的、被收回去的）：格式不對的略過並記下原因，同一個 id 只留第一個，每一件蓋上中間人的 id。 */
export function rawOffers(k: Kernel, state: GameState, fixer: FixerEntry): { offers: Offer[]; problems: string[] } {
  const offers: Offer[] = []
  const problems: string[] = []
  const seen = new Set<string>()
  for (const h of k.hooks.run('fixer.offers', { state, fixer: clone(fixer), day: state.time.day })) {
    const list = Array.isArray(h.result) ? h.result : []
    list.forEach((o, i) => {
      const bad = offerProblems(o)
      const label = `${h.owner} 的第 ${i + 1} 件委託`
      if (bad.length > 0) return void problems.push(`${label}：${bad.join('；')}`)
      if (seen.has(o.id)) return void problems.push(`${label}：id ${o.id} 重複，只留第一個`)
      seen.add(o.id)
      offers.push({ ...clone(o), fixer: fixer.id })
    })
  }
  return { offers, problems }
}

/** 主面是內海的委託的提醒：沒有甲板的話，這件委託最後一步做不了。 */
export function netNoteOf(k: Pick<Kernel, 'stats'>, state: GameState, commission: Pick<Offer['commission'], 'main'>): NetNote | null {
  if (commission.main !== 'net') return null
  const party = state.party.filter((id) => !!state.actors[id])
  const ids = party.length > 0 ? party : state.pc ? [state.pc] : []
  const noDeck = k.stats.hasStat('deck_grade') && ids.every((id) => k.stats.stat(state, id, 'deck_grade') <= 0)
  return {
    text: '主面是內海：最後一個階段一定要潛進網內做完，前面的階段可以走現實或內海。',
    deck_warn: noDeck ? '隊上現在沒有人有甲板：要先弄到一副甲板，才潛得進網內。' : null,
  }
}

/** 主角照這種付法估計實拿多少（PayOption.net）。 */
function netOf(k: Kernel, state: GameState, fixer: FixerEntry, offer: Offer, pay: PayKind): number {
  const job = { id: offer.id, fixer: fixer.id, npc: fixer.npc, commission: offer.commission, terms: { reward: offer.reward, pay, cut: fixer.cut }, aux: {} } as unknown as Job
  return splitOf(k, state, job).pc_net
}

function rowOf(k: Kernel, state: GameState, fixer: FixerEntry, offer: Offer, entry: TableEntry | undefined, rep: number, rules: FixerRules): BoardRow {
  const min = Math.max(offer.min_rep ?? 0, fixer.min_rep ?? 0)
  const shown: Offer = { ...offer, reward: entry?.reward ?? offer.reward }
  const haggled = entry?.haggle ?? null
  const block = repBlock(rep, min, '接得到這件委託')
  return {
    id: offer.id, fixer: fixer.id, offer: shown, min_rep: min, block, haggled,
    haggle_block: haggled ? '這件委託已經談過一輪了。' : block,
    brief: briefOf(k, shown), pay: payOptions(k, shown, fixer.npc, rules).map((p) => ({ ...p, net: netOf(k, state, fixer, shown, p.id) })), net: netNoteOf(k, state, offer.commission),
    ...(offer.extra ? { extra_label: offer.extra.label } : {}),
  }
}

/**
 * 這位中間人今天的委託：問掛點拿（同一天問幾次都一樣），扣掉已經接走的與今天被收回去的；信譽不夠的列出來並帶門檻（block）。
 * 簡報只看得到最後一個階段。
 */
/** 這位中間人現在肯不肯見你：街頭信譽不到 min_rep、後台勢力對你的敵對值到了「懸賞」（FACTIONS 6.1 節）。肯是 null。不生成委託、唯讀。 */
export function fixerGate(k: Kernel, state: GameState, fixer: FixerEntry): string | null {
  const name = fixer.name ?? fixer.id
  const gate = repBlock(meterOf(k, state, 'rep'), fixer.min_rep, `肯見你（${name}）`)
  if (gate) return gate
  if (fixer.backer !== undefined && hostilityAtLeast(k, state, fixer.backer, HOSTILITY_TIER_BOUNTY)) {
    return `${factionName(k, fixer.backer)}懸賞要你，它罩的中間人（${name}）不肯接你的案子。`
  }
  return null
}

const PRONOUN: Readonly<Record<string, string>> = { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' }
/** 這位中間人的代名詞：照人物的性別（狀態裡的人優先，沒見過的看內容）；查不到是「對方」。 */
export function fixerPronoun(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, fixer: Pick<FixerEntry, 'npc'>): string {
  const g = state.actors[fixer.npc]?.gender ?? (k.content.hasKind('npc') ? k.content.get<ContentEntry & { gender?: unknown }>('npc', fixer.npc)?.gender : undefined)
  return PRONOUN[String(g ?? '')] ?? '對方'
}

/**
 * 中間人本人不在店裡（D17；SITES 17.4）：只有主角就站在她自己的店裡（設施的小地圖）才看，站在別人的店裡不看；npc_here 沒人註冊（fixer 不 import npcs）、沒寫 npc 時不看。在是 null。不在是「<名字>現在不在店裡（營業時間：…）。」（店現在沒開、而且資料有營業時間才寫營業時間；店開著就寫她平常在店的時段，查不到就不加括號；0ji、0ll-D）。
 * 她在店裡、主角站在同一間店的另一層：「<名字>在這棟樓的另一層（<那一層的名字>）。」（fix-v016 S2）。
 */
export function fixerAway(k: Kernel, state: GameState, fixer: FixerEntry): string | null {
  if (!inFacilityRoom(k, state) || !atShopOf(k, state, fixer) || fixer.npc === '' || !k.conditions.kinds().includes('npc_here')) return null
  const here = (s: GameState): boolean => k.conditions.test({ kind: 'npc_here', npc: fixer.npc }, { state: s, stats: k.stats, timeRules: k.timeRules })
  if (here(state)) return null
  // 好幾層的店，人都在第一張圖（SITES 17.4）：主角上了樓，她其實還在店裡——換成站在那一層問一次，在就寫在另一層，不寫「不在店裡」（長局 L10 海棠樓）
  const at = gridHere(k, state)
  const first = at?.map.sheets[0]
  if (at && first && first.id !== at.at.sheet) {
    const [x, y] = first.cells?.[0]?.at ?? [0, 0]
    if (here({ ...state, maps: { ...state.maps, at: { ...at.at, sheet: first.id, x, y } } })) return `${fixer.name ?? fixer.id}在這棟樓的另一層（${first.name ?? first.id}）。`
  }
  // 營業時間只在店現在沒開的時候寫（0ll-D：店開著、只是她本人不在，寫營業時間會讓人以為是時間不對）；
  // 店開著（含一直開）、只是她本人不在：寫她平常在店的時段，不然地圖寫「全天」、這裡又說不在，玩家不知道什麼時候來（0jn）
  const hours = shopClosedReason(k, state, fixer) ? shopHoursText(k, fixer) : null
  const presence = hours ? null : presenceHoursText(k, fixer)
  return `${fixer.name ?? fixer.id}現在不在店裡${hours ? `（營業時間：${hours}）` : presence ? `（${fixerPronoun(k, state, fixer)}平常在店裡的時間：${presence}）` : ''}。`
}

/** 站在這間設施上找得到的中間人（fixersHere）。 */
export interface FixerHere {
  id: string
  name: string
  npc: string
  /** 肯見你（fixerGate）；不肯時 reason 是原因 */
  open: boolean
  reason: string | null
}

/**
 * 現在站的這一間設施裡有哪幾位中間人（M7-engine-followups 第二輪第 4 項：中間人的店）：街區資料替這一間寫的 npc（block 的 facilities[標記].npc）
 * 就是中間人資料的 npc、而且中間人沒寫 block 或寫的就是這一塊。不站在設施上、這一間沒寫 npc、沒有街區這個內容種類是空陣列。
 * 照中間人資料的順序；不生成委託（要看今天的委託用 board）。唯讀。
 */
export function fixersHere(k: Kernel, state: GameState): FixerHere[] {
  const blockId = state.location.block
  const marker = state.location.facility
  if (!blockId || !marker || !k.content.hasKind(BLOCK_CONTENT)) return []
  const facilities = k.content.get<ContentEntry & { facilities?: unknown }>(BLOCK_CONTENT, blockId)?.facilities
  const npc = isRecord(facilities) && isRecord(facilities[marker]) ? (facilities[marker] as Record<string, unknown>).npc : undefined
  if (typeof npc !== 'string' || !npc) return []
  return k.content.list<FixerEntry>(KIND).filter((f) => f.npc === npc && (f.block === undefined || f.block === blockId)).map((f) => {
    const reason = fixerAway(k, state, f) ?? shopClosedReason(k, state, f) ?? fixerGate(k, state, f)
    return { id: f.id, name: f.name ?? f.id, npc, open: reason === null, reason }
  })
}

/** 街區的內容種類（world 定義；這裡只用字串讀，不 import world）。 */
const BLOCK_CONTENT = 'block'

export function board(k: Kernel, state: GameState, fixerId: string): BoardView {
  const fixer = fixerEntry(k, fixerId)
  const rep = meterOf(k, state, 'rep')
  const name = fixer.name ?? fixer.id
  const pronoun = fixerPronoun(k, state, fixer)
  // 肯不肯見你（信譽、後台勢力的懸賞）
  const gate = fixerAway(k, state, fixer) ?? shopClosedReason(k, state, fixer) ?? fixerGate(k, state, fixer)
  if (gate) return { fixer: fixer.id, name, pronoun, open: false, reason: gate, rep, offers: [], problems: [] }
  const { offers, problems } = rawOffers(k, state, fixer)
  const table = tableOf(state, fixer.id)
  const hand = new Set(jobsOf(state).map((j) => j.id))
  const rules = fixerRules(k)
  const rows = offers.filter((o) => !hand.has(o.id) && !table[o.id]?.banned).map((o) => rowOf(k, state, fixer, o, table[o.id], rep, rules))
  return { fixer: fixer.id, name, pronoun, open: true, reason: null, rep, offers: rows, problems }
}

/** 找今天桌上的一件委託（交涉、接案用）；找不到丟 ActionBlocked。 */
export function boardRow(k: Kernel, state: GameState, offer: Pick<Offer, 'id' | 'fixer'>): BoardRow {
  if (!offer.fixer) throw new ActionBlocked('這件委託沒有寫是哪位中間人給的。')
  const view = board(k, state, offer.fixer)
  if (!view.open) throw new ActionBlocked(view.reason!)
  const row = view.offers.find((r) => r.id === offer.id)
  if (!row) throw new ActionBlocked('這件委託現在不在這位中間人手上（已經接走、今天被收回去，或今天沒有這一件）。')
  return row
}

// ---- 那一輪交涉（G18） ----

const HAGGLE_SKILLS = ['negotiate']

/** 交涉擲骰的用途（同一件委託骰面一定一樣）。測試用它找骰面。 */
export const haggledPurpose = (fixer: string, offer: string): string => `fixer/${fixer}/${offer}/haggle`

/**
 * 接案前的那一輪交涉（0016 G18）：每件委託一次，對 13 ＋ 等級；成功報酬 +5%、大成功 +10%、大失敗這位中間人今天不再給這一件。
 * 結果記在中間人今天的桌面上，接案時照現在的報酬談。
 */
export function haggle(k: Kernel, state: GameState, offer: Pick<Offer, 'id' | 'fixer'>): ReportDraft {
  const row = boardRow(k, state, offer)
  if (row.block) throw new ActionBlocked(row.block)
  if (row.haggled) throw new ActionBlocked(row.haggle_block!)
  const rules = fixerRules(k)
  const fixer = fixerEntry(k, row.fixer)
  const base = (rawOffers(k, state, fixer).offers.find((o) => o.id === row.id) ?? row.offer).reward
  const dc = rules.haggle_dc_base + gradeOf(row.offer.commission)
  const r = rollBest(k, state, HAGGLE_SKILLS, dc, haggledPurpose(fixer.id, row.id), ['fixer', 'haggle'])
  const degree = r.roll.degree
  const raise = degree === 'critical' ? rules.haggle_critical : degree === 'success' ? rules.haggle_success : 0
  const reward = Math.round(base * (1 + raise))
  const patch: TableEntry = { haggle: degree, ...(raise > 0 ? { reward } : {}), ...(degree === 'fumble' ? { banned: true as const } : {}) }
  const lines: string[] = [
    degree === 'critical' ? `談得很漂亮，報酬加了一成：${formatAmount(base)} → ${formatAmount(reward)}。`
      : degree === 'success' ? `談成了，報酬多了一點：${formatAmount(base)} → ${formatAmount(reward)}。`
        : degree === 'fail' ? '沒談動，報酬照原來的。這件委託已經談過一輪了。'
          : `你惹毛了${fixer.name ?? fixer.id}，${fixerPronoun(k, state, fixer)}今天不會再給你這一件。`,
  ]
  return draft(state, 'fixer.haggle', degree, `和${fixer.name ?? fixer.id}談「${row.offer.title}」的報酬：${DEGREE_NAME[degree]}。`, [
    { op: 'rng', advance: 1 },
    { op: 'fixer.table', fixer: fixer.id, day: state.time.day, offer: row.id, patch },
  ], {
    timeline: [{
      layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), tag: 'fixer.haggle', roll: r.roll, data: { skill: r.skill, dc },
      text: `交涉（${k.stats.skillName(r.skill)}）：${DEGREE_NAME[degree]}（骰 ${r.roll.natural}，合計 ${r.roll.total}，對 DC ${dc}）`,
    }],
    narration: { results: lines },
  })
}

// ---- 接案 ----

export interface AcceptOpts {
  pay: PayKind
  /**
   * AI 寫的委託內容（Game.readForm('commission_gen', ...) 拿到的值；M7-ai-wiring-a）：標題、簡報、各階段的名字與一句說明。
   * 沒帶（undefined、null）照模板；帶了就再用 k.forms.check 驗一次，不合格也照模板接（不丟錯）。只換字，報酬、付法、抽成、未知、詞條都不動。
   */
  gen?: unknown
}

/** 驗過的 gen：標題、簡報、每一段的名字與說明。沒帶、或過不了 commission_gen 這張表是 null。 */
function genOf(k: Kernel, state: GameState, row: BoardRow, gen: unknown): { title: string; brief: string; stages: Array<{ name: string; line: string }> } | null {
  if (gen === undefined || gen === null) return null
  const def = k.forms.get(GEN_FORM)
  if (!def) return null
  const c = k.forms.check(def, state, { fixer: row.fixer, offer: row.id }, gen)
  if (c.problems.length > 0) return null
  const out = c.out as { title: string; brief: string; stages: Array<{ name: string; line: string }> }
  return out
}

/** 接案：照選的付法記下條件（報酬、付法、抽成），把委託放進手上。報酬照現在談好的；信譽不夠、付法現在沒有都接不了。 */
export function accept(k: Kernel, state: GameState, offer: Pick<Offer, 'id' | 'fixer'>, opts: AcceptOpts): ReportDraft {
  const row = boardRow(k, state, offer)
  if (row.block) throw new ActionBlocked(row.block)
  if (!state.pc) throw new ActionBlocked('還沒有主角，接不了委託。')
  if (!(PAY_KINDS as readonly string[]).includes(opts?.pay)) throw new ActionBlocked(`付法只能是 ${PAY_KINDS.join('、')}。`)
  const option = row.pay.find((p) => p.id === opts.pay)
  if (!option) throw new ActionBlocked(`「${PAY_NAME[opts.pay]}」這種付法現在沒有開放。`)
  if (option.block) throw new ActionBlocked(option.block)
  const fixer = fixerEntry(k, row.fixer)
  const o = row.offer
  const g = genOf(k, state, row, opts.gen)
  const commission = clone(o.commission)
  const title = g ? g.title : o.title
  // 一件委託只有一個名字（0f2）：AI 寫的標題與階段的名字、一句說明都寫回手上的委託，副本裡看到的和委託單上的是同一個
  commission.name = title
  if (g) {
    commission.stages.forEach((st, i) => {
      const row = g.stages[i]
      if (!row) return
      st.name = row.name
      ;(st as { line?: string }).line = row.line
    })
  }
  // 事件開出的指名委託帶的 on_done（M7-small-5；dev/adr/0060 第五節）：跟著抄進手上的委託，做完入帳時跑
  const now = toMinutes(state.time)
  const pushed = (readFixer(state).pushed ?? []).find((p) => p.fixer === row.fixer && p.offer.id === o.id && p.until > now)
  const job: Omit<Job, 'seq'> = {
    id: o.id, fixer: fixer.id, npc: fixer.npc, title, brief: g ? g.brief : o.brief, commission, unknowns: clone(o.unknowns),
    ...(g ? { stage_lines: g.stages.map((s) => s.line) } : {}),
    terms: { reward: o.reward, pay: option.id, cut: fixer.cut, ...(o.extra ? { extra: clone(o.extra) } : {}) }, haggled: row.haggled, status: 'active', day: state.time.day,
    revealed: [], scouts: 0, alert_start: 0, trace_start: 0, log: [], aux: {}, bond_failed: [], borrow_n: 0, payout: null,
    ...(pushed?.on_done ? { on_done: clone(pushed.on_done) } : {}),
  }
  const lines = [`接了「${title}」：報酬 ${formatAmount(o.reward)}，${option.name} ${formatAmount(option.amount)}，扣掉抽成與分紅估計實拿 ${formatAmount(option.net)}${option.favor ? `，另外多一個${SIZE_NAME[option.favor.size]}人情` : ''}${o.extra ? `，另外有${o.extra.label}` : ''}。`, option.cost]
  return draft(state, 'fixer.accept', 'accepted', `接了「${title}」。`, [{ op: 'fixer.take', job, ...(fixer.npc ? { npc: fixer.npc } : {}) }], { narration: { results: lines }, texts: [{ slot: PITCH_SLOT, ref: REPORT_SELF }] })
}

/**
 * 放棄手上的一件委託（接了又不做）：從手上拿掉，這位中間人今天不再給這一件；街頭信譽：出發前 −2（fixer_rule.rep_abandon_early）、
 * 出發之後 −5（rep_abandon；出發過、撤退回來又放棄也算；LIFE 第 9 節「接了就做完」）。出發過沒有，看 Job.departed（fixer.go 記）。
 * 撤退（commission.retreat）不是放棄：那是回到進去之前，委託還在手上。
 */
export function drop(k: Kernel, state: GameState, jobId: string): ReportDraft {
  const job = jobsOf(state).find((j) => j.id === jobId)
  if (!job) throw new ActionBlocked(`手上沒有 ${jobId} 這件委託。`)
  if (job.status !== 'active') throw new ActionBlocked(`「${job.title}」已經${job.status === 'done' ? '做完' : '失敗'}了，沒有什麼好放棄的。`)
  const rep = repChanges(k, state, abandonRepOf(k, job))
  return draft(state, 'fixer.drop', 'dropped', `放棄了「${job.title}」。`, [
    { op: 'fixer.drop', id: job.id },
    { op: 'fixer.table', fixer: job.fixer, day: state.time.day, offer: job.id, patch: { banned: true } },
    ...rep.changes,
  ], { narration: { results: [`你把「${job.title}」還給了中間人。`, ...rep.lines] } })
}

/** 沒指名是哪一位時先看的中間人：這一區的，沒有就主角出身的那一位（出身的 ext.origin.fixer），再沒有就清單第一位；一位都沒有是空字串。 */
export function firstFixer(k: Pick<Kernel, 'content'>, state: GameState): string {
  const all = k.content.hasKind(KIND) ? k.content.list<FixerEntry>(KIND) : []
  const origin = state.pc ? state.actors[state.pc]?.ext.origin : undefined
  const from = isRecord(origin) ? origin.fixer : undefined
  return (all.find((f) => f.district === state.location.district) ?? all.find((f) => f.id === from) ?? all[0])?.id ?? ''
}

/** 一項未知給畫面看的一行：揭開了寫內容，沒揭開是問號。 */
export function unknownLine(u: UnknownItem, revealed: boolean): string {
  return `${CAT_NAME[u.cat]}：${revealed ? u.text : '？？？？'}`
}
