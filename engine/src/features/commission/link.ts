// L6 功能 commission：事件效果 commission_link（M7-engine-C，AUDIT-events AUD-E13；dev/adr/0044 第二、三節）。
// 委託副本內的事件給連動（代勞、減壓、開路）或「這一趟」輿論戰的開場加減。只在副本裡（state.ext.commission 有、還沒做完）。
//
//   { link: 'skip' | 'ease' | 'open', stage?: 'next' | 'last', name? }   照種類：先從副本的 links 挑現成的，挑不到做一個近似的 ev_<種類>_s<階段>
//   { link: <這件委託的連動 id> }                                         指定一個（只有內建的）
//   { opinion: { …輿論開場的一列 }, stage?, name? }                       做一個連動 ev_op_<n>，from_links 加一列（帶 stage：只在那一場算；只有內建的）
//
// 怎麼挑、做什麼都在 planLink（純函式）：clamp、toChanges、describe 看的是同一份狀態（這一批前面幾筆套上去之後），所以三步算出來的一樣。

import type { Effect, Kernel, OpinionOpenRow } from '../../core'
import { clone, isRecord, opinionOpenHelps, opinionOpenProblems } from '../../core'
import type { Face, LinkDef, LinkEffect, Run } from './model'
import { OPINION_LINKS, OWNER, readRun, runChange, stagesOf } from './model'

export const LINK_EFFECT = 'commission_link'
/** 寫種類的三個字（COMMISSIONS 第 4 節）；trouble（麻煩）只有結果連動與事件的輿論列用 */
export const LINK_WORDS = ['skip', 'ease', 'open'] as const
export type LinkWord = (typeof LINK_WORDS)[number]
export const LINK_WORD_NAME: Record<LinkWord, string> = { skip: '代勞', ease: '減壓', open: '開路' }
/** 挑不到現成的連動時，新做的那一個的效果（近似 COMMISSIONS 第 4 節那一列；開路加不出分支，用閘門與警戒起始近似） */
export const EVENT_LINK_EFFECT: Record<LinkWord, LinkEffect> = {
  skip: { skip_explore: true },
  ease: { foes_minus: 1, trace_half: true },
  open: { gate_open: true, alert_start: -10 },
}
export const LINK_STAGES = ['next', 'last'] as const
export type LinkStage = (typeof LINK_STAGES)[number]

export interface LinkGrantEffect extends Effect {
  link?: string
  opinion?: OpinionOpenRow
  stage?: LinkStage
  name?: string
}

const FIELDS = ['kind', 'asked', 'link', 'opinion', 'stage', 'name'] as const
const NAME_MAX = 20
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isWord = (v: unknown): v is LinkWord => (LINK_WORDS as readonly unknown[]).includes(v)

/** 一個效果的計畫：拿得到的話是新的副本狀態與一句白話；拿不到是給玩家看的原因。 */
export type LinkPlan = { ok: true; run: Run; id: string; target: number; line: string } | { ok: false; why: string }

/** 一個連動作用在哪幾個階段（由小到大）：寫了 effect.stage 就是它；不然是要它的分支、鎖著的面、from_links 的輿論面，有效果再加「下一個階段」。 */
export function linkTargets(run: Run, id: string): number[] {
  const ld = run.def.links[id]
  if (!ld) return []
  if (ld.effect?.stage !== undefined) return [ld.effect.stage]
  const out = new Set<number>()
  run.def.stages.forEach((st, i) => {
    for (const f of Object.values(st.faces)) {
      if (!f) continue
      if (f.locked_by === id || (f.branches ?? []).some((b) => isRecord(b.need) && (b.need as { link?: unknown }).link === id)) out.add(i + 1)
    }
  })
  if ((run.def.opinion_setup?.from_links ?? []).some((r) => r.link === id && r.stage === undefined)) {
    run.def.stages.forEach((st, i) => { if (st.faces.opinion) out.add(i + 1) })
  }
  const { stage: _s, ...rest } = ld.effect ?? {}
  if (Object.keys(rest).length > 0) out.add(run.stage + 1)
  return [...out].sort((a, b) => a - b)
}

/** 這一段的輿論戰還沒開打（事件就在選面之後發）：還在選面，或選了輿論面、還沒選分支。 */
const opinionAhead = (run: Run): boolean => run.step === 'face' || (run.step === 'branch' && run.face === 'opinion')

function granted(run: Run, id: string, def?: LinkDef, row?: OpinionOpenRow & { link: string; stage: number }): Run {
  const next = clone(run)
  if (def) next.def.links = { ...next.def.links, [id]: def }
  if (row && next.def.opinion_setup) next.def.opinion_setup.from_links = [...(next.def.opinion_setup.from_links ?? []), row]
  next.links = [...next.links, { id, from: run.stage, face: (run.face ?? run.def.main) as Face }]
  return next
}

/** 照現在的副本算這一筆會給什麼（純函式；不改狀態）。 */
export function planLink(run: Run | null, e: LinkGrantEffect): LinkPlan {
  if (!run || run.step === 'done') return { ok: false, why: '現在不在委託的副本裡，連動沒有給出去。' }
  const total = stagesOf(run)
  const cur = run.stage
  const held = (id: string): boolean => run.links.some((l) => l.id === id)
  const want: LinkStage = e.stage ?? 'next'

  // 輿論的一列：作用在後面（或還沒開打的這一段）的一場輿論戰
  if (e.opinion !== undefined) {
    if (!run.def.opinion_setup) return { ok: false, why: '這件委託沒有輿論戰，輿論的加減沒有用上。' }
    const coming = run.def.stages.map((_, i) => i + 1).filter((n) => run.def.stages[n - 1]!.faces.opinion && (n > cur || (n === cur && opinionAhead(run))))
    const target = want === 'last' ? (coming.includes(total) ? total : undefined) : coming[0]
    if (target === undefined) return { ok: false, why: want === 'last' ? '最後一個階段沒有還沒開打的輿論戰，輿論的加減沒有用上。' : '後面沒有輿論戰了，輿論的加減沒有用上。' }
    const n = Object.keys(run.def.links).filter((id) => id.startsWith('ev_op_')).length + 1
    const id = `ev_op_${n}`
    const helps = opinionOpenHelps(e.opinion)
    const name = e.name ?? (helps ? '事件給的輿論加成' : '事件留下的輿論麻煩')
    const def: LinkDef = { type: helps ? 'ease' : 'trouble', name, effect: { stage: target } }
    return { ok: true, run: granted(run, id, def, { link: id, stage: target, ...clone(e.opinion) }), id, target, line: `拿到連動「${name}」（第 ${target} 階段的輿論戰開場）。` }
  }

  const link = e.link ?? ''
  // 指定 id：要在這件委託的 links 裡、還沒拿到
  if (!isWord(link)) {
    const ld = run.def.links[link]
    if (!ld) return { ok: false, why: '這件委託沒有那個連動，連動沒有給出去。' }
    if (held(link)) return { ok: false, why: `已經拿到「${ld.name}」了，這一筆沒有算。` }
    const target = linkTargets(run, link).find((t) => t > cur) ?? cur + 1
    return { ok: true, run: granted(run, link), id: link, target, line: `拿到連動「${ld.name}」（對第 ${target} 階段）。` }
  }

  // 種類：後面要還有階段
  if (cur >= total) return { ok: false, why: '已經是最後一個階段，後面沒有階段用得上這個連動。' }
  const fits = (t: number): boolean => (want === 'last' ? t === total : t > cur)
  let best: { id: string; target: number } | null = null
  for (const id of Object.keys(run.def.links).sort()) {
    const ld = run.def.links[id]!
    if (ld.type !== link || held(id) || (OPINION_LINKS as readonly string[]).includes(id)) continue
    const t = linkTargets(run, id).find(fits)
    if (t !== undefined && (!best || t < best.target)) best = { id, target: t }
  }
  if (best) {
    const ld = run.def.links[best.id]!
    return { ok: true, run: granted(run, best.id), id: best.id, target: best.target, line: `拿到連動「${ld.name}」（對第 ${best.target} 階段）。` }
  }
  // 挑不到：做一個近似的（同一段同一種只給一次）
  const target = want === 'last' ? total : cur + 1
  const id = `ev_${link}_s${target}`
  if (held(id)) return { ok: false, why: `第 ${target} 階段已經有一樣的${LINK_WORD_NAME[link]}了，這一筆沒有算。` }
  const name = e.name ?? `事件給的${LINK_WORD_NAME[link]}`
  const def: LinkDef = { type: link, name, effect: { ...clone(EVENT_LINK_EFFECT[link]), stage: target } }
  return { ok: true, run: granted(run, id, def), id, target, line: `拿到連動「${name}」（對第 ${target} 階段）。` }
}

export function registerLinkEffect(k: Kernel): void {
  k.effects.register<LinkGrantEffect>({
    kind: LINK_EFFECT, owner: OWNER,
    guide: { name: '委託連動', fields: { link: 'skip、ease、open，或這件委託的連動 id（和 opinion 二選一）', opinion: '開輿論戰的設定（物件；和 link 二選一）', stage: 'next 或 last（選填，只和 skip、ease、open、opinion 用）', name: `連動的名字（選填，${NAME_MAX} 字以內）` } },
    validate(raw) {
      const p = Object.keys(raw).filter((f) => !(FIELDS as readonly string[]).includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：link、opinion、stage、name）`)
      const hasLink = raw.link !== undefined
      const hasOpinion = raw.opinion !== undefined
      if (hasLink === hasOpinion) p.push('link 與 opinion 要寫一個（只寫一個）')
      if (hasLink && !isText(raw.link)) p.push('link 要是 skip、ease、open，或這件委託的連動 id')
      if (hasOpinion) p.push(...opinionOpenProblems(raw.opinion, 'opinion'))
      const free = hasOpinion || isWord(raw.link)
      if (raw.stage !== undefined) {
        if (!(LINK_STAGES as readonly unknown[]).includes(raw.stage)) p.push('stage 只能是 next（後面最近的）或 last（最後一個階段）')
        else if (!free) p.push('stage 只能和 skip、ease、open 或 opinion 一起寫（指定 id 的連動照它自己的階段）')
      }
      if (raw.name !== undefined) {
        if (!isText(raw.name) || [...raw.name].length > NAME_MAX) p.push(`name 要是 1～${NAME_MAX} 字的名字`)
        else if (!free) p.push('name 只能和 skip、ease、open 或 opinion 一起寫（指定 id 的連動用它自己的名字）')
      }
      return p
    },
    // AI 與要夾的玩家：一件事最多一筆
    budget: (e, ctx) => (ctx.level !== 'cap' ? null : {
      group: LINK_EFFECT, amount: 1, min: -Infinity, max: 1, resize: () => e,
      notice: () => '一件事最多給一個連動，多的沒有算。',
    }),
    clamp(e, ctx) {
      const drop = (notice: string) => ({ effect: null, note: { from: e.link ?? 'opinion', to: null, limit: LINK_EFFECT, notice } })
      if (ctx.level === 'cap' && (e.opinion !== undefined || !isWord(e.link))) return drop('指定的連動與輿論的加減只有內建的事件能給，這一筆沒有算。')
      const plan = planLink(readRun(ctx.state), e)
      return plan.ok ? { effect: e } : drop(plan.why)
    },
    toChanges(e, ctx) {
      const plan = planLink(readRun(ctx.state), e)
      return plan.ok ? [runChange(plan.run)] : []
    },
    describe(e, ctx) {
      const plan = planLink(readRun(ctx.state), e)
      return plan.ok ? plan.line : plan.why
    },
  })
}
