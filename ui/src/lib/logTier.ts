/**
 * 日誌分層（0ld；docs/log/DECISIONS.md 2026-12-19）：顯示時才算每一筆是第幾層，不存進報告、不改存檔。
 * 四層：1 大量流水、2 不重要、3 會自動寫正文（還沒寫好）、4 已經寫正文（含「正文是唯一結果」的機械句）。
 * 設定「日誌顯示到第幾層」（settings.logTier）是**最低要顯示的層**：1 = 全部（預設）、2 = 不看流水、3 = 只看會寫正文與已寫的、4 = 只看正文。
 * 「預設 = 現況」：預設 1 全顯示，而原本藏的那一份清單（LOG_HIDDEN_ACTIONS，走路、記帳、背景補字…）仍然永遠藏——它是系統記帳，不屬於任何一層，不受設定影響。
 * 純函式，不寫遊戲規則：預設層是依 action 查的顯示對照表；正文的狀態全讀引擎的 Game.textInfo。
 */
import type { LogArchiveEntry, Report } from '@engine/src'
import { logHidden } from './engineView'

export type LogTier = 1 | 2 | 3 | 4
export const LOG_TIERS: ReadonlyArray<{ id: LogTier; name: string; hint: string }> = [
  { id: 1, name: '全部', hint: '連大量流水（戰鬥每一拍、走進走出、搭車每一站）都顯示。' },
  { id: 2, name: '藏流水', hint: '藏大量流水，留下其他。' },
  { id: 3, name: '只看正文類', hint: '只留會寫正文（還沒寫好）與已經寫了正文的；不重要的和流水都藏。' },
  { id: 4, name: '只看正文', hint: '只留已經有正文的，以及不能藏的重要紀錄（帳單到期、契約警告、外派出事、倒帶、離隊、簽約解約等）。' },
]
export const LOG_TIER_DEFAULT: LogTier = 1

/** 設定讀進來的值夾回 1～4（不是數字用預設） */
export function normalizeLogTier(v: unknown): LogTier {
  const n = typeof v === 'number' ? Math.floor(v) : NaN
  return n >= 1 && n <= 4 ? (n as LogTier) : LOG_TIER_DEFAULT
}

/** 顯示用的設定：最低層，加上兩個影響分層的設定（AI 與正文開著嗎、交易寫正文嗎） */
export interface LogTierCfg {
  min: LogTier
  /** AI 開著、「寫正文」開著 */
  narrate: boolean
  /** 設定的 trade_text（交易寫不寫正文） */
  tradeText: boolean
}
export const LOG_TIER_CFG_DEFAULT: LogTierCfg = { min: LOG_TIER_DEFAULT, narrate: true, tradeText: true }

/**
 * 固定第 4 層（永遠顯示）：玩家不看就會錯過後果的、或是一段經歷的里程碑，而且本身不寫正文。
 * 使用者指定：bill.due、contract.warn／overdue、away.trouble、rewind、離隊、contract.sign／end、netrun.end、arena.result。
 * 另外判斷加入：save.repair（讀檔修了東西）、bill.notice／bill.settle（週帳單的提醒與結算：「帳單到期」實際寫出來的是這兩個）、contract.done（契約完成）、home.arrears（欠租）、roster.sunk、event.joe_leaves（也是離隊／身邊的人走了）。
 */
export const LOG_FIXED_TIER4: ReadonlySet<string> = new Set([
  'bill.due', 'bill.notice', 'bill.settle', 'contract.warn', 'contract.overdue', 'away.trouble', 'rewind', 'roster.leave', 'event.joe_leaves', 'roster.sunk',
  'contract.sign', 'contract.end', 'contract.done', 'netrun.end', 'arena.result', 'save.repair', 'home.arrears', 'bill.repay',
])

/** 預設層：完全相同的 action */
const EXACT: Readonly<Record<string, LogTier>> = {
  // 1 大量流水
  'battle.step': 1, 'battle.start': 1, 'grid.move': 1, 'home.stay': 1, 'guide.mark': 1, 'ui.time': 1, 'ui.money': 1, 'text.fill': 1, 'form.fill': 1,
  'transit.wait': 1, 'transit.stop': 1, 'scene.start': 1, 'scene.act': 1, 'scene.next': 1, 'event.chain_skip': 1, 'work.shift_end': 1,
  'netrun.trace': 1, 'netrun.pressure': 1, 'netrun.tick': 1, 'netrun.trap': 1, 'netrun.located': 1, 'netrun.expire': 1,
  'curtain.stage': 1, 'auction.bid': 1, 'explore.walk': 1,
  // 走進走出、喘口氣（0ll-D）：進出店與進出門不論按鈕或走路都是流水；喘口氣連按會留一長串一樣的紀錄
  'world.enter': 1, 'world.leave': 1, 'home.enter': 1, 'home.exit': 1, 'home.left': 1, 'rest.breath': 1,
  // 4 本來就是正文
  'creation.commit': 4, 'event.open': 4, 'defeat.pending': 4, 'ui.legacy': 4,
  'quest.intro': 4, 'quest.open': 4, 'quest.node': 4, 'quest.start': 4, 'quest.talk_node': 4,
  // 2 不重要（單獨列：它們的前綴底下有別層的）
  'game.new': 2, 'quest.seen': 2, 'npc.life_rules': 2, 'rules.set': 2,
  'transit.dest': 2, 'transit.legacy': 2, 'transit.left': 2,
  'arena.enter': 2, 'arena.round': 2, 'arena.prize': 2,
  'commission.enter': 2, 'commission.start': 2, 'commission.milestone': 2, 'commission.pressure': 2, 'commission.breathe': 2,
  'curtain.taste': 2, 'curtain.board': 2, 'curtain.fall': 2, 'curtain.tape': 2, 'curtain.encore_void': 2, 'curtain.result': 2, 'curtain.settle': 2,
  'netrun.enter': 2, 'netrun.unplug': 2, 'netrun.defeat_test': 2,
  'media.rec': 2, 'media.retitle': 2, 'media.recut': 2, 'media.cam': 2,
  'fixer.drop': 2, 'fixer.payout': 2, 'fixer.unhire': 2,
  'event.notice': 2, 'event.flag': 2, 'event.move': 2, 'event.nothing': 2, 'event.end': 2, 'event.pass': 2, 'event.upset': 2, 'event.retreat': 2, 'event.called_away': 2, 'event.start': 2,
  'trade.deliver': 2,
  'work.promote': 2, 'work.settle': 2, 'work.uniform_off': 2,
  'scene.unmount': 2, 'defeat.accept': 2, 'defeat.option': 2, 'defeat.retry': 2, 'defeat.skip': 2, 'defeat.stage': 2, 'defeat.view': 2,
  'world.closed_out': 2, 'grid.arrive': 2, 'grid.enter': 2, 'grid.leave': 2,
  'director.queue': 2, 'shop.manager': 2, 'shop.trouble': 2, 'unreg.deliver': 2, 'social.weekly': 2, 'idol.weekly': 2,
  'npc.meet': 3,
  'home.weekly': 2, 'home.resident': 2, 'home.guest': 2, 'home.built': 2, 'home.lie_low': 2,
  'home.mod': 2, 'home.place': 2, 'home.move': 2, 'home.stash': 2, 'home.depot': 2,
  // 3 會自動寫正文
  'scene.end': 3, 'battle.end': 3, 'battle.abort': 3, 'rest.sleep': 3, 'work.shift': 3, 'social.post': 3,
  'event.choose': 3, 'event.close': 3, 'quest.act': 3, 'director.window': 3,
  'grid.contact': 3, 'grid.use': 3, 'grid.unlock': 3, 'grid.wait': 3, 'grid.ask': 3, 'explore.loop': 3,
  'netrun.use': 3, 'netrun.descend': 3, 'netrun.logout': 3,
  'fixer.accept': 3, 'fixer.go': 3, 'fixer.scout': 3, 'fixer.haggle': 3, 'fixer.hire': 3, 'fixer.buy_intel': 3,
  'commission.face': 3, 'commission.branch': 3, 'commission.check': 3, 'commission.scene': 3, 'commission.retreat': 3, 'commission.replay': 3,
  'commission.finish': 3, 'commission.failed': 3, 'commission.end': 3, 'commission.close': 3,
  'curtain.enter': 3, 'curtain.use': 3, 'curtain.rest': 3, 'curtain.encore': 3, 'curtain.replay': 3, 'curtain.interview': 3,
  'quest.ferry_refuse': 2,
  'idol.guard': 3, 'idol.sing': 3,
  // 自由行動與社交互動（Game.act 的 id）
  free: 3, npc_chat: 3, npc_gift: 3, npc_seduce: 3, npc_steal: 3, npc_intimidate: 3, npc_read_bridge: 3, npc_recruit: 3, flirt: 3, tease: 3, bargain: 3, beg: 3, rumor: 3,
  npc_ask_big: 3, npc_ask_mid: 3, npc_ask_small: 3,
}

/**
 * 預設層：前綴（以 . 結尾，最長的先中）。完全相同的 action（EXACT）優先。
 * 找不到的 action 回 2（不重要）並標成沒有登記（defaultTierOf 的 listed = false；測試要求出現過的 action 都登記）。
 */
const PREFIX: ReadonlyArray<readonly [string, LogTier]> = [
  // 2 不重要：時間掛鉤、週報、面板上的小操作、狀態變化
  ['ability.', 2], ['bodywork.', 2], ['capture.', 2], ['character.', 2], ['cityevent.', 2], ['condition.', 2], ['contract.', 2], ['craft.', 2], ['cyber.', 2],
  ['deck.', 2], ['drug.', 2], ['enemies.', 2], ['gear.', 2], ['later.', 2], ['lead.expire', 2], ['lead.known', 2], ['lure.', 2], ['malware.', 2], ['medical.', 2],
  ['netcombat.', 2], ['nightclass.', 2], ['npc.', 2], ['roster.', 2], ['security.', 2], ['series.', 2], ['sink.', 2], ['tuning.', 2], ['vehicle.', 2], ['mech.', 2],
  ['bill.', 2], ['away.', 2], ['favor.called', 2], ['channel.dismiss', 2], ['channel.fund', 2], ['channel.gear', 2], ['channel.hire', 2], ['channel.withdraw', 2],
  ['channel.episode', 2], ['channel.sponsor_end', 2], ['channel.weekly', 2], ['creation.', 2], ['quest.', 2], ['home.', 3], ['rules.', 2],
  // 1 大量流水：輿論戰每一步
  ['opinion.start', 1], ['opinion.turn', 1], ['opinion.play', 1], ['opinion.capture', 1], ['opinion.move', 1], ['opinion.bribe', 1],
  // 3 會自動寫正文
  ['opinion.', 3], ['trade.', 3], ['live.', 3], ['channel.', 3], ['media.', 3], ['auction.', 3], ['social.', 3], ['shop.', 3], ['unreg.', 3], ['npcs.', 3],
  ['lead.', 3], ['favor.', 3], ['arena.', 2], ['world.', 3], ['transit.', 3], ['rest.', 2], ['work.', 2], ['fixer.', 3], ['commission.', 3], ['battle.', 3],
  ['curtain.', 3], ['grid.', 3], ['netrun.', 3], ['scene.', 3], ['event.', 2], ['defeat.', 2], ['director.', 2],
  // 副本每一步（沒登記路由，每次都寫正文）
  ['deep.', 3], ['colony.', 3], ['sites.', 3], ['dive.', 3], ['maze.', 3], ['reef.', 3], ['evergleam.', 3], ['wreck.', 3],
]

/** 沒有登記的 action 回這一層 */
export const LOG_TIER_FALLBACK: LogTier = 2

/** 一個 action 的預設層；listed 是對照表有沒有登記它（沒有是回退層，測試用） */
export function defaultTierOf(action: string | undefined): { tier: LogTier; listed: boolean } {
  if (action === undefined || action === '') return { tier: LOG_TIER_FALLBACK, listed: false }
  if (LOG_FIXED_TIER4.has(action)) return { tier: 4, listed: true }
  const e = EXACT[action]
  if (e !== undefined) return { tier: e, listed: true }
  let best: readonly [string, LogTier] | null = null
  for (const p of PREFIX) if (action.startsWith(p[0]) && (best === null || p[0].length > best[0].length)) best = p
  return best === null ? { tier: LOG_TIER_FALLBACK, listed: false } : { tier: best[1], listed: true }
}

/** 引擎 Game.textInfo 給的、分層用的那一點（只用 status） */
export interface TierTextInfo { status: 'written' | 'writing' | 'missing' | 'quiet' | 'off' | 'none' }

/** 走路觸發的報告（沒有任務鏈）算流水：進出街區、進出店、搭車上下車——按按鈕觸發的才有 move 鏈 */
const WALK_TRIGGERED = /^(world\.(arrive|enter|leave|pay|force)|transit\.(board|alight|taxi)|vehicle\.drive)$/

/**
 * 這份報告是第幾層（顯示時才算）。
 * 1) 固定第 4 層的（LOG_FIXED_TIER4）永遠 4。
 * 2) 預設層（依 action；走路觸發的沒有任務鏈者降成流水 1；交易看設定 trade_text，關著時是 2）。
 * 3) 用引擎的正文狀態修正：written → 4；writing → 3；missing（寫失敗）→ 4；off（AI 或寫正文關著）→ 4（機械句是唯一結果），
 *    但交易在 trade_text 關著、AI 開著時照預設（那是設定，不是壞了）；quiet／none（照設計不寫字）而預設是 3 的 → 2。
 * textInfo 是 null（封存的紀錄、查不到）時只看預設層；封存有正文的另由呼叫的人傳 written。
 */
export function tierOf(r: { action?: string; chain?: string; outcome?: { result: string } }, info: TierTextInfo | null, cfg: Pick<LogTierCfg, 'narrate' | 'tradeText'> = LOG_TIER_CFG_DEFAULT): LogTier {
  const a = r.action
  if (a !== undefined && LOG_FIXED_TIER4.has(a)) return 4
  // 戰敗的開頭改在選了要看的那一份（defeat.view、result 是 defeat）才寫時，和 defeat.pending 同一層
  let base = a === 'defeat.view' && r.outcome?.result === 'defeat' ? defaultTierOf('defeat.pending').tier : defaultTierOf(a).tier
  const tradeOff = a !== undefined && a.startsWith('trade.') && a !== 'trade.deliver' && !cfg.tradeText
  if (tradeOff) base = 2
  else if (a !== undefined && WALK_TRIGGERED.test(a) && !r.chain) base = 1
  if (info === null) return base
  switch (info.status) {
    case 'written': return 4
    case 'writing': return 3
    case 'missing': return 4
    case 'off': return tradeOff && cfg.narrate ? base : 4
    case 'quiet':
    case 'none': return base === 3 ? 2 : base
  }
}

/** 日誌顯示這一份嗎：先看原本的隱藏清單（永遠藏），再看層（不低於設定的最低層） */
export function logShown(r: Report, info: TierTextInfo | null, cfg: LogTierCfg): boolean {
  if (logHidden(r)) return false
  if (cfg.min <= 1) return true
  return tierOf(r, info, cfg) >= cfg.min
}

/** 封存的紀錄：有正文的算 4，其餘只看預設層（封存的紀錄沒有 textInfo） */
export function archiveShown(e: LogArchiveEntry, cfg: LogTierCfg): boolean {
  if (logHidden(e)) return false
  if (cfg.min <= 1) return true
  return tierOf(e, e.text ? { status: 'written' } : null, cfg) >= cfg.min
}
