// L6 功能 scene 的報告：每一步的草稿，以及結束時的一次結算（LEWD_SYSTEM 3.4 節、3.5 節第六點；dev/adr/0016 G11）。
// 結算只看程式的規則，不呼叫 AI（工單：沒有每回合的 AI；AI 關著時 G11 的數字）：評價、體悟、親密度、橋參數、傾向、餘韻帶著走、性經歷、目的。
// 整場的正文是結束之後 AI 的事：這份報告帶 adult: true，由外殼用 commitNarrated 寫（成人路由）。

import type { Change, ClampNote, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { attachActivityEnd, clone, contentAllowed, effectCtx, endActivity, foldBeats, foldChange, foldKey, meterOf, toMinutes } from '../../core'
import { SINK_KIND_SHORT, favoritesOf, planGrowth, planSink, readClosing, relateAmount, relateStrays, sexNotes } from './close'
import type { Fx } from './close'
import type { EndReason, PartnerLook } from './model'
import { ACTIVITY, END_NAME, EXT, USE_COUNTER, GOAL_NAME, beat, ratingOf, recordSceneWith, recordSolo, sceneDefOf, sceneSaid, sexRecordOf, sceneRawOf, soloPosesSeen } from './model'
import type { Play } from './play'
import { MOUNT_EXT, carriedMounts, recOf } from './mount'
import type { MountRec } from './mount'
import { MARK_EXT } from './skills'
import { recordingNow, watchedNow } from './watch'

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`)

/** 對象的身體（角色身上有 ext.body 才有）與外表的性別（角色的 gender；夜課的學習條件讀它）。 */
function lookOf(state: GameState, id: string): PartnerLook {
  const a = state.actors[id]
  return { ...(typeof a?.ext.body === 'string' ? { body: a.ext.body } : {}), ...(typeof a?.gender === 'string' ? { look_gender: a.gender } : {}) }
}

/** 這一場在 pc 身上落的沉溺（寫成變更）：有「沉溺」的效果就走它（下限會擋），沒有人註冊就直接加減。回傳變更、實際的變化、提醒。 */
/** 記憶被抹掉的場景（SceneSetup.amnesia）結束時留下的一句模糊的殘留（不帶機制數字、不寫內文）。 */
export const AMNESIA_RESIDUE = '這一場的事只剩一段模糊的殘留，怎麼也想不起細節。'
const NO_SINK = { changes: [] as Change[], actual: 0, clamps: [] as ClampNote[] }

function settleSink(k: Kernel, state: GameState, pc: string, amount: number): { changes: Change[]; actual: number; clamps: ClampNote[] } {
  if (amount === 0) return { changes: [], actual: 0, clamps: [] }
  if (!k.effects.has('sink')) return { changes: [{ op: 'actor.track', id: pc, track: 'sink', delta: amount }], actual: amount, clamps: [] }
  const r = settleEffects(k, state, pc, [{ kind: 'sink', amount }])
  const actual = r.changes.reduce((a, c) => a + (c.op === 'actor.track' && c.id === pc && c.track === 'sink' ? (c.delta as number) : 0), 0)
  return { changes: r.changes, actual, clamps: r.clamps }
}

/**
 * 場景花的時間（分鐘；使用者 2026-12-11、LEWD_SYSTEM 3.4 節）：max(最少, 回合數 × 每回合分鐘)，數字在規則表 scene_rule.time。
 * 委託副本進行中（帶走那一段、階段目標的場景）回 0：副本的時間照階段算（ENEMIES 6.1 節「不花時間」）。
 * 直播的時段裡（成人時段接單的場景）也回 0：時間照開播時選的時數算，場景包在時段裡，不另外加。
 */
export function sceneMinutes(k: Kernel, p: Play): number {
  if (k.activity.active(p.state).some((a) => a.kind === 'commission' || a.kind === 'live')) return 0
  const t = p.rules.time
  return Math.max(t.min_minutes, p.s.round * t.round_minutes)
}

/** character 功能記餘韻消退計時的 actor.ext 鍵（features/character/afterglow.ts 的 GLOW_KEY；功能之間不互相 import，這裡照字抄，測試對照）。 */
export const GLOW_TIMER_KEY = 'glow_at'

/**
 * 場景花了時間之後，餘韻（「帶著走」）要從場景結束的那一刻起算每十分鐘消一層，不能在場景裡就消掉：
 * 每一步報告已經替有餘韻的人記過計時起點（在那一步），結束這份報告又推了 minutes 分鐘，不重設的話一結束就掉層。
 * 只在真的花了時間時才寫（沒花時間的場景和以前一樣）。
 */
function glowTimers(p: Play, minutes: number): Change[] {
  if (minutes <= 0) return []
  const at = toMinutes(p.state.time) + minutes
  return p.everyone.filter((id) => (p.glow[id] ?? 0) > 0).map((id): Change => ({ op: 'actor.ext', id, key: GLOW_TIMER_KEY, value: at }))
}

/** 一份報告共用的欄位。不是 scene.end 的都帶 fold（這一場的鍵）：結束時收掉，經過接進 scene.end（FIX-scene-log；dev/adr/0082）。 */
export function sceneDraft(state: GameState, p: Play, action: string, timeline: TimelineBeat[], changes: Change[], result: string, summary: string): ReportDraft {
  // 主動權換了手、後面沒有再寫一句的（回合結束的推移、共鳴；fx-1）：掛在這一步最後一拍（data.init_swap）
  const swaps = p.takeSwaps()
  const last = timeline.at(-1)
  const marked = swaps.length > 0 && last
    ? [...timeline.slice(0, -1), { ...last, data: { ...(last.data ?? {}), init_swap: [...(Array.isArray(last.data?.init_swap) ? last.data.init_swap : []), ...swaps] } }]
    : timeline
  // 內海的場景每一拍標 net（M4-scene-net）
  const beats = p.s.layer === 'net' ? marked.map((b): TimelineBeat => ({ ...b, layer: 'net' })) : marked
  return {
    kind: 'social', action, location: clone(state.location), actor: p.s.pc, party: [], timeline: beats, changes, outcome: { result, summary }, adult: true,
    ...(action === 'scene.end' ? {} : { fold: sceneFoldKey(p) }),
  }
}

/** 這一場的 fold 鍵（FIX-scene-log）。 */
const sceneFoldKey = (p: Play): string => foldKey('scene', p.s.id)
/** 收掉這一場開場與每一步的報告的那一筆變更。 */
export const sceneFold = (p: Play): Change => foldChange(sceneFoldKey(p))

/** 開場那一份（scene.start）的拍子：結束時接在 scene.end 的最前面（整場紀錄 logBeats 沒有開場那一句；FIX-scene-log）。 */
function openingBeats(state: GameState, p: Play): TimelineBeat[] {
  return foldBeats(state, sceneFoldKey(p), { only: (r) => r.action === 'scene.start' })
}

/**
 * 目的那一句：場景是事件、任務線或戰敗事件開的，成敗在它們那邊已經定了，沒到門檻也不寫「沒有達成」（會和「成功」對不上；長局 L4-⑮）；達成了照寫。
 * 其餘（玩家自己開的、委託的目標、直播）兩種都寫：委託照 goal_done 算成敗。
 */
const GOAL_DECIDED = ['director', 'quest', 'defeat']
const goalLines = (s: { goal: Play['s']['goal']; origin: { by: string } }, done: boolean): string[] =>
  !s.goal || (!done && GOAL_DECIDED.includes(s.origin.by)) ? [] : [`目的「${GOAL_NAME[s.goal]}」：${done ? '達成了' : '沒有達成'}。`]

/** 感載與餘韻跟著人走：差多少就加減多少（actor.track）。結束時感載歸零。 */
export function trackChanges(p: Play, over: boolean): Change[] {
  const out: Change[] = []
  for (const id of p.everyone) {
    const load = (over ? 0 : p.load[id]!) - p.state.actors[id]!.load
    const glow = p.glow[id]! - p.state.actors[id]!.afterglow
    if (load !== 0) out.push({ op: 'actor.track', id, track: 'load', delta: load })
    if (glow !== 0) out.push({ op: 'actor.track', id, track: 'afterglow', delta: glow })
  }
  return out
}

/**
 * 這一步用掉的消耗品（p.consumed）：一般的用一次就 −1；物品寫 uses: N（一瓶三次；0ic）的，每用一次記一次（計數器 use:<物品 id>），第 N 次才 −1 並把計數歸零。
 * 這一場中途退出、回退都照報告走（計數器和物品在同一份報告裡），不會多算。
 */
export function consumeChanges(p: Pick<Play, 'consumed' | 'k' | 'state'>): Change[] {
  const id = p.consumed
  if (!id) return []
  const uses = sceneDefOf(p.k, 'item', id)?.uses ?? 1
  if (uses <= 1) return [{ op: 'item', id, qty: -1 }]
  const key = `${USE_COUNTER}${id}`
  const done = p.state.counters[key] ?? 0
  return done + 1 >= uses ? [{ op: 'item', id, qty: -1 }, ...(done > 0 ? [{ op: 'counter', key, delta: -done } as Change] : [])] : [{ op: 'counter', key, delta: 1 }]
}

/**
 * 掛載（0kn-S4）的變更：這一步的保養費（現金，最多扣到沒有）；結束時（over）把這一場接過掛載的人身上的紀錄照場景裡的掛載連接重寫
 * （actor.ext.scene_mounts；接回不了的那幾件原樣留著；沒有了就拿掉鍵）。沒有掛載的場景什麼都不寫。
 */
export function mountChanges(p: Play, over: boolean): Change[] {
  const out: Change[] = []
  const pay = Math.min(p.upkeep, Math.max(0, p.state.money.cash))
  if (pay > 0) out.push({ op: 'cash', delta: -pay })
  if (!over) return out
  for (const id of p.s.mounted ?? []) {
    if (!p.state.actors[id]) continue
    const now: MountRec[] = [...p.s.links.filter((l) => l.mount && l.to === id).map(recOf), ...(p.s.mount_keep ?? []).filter((m) => m.who === id).map(({ who: _w, ...m }) => m)]
    const same = JSON.stringify(now) === JSON.stringify(carriedMounts(p.state.actors[id]))
    if (!same) out.push({ op: 'actor.ext', id, key: MOUNT_EXT, value: now.length > 0 ? clone(now) : null })
  }
  return out
}

const stepText = (p: Play): string => p.beats.filter((b) => b.tag !== 'round' && b.tag !== 'scene.dropped').map((b) => b.text).join('') || '場景繼續。'

/** 沒有結束的一步（scene.act、scene.next）：場景狀態整份換掉，加感載與餘韻的差。 */
export function stepDraft(p: Play, action: 'scene.act' | 'scene.next'): ReportDraft {
  p.s.step += 1
  if (!p.s.watched && watchedNow(p.k, p.state, p.s)) p.s.watched = true
  const changes: Change[] = [{ op: 'ext', key: EXT, value: clone(p.s) }, ...trackChanges(p, false)]
  changes.push(...consumeChanges(p), ...mountChanges(p, false))
  const d = sceneDraft(p.state, p, action, p.beats, changes, action === 'scene.act' ? 'act' : 'next', stepText(p))
  if (p.said) d.input = p.said
  return d
}

/** 試著落一批效果：沒有人註冊的、格式不合的（例：還沒認識的人、查不到的傾向標籤）一筆一筆略過，不讓整份報告做不成。 */
function settleEffects(k: Kernel, state: GameState, actor: string, list: Fx[]): { changes: Change[]; lines: string[]; clamps: ClampNote[] } {
  const ctx = effectCtx(k, state, { source: 'builtin', actor })
  const valid = list.filter((e) => k.effects.has(e.kind as string) && k.effects.validate([e], ctx).length === 0)
  if (valid.length === 0) return { changes: [], lines: [], clamps: [] }
  const r = k.effects.resolve(valid, ctx)
  return r.errors.length > 0 ? { changes: [], lines: [], clamps: [] } : { changes: r.changes, lines: r.lines, clamps: r.clamps }
}

/**
 * 場景結束時套用的狀態效果（0kn-S5 O；state.after）：還在座位上的每個狀態各套用一次，落在戴的人身上（after_to: 'by' 是放狀態的人）。
 * 照 settleEffects：沒有人註冊的種類、格式不合的一筆一筆略過；用 builtin 的來源（資料寫的，不夾值）。例：{ kind: 'condition', id: 'cd_tired', hours: 24 }、
 * { kind: 'addiction', id, amount: 10 }、{ kind: 'bridge', param: 'docility', amount: 10 }、{ kind: 'highlight', amount: 2 }（直播開著才算熱度）。
 */
export function afterFx(k: Kernel, p: Pick<Play, 's' | 'state'>): { changes: Change[]; lines: string[]; clamps: ClampNote[] } {
  const out = { changes: [] as Change[], lines: [] as string[], clamps: [] as ClampNote[] }
  for (const seat of p.s.seats) {
    for (const st of seat.states ?? []) {
      if (!st.after || st.after.length === 0) continue
      const who = st.after_to === 'by' ? st.by : seat.id
      if (!p.state.actors[who]) continue
      const r = settleEffects(k, p.state, who, st.after)
      out.changes.push(...r.changes)
      out.lines.push(...r.lines)
      out.clamps.push(...r.clamps)
    }
  }
  return out
}

/**
 * 有人看或上鏡的一場：主角所在的區豔名 +fame_watched（效果 fame_weekly，lewd 的；沒有人註冊就沒有）。不加的：私下的、內海的夢、牆外沒有訊號的地方（地圖的 ext.no_live），
 * 開場的那份報告已經加過的（fame_given）、時段直播開的（origin.by 是 live：收播時那一場直播自己加）。
 */
function fameFx(k: Kernel, p: Pick<Play, 's' | 'state' | 'rules'>): { changes: Change[]; lines: string[]; clamps: ClampNote[] } {
  const { s, state, rules } = p
  const at = state.maps?.at
  const dark = s.dream === true || (!!at && state.maps.instances[at.map]?.ext?.no_live === true)
  if (rules.fame_watched <= 0 || dark || s.fame_given || s.origin.by === 'live' || !(s.watched || watchedNow(k, state, s))) return { changes: [], lines: [], clamps: [] }
  return settleEffects(k, state, s.pc, [{ kind: 'fame_weekly', amount: rules.fame_watched }])
}

/** 場景的一整場紀錄（結束的報告帶它，AI 寫整場的正文讀它）。主角說話的那一句 data 帶 said（原文；FIX-scene-said），字照舊。 */
export function logBeats(state: GameState): TimelineBeat[] {
  const s = sceneRawOf(state)
  return s ? s.lines.map((l) => beat(l.who, l.text, 'scene.line', l.said !== undefined ? { said: l.said } : undefined)) : []
}

/**
 * 結束：結算並收尾（scene.end）。lead 是這一步之前的整場紀錄；p.beats 是這一步的。
 * 略過（reason skip）的體悟打七折、沒有用過的體位、不給橋參數。回傳一份草稿：場景狀態拿掉、感載歸零、餘韻留著、性經歷、體悟、關係、橋參數、傾向、
 * activity.end 的結果併進來（發起的人可以回傳變更、行、launch、rewind）。
 */
export function endDraft(k: Kernel, p: Play, reason: EndReason, lead: TimelineBeat[], rawClosing?: unknown): ReportDraft {
  if (p.solo) return soloEndDraft(k, p, reason, lead, rawClosing)
  const { s, state, rules } = p
  const skip = reason === 'skip'
  p.s.step += 1
  // 共鳴 end_fit：場景結束時，主角和每個對象的契合各加 n（離開這一圈的、別的圈的也算；先加才評價）
  const endFit = p.res[s.pc]?.end_fit ?? 0
  if (endFit > 0) {
    for (const id of Object.keys(s.pairs)) s.pairs[id]!.fit = Math.min(100, s.pairs[id]!.fit + endFit)
    for (const c of s.circles) c.fit = Math.min(100, c.fit + endFit)
    p.beats.push(beat(s.pc, '（夜課的功夫沒有白費，這一場收得很漂亮。）', 'resonance', { end_fit: endFit }))
  }
  // 主角對每個對象各有一份（P33）：離開這一圈的也算；整場的契合是所有對象的平均，每個對象各自評價
  const pairIds = Object.keys(s.pairs)
  const partnerId = pairIds[0] ?? p.partnerId
  const fit = pairIds.length > 0 ? Math.round(pairIds.reduce((a, id) => a + s.pairs[id]!.fit, 0) / pairIds.length) : 0
  const band = ratingOf(rules, fit)
  const pc = state.actors[s.pc]!
  const rec = sexRecordOf(pc)
  // 外殼放進來的 AI 收尾結果：程式驗過才用，丟掉或夾住的每一處留一筆提醒
  const notes: ClampNote[] = []
  const closing = readClosing(rawClosing, s.nature, p.everyone.filter((id) => id !== s.pc), notes)

  // 體悟：整場只給一次（照平均的契合）；第一次（這個人、體位、標籤）各種各算一次；略過打七折
  const insightNotes: string[] = []
  let insight = band.insight
  if (pairIds.some((id) => s.pairs[id]!.first)) {
    insight += rules.first_bonus
    insightNotes.push('第一次和這個人')
  }
  const used = skip ? [] : s.used_positions
  for (const id of used) {
    if (!rec.positions.includes(id)) {
      insight += rules.first_bonus
      insightNotes.push(`第一次用「${k.content.get('position', id)?.name ?? id}」`)
    }
  }
  const touched = [...new Set([...s.tags, ...(skip ? [] : s.touched)])]
  for (const t of touched) {
    if (!rec.tags.includes(t)) {
      insight += rules.first_bonus
      insightNotes.push(`第一次碰「${p.tagName(t)}」`)
    }
  }
  if (skip) {
    insight = Math.round(insight * rules.skip_mult)
    insightNotes.push('略過：打七折')
  }

  // 關係：每個對象各自的評價定方向；收尾有給數字就用它（夾在那一級的範圍裡）
  const pairResult: Record<string, { fit: number; rating: string; rating_id: string; affinity: number }> = {}
  const relFx: Fx[] = []
  relateStrays(pairIds, closing, notes)
  for (const id of pairIds) {
    const b = ratingOf(rules, s.pairs[id]!.fit)
    const amount = relateAmount(p, b, id, closing, notes)
    pairResult[id] = { fit: s.pairs[id]!.fit, rating: b.name, rating_id: b.id, affinity: amount }
    if (amount !== 0) relFx.push({ kind: 'affinity', key: id, amount })
  }
  // 成長：傾向照這一場碰到的標籤、「難忘」讓有變成深、橋參數那一點（P44）
  const growth = planGrowth(k, p, { band, skip, touched, closing, notes })
  // 記憶被抹掉的場景（amnesia）：傾向不長（M4-followups-2 第 7 項）
  const amnesia = s.amnesia === true
  const rel = settleEffects(k, state, s.pc, relFx)
  const tend = amnesia ? { changes: [] as Change[], lines: [] as string[], clamps: [] as ClampNote[] } : settleEffects(k, state, s.pc, growth.tendency)
  const brd = settleEffects(k, state, s.pc, growth.bridge)
  const bridgeGain = brd.changes.length > 0 ? growth.bridge_gain : undefined
  const aft = afterFx(k, p)
  const fame = fameFx(k, p)
  const fx = { changes: [...rel.changes, ...tend.changes, ...brd.changes, ...aft.changes, ...fame.changes], lines: [...rel.lines, ...tend.lines, ...brd.lines, ...aft.lines, ...fame.lines], clamps: [...rel.clamps, ...tend.clamps, ...brd.clamps, ...aft.clamps, ...fame.clamps] }

  // 沉溺（P43）：收尾給的或照退路，加上全檔過載累積的那一份，合計夾在 −4～+4，往下走 sink 效果（下限會擋）；別的座位只有過載累積的那一份
  const sink = planSink(k, p, pairIds, closing, notes)
  const sinkSet = amnesia ? NO_SINK : settleSink(k, state, s.pc, sink.total)
  fx.clamps.push(...sinkSet.clamps)
  const sinkLines: string[] = []
  const sinkChanges: Change[] = [...sinkSet.changes]
  for (const seat of amnesia ? [] : s.seats) {
    const n = Math.min(rules.sink_cap, seat.sink_gain)
    if (n <= 0) continue
    if (seat.id !== s.pc) sinkChanges.push({ op: 'actor.track', id: seat.id, track: 'sink', delta: n })
    sinkLines.push(`${seat.id === s.pc ? '你' : state.actors[seat.id]!.name}在${p.sync.gears.full.name}檔過載：沉溺 +${n}。`)
  }
  // 實際變動是 0（被下限擋掉、沒有變）就不寫這一句；被擋的原因在 clamps 的提醒裡（0f3）
  if (!amnesia && sinkSet.actual !== 0) sinkLines.push(`這一場的沉溺：${signed(sinkSet.actual)}（${SINK_KIND_SHORT[sink.kind]}）。`)

  // 性經歷：每個人各記一筆（次數 +1、每個一起的人都記進對象；對象的人數照實加）。主角和每個對象；同一圈的人彼此；別的圈的人彼此
  const service = s.nature === 'trade' || s.nature === 'work'
  const linked = new Map<string, string[]>()
  const link = (a: string, b: string): void => {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      const list = linked.get(x) ?? []
      if (!list.includes(y)) list.push(y)
      linked.set(x, list)
    }
  }
  for (const id of pairIds) link(s.pc, id)
  const together = (people: string[]): void => people.forEach((a, i) => people.slice(i + 1).forEach((b) => link(a, b)))
  together([s.pc, ...s.seats.filter((x) => x.id !== s.pc).map((x) => x.id)])
  for (const c of s.circles) together([...c.people, ...(c.out ?? [])])
  const inMain = new Set([s.pc, ...pairIds, ...s.seats.map((x) => x.id)])
  const sayings = sexNotes(p, closing, notes)
  const tie = (id: string): number => meterOf(k, state, 'affinity', id)
  // 借過一下（M7-night-skills）：收尾把主角記成這幾個人最喜歡的人
  const favorites = amnesia ? [] : favoritesOf(p, closing, Object.fromEntries(Object.entries(pairResult).map(([id, r]) => [id, r.rating_id])), ratingOf(rules, 100).id, notes)
  const records: Change[] = []
  for (const [id, partners] of amnesia ? [] : linked) {
    const actor = state.actors[id]
    if (!actor) continue
    const names = partners.filter((x) => !!state.actors[x]).map((x) => ({ id: x, name: state.actors[x]!.name, look: lookOf(state, x) }))
    if (names.length === 0) continue
    const svc = id === s.pc ? service && s.role === 'worker' : pairIds.includes(id) && service && s.role === 'guest'
    const value = recordSceneWith(sexRecordOf(actor), {
      partners: names, service: svc, positions: inMain.has(id) ? used : [], tags: inMain.has(id) ? touched : [], nature: s.nature,
      ...(id === s.pc ? { notes: sayings, tie } : {}),
    })
    // 這一場用技能算的服務（再一口、歡迎回來主人；M7-night-skills）
    const served = s.seats.find((x) => x.id === id)?.service ?? 0
    if (served > 0) value.service_times += served
    if (favorites.includes(id)) value.favorite = s.pc
    records.push({ op: 'actor.ext', id, key: 'sex_record', value })
  }
  // 落款（M7-night-skills）：用過帶 mark 的技能的人，在對方身上留下落款（換掉別人的；之後兩個人每一場開場契合 +mark）
  const marks: Change[] = []
  for (const seat of amnesia || skip ? [] : s.seats) {
    for (const [skill, u] of Object.entries(seat.used ?? {})) {
      const n = sceneDefOf(k, 'skill', skill, state.actors[seat.id])?.def.mark
      if (n === undefined) continue
      for (const t of u.to ?? []) if (state.actors[t] && !marks.some((c) => c.op === 'actor.ext' && c.id === t)) marks.push({ op: 'actor.ext', id: t, key: MARK_EXT, value: { by: seat.id, fit: n, skill } })
    }
  }

  // 目的
  const goalDone = s.goal !== null && (s.goal_progress ?? 0) >= rules.goal_done_at
  // 這一場開過的最高檔位
  // 報告的舊鍵：一對一的 { pc, partner }
  const maxGear = { pc: p.seat(s.pc).max_gear, partner: (p.s.seats.find((x) => x.id === partnerId) ?? p.seat(s.pc)).max_gear }
  const circlesResult = s.circles.map((c) => ({ id: c.id, people: [...c.people, ...(c.out ?? [])], fit: c.fit, rating: ratingOf(rules, c.fit).name, climax: { ...c.climax } }))
  // 一對一（只有一個對象、沒有別的圈）的結果照舊；多人才多 pairs 與 circles
  const multi = pairIds.length > 1 || s.circles.length > 0 || s.kind === 'group'
  const result = {
    with: partnerId, fit, rating: band.name, goal: s.goal, goal_done: goalDone, reason, ...(s.layer === 'net' ? { layer: s.layer } : {}), max_gear: maxGear, ...(multi ? { pairs: pairResult, circles: circlesResult } : {}),
    sink: sinkSet.actual, sink_kind: sink.kind, touched: touched.filter((t) => contentAllowed(state.rules, t)), tendency: amnesia ? [] : growth.tags, ...(bridgeGain ? { bridge_gain: bridgeGain } : {}), ...(growth.deep && !amnesia ? { deep: growth.deep } : {}),
    ...(amnesia ? { amnesia: true } : {}), ...(recordingNow(s) ? { recording: true } : {}),
  }
  const end = endActivity(k, { state, kind: ACTIVITY, id: s.id, origin: s.origin, outcome: reason, result })
  if (end.rewind) end.launch = []

  const minutes = sceneMinutes(k, p)
  const changes: Change[] = [
    { op: 'ext', key: EXT, value: null },
    ...(minutes > 0 ? [{ op: 'time', minutes } as Change] : []),
    ...glowTimers(p, minutes),
    ...trackChanges(p, true),
    ...consumeChanges(p),
    ...mountChanges(p, true),
    ...(insight !== 0 ? [{ op: 'meter', kind: 'insight', key: '_', delta: insight } as Change] : []),
    ...sinkChanges, ...fx.changes, ...records, ...marks, ...end.changes,
  ]
  const glowText = s.seats.map((x) => `${x.id === s.pc ? '你' : state.actors[x.id]!.name} ${p.glow[x.id]}／${p.glowMax[x.id]} 層`).join('、')
  const results = amnesia ? [`${END_NAME[reason]}。`, AMNESIA_RESIDUE, ...end.lines] : [
    `${END_NAME[reason]}。`, `契合 ${fit}：${band.name}。`,
    ...(pairIds.length > 1 ? pairIds.map((id) => `和${state.actors[id]?.name ?? id}：契合 ${pairResult[id]!.fit}，${pairResult[id]!.rating}。`) : []),
    ...circlesResult.filter((c) => c.people.length > 1).map((c) => `${c.people.map((id) => state.actors[id]?.name ?? id).join('、')}那一邊：契合 ${c.fit}，${c.rating}。`),
    `體悟 +${insight}${insightNotes.length > 0 ? `（${insightNotes.join('、')}）` : ''}。`, ...fx.lines, ...sinkLines,
    ...goalLines(s, goalDone),
    `餘韻：${glowText}。`, ...(minutes > 0 ? [`這一場過了 ${minutes} 分鐘。`] : []), ...end.lines,
  ]
  const finalBeat = beat(s.pc, `場景結束：${END_NAME[reason]}。契合 ${fit}，${band.name}。`, 'scene.end', { reason, fit, rating: band.id, insight, max_gear: maxGear, ...(multi ? { pairs: pairResult } : {}) })
  // 收掉這一場開場與每一步的報告，開場那一句接在最前面（FIX-scene-log；dev/adr/0082）
  const d = sceneDraft(state, p, 'scene.end', [...openingBeats(state, p), ...lead, ...p.beats, finalBeat], [...changes, foldChange(sceneFoldKey(p))], reason, `${END_NAME[reason]}。契合 ${fit}，${band.name}。`)
  if (amnesia) d.outcome.amnesia = true
  d.narration = { results }
  const clamps = [...notes, ...fx.clamps]
  if (clamps.length > 0) d.clamps = clamps
  // 整場說過的話（FIX-scene-said；dev/adr/0079）：寫整場的正文拿得到（外殼的 narrateInputOf 放進 <report> 的 input）
  const said = sceneSaid(p.s)
  if (said !== undefined) d.input = said
  return attachActivityEnd(d, end)
}

/**
 * 單人的結算（LEWD_SYSTEM 3.5 節第九點）：評價用同一張表、看節奏；體悟＝那一級的體悟 × solo.insight_mult（進位）加上第一次用某個姿勢、第一次碰某個標籤的加成；
 * 不改任何人的關係、橋參數那一點照評價的機率落在主角（哪一項照 bridgeParamOf）、傾向照碰到的標籤（難忘也一樣）；性經歷只加 solo_times（與用過的姿勢、碰過的標籤），次數、對象人數都不動；
 * 沉溺：規則退路是 0，加上全檔過載累積的那一份，合計夾在 −4～+4；`goal: 'footage'` 時節奏到過 goal_done_at 算達成（素材本身是 M5 的事）。
 */
function soloEndDraft(k: Kernel, p: Play, reason: EndReason, lead: TimelineBeat[], rawClosing?: unknown): ReportDraft {
  const { s, state, rules } = p
  const skip = reason === 'skip'
  p.s.step += 1
  const pace = s.pace ?? 0
  const band = ratingOf(rules, pace)
  const pc = state.actors[s.pc]!
  const rec = sexRecordOf(pc)

  // 體悟：表的數字打折（進位到整數）；第一次用某個姿勢、第一次碰某個標籤照舊；略過再打七折
  const insightNotes: string[] = [`單人：打${Math.round(rules.solo.insight_mult * 100) / 10}折`]
  let insight = Math.ceil(band.insight * rules.solo.insight_mult)
  const used = skip ? [] : s.used_positions
  const seen = soloPosesSeen(rec)
  for (const id of used) {
    if (!seen.includes(id)) {
      insight += rules.first_bonus
      insightNotes.push(`第一次用「${p.posNameOf(id)}」`)
    }
  }
  const touched = [...new Set([...s.tags, ...(skip ? [] : s.touched)])]
  for (const t of touched) {
    if (!rec.tags.includes(t)) {
      insight += rules.first_bonus
      insightNotes.push(`第一次碰「${p.tagName(t)}」`)
    }
  }
  if (skip) {
    insight = Math.round(insight * rules.skip_mult)
    insightNotes.push('略過：打七折')
  }

  // 傾向照碰到的標籤、「難忘」讓有變成深、橋參數那一點照評價的機率（落在主角自己）；不改任何人的親密度
  const notes: ClampNote[] = []
  const closing = readClosing(rawClosing, s.nature, [], notes)
  relateStrays([], closing, notes)
  const growth = planGrowth(k, p, { band, skip, touched, closing, notes })
  const amnesia = s.amnesia === true
  const tend = amnesia ? { changes: [] as Change[], lines: [] as string[], clamps: [] as ClampNote[] } : settleEffects(k, state, s.pc, growth.tendency)
  const brd = settleEffects(k, state, s.pc, growth.bridge)
  const bridgeGain = brd.changes.length > 0 ? growth.bridge_gain : undefined
  const aft = afterFx(k, p)
  const fame = fameFx(k, p)
  const fx = { changes: [...tend.changes, ...brd.changes, ...aft.changes, ...fame.changes], lines: [...tend.lines, ...brd.lines, ...aft.lines, ...fame.lines], clamps: [...tend.clamps, ...brd.clamps, ...aft.clamps, ...fame.clamps] }

  // 性經歷：只加單人的次數、用過的姿勢與碰過的標籤
  const record: Change | null = amnesia ? null : { op: 'actor.ext', id: s.pc, key: 'sex_record', value: recordSolo(rec, { poses: used, tags: touched }) }

  const goalDone = s.goal === 'footage' && Math.max(s.goal_progress ?? 0, pace) >= rules.goal_done_at
  // 沉溺：收尾給的或退路 0，加上全檔過載累積的那一份，合計夾在 −4～+4
  const sink = planSink(k, p, [], closing, notes)
  const sinkSet = amnesia ? NO_SINK : settleSink(k, state, s.pc, sink.total)
  fx.clamps.push(...sinkSet.clamps)
  const sinkLines: string[] = []
  const sinkChanges: Change[] = [...sinkSet.changes]
  if (!amnesia && sink.gain > 0) sinkLines.push(`你在${p.sync.gears.full.name}檔過載：沉溺 +${sink.gain}。`)
  // 實際變動是 0（被下限擋掉、沒有變）就不寫這一句；被擋的原因在 clamps 的提醒裡（0f3）
  if (!amnesia && sinkSet.actual !== 0) sinkLines.push(`這一場的沉溺：${signed(sinkSet.actual)}（${SINK_KIND_SHORT[sink.kind]}）。`)
  const maxGear = { pc: p.seat(s.pc).max_gear }
  const result = {
    solo: true, pace, rating: band.name, goal: s.goal, goal_done: goalDone, reason, ...(s.layer === 'net' ? { layer: s.layer } : {}), max_gear: maxGear, audience: watchedNow(k, state, s),
    sink: sinkSet.actual, sink_kind: sink.kind, touched: touched.filter((t) => contentAllowed(state.rules, t)), tendency: amnesia ? [] : growth.tags, ...(bridgeGain ? { bridge_gain: bridgeGain } : {}), ...(growth.deep && !amnesia ? { deep: growth.deep } : {}),
    ...(amnesia ? { amnesia: true } : {}), ...(recordingNow(s) ? { recording: true } : {}),
  }
  const end = endActivity(k, { state, kind: ACTIVITY, id: s.id, origin: s.origin, outcome: reason, result })
  if (end.rewind) end.launch = []

  const minutes = sceneMinutes(k, p)
  const changes: Change[] = [
    { op: 'ext', key: EXT, value: null },
    ...(minutes > 0 ? [{ op: 'time', minutes } as Change] : []),
    ...glowTimers(p, minutes),
    ...trackChanges(p, true),
    ...consumeChanges(p),
    ...mountChanges(p, true),
    ...(insight !== 0 ? [{ op: 'meter', kind: 'insight', key: '_', delta: insight } as Change] : []),
    ...sinkChanges, ...fx.changes, ...(record ? [record] : []), ...end.changes,
  ]
  const glowText = s.seats.map((x) => `你 ${p.glow[x.id]}／${p.glowMax[x.id]} 層`).join('、')
  const results = amnesia ? [`${END_NAME[reason]}。`, AMNESIA_RESIDUE, ...end.lines] : [
    `${END_NAME[reason]}。`, `節奏 ${pace}：${band.name}。`, `體悟 +${insight}（${insightNotes.join('、')}）。`, ...fx.lines, ...sinkLines,
    ...goalLines(s, goalDone),
    `餘韻：${glowText}。`, ...(minutes > 0 ? [`這一場過了 ${minutes} 分鐘。`] : []), ...end.lines,
  ]
  const finalBeat = beat(s.pc, `場景結束：${END_NAME[reason]}。節奏 ${pace}，${band.name}。`, 'scene.end', { reason, solo: true, pace, rating: band.id, insight, max_gear: maxGear })
  // 收掉這一場開場與每一步的報告，開場那一句接在最前面（FIX-scene-log；dev/adr/0082）
  const d = sceneDraft(state, p, 'scene.end', [...openingBeats(state, p), ...lead, ...p.beats, finalBeat], [...changes, foldChange(sceneFoldKey(p))], reason, `${END_NAME[reason]}。節奏 ${pace}，${band.name}。`)
  if (amnesia) d.outcome.amnesia = true
  d.narration = { results }
  const clamps = [...notes, ...fx.clamps]
  if (clamps.length > 0) d.clamps = clamps
  // 整場說過的話（FIX-scene-said；dev/adr/0079）：寫整場的正文拿得到（外殼的 narrateInputOf 放進 <report> 的 input）
  const said = sceneSaid(p.s)
  if (said !== undefined) d.input = said
  return attachActivityEnd(d, end)
}
