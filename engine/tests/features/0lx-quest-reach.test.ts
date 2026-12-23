// 0lx（使用者 2026-12-23）：檢定失敗照付代價、步驟留著可以再試；該有失敗結局的補結局。這一份對整個正式包做狀態搜尋：
// 沒有任何一條任務線是「失敗一次之後，任何結局都到不了」（失敗前還到得了的話）。
// 讀的包：環境變數 CPP_0CS_PACK（重建正式包之前指到暫存包）；沒給就是 engine/packs/base/pack.json。
//
// 搜尋的模型（偏寬）：狀態＝做完的任務點＋這條線自己立過的旗標。requires 只看「這條線自己立的旗標」，其他條件（親密度、時段、別條線的旗標……）當作做得到。
// 一個任務點：挑一個選項（條件成立的）→ 成功；寫了 fail 的另外走一次失敗。沒寫 fail、fail.retry 之外的失敗照引擎：結果照給、任務點做完。
// fail.retry：旗標照立、任務點不算做完。沒寫 fail：什麼都不變（不用搜）。always 場景的失敗沒寫 fail 時結算 success（和成功同一條）。
import { describe, expect, it, vi } from 'vitest'
import { listOf, type Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 120_000 })

interface State { done: ReadonlySet<string>; flags: ReadonlySet<string>; ended: string | null }
interface Step { to: State; node: string; option: string; branch: 'success' | 'fail'; retry: boolean }

const bare = (f: string): string => f.replace(/^story:/, '')

/** 一條線：回傳「失敗之後到不了任何結局」的那些步驟（空陣列＝沒有），以及到得了結局的狀態裡有沒有從開頭走得到。 */
function search(q: Rec): { stuck: string[]; ends: Set<string>; states: number } {
  const nodes = q.nodes as Rec[]
  // 這條線自己會立的旗標（其他旗標由外面來，當作想要什麼就有什麼）
  const own = new Set<string>()
  for (const n of nodes) {
    for (const h of [n, ...((n.options ?? []) as Rec[])]) {
      for (const o of [h.success, h.fail, h.alt] as Array<Rec | undefined>) for (const f of (o?.set_flags ?? []) as string[]) own.add(f)
      for (const x of (h.extra ?? []) as Rec[]) for (const f of (x.set_flags ?? []) as string[]) own.add(f)
    }
  }
  const can = (c: unknown, s: State): boolean => {
    if (Array.isArray(c)) return c.every((x) => can(x, s))
    if (!c || typeof c !== 'object') return true
    const r = c as Rec
    if (r.kind === 'not') {
      const of = r.of as Rec | undefined
      return !(of?.kind === 'flag' && own.has(bare(String(of.key))) && s.flags.has(bare(String(of.key))))
    }
    if (r.kind === 'flag') return !own.has(bare(String(r.key))) || s.flags.has(bare(String(r.key)))
    const has = (f: string): boolean => !own.has(f) || s.flags.has(f)
    if (((r.flags ?? []) as string[]).some((f) => !has(f))) return false
    if (r.flags_any && !(r.flags_any as string[]).some(has)) return false
    if (((r.flags_none ?? []) as string[]).some((f) => s.flags.has(f))) return false
    if (r.all && !can(r.all, s)) return false
    if (r.any && !(r.any as unknown[]).some((x) => can(x, s))) return false
    return true
  }
  const after = (s: State, n: Rec, opt: Rec | null, out: Rec | undefined, retry: boolean): State => {
    const flags = new Set(s.flags)
    for (const f of (out?.set_flags ?? []) as string[]) flags.add(f)
    if (retry) return { done: s.done, flags, ended: null }
    for (const x of [...((opt?.extra ?? []) as Rec[]), ...((n.extra ?? []) as Rec[])]) for (const f of (x.set_flags ?? []) as string[]) flags.add(f)
    // 傳奇終幕：做完的那一版寫的 ending 就是結局
    const variant = ((n.variants ?? []) as Rec[]).find((v) => v.ending)
    const complete = out?.complete ?? (variant ? variant.ending : undefined)
    return { done: new Set([...s.done, n.id as string]), flags, ended: complete ? String(complete) : null }
  }
  const stepsOf = (s: State): Step[] => {
    const out: Step[] = []
    if (s.ended) return out
    for (const n of nodes) {
      if (s.done.has(n.id as string) || !can(n.requires, s)) continue
      const options = (n.options ?? []) as Rec[]
      for (const opt of options.length ? options : [null]) {
        if (opt && !can(opt.requires, s)) continue
        const h = opt ?? n
        const label = (opt?.label ?? '') as string
        out.push({ to: after(s, n, opt, h.success as Rec | undefined, false), node: n.id as string, option: label, branch: 'success', retry: false })
        const fail = h.fail as Rec | undefined
        if (fail) {
          const retry = fail.retry === true
          out.push({ to: after(s, n, opt, fail, retry), node: n.id as string, option: label, branch: 'fail', retry })
        }
      }
    }
    return out
  }

  const keyOf = (s: State): string => `${[...s.done].sort().join(',')}|${[...s.flags].sort().join(',')}|${s.ended ?? ''}`
  const seen = new Map<string, { state: State; steps: Step[] }>()
  const queue: State[] = [{ done: new Set(), flags: new Set(), ended: null }]
  while (queue.length) {
    const s = queue.pop()!
    const k = keyOf(s)
    if (seen.has(k)) continue
    const steps = stepsOf(s)
    seen.set(k, { state: s, steps })
    if (seen.size > 200_000) throw new Error(`${q.id as string}：狀態太多，搜尋模型要收斂`)
    for (const st of steps) queue.push(st.to)
  }
  // 往回推：哪些狀態到得了某個結局（狀態圖只會增加旗標與做完的點，除了自迴圈）
  const reach = new Set<string>([...seen].filter(([, v]) => v.state.ended).map(([k]) => k))
  for (let grew = true; grew;) {
    grew = false
    for (const [k, v] of seen) {
      if (!reach.has(k) && v.steps.some((st) => reach.has(keyOf(st.to)))) {
        reach.add(k)
        grew = true
      }
    }
  }
  const stuck = new Set<string>()
  for (const [k, v] of seen) {
    if (!reach.has(k)) continue
    for (const st of v.steps) if (st.branch === 'fail' && !reach.has(keyOf(st.to))) stuck.add(`${q.id as string} ${st.node} ${st.option}`.trim())
  }
  return { stuck: [...stuck], ends: new Set([...seen.values()].flatMap((v) => (v.state.ended ? [v.state.ended] : []))), states: seen.size }
}

describe('0lx：正式包的任務，失敗一次不會讓結局全部到不了', () => {
  it('不變式 4451 正式包每一條任務線：失敗之前到得了結局的狀態，失敗一次之後也到得了', () => {
    const quests = listOf('quest')
    expect(quests.length).toBeGreaterThan(150)
    const stuck = quests.flatMap((q) => search(q).stuck)
    expect(stuck).toEqual([])
  })

  it('補的失敗結局與改成讀得到的最後一幕：走得到', () => {
    const byId = new Map(listOf('quest').map((q) => [q.id as string, q]))
    const ends = (id: string): Set<string> => search(byId.get(id)!).ends
    for (const [id, ending] of [
      ['fc_kaleido', 'expose_failed'], ['fc_blackspring', 'expose_failed'], ['fc_angel', 'end_company'], ['fc_netvigil', 'end_informant'],
      ['pth_fixer', 'chair_gone'], ['cp_shiori', 'end_deal'], ['cp_amber', 'mask0'], ['rg_majesty', 'end_empty'], ['bq_yuzu', 'gown'], ['bq_yuzu', 'both'],
    ] as const) expect([id, [...ends(id)]]).toEqual([id, expect.arrayContaining([ending])])
  })
})
