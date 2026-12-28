// L6 功能 idol 的「唱出來」（MEDIA 9.4；SKILL_TREES 偶像「預備與日常」；dev/adr/0020 第八節；dev/work/M5-idol.md「要做的」6）。
// 地下偶像把一支片的內容當成歌發布：效果等同一次直接上架，但「公信力」那一項換成人氣（訂閱照算；公信力不動）。
// 條件（一條一個原因）：裝著「唱出來」這個日常技能（條件 ability { daily: 'sing', who }；沒有人註冊這個條件就當不成立）、旗標 pth_idol_signed 不是真的（簽公司的偶像只能唱公司准的內容）、
// 有一支剪好的片（素材庫的片，用字串名字問 media.materials）。
// 花一個時段與那支片一次（media.spend，how 'sing'；變更併進這一份報告）。上架的算式這一張自己照 idol_rule.sing 算，不呼叫 media 的入口，不擲風險：
//   訂閱 +看點 × sing.subs_pct %（單位是現有訂閱的百分比，往下取整；最少看點 × sing.subs_min 人；效果 subs，有人註冊才給）
//   人氣 +看點 ÷ sing.pop_div 進位、最多 +sing.pop_cap（效果 popularity，鍵是唱的人）
// 「唱過的片不再是獨家」由 media 在 how 'sing' 時自己標；這一張只把 how: 'sing' 交給 media.spend（media 現在沒有做這一步，回報在工單的完成回報）。

import type { Change, Effect, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, SEGMENT_HOURS, clone, effectCtx, meterOf, entryWho } from '../../core'
import type { IdolRules } from './model'
import { SING_ACTION, conditionHolds, idolRules, isSigned } from './model'

export interface SingInput {
  /** 唱哪一支片（cl…） */
  ref?: string
  /** 誰唱（預設主角） */
  who?: string
}

/** media.materials 回的一件料（只認用得到的欄位）。 */
interface ClipRow {
  ref: string
  kind: string
  title: string
  draw: number
  uses: number
  /** 片的簡介：寫正文時要知道這首歌唱的是什麼 */
  intro?: string
}
type SpendAnswer = { changes: Change[]; material: ClipRow } | { block: string }

type AnyHook = (name: string, payload: unknown) => Array<{ owner: string; result: unknown }>
const askHook = (k: Kernel, name: string, payload: unknown): Array<{ owner: string; result: unknown }> => (k.hooks.run as unknown as AnyHook).call(k.hooks, name, payload)

const NO_CLIP = '手上沒有剪好的片，沒有東西可以唱出來。'

/** 素材庫裡還能用的片（沒有裝 media 是空的）。 */
function clipsOf(k: Kernel, state: GameState): ClipRow[] {
  const out: ClipRow[] = []
  for (const a of askHook(k, 'media.materials', { state, kinds: ['clip'] })) {
    if (!Array.isArray(a.result)) continue
    for (const m of a.result as Array<Record<string, unknown>>) {
      if (m && typeof m.ref === 'string' && m.kind === 'clip' && typeof m.draw === 'number' && typeof m.uses === 'number' && m.uses > 0) {
        out.push({ ref: m.ref, kind: 'clip', title: typeof m.title === 'string' ? m.title : m.ref, draw: m.draw, uses: m.uses })
      }
    }
  }
  return out
}

/** 簽約的旗標是不是立著（核心的旗標：存在而且不是 false）。簽的是主角，隊友照唱。 */
const signed = (state: GameState, rules: IdolRules): boolean => isSigned(state, rules)

/** 這一首的數字：訂閱與人氣（看點照素材庫回的那件料）。 */
export function singNumbers(rules: IdolRules, subsNow: number, draw: number): { subs: number; pop: number } {
  const subs = Math.max(draw * rules.sing.subs_min, Math.floor((subsNow * draw * rules.sing.subs_pct) / 100 + 1e-9))
  const pop = Math.min(rules.sing.pop_cap, Math.ceil(draw / rules.sing.pop_div))
  return { subs, pop }
}

/** 這個人裝著「唱出來」這個日常技能。 */
const knowsSing = (k: Kernel, state: GameState, rules: IdolRules, who: string): boolean => conditionHolds(k, state, { kind: 'ability', daily: rules.sing.daily, who }, who)

/** 隊上會「唱出來」的人（照隊伍的順序，含主角）；介面照它決定要不要畫這一項、能選誰唱。 */
export function singers(k: Kernel, state: GameState): string[] {
  const rules = idolRules(k)
  return state.party.filter((id) => Object.hasOwn(state.actors, id) && knowsSing(k, state, rules, id))
}

/** 現在唱不出來的原因（一條一個條件；唱得出來是空的）。 */
export function singBlocks(k: Kernel, state: GameState, input: SingInput = {}): string[] {
  const who = input.who ?? state.pc
  if (!who || !Object.hasOwn(state.actors, who)) return ['找不到這個人。']
  const rules = idolRules(k)
  const out: string[] = []
  if (!knowsSing(k, state, rules, who)) out.push('要會「唱出來」。')
  if (who === state.pc && signed(state, rules)) out.push('簽了公司的偶像只能唱公司准的內容，把片唱出來是地下偶像的事。')
  const clips = clipsOf(k, state)
  if (input.ref === undefined) out.push(clips.length === 0 ? NO_CLIP : '要選一支片來唱。')
  else if (!clips.some((c) => c.ref === input.ref)) out.push(clips.length === 0 ? NO_CLIP : '這件料不是一支還能用的片（只有剪好的片唱得出來，用完了的也不行）。')
  const act = k.activity.blockOf(state, `commit:${SING_ACTION}`)
  if (act) out.push(act)
  return out
}

/** 第一條原因（唱得出來是 null）。 */
export const singBlock = (k: Kernel, state: GameState, input: SingInput = {}): string | null => singBlocks(k, state, input)[0] ?? null

/**
 * 唱出來：花一個時段與一支片，訂閱照算、人氣加、公信力不動。擋下時丟 ActionBlocked（完整的句子）。
 * 報告 kind broadcast、action idol.sing；data 帶片、看點、訂閱與人氣的量。
 */
export function singOut(k: Kernel, state: GameState, input: SingInput = {}): ReportDraft {
  const block = singBlock(k, state, input)
  if (block) throw new ActionBlocked(block)
  const who = input.who ?? state.pc!
  const rules = idolRules(k)
  const ref = input.ref!
  const spend = askHook(k, 'media.spend', { state, ref, how: 'sing' })[0]?.result as SpendAnswer | undefined
  if (!spend) throw new ActionBlocked(NO_CLIP)
  if ('block' in spend) throw new ActionBlocked(spend.block)
  const draw = spend.material.draw
  const nums = singNumbers(rules, k.meters.has('subs') ? meterOf(k, state, 'subs') : 0, draw)
  const minutes = rules.sing.slots * SEGMENT_HOURS * 60
  const changes: Change[] = [{ op: 'time', minutes }, ...spend.changes]
  // 結果寫到別人的數字一律用效果：沒有人註冊（那個功能沒裝）或格式不成立的整筆略過
  const wanted: Effect[] = [{ kind: 'subs', amount: nums.subs }, { kind: 'popularity', key: who, amount: nums.pop }].filter((e) => (e.amount as number) !== 0)
  const ctx = effectCtx(k, state, { source: 'builtin', actor: who })
  const effects = wanted.filter((e) => k.effects.has(e.kind) && k.effects.validate([e], ctx).length === 0)
  const skipped = wanted.filter((e) => !effects.includes(e)).map((e) => e.kind)
  const res = effects.length > 0 ? k.effects.resolve(effects, ctx) : null
  if (res && res.errors.length > 0) throw new ActionBlocked(`效果結算不成立：${res.errors.join('；')}`)
  if (res) changes.push(...res.changes)
  const name = entryWho(state, who)
  const lines = [`${name}把「${spend.material.title}」的內容寫成了歌，唱了出來。`, '歌傳了出去，聽的人多了起來。']
  const data: Record<string, unknown> = {
    who, ref, title: spend.material.title, draw, subs: nums.subs, pop: nums.pop, minutes, uses_left: spend.material.uses, how: 'sing',
    effect_lines: res?.lines ?? [], ...(skipped.length > 0 ? { skipped } : {}),
  }
  const beat: TimelineBeat = { layer: 'meat', actor: who, text: lines[0]!, tag: SING_ACTION, data }
  const summary = `「${spend.material.title}」被唱成了歌：訂閱 +${nums.subs}，人氣 +${nums.pop}。`
  return {
    kind: 'broadcast', action: SING_ACTION, location: clone(state.location), actor: who, party: [], timeline: [beat], changes,
    outcome: { result: 'sung', summary }, narration: { results: lines.slice(1), ...(spend.material.intro ? { story: [`「${spend.material.title}」這支片的內容：${spend.material.intro}`] } : {}) },
    ...(res && res.clamps.length > 0 ? { clamps: res.clamps } : {}),
  }
}
