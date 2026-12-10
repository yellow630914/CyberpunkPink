// 0s 重驗 0e5、0e2 A、0e1（開場與第一週；真 AI，Haiku，kit 預設）。工單：dev/work/0e5-fixer-name-prompt.md 第六節、
// dev/work/0e2-week1-fixer-name.md 最後一節、dev/work/0e1-node-prose-no-preview.md 第六節、dev/work/0e3-opening-door-net-wrap.md 第六節第 1 點（O1）。
// 每一份寫正文、判定、算回報的請求與回應都收下（包一層服務商；不經 LEDGER_DUMP），只寫進 scratchpad 的 JSON 與 dev/reports/0s-verify/0e5-raw-*.md。
// 分四份（E5_PART，可以同時跑）：
//   A：七個出身照建議配置（有橋）：開場白 → 出門 → 自由行動（打給中間人）→ 委託（別的中間人的 pitch，三個出身）→ 別的任務線（pleasure、hive）
//      → 第一週 ①②⑤ 的視窗與 ①②⑤ 的正文 → ④ 下去打 → ④a 開戰那一則。
//   B：七個出身不要橋（bridge: null）：開場白 → 出門 → 自由行動（去找中間人）→ ④ 在旁邊看中間人打。
//   C：七個出身只跑開場白。
//   N：沒有出身中間人（繞過：建角的報告把 ext.origin.fixer 拿掉，像舊存檔與匯入的世界）：pleasure、nomad。開場白 → 出門 → 自由行動 → ④ 下去打 → ④a。
// 標明的繞過：把任務線寫成進行中、直接 launch 任務點（forceNode，同 verify-0dn）；設任務的前置旗標（test.verify_flags）；N 的建角報告拿掉 fixer。
// 輸出：dev/reports/0s-verify/0e5-raw-<份>.md；scratchpad（E5_JSON 目錄）<份>.json；帳本 dev/reports/0s-runs/verify-0e5-<份>.md。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AiEvent, AiRequest, Game, Provider, ProviderFactory, ProviderSource } from '../../src'
import type { Report } from '../../src/core/types'
import { buildCreationReport } from '../../src/features/creation'
import { QUEST_ACTIVITY, actNode, leaveNode, windowView } from '../../src/features/quest'
import { fillPcNames } from '../../src/features/quest/roles'
import { readStore, storeChange } from '../../src/features/quest/model'
import { accept, board } from '../../src/features/fixer'
import { payOptions } from '../../src/features/fixer/board'
import { toMinutes } from '../../src/core'
import { FORMAL, HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player } from './player'

const PART = process.env.E5_PART ?? 'A'
const OUT = '../dev/reports/0s-verify/'
const JSON_DIR = process.env.E5_JSON ?? '/tmp/e5'
const ORIGINS = (process.env.E5_ORIGINS ?? 'hive,corp,nomad,pleasure,oldport,sakura,under').split(',')
const FIXERS = FORMAL.content.fixer as unknown as Array<{ id: string; name: string; npc: string }>

interface Cap { step: string; task: string; mode?: string; user: string; system: string; text: string; tag: string }

/** 服務商包一層：每一份請求的 user、system 與回應收下（帳本照舊記）。 */
function capture(ledger: Ledger, caps: Cap[], tag: () => string): void {
  const orig = ledger.wrap.bind(ledger)
  ledger.wrap = (f: ProviderFactory): ProviderFactory => {
    const w = orig(f)
    return (src: ProviderSource): Provider => {
      const p = w(src)
      return {
        source: p.source,
        get supports() { return p.supports },
        async *request(req: AiRequest, sig: AbortSignal): AsyncIterable<AiEvent> {
          const user = req.messages.map((m) => m.content).join('\n')
          const c: Cap = { step: ledger.current, task: req.task, user, system: req.system, text: '', tag: tag() }
          const mm = user.match(/<mode>\s*([a-z_]+)/)
          if (mm) c.mode = mm[1]
          caps.push(c)
          for await (const ev of p.request(req, sig)) {
            if (ev.type === 'text') c.text += ev.text
            if (ev.type === 'tool_call') c.text += JSON.stringify(ev.args)
            yield ev
          }
        },
        ...(p.listModels ? { listModels: p.listModels.bind(p) } : {}),
      }
    }
  }
}

const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

function forceNode(g: Game, quest: string, node: string): string | null {
  const store = readStore(g.state)
  if (!store.active[quest]) {
    store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    sys(g, 'test.verify_quest', [storeChange(store)], `（繞過）${quest} 寫成進行中。`)
  }
  try { g.launch(QUEST_ACTIVITY, { quest, node }); return null } catch (e) { return (e as Error).message }
}

const tagOf = (s: string, t: string): string | undefined => s.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1]
const short = (s: string, n = 200) => s.replace(/\s+/g, ' ').slice(0, n)

/** 拿掉建角報告裡 ext.origin 的 fixer（繞過：沒有出身中間人的主角）。 */
function stripFixer(v: unknown): void {
  if (Array.isArray(v)) { v.forEach(stripFixer); return }
  if (!v || typeof v !== 'object') return
  const o = v as Record<string, unknown>
  if ('favorValue' in o && 'roster' in o && 'fixer' in o) delete o.fixer
  for (const x of Object.values(o)) stripFixer(x)
}

describe.skipIf(!HAS_KEY)('0s 重驗 0e5／0e2／0e1／0e3 O1', () => {
  it(`份 ${PART}`, async () => {
    const ledger = new Ledger()
    const caps: Cap[] = []
    let curTag = ''
    capture(ledger, caps, () => curTag)
    const out: string[] = []
    const data: Record<string, unknown>[] = []
    const mk = () => realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' }, uiPrompts: process.env.E5_UI_PROMPTS !== '0' })

    const capsFrom = (n: number) => caps.slice(n)
    /** 一則報告與它的請求（寫正文）的摘要。 */
    const record = (label: string, reps: Report[], c0: number, extra: Record<string, unknown> = {}) => {
      const cs = capsFrom(c0)
      const row: Record<string, unknown> = {
        tag: curTag, label, ...extra,
        reports: reps.map((r) => ({ action: r.action, result: r.outcome?.result, summary: r.outcome?.summary, prose: proseOf(r), next: (r.narration as { next?: string[] } | undefined)?.next })),
        reqs: cs.map((c) => ({
          task: c.task, mode: c.mode, step: c.step,
          actor: tagOf(c.user, 'actor') ?? tagOf(c.system, 'actor'), story: tagOf(c.user, 'story'), report: tagOf(c.user, 'report'),
          fixerRule: c.system.includes('出身的中間人」那一行'), sysActor: /出身的中間人：/.test(c.system), raw: c.text,
          npcIdLeak: ((tagOf(c.user, 'actor') ?? tagOf(c.system, 'actor') ?? '').match(/\b(npc|fx)_[a-z0-9_]+/g) ?? []).slice(0, 5),
          pcToken: /\$pc/.test(c.user), user: c.user,
        })),
      }
      data.push(row)
      out.push(`#### ${label}`, '')
      for (const r of row.reports as Array<Record<string, unknown>>) {
        out.push(`- 報告 ${r.action}｜${r.result}｜摘要：${short(String(r.summary ?? ''), 300)}${r.next ? `｜next：${short(JSON.stringify(r.next), 300)}` : ''}`)
        if (r.prose) out.push('', '```text', String(r.prose), '```', '')
      }
      for (const q of row.reqs as Array<Record<string, unknown>>) {
        const actor = String(q.actor ?? '').split('\n').filter((l) => l.trim()).slice(0, 2).join(' / ')
        out.push(`- 請求 ${q.task}${q.mode ? `（${q.mode}）` : ''}：actor 前兩行「${actor}」；system 有 fixer 那一句 ${q.fixerRule}；npc_ id ${(q.npcIdLeak as string[]).join('、') || '無'}；$pc ${q.pcToken}`)
        if (q.task === 'narrate') {
          if (q.story) out.push(`  - story：${short(String(q.story), 600)}`)
          const rep = String(q.report ?? '')
          const nx = rep.match(/"next"\s*:\s*(\[[^\]]*\])/)
          if (nx) out.push(`  - report.next：${short(nx[1]!, 400)}`)
          const net = rep.match(/"net"\s*:\s*\{[^}]*\}/)
          if (net) out.push(`  - report.net：${short(net[0], 300)}`)
          if (/<\/?net>/.test(String(q.raw))) out.push('  - 回應裡有 <net>')
        }
        if (q.task === 'judge' || q.task === 'reward') out.push(`  - 回應：${short(String(q.raw), 600)}`)
      }
      out.push('')
      return row
    }

    const newPc = async (origin: string, o: { bridge?: 'null' | 'suggested'; noFixer?: boolean }, seed: number) => {
      const g = mk()
      const P = new Player(g, ledger)
      const d = draftFor(g, origin) as unknown as Record<string, unknown>
      // 不要橋時甲板也裝不了（照 verify-0dn 拿掉入門甲板）
      if (o.bridge === 'null') { d.bridge = null; if (Array.isArray(d.gear)) d.gear = (d.gear as Array<{ id: string }>).filter((x) => x.id !== 'cyb_starter_deck_100') }
      const c0 = caps.length
      ledger.step(`${curTag} 開場`)
      g.newGame({ seed, setup: (state, k) => { const r = buildCreationReport(k, state, d as never); if (o.noFixer) stripFixer(r); return r } })
      await g.textsIdle()
      applyContentOff(g.state as never)
      const expect = fillPcNames(g.k, g.state, '$pc.fixer_npc')
      const fx = (g.state.actors[g.state.pc!]?.ext.origin as { fixer?: string } | undefined)?.fixer ?? '（沒有）'
      out.push(`### ${curTag}`, '', `- 出身 ${origin}；ext.origin.fixer ${fx}；$pc.fixer_npc 換成「${expect}」；橋 ${g.state.actors[g.state.pc!]?.ext.bridge ? '有' : '沒有'}`, '')
      record('開場白', g.state.reports.filter((r) => proseOf(r)), c0, { origin, fixer: fx, expectName: expect, kind: 'opening' })
      return { g, P, expect, fx }
    }

    const leaveWin = (g: Game) => { if (windowView(g.k, g.state)?.can_leave) { try { g.commit(leaveNode(g.k, g.state)) } catch { /* */ } } }

    const freeAction = async (g: Game, P: Player, text: string, origin: string) => {
      const c0 = caps.length; const n0 = g.state.reports.length
      ledger.step(`${curTag} 自由行動`)
      await P.act({ kind: 'free', text })
      await g.textsIdle()
      record(`自由行動「${text}」`, g.state.reports.slice(n0), c0, { origin, kind: 'free' })
    }

    const week1Option = async (g: Game, P: Player, node: string, label: string | null, origin: string, kind: string) => {
      const e = forceNode(g, 'org_week1', node)
      const w = windowView(g.k, g.state)
      out.push(`- 第一週 ${node} 開點：${e ?? 'ok'}；視窗標題「${w?.title ?? '-'}」；視窗的字：${short(w?.text ?? '-', 400)}；選項 ${(w?.options ?? []).map((x) => `「${x.label}」${x.text ? `（${short(x.text, 80)}）` : ''}${x.locked ? '［灰］' : ''}`).join('、') || '（沒有）'}；動作 ${w?.action ? `${w.action.kind}${w.action.locked ? `［灰：${w.action.locked}］` : ''}` : '-'}`)
      data.push({ tag: curTag, kind: 'window', node, origin, title: w?.title, text: w?.text, options: (w?.options ?? []).map((x) => ({ label: x.label, text: x.text })) })
      if (!w) return null
      const pick = label ?? (w.options ?? []).find((x) => !x.locked)?.label
      if (w.options?.length && !pick) { leaveWin(g); return null }
      if (!w.options?.length && (!w.action || w.action.locked)) { leaveWin(g); return null }
      const c0 = caps.length; const n0 = g.state.reports.length
      ledger.step(`${curTag} 第一週 ${node}`)
      try { await P.narrate(() => actNode(g.k, g.state, pick), `第一週 ${node}${pick ? ` ${pick}` : ''}`) } catch (err) { out.push(`  - 做不了：${(err as Error).message}`) }
      const row = record(`第一週 ${node}${pick ? `「${pick}」` : ''}`, g.state.reports.slice(n0), c0, { origin, kind, node, pick })
      leaveWin(g)
      await P.clear()
      return row
    }

    const otherNode = async (g: Game, P: Player, quest: string, node: string, label: string, origin: string, flags: string[], block?: string) => {
      if (flags.length) sys(g, 'test.verify_flags', flags.map((f) => ({ op: 'flag', key: `story:${f}`, value: true })), `（繞過）設 ${flags.join('、')}。`)
      if (block && g.state.location.block !== block) { try { await P.goBlock(block) } catch (e) { out.push(`- 到不了 ${block}：${(e as Error).message}`) } }
      const e = forceNode(g, quest, node)
      const w = windowView(g.k, g.state)
      out.push(`- ${quest} ${node} 開點：${e ?? 'ok'}；選項 ${(w?.options ?? []).map((x) => `「${x.label}」${x.locked ? '［灰］' : ''}`).join('、') || '（沒有）'}`)
      if (!w || !(w.options ?? []).some((x) => x.label === label && !x.locked)) { leaveWin(g); return }
      const c0 = caps.length; const n0 = g.state.reports.length
      ledger.step(`${curTag} ${quest} ${node}`)
      try { await P.narrate(() => actNode(g.k, g.state, label), `${quest} ${node} ${label}`) } catch (err) { out.push(`  - 做不了：${(err as Error).message}`) }
      record(`${quest} ${node}「${label}」`, g.state.reports.slice(n0), c0, { origin, kind: 'other', quest, node, pick: label })
      leaveWin(g)
      await P.clear()
    }

    const commission = async (g: Game, P: Player, origin: string, own: string) => {
      for (const f of FIXERS) {
        if (f.id === own) continue
        let v
        try { v = board(g.k, g.state, f.id) } catch { continue }
        if (!v.open) continue
        const row = (v.offers as unknown as Array<{ id: string; fixer: string; block?: string | null; offer: unknown }>).find((r) => !r.block)
        if (!row) continue
        const opts = payOptions(g.k, row.offer as never, f.npc)
        const c0 = caps.length; const n0 = g.state.reports.length
        ledger.step(`${curTag} 接委託`)
        try {
          await P.narrate(() => accept(g.k, g.state, { id: row.id, fixer: row.fixer }, { pay: (opts.find((o) => !(o as { block?: string | null }).block) ?? opts[0])?.id } as never), '接委託')
        } catch (e) { out.push(`- 接 ${f.name} 的委託失敗：${(e as Error).message}`); continue }
        await g.textsIdle()
        record(`接委託（${f.name}，${row.id}）`, g.state.reports.slice(n0), c0, { origin, kind: 'pitch', commissionFixer: f.name })
        return
      }
      out.push('- 沒有別的中間人的委託接得了')
    }

    if (PART === 'A') {
      for (const [i, origin] of ORIGINS.entries()) {
        curTag = `A・${origin}`
        const { g, P, fx } = await newPc(origin, { bridge: 'suggested' }, 20261810 + i)
        await P.leaveHome(false)
        await freeAction(g, P, '打電話給我的中間人，問他最近有沒有活可以接', origin)
        if (['pleasure', 'hive', 'sakura'].includes(origin)) await commission(g, P, origin, fx)
        if (origin === 'pleasure') await otherNode(g, P, 'org_pleasure', '3', '去帶子街', origin, ['org_pleasure_amber'])
        if (origin === 'hive') {
          await otherNode(g, P, 'org_hive', '3', '和她們講道理', origin, ['org_hive_xiaomai'], 'b_hive_rooftop')
          await otherNode(g, P, 'bq_mugi', 'bq_mugi_1', '請她念給你聽', origin, [], 'b_hive_rooftop')
        }
        // 第一週的字（不經 AI）：每一點、選項、結果換好的樣子
        const wk = (FORMAL.content.quest as unknown as Array<{ id: string; nodes: Array<{ id: string; title?: string; text?: string; options?: Array<{ label: string; text?: string; success?: { text?: string } }> }> }>).find((q) => q.id === 'org_week1')!
        for (const n of wk.nodes) {
          const bits = [n.title ?? '', n.text ?? '', ...(n.options ?? []).flatMap((o) => [o.label, o.text ?? '', o.success?.text ?? ''])].filter(Boolean)
          data.push({ tag: curTag, kind: 'filled', node: n.id, origin, filled: bits.map((b) => fillPcNames(g.k, g.state, b)) })
        }
        await week1Option(g, P, '1', null, origin, 'week1')
        await week1Option(g, P, '2', null, origin, 'week1')
        await week1Option(g, P, '5', null, origin, 'week1')
        const r4 = await week1Option(g, P, '4', '下去打', origin, 'w4dive')
        if (r4) {
          const e2 = forceNode(g, 'org_week1', '4a')
          const w = windowView(g.k, g.state)
          out.push(`- ④a 開點：${e2 ?? 'ok'}；視窗的字：${short(w?.text ?? '-', 300)}；動作 ${w?.action ? `${w.action.kind}${w.action.locked ? `［灰：${w.action.locked}］` : ''}` : '-'}`)
          if (w?.action && !w.action.locked) {
            const c0 = caps.length; const n0 = g.state.reports.length
            ledger.step(`${curTag} ④a 開戰`)
            try { await P.narrate(() => actNode(g.k, g.state), '④a 開戰') } catch (err) { out.push(`  - 開戰出錯：${(err as Error).message}`) }
            record('④a 開戰', g.state.reports.slice(n0), c0, { origin, kind: 'w4a' })
          }
        }
      }
    }

    if (PART === 'B') {
      for (const [i, origin] of ORIGINS.entries()) {
        curTag = `B・${origin}`
        const { g, P } = await newPc(origin, { bridge: 'null' }, 20261830 + i)
        await P.leaveHome(false)
        await freeAction(g, P, '去找中間人，問問看有沒有我接得了的活', origin)
        await week1Option(g, P, '4', '在旁邊看中間人打', origin, 'w4watch')
      }
    }

    if (PART === 'C') {
      for (const [i, origin] of ORIGINS.entries()) {
        curTag = `C・${origin}`
        await newPc(origin, { bridge: 'suggested' }, 20261850 + i)
      }
    }

    if (PART === 'N') {
      for (const [i, origin] of (['pleasure', 'nomad'] as const).entries()) {
        curTag = `N・${origin}`
        const { g, P } = await newPc(origin, { bridge: 'suggested', noFixer: true }, 20261870 + i)
        await P.leaveHome(false)
        await freeAction(g, P, '打電話給我的中間人，問他最近有沒有活可以接', origin)
        const r4 = await week1Option(g, P, '4', '下去打', origin, 'w4dive')
        if (r4) {
          const e2 = forceNode(g, 'org_week1', '4a')
          const w = windowView(g.k, g.state)
          out.push(`- ④a 開點：${e2 ?? 'ok'}；視窗的字：${short(w?.text ?? '-', 300)}；動作 ${w?.action ? `${w.action.kind}${w.action.locked ? `［灰：${w.action.locked}］` : ''}` : '-'}`)
          if (w?.action && !w.action.locked) {
            const c0 = caps.length; const n0 = g.state.reports.length
            ledger.step(`${curTag} ④a 開戰`)
            try { await P.narrate(() => actNode(g.k, g.state), '④a 開戰') } catch (err) { out.push(`  - 開戰出錯：${(err as Error).message}`) }
            record('④a 開戰', g.state.reports.slice(n0), c0, { origin, kind: 'w4a' })
          }
        }
      }
    }

    const t = ledger.totals()
    const md = [`# 0s 重驗 0e5／0e2／0e1／0e3 O1 的原始紀錄（份 ${PART}）`, '', `自動產生（tests/real-ai/verify-0e5.test.ts；${new Date().toISOString()}）。繞過：forceNode、test.verify_flags${PART === 'N' ? '、建角報告拿掉 ext.origin.fixer' : ''}。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    mkdirSync(JSON_DIR, { recursive: true })
    const js = JSON.stringify(data, null, 1)
    if (!leaks(md)) writeFileSync(`${OUT}0e5-raw-${PART}.md`, md)
    if (!leaks(js)) writeFileSync(`${JSON_DIR}/${PART}.json`, js)
    writeLedger(`verify-0e5-${PART}`, ledger, { title: `0s 重驗 0e5 帳本（份 ${PART}）` })
    expect(data.length).toBeGreaterThan(0)
  }, 3 * 60 * 60 * 1000)
})
