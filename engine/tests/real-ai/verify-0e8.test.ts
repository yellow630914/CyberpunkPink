// 0s 重驗 0e8（X1：俘虜「帶走」的場景改 captive，主動權在主角；鏡廳 both 改 worker＋夾在中間；studio／peach 主角主導的選項改 guest。
// X2：精簡版（預設）三人場景只展開 $a 是設計；完整版才一圈三人。dev/work/0e8-scene-lead-circles.md）。真 AI（Haiku，kit 預設）。
// 寫法照 verify-0dx.test.ts。
// 存檔：dev/reports/0s-saves/late-pleasure.json。開事件用 g.launch（繞過觸發點、地點、時段）；要判定成功／失敗時先用 chooseOption 的草稿
// 乾跑看骰面（純函式、不提交），不對就換一個 rng 推進格數重讀存檔（標明的繞過 test.verify_rng），對了才照玩家的做法提交（commitNarrated）。
// 輸出：dev/reports/0s-verify/0e8.auto.md；帳本 dev/reports/0s-runs/verify-0e8.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { chooseOption, eventView } from '../../src/features/director'
import { sceneRawOf, setSceneMode } from '../../src/features/scene'
import { defeatOf, watchDefeat } from '../../src/features/defeat'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

type Draft = ReturnType<typeof chooseOption>
const degreeOf = (d: Draft): string | null => {
  const b = (d.timeline ?? []).find((x) => x.tag === 'event.roll') as { data?: { degree?: string } } | undefined
  return b?.data?.degree ?? null
}

interface Step { opt: string; want?: string[] }
interface Path {
  name: string
  /** 開頭：設旗標等繞過 ＋ 開事件（g.launch） */
  start: (g: Game) => void
  steps: Step[]
}

describe.skipIf(!HAS_KEY)('0s 重驗 0e8', () => {
  it('0e8', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    // 存檔裡開著一件事（hm_res_hiding）：先照玩家的做法清掉一次（P.clear），存成字串，之後每次從這裡讀
    let base = readFileSync(SAVES + 'late-pleasure.json', 'utf8')
    {
      const g0 = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const err = g0.load(base)
      if (err) throw new Error(`讀不了存檔：${err}`)
      const P0 = new Player(g0, ledger)
      const log = await P0.step('清掉存檔裡開著的事', () => P0.clear())
      out.push(`- 存檔讀進來先清掉眼前的事：${(log ?? []).join('、') || '（沒有）'}`, '')
      base = g0.save()
    }
    let MODE: 'simple' | 'full' = 'simple'
    const fresh = (adv: number) => {
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      setSceneMode(g.k, MODE)
      const err = g.load(base)
      if (err) throw new Error(`讀不了存檔：${err}`)
      if (adv > 0) sys(g, 'test.verify_rng', [{ op: 'rng', advance: adv }], `（繞過）骰子推進 ${adv} 格。`)
      return g
    }
    const castOf = (g: Game) => {
      const v = eventView(g.k, g.state)
      return v ? `${v.event}［${v.version}］ cast：${v.cast.map((c) => `$${c.role}=${c.actor}（${c.name}）`).join('、') || '（無）'}` : '（沒有事件開著）'
    }
    const openDefeat = async (g: Game, P: Player) => {
      // 戰敗：defeatView 不是 always 時先「看」
      if (!eventView(g.k, g.state) && defeatOf(g.state)) await P.narrate(() => watchDefeat(g.k, g.state), '看戰敗事件')
    }

    /** 乾跑找一個骰面合的 rng 推進格數（只有最後一步之前的步驟會用 g.commit 提交，不叫 AI）。 */
    const search = (p: Path): { adv: number; tried: number } | { why: string } => {
      let last = ''
      for (let adv = 0; adv < 120; adv++) {
        const g = fresh(adv)
        try { p.start(g) } catch (e) { return { why: `開不了：${(e as Error).message}` } }
        let ok = true
        for (let i = 0; i < p.steps.length; i++) {
          const s = p.steps[i]!
          let d: Draft
          try { d = chooseOption(g.k, g.state, s.opt) } catch (e) { last = `${eventView(g.k, g.state)?.event ?? '?'}/${s.opt} 選不了：${(e as Error).message}`; ok = false; break }
          if (s.want && !s.want.includes(degreeOf(d) ?? '')) { ok = false; break }
          if (i < p.steps.length - 1) { try { g.commit(d) } catch (e) { last = `提交 ${s.opt} 被擋：${(e as Error).message}`; ok = false; break } }
        }
        if (ok) return { adv, tried: adv + 1 }
        if (last.includes('選不了') || last.includes('被擋')) return { why: last }
      }
      return { why: `120 次都沒有骰到要的結果${last ? `（${last}）` : ''}` }
    }

    /** 照找到的格數真跑一次（commitNarrated），記錄每一步，最後看場景。 */
    const run = async (p: Path, extra?: (g: Game, P: Player, lines: string[]) => void | Promise<void>): Promise<void> => {
      const lines: string[] = [`### ${p.name}`, '']
      const found = search(p)
      if ('why' in found) { lines.push(`- ✘ ${found.why}`, ''); out.push(...lines); return }
      const g = fresh(found.adv)
      const P = new Player(g, ledger)
      await P.step(p.name, async () => {
        lines.push(`- 成人場景模式：${MODE}`)
      lines.push(`- 骰子推進 ${found.adv} 格（乾跑試了 ${found.tried} 次）`)
        p.start(g)
        await openDefeat(g, P)
        await g.textsIdle()
        for (const s of p.steps) {
          lines.push(`- 開著：${castOf(g)}`)
          const ev = eventView(g.k, g.state)?.event
          let reps
          try { reps = await P.narrate(() => chooseOption(g.k, g.state, s.opt), `事件 ${ev}/${s.opt}`) } catch (e) {
            lines.push(`  - ✘ 選 ${s.opt} 失敗：${(e as Error).message}`)
            break
          }
          for (const r of reps) {
            if (r.kind === 'system') continue
            lines.push(`  - 選 ${s.opt}：${r.action}｜${r.outcome?.result ?? ''}｜${(r.outcome?.summary ?? '').replace(/\n/g, ' ')}${proseOf(r) ? `｜正文：${proseOf(r).replace(/\s+/g, ' ').slice(0, 200)}` : ''}`)
          }
        }
        const raw = sceneRawOf(g.state)
        const ev = eventView(g.k, g.state)
        lines.push(`- 場景：${raw ? `開了（${raw.nature}／${raw.kind}）` : '沒開'}；事件：${ev ? `還開著（${ev.event}）` : '關了'}`)
        if (raw) {
          const nm = (id: string) => `${id}（${g.state.actors[id]?.name ?? '？沒有這個人'}）`
          lines.push(`  - 原樣：mode ${raw.mode}；nature ${raw.nature}；role ${raw.role}；position ${raw.position}；roles ${Object.entries(raw.roles).map(([a, r]) => `${nm(a)}=${r}`).join('、')}`)
          lines.push(`  - 這一圈：${raw.seats.map((x) => nm((x as { id?: string; actor?: string }).id ?? (x as { actor?: string }).actor ?? String(x))).join('、')}`)
          lines.push(`  - circles：${raw.circles.map((c) => `[${c.people.map(nm).join('、')}]`).join(' ') || '（單圈，見上）'}`)
          const intro = raw.intro as unknown as { text?: string } | undefined
          if (intro?.text) lines.push(`  - 開場交代：${intro.text.replace(/\s+/g, ' ').slice(0, 400)}`)
          const gate = ledger.rows.filter((x) => x.task === 'scene_gate').at(-1)
          if (gate) lines.push(`  - scene_gate：${(gate.text ?? '').replace(/\s+/g, ' ').slice(0, 200)}`)
          const fin = await P.sceneSettle(await g.sceneFinish({ how: 'stop' }), '場景停下')
          lines.push(`  - 停下：${fin.status}；之後事件 ${eventView(g.k, g.state) ? '還開著' : '關了'}、場景 ${sceneRawOf(g.state) ? '還在' : '收了'}`)
          for (const r of fin.reports ?? []) if (proseOf(r)) { lines.push(`  - ${r.action} 正文：${proseOf(r).replace(/\s+/g, ' ').slice(0, 200)}`); break }
        } else {
          const gate = ledger.rows.filter((x) => x.task === 'scene_gate').at(-1)
          if (gate) lines.push(`  - 最後一次 scene_gate：${(gate.text ?? '').replace(/\s+/g, ' ').slice(0, 200)}`)
        }
        if (extra) await extra(g, P, lines)
        const left = await P.clear()
        if (left.length) lines.push(`- 收尾：${left.join('、')}`)
      })
      const soft = P.notes.filter((x) => x.includes('軟斷點'))
      if (soft.length) lines.push(...soft.map((x) => `- 軟斷點：${x}`))
      for (const f of P.findings) lines.push(`- 發現（${f.kind}）：${f.text}`)
      lines.push('')
      out.push(...lines)
    }

    const launch = (event: string, version?: string, flags: string[] = []) => (g: Game) => {
      if (flags.length) sys(g, 'test.verify_flags', flags.map((f) => ({ op: 'flag', key: f, value: true })), `（繞過）${flags.join('、')}`)
      g.launch('event', { event, ...(version ? { version } : {}) })
    }
    
    // VERIFY_ONLY=work 只跑第 3 節（工作事件）
    const only = process.env.VERIFY_ONLY ?? ''
    if (only !== 'work') {
    out.push('## 1. 俘虜「帶走」三件（X1：captive，主動權應在主角）', '')
    await run({ name: '蜜腺警衛 o3 → take o1（強迫他）', start: launch('ev_ad_cap_nectar_guard'), steps: [{ opt: 'o3' }, { opt: 'o1' }] })
    await run({ name: 'cap_choice o1（帶走她）', start: launch('ev_ad_cap_choice'), steps: [{ opt: 'o1' }] })
    await run({ name: 'cap_maid o3（帶走她，由你主導）', start: launch('ev_ad_cap_maid'), steps: [{ opt: 'o3' }] })

    out.push('## 2. 鏡廳（X1 反方向＋X2）', '')
    await run({ name: '精簡版：鏡廳 o3 大成功 → both o1', start: launch('ev_ad_venue_mirrorhall', 'default', ['mirrorhall_guest']), steps: [{ opt: 'o3', want: ['critical'] }, { opt: 'o1' }] })
    MODE = 'full'
    await run({ name: '完整版：鏡廳 o3 大成功 → both o1', start: launch('ev_ad_venue_mirrorhall', 'default', ['mirrorhall_guest']), steps: [{ opt: 'o3', want: ['critical'] }, { opt: 'o1' }] })
    MODE = 'simple'
    await run({ name: '精簡版：鏡廳 o3 成功 → one o1（不改）', start: launch('ev_ad_venue_mirrorhall', 'default', ['mirrorhall_guest']), steps: [{ opt: 'o3', want: ['success'] }, { opt: 'o1' }] })

    }
    out.push('## 3. 工作事件（work）', '')
    await run({ name: 'studio s2 o1（由你慢慢主導，改 guest）', start: launch('wk_studio_s2_partner'), steps: [{ opt: 'o1' }] })
    await run({ name: 'studio s2 o2（照劇本走，維持 worker）', start: launch('wk_studio_s2_partner'), steps: [{ opt: 'o2' }] })
    await run({ name: 'peach s3 o2（反過來讓她用嘴，改 guest）', start: launch('wk_peach_s3_tasting'), steps: [{ opt: 'o2' }] })
    await run({ name: 'peach s3 o1（照她的節奏含，維持 worker）', start: launch('wk_peach_s3_tasting'), steps: [{ opt: 'o1', want: ['success', 'critical'] }] })
    await run({ name: 'cheer s2 o1（讓她留下來看，不改 worker）', start: launch('wk_cheer_s2_locker'), steps: [{ opt: 'o1', want: ['success', 'critical'] }] })

    const t = ledger.totals()
    const md = ['# 0s 重驗 0e8（自動輸出）', '', `自動產生（tests/real-ai/verify-0e8.test.ts；${new Date().toISOString()}）。開事件、設旗標、推進骰子是標明的繞過。`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(4)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0e8.auto.md`, md)
    writeLedger('verify-0e8', ledger, { title: '0s 重驗 0e8 帳本' })
    expect(leaks(md)).toBe(false)
  }, 60 * 60 * 1000)
})
