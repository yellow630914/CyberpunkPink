// L6 功能 npcs：好感度的模板（M6-npc-rel；NPC_SYSTEM 7.4 節、DATA 第 8 節「好感度的門檻」、dev/adr/0021 W45；使用者 2026-12-03 裁決「模板用 A」）。
// 親密度不是一路升到 100：有些人在某個數字停住，要做一件事才能再往上。停住的數字與要做的事叫門檻，一串門檻叫模板。
//
// 內容種類 affinity_template（overridable）：{ id, gates: [{ at, need, note?, hint? }] }，gates 照 at 由小到大。
//   at    親密度能升到這個數字本身，再往上就不動（街坊升得到 60）；
//   need  要成立才能超過它：'relation_event'（要一件關係事件，效果 gate_clear 清掉這道）或一個條件（{ kind, ... } 的條件物件，
//         或任務線 requires 的寫法 { flags, flags_any, flags_none }；每次問都現算，旗標解鎖、條件消失就重新夾住）；
//   note  關係條目上顯示的一句話（沒寫是「停在 <at>」）；hint 是第一次被夾住時他的一句口氣（沒寫照 need 的種類給預設）。
// 內建的模板（程式裡一份，內容同 id 的蓋掉）：none（沒有門檻）、street（60 要關係事件）、runner（80 要關係事件）、companion（夥伴式：20、40、60、80，
//   40、60、80 讀 $line_1、$line_2、$line_3 旗標，$line 換成 NPC 資料的 line；20 讀 $line_0）。
// 掛在哪裡，由上而下第一個有的算（固定 NPC）：①NPC 資料的 affinity_gates（整串）；②affinity_template；③affinity_template_if（第一個 requires 成立的換掉②）；
//   ④生成的人照種類（規則 npc_rule 的 templates，預設 { citizen: street, staff: street, runner: runner }）；⑤none。固定 NPC 沒寫就沒有門檻（④只給生成的人）。
//
// 怎麼夾：量表 affinity 的 ceilOf——第一道沒過的門檻的 at（全過或沒有門檻是 100）。往上加的量（互動、事件、任務、AI 提議，一視同仁）在範圍夾值之前夾到它；
// 負的不夾；已經高過它的人不會被往下拉；final: true 的效果不受它管（核心）。溢出的量不記、不補回；最近一次被夾掉的量記在關係條目的 gate.clipped（只給提示用）。
// 效果 gate_clear { npc }（ai: false）：清掉他現在卡住的那道 relation_event 門檻（記進 gate.cleared）；條件 gate_waiting { npc }：親密度停在那道門檻上、要關係事件、還沒清。
// 提示（很輕）：互動被夾住時，第一次、之後同一個人一天最多一次，結果多一句他的口氣（互動的 report.before；兩種門檻都有，口氣不同）；不寫機制名，也不寫「要做一件事」。
// 變更 npcs.gate { npc, clear?, clipped?, hinted? }。

import type { Change, Condition, ConditionCtx, ContentEntry, Effect, GameState, Kernel } from '../../core'
import { isRecord, isSafeInt, meterOf } from '../../core'
import type { InteractKind } from './interact'
import { INTERACT_KINDS, tableEffects } from './interact'
import type { GateState, Npc, NpcEntry } from './model'
import { AFFINITY, NPC_KIND, ensureNpcs, knows, npcOf, npcRules, readNpcs } from './model'

export const TEMPLATE_KIND = 'affinity_template'
export const RELATION_EVENT = 'relation_event'
/** 親密度的最高值（量表的 max）：沒有門檻擋著的上限。 */
export const AFFINITY_MAX = 100

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

// ---- 格式 ----

/** requires 的寫法（任務線）：旗標全立起來、任一個立起來、都沒有。 */
export interface FlagNeed {
  flags?: string[]
  flags_any?: string[]
  flags_none?: string[]
}
export type Need = typeof RELATION_EVENT | FlagNeed | (Condition & { kind: string })

export interface Gate {
  at: number
  need: Need
  note?: string
  hint?: string
}

export interface Template {
  id: string
  gates: Gate[]
}

export interface TemplateEntry extends ContentEntry {
  gates: Gate[]
}

const FLAG_KEYS = ['flags', 'flags_any', 'flags_none'] as const
const isFlagNeed = (v: unknown): v is FlagNeed => isRecord(v) && typeof v.kind !== 'string' && Object.keys(v).length > 0 && Object.keys(v).every((f) => (FLAG_KEYS as readonly string[]).includes(f))
const strings = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

/** 一串門檻的格式問題（at 要是 1～100 的整數而且由小到大；need 看得懂；note、hint 要是字串）。conditions 有給時順便驗條件物件。 */
export function gatesProblems(gates: unknown, conditions?: Pick<Kernel['conditions'], 'validate'>): string[] {
  if (!Array.isArray(gates)) return ['gates 要是門檻的陣列']
  const p: string[] = []
  let last = 0
  gates.forEach((g, i) => {
    const at = `gates[${i}]`
    if (!isRecord(g)) {
      p.push(`${at} 要是 { at, need, note?, hint? }`)
      return
    }
    if (!(isSafeInt(g.at) && g.at >= 1 && g.at <= AFFINITY_MAX)) p.push(`${at}.at 要是 1～${AFFINITY_MAX} 的整數`)
    else {
      if (g.at <= last) p.push(`${at}.at 要由小到大、不重複`)
      last = g.at
    }
    if (g.need === RELATION_EVENT) {
      // 沒有問題
    } else if (isFlagNeed(g.need)) {
      for (const f of FLAG_KEYS) if (g.need[f] !== undefined && !strings(g.need[f])) p.push(`${at}.need.${f} 要是旗標的字串陣列`)
    } else if (isRecord(g.need) && typeof g.need.kind === 'string') {
      if (conditions) p.push(...conditions.validate(g.need, `${at}.need`))
    } else p.push(`${at}.need 要是 "${RELATION_EVENT}"、{ flags, flags_any, flags_none } 或一個條件物件 { kind, ... }`)
    for (const f of ['note', 'hint']) if (g[f] !== undefined && !isText(g[f])) p.push(`${at}.${f} 要是字串`)
  })
  return p
}

// ---- 內建的模板 ----

const EVENT_GATE = (at: number): Gate => ({ at, need: RELATION_EVENT })
const LINE = (n: number): Gate['need'] => ({ flags: [`$line_${n}`] })

/** 內建的四個模板（NPC_SYSTEM 7.4 節）；內容種類 affinity_template 同 id 的蓋掉。 */
export const BUILTIN_TEMPLATES: readonly Template[] = [
  { id: 'none', gates: [] },
  { id: 'street', gates: [EVENT_GATE(60)] },
  { id: 'runner', gates: [EVENT_GATE(80)] },
  { id: 'companion', gates: [{ at: 20, need: LINE(0) }, { at: 40, need: LINE(1) }, { at: 60, need: LINE(2) }, { at: 80, need: LINE(3) }] },
]

/** 這個 id 的模板：內容有的先用，再看內建的；查不到是 null。 */
export function templateById(k: Pick<Kernel, 'content'>, id: string): Template | null {
  const e = k.content.hasKind(TEMPLATE_KIND) ? k.content.get<TemplateEntry>(TEMPLATE_KIND, id) : undefined
  if (e && Array.isArray(e.gates)) return { id, gates: e.gates.map((g) => ({ ...g })) }
  const b = BUILTIN_TEMPLATES.find((t) => t.id === id)
  return b ? { id, gates: b.gates.map((g) => ({ ...g })) } : null
}

// ---- 這個人套哪一串門檻 ----

type Cx = Pick<Kernel, 'content' | 'conditions' | 'stats' | 'timeRules'>

const ctxOf = (k: Cx, state: GameState): ConditionCtx => ({ state, stats: k.stats, timeRules: k.timeRules })

/** 他的門檻（照 at 由小到大）與 $line 要換成的前綴。查不到這個人、沒有門檻都回空的。 */
export function gatesOf(k: Cx, state: GameState, id: string): { gates: Gate[]; template: string; line?: string } {
  const none = { gates: [] as Gate[], template: 'none' }
  const n = npcOf(k, state, id)
  if (!n) return none
  const entry = n.source === 'fixed' ? k.content.get<NpcEntry>(NPC_KIND, id) : undefined
  const line = entry && isText(entry.line) ? entry.line : undefined
  const withLine = <T extends { gates: Gate[]; template: string }>(r: T): T & { line?: string } => (line ? { ...r, line } : r)
  if (entry) {
    // ①整串直接寫
    if (Array.isArray(entry.affinity_gates)) return withLine({ gates: sorted(entry.affinity_gates as Gate[]), template: 'own' })
    // ②指定的模板，③第一個 requires 成立的換掉它
    let tid: string | undefined = isText(entry.affinity_template) ? entry.affinity_template : undefined
    if (Array.isArray(entry.affinity_template_if)) {
      const hit = entry.affinity_template_if.find((r) => isRecord(r) && isRecord(r.requires) && isText(r.template) && k.conditions.test(r.requires as Condition, ctxOf(k, state)))
      if (hit) tid = (hit as { template: string }).template
    }
    const t = tid ? templateById(k, tid) : null
    return t ? withLine({ gates: sorted(t.gates), template: t.id }) : withLine(none)
  }
  // ④生成的人照種類
  const tid = n.source === 'gen' ? npcRules(k).templates[n.kind] : undefined
  const t = tid ? templateById(k, tid) : null
  return t ? { gates: sorted(t.gates), template: t.id } : none
}

const sorted = (gates: Gate[]): Gate[] => [...gates].sort((a, b) => a.at - b.at)

// ---- 門檻過了沒 ----

const flagOn = (state: Pick<GameState, 'flags'>, key: string): boolean => state.flags[key] !== undefined && state.flags[key] !== false

function needMet(k: Cx, state: GameState, g: Gate, cleared: readonly number[], line: string | undefined): boolean {
  const need = g.need
  if (need === RELATION_EVENT) return cleared.includes(g.at)
  const fill = (key: string): string => (line ? key.split('$line').join(line) : key)
  if (isFlagNeed(need)) {
    return (need.flags ?? []).every((f) => flagOn(state, fill(f)))
      && (need.flags_any === undefined || need.flags_any.some((f) => flagOn(state, fill(f))))
      && (need.flags_none ?? []).every((f) => !flagOn(state, fill(f)))
  }
  return k.conditions.test(need as Condition, ctxOf(k, state))
}

const clearedOf = (state: Pick<GameState, 'ext'>, id: string): number[] => {
  const r = readNpcs(state).rel[id]
  return r && isRecord(r.gate) && Array.isArray(r.gate.cleared) ? r.gate.cleared : []
}

/** 第一道沒過的門檻；全過或沒有門檻是 null。 */
export function unmetGate(k: Cx, state: GameState, id: string): Gate | null {
  const { gates, line } = gatesOf(k, state, id)
  if (gates.length === 0) return null
  const cleared = clearedOf(state, id)
  return gates.find((g) => !needMet(k, state, g, cleared, line)) ?? null
}

/** 往上加的上限（量表 affinity 的 ceilOf）：第一道沒過的門檻的 at；沒有就是 100。 */
export function ceilOf(k: Cx, state: GameState, id: string): number {
  return unmetGate(k, state, id)?.at ?? AFFINITY_MAX
}

/** 他現在停在一道要關係事件的門檻上、還沒清（條件 gate_waiting；關係事件的 requires 用它）。 */
export function gateWaiting(k: Cx & Pick<Kernel, 'meters'>, state: GameState, id: string): Gate | null {
  if (!knows(state, id)) return null
  const g = unmetGate(k, state, id)
  return g && g.need === RELATION_EVENT && meterOf(k, state, AFFINITY, id) >= g.at ? g : null
}

const LINE_FLAG = /^\$line_(\d+)$/

/**
 * 他停在關係線的下一步（M7-engine-I：cast 的 pick.relation_step；dev/adr/0056 第二節）：親密度停在一道讀 $line_N 旗標的門檻上（夥伴式模板的 20、40、60、80），
 * 那個旗標還沒有立。回傳 N（下一步是第幾步）；不是、不認識、門檻不是關係線的回 null。
 */
export function lineWaiting(k: Cx & Pick<Kernel, 'meters'>, state: GameState, id: string): number | null {
  if (!knows(state, id)) return null
  const g = unmetGate(k, state, id)
  if (!g || !isFlagNeed(g.need) || meterOf(k, state, AFFINITY, id) < g.at) return null
  for (const f of g.need.flags ?? []) {
    const m = LINE_FLAG.exec(f)
    if (m) return Number(m[1])
  }
  return null
}

// ---- 給畫面看的 ----

export interface GateView {
  /** 下一道門檻：能升到這個數字 */
  at: number
  /** 關係條目上的小記號（沒寫 note 是「停在 <at>」）；只在 stopped 時畫面才掛 */
  note: string
  /** 親密度已經停在這一道上 */
  stopped: boolean
  /** 停在要一件關係事件的門檻上、還沒清 */
  waiting: boolean
}

/** 這個人下一道門檻（不給條件的內容）；沒有門檻擋著是 undefined。 */
export function gateView(k: Cx & Pick<Kernel, 'meters'>, state: GameState, id: string): GateView | undefined {
  const g = unmetGate(k, state, id)
  if (!g) return undefined
  const stopped = meterOf(k, state, AFFINITY, id) >= g.at
  return { at: g.at, note: g.note ?? `停在 ${g.at}`, stopped, waiting: stopped && g.need === RELATION_EVENT }
}

const HINT_EVENT = '看了你一眼，像是有句話一直沒說出口。'
const HINT_LINE = '把話停在嘴邊，下次再說。'

/** 被夾住時的一句口氣（不寫機制名）。 */
export function hintText(g: Gate, n: Pick<Npc, 'name' | 'gender'>): string {
  if (g.hint) return g.hint
  const he = n.gender === 'male' || n.gender === 'femboy' ? '他' : '她'
  return g.need === RELATION_EVENT ? `${he}${HINT_EVENT}` : `${he}${HINT_LINE}`
}

// ---- 內容檢查（ready） ----

/** 模板的格式、固定 NPC 指定的模板查得到、需要 line 的模板有寫 line、規則的 templates 查得到。 */
export function templateProblems(k: Pick<Kernel, 'content' | 'conditions'>): string[] {
  const p: string[] = []
  const known = new Set<string>(BUILTIN_TEMPLATES.map((t) => t.id))
  if (k.content.hasKind(TEMPLATE_KIND)) for (const e of k.content.list<TemplateEntry>(TEMPLATE_KIND)) known.add(e.id)
  const usesLine = (gates: unknown): boolean => JSON.stringify(gates).includes('$line')
  const check = (id: unknown, here: string): void => {
    if (id !== undefined && !(isText(id) && known.has(id))) p.push(`${here}：好感度模板 ${String(id)} 不存在`)
  }
  for (const e of k.content.list<NpcEntry>(NPC_KIND)) {
    const here = `npc/${e.id}`
    if (e.affinity_gates !== undefined) {
      for (const m of gatesProblems(e.affinity_gates, k.conditions)) p.push(`${here}：affinity_${m}`)
      if (usesLine(e.affinity_gates) && !isText(e.line)) p.push(`${here}：affinity_gates 用了 $line，這個人要寫 line（關係線的旗標前綴）`)
    }
    check(e.affinity_template, here)
    if (e.affinity_template_if !== undefined) {
      if (!Array.isArray(e.affinity_template_if)) p.push(`${here}：affinity_template_if 要是 [{ requires, template }]`)
      else {
        e.affinity_template_if.forEach((r: unknown, i: number) => {
          if (!isRecord(r) || !isRecord(r.requires) || !isText(r.template)) p.push(`${here}：affinity_template_if[${i}] 要是 { requires: 條件, template: 模板的 id }`)
          else {
            p.push(...k.conditions.validate(r.requires, `${here}：affinity_template_if[${i}].requires`))
            check(r.template, here)
          }
        })
      }
    }
    if (e.line !== undefined && !isText(e.line)) p.push(`${here}：line 要是字串`)
  }
  const rule = k.content.get('npc_rule', 'default')
  if (rule && isRecord(rule.templates)) for (const id of Object.values(rule.templates)) check(id, 'npc_rule/default.templates')
  return p
}

/** 內容種類 affinity_template 的格式。 */
export function templateEntryProblems(e: Record<string, unknown>): string[] {
  return gatesProblems(e.gates)
}

// ---- 安裝 ----

const unknownFields = (raw: Record<string, unknown>, allowed: readonly string[]): string[] =>
  Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !allowed.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${allowed.join('、')}）`)

const nameOf = (k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors' | 'ext'>, id: string): string => state.actors[id]?.name ?? npcOf(k, state, id)?.name ?? id

export function installTemplates(k: Kernel): void {
  k.content.defineKind({ kind: TEMPLATE_KIND, owner: 'npcs', overridable: true, validate: templateEntryProblems })

  // 關係條目的門檻狀態：清掉一道、記被夾掉的量、記上次提示的日子
  k.changes.register<Change & { npc: string; clear?: number; clipped?: number; hinted?: number }>({
    op: 'npcs.gate', owner: 'npcs',
    validate: (state, c) => [
      ...(isText(c.npc) && knows(state, c.npc) ? [] : [`還不認識 ${String(c.npc)}：要先 meet`]),
      ...(c.clear === undefined || (isSafeInt(c.clear) && c.clear >= 1 && c.clear <= AFFINITY_MAX) ? [] : ['clear 要是 1～100 的整數（門檻的 at）']),
      ...(c.clipped === undefined || (isSafeInt(c.clipped) && c.clipped >= 0) ? [] : ['clipped 要是 0 以上的整數']),
      ...(c.hinted === undefined || isSafeInt(c.hinted) ? [] : ['hinted 要是整數（日子）']),
    ],
    apply(state, c) {
      const r = ensureNpcs(state).rel[c.npc]!
      const g: GateState = (r.gate ??= { cleared: [] })
      if (!Array.isArray(g.cleared)) g.cleared = []
      if (c.clear !== undefined && !g.cleared.includes(c.clear)) g.cleared = [...g.cleared, c.clear].sort((a, b) => a - b)
      if (c.clipped !== undefined) {
        if (c.clipped === 0) delete g.clipped
        else g.clipped = c.clipped
      }
      if (c.hinted !== undefined) g.hinted = c.hinted
    },
  })

  // 效果 gate_clear { npc }：清掉他現在卡住的那道要關係事件的門檻（只有內建的關係事件能用）
  k.effects.register<Effect & { npc: string }>({
    kind: 'gate_clear', owner: 'npcs', ai: false,
    validate: (raw) => [...unknownFields(raw, ['npc']), ...(isText(raw.npc) ? [] : ['npc 要是人的 id'])],
    clamp(e, ctx) {
      const why = !knows(ctx.state, e.npc)
        ? `你還不認識${ctx.state.actors[e.npc] || npcOf(k, ctx.state, e.npc) ? nameOf(k, ctx.state, e.npc) : '這個人'}。`
        : unmetGate(k, ctx.state, e.npc)?.need !== RELATION_EVENT ? `${nameOf(k, ctx.state, e.npc)}現在沒有卡在要一件關係事件的地方。` : null
      return why ? { effect: null, note: { from: e.npc, to: null, limit: 'gate_clear', notice: `${why}沒有清掉門檻。` } } : { effect: e }
    },
    toChanges: (e, ctx): Change[] => {
      const g = unmetGate(k, ctx.state, e.npc)
      return g && g.need === RELATION_EVENT ? [{ op: 'npcs.gate', npc: e.npc, clear: g.at }] : []
    },
    describe: (e, ctx) => `${nameOf(k, ctx.state, e.npc)}心裡的那道坎過去了`,
  })

  // 條件 gate_waiting { npc? }
  k.conditions.register<Condition & { npc?: string }>({
    kind: 'gate_waiting', owner: 'npcs',
    validate: (raw) => (raw.npc === undefined || isText(raw.npc) ? [] : ['npc 要是人的 id']),
    test(c, ctx) {
      const id = typeof c.npc === 'string' ? c.npc : (ctx.actor ?? '')
      return id !== '' && gateWaiting(k, ctx.state, id) !== null
    },
    describe: (c, ctx) => `${typeof c.npc === 'string' ? nameOf(k, ctx.state, c.npc) : '他'}的親密度要停在一道要等事情的地方`,
  })

  // 提示：互動被夾住時，記下被夾掉的量（不累積、不補回）；第一次、之後同一個人一天最多一次，結果多一句他的口氣
  k.hooks.on('report.before', 'npcs', ({ state, draft }) => {
    const kind = draft.action
    const args = draft.args as { target?: unknown } | undefined
    if (typeof kind !== 'string' || !(INTERACT_KINDS as readonly string[]).includes(kind) || !args || typeof args.target !== 'string') return
    const n = npcOf(k, state, args.target)
    if (!n) return
    const g = unmetGate(k, state, n.id)
    if (!g) return
    const degree = draft.outcome.result as 'critical' | 'success' | 'fail' | 'fumble'
    const wanted = tableEffects(k, state, kind as InteractKind, n, draft.args as never, degree)
      .filter((e) => e.kind === AFFINITY && e.key === n.id && typeof e.amount === 'number' && e.amount > 0)
      .reduce((s, e) => s + (e.amount as number), 0)
    if (wanted <= 0) return
    const done = draft.changes.reduce((s, c) => (c.op === 'meter' && c.kind === AFFINITY && c.key === n.id && typeof c.delta === 'number' ? s + c.delta : s), 0)
    const before = meterOf(k, state, AFFINITY, n.id)
    // 夾住了：加完之後正好停在門檻上，而且想加的比實際加的多
    if (before + done < g.at || wanted <= done) return
    const clipped = wanted - done
    const day = state.time.day
    const last = readNpcs(state).rel[n.id]?.gate?.hinted
    const hint = last === undefined || last !== day
    const changes: Change[] = [{ op: 'npcs.gate', npc: n.id, clipped, ...(hint ? { hinted: day } : {}) }]
    return hint ? { changes, lines: [hintText(g, n)] } : changes
  })
}
