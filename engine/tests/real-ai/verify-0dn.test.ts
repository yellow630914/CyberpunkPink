// 0s 重驗 0dn（org_week1 第一週 ④「第一場內海的仗」分兩個選項：有橋下去打接 ④a、沒有橋在旁邊看；④a 沒甲板由中間人帶潛；
// org_under ③ 沒甲板只看得到「守著身體」）。真 AI（Haiku，kit 預設）。工單 dev/work/0dn-week1-escort-dive.md 第七、八節。
// 新開局照 origin-door 的建角（flow.draftFor；出身建議的裝備與橋）。標明的繞過（報告動作 test.verify_*）：
//   - 把任務線寫成進行中、直接 launch 任務點（forceNode，同 verify-0dk-0da）；org_under ③ 的前置旗標 org_under_zero；
//   - 起始夥伴入隊（第 4 點，只在開局隊伍裡沒有夥伴時）。
// 有沒有橋、甲板都用建角草稿控制（draft.bridge 選 cyb_hive_generic_100 或不選；gear 留或拿掉 cyb_starter_deck_100），不改 ext。
// VER_DRY=1：AI 關掉跑一遍（除錯用，報告另存 0dn-dry.md）。
// 輸出：dev/reports/0s-verify/0dn.md；帳本 dev/reports/0s-runs/verify-0dn.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import type { Report } from '../../src/core/types'
import { buildCreationReport } from '../../src/features/creation'
import { QUEST_ACTIVITY, actNode, leaveNode, questLog, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { toMinutes } from '../../src/core'
import { arrive } from '../../src/features/world'
import { HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { draftFor, proseOf } from './flow'
import { Player, fightOutSafe } from './player'
import { muster } from '../../src/features/roster'

const DRY = process.env.VER_DRY === '1'
const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const BRIDGE = 'cyb_hive_generic_100'
const DECK = 'cyb_starter_deck_100'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

/** 繞過：把一條線寫成進行中（保留已有的進度），指定的任務點直接開（開點走正式的 launch）。 */
function forceNode(g: Game, quest: string, node: string): string | null {
  const store = readStore(g.state)
  if (!store.active[quest]) {
    store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    sys(g, 'test.verify_quest', [storeChange(store)], `（繞過）${quest} 寫成進行中。`)
  }
  try { g.launch(QUEST_ACTIVITY, { quest, node }); return null } catch (e) { return (e as Error).message }
}

const short = (s: string, n = 150) => s.replace(/\s+/g, ' ').slice(0, n)

describe.skipIf(!HAS_KEY && !DRY)('0s 重驗 0dn', () => {
  it('第一週 ④ 分兩個選項、帶潛、org_under ③', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const verdicts: string[] = []
    const mk = () => realGame(ledger, { ai: DRY ? { ai: false } : { ai: true, combat_text: true, sceneAi: 'closing' } })
    const v = (n: string, ok: boolean, why: string) => { verdicts.push(`- ${n}：${ok ? '✔' : '✘'} ${why}`); out.push(`- **判定 ${ok ? '✔' : '✘'}**：${why}`) }

    const deckOf = (g: Game) => {
      const grade = g.k.stats.hasStat('deck_grade') ? g.k.stats.stat(g.state, 'pc', 'deck_grade') : 0
      const hd = g.k.conditions.test({ kind: 'has_deck', value: true } as never, { state: g.state, stats: g.k.stats, rules: g.state.rules } as never)
      return { grade, hasDeck: hd }
    }
    const bridgeOf = (g: Game) => { const b = g.state.actors[g.state.pc!]?.ext.bridge; return b === null ? 'null（沒有橋）' : b === undefined ? 'undefined' : '有（橋參數）' }

    /** 新開局：出身、要不要橋、要不要甲板。回傳 g、P 與狀態說明。 */
    const newPc = async (origin: string, o: { bridge?: boolean | null; deck?: boolean }, seed: number) => {
      const g = mk()
      const P = new Player(g, ledger)
      const d = draftFor(g, origin) as unknown as Record<string, unknown>
      if (o.bridge === true) d.bridge = BRIDGE
      if (o.bridge === false) delete d.bridge
      if (o.bridge === null) d.bridge = null
      if (o.deck === false && Array.isArray(d.gear)) d.gear = (d.gear as Array<{ id: string }>).filter((x) => x.id !== DECK)
      if (o.deck === true && Array.isArray(d.gear) && !(d.gear as Array<{ id: string }>).some((x) => x.id === DECK)) d.gear = [...(d.gear as unknown[]), { id: DECK }]
      g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, d as never) })
      await g.textsIdle()
      applyContentOff(g.state as never)
      const cr = g.state.reports.find((r) => r.action === 'creation.commit')
      // 開局在家裡；④ 沒寫 at（只算街區地圖），先出門（出身線的開頭「現在不管」）
      const asked = await P.leaveHome(false)
      const dk = deckOf(g)
      const desc = `${origin}（建角：橋 ${d.bridge ?? '不選'}、甲板 ${(d.gear as Array<{ id: string }> | undefined)?.some((x) => x.id === DECK) ? '買' : '不買'}）→ ext.bridge ${bridgeOf(g)}、deck_grade ${dk.grade}、has_deck ${dk.hasDeck}；隊伍 ${g.state.party.join('、') || '-'}；建角報告 ${cr ? cr.outcome?.result : '（沒找到）'}；出門（略過 ${asked.join('、') || '無'}）後在 ${g.state.location.block}`
      return { g, P, desc }
    }
    const optLine = (g: Game) => {
      const w = windowView(g.k, g.state)
      if (!w) return '（沒有視窗）'
      return `動作 ${w.action ? `${w.action.kind}${w.action.locked ? `［灰：${w.action.locked}］` : ''}` : '-'}；選項 ${(w.options ?? []).map((x) => `「${x.label}」${x.locked ? `［灰：${x.locked}］` : ''}`).join('、') || '（沒有）'}`
    }
    const repLine = (rs: Report[]) => rs.map((r) => `${r.action}｜${r.outcome?.result ?? ''}｜${short(r.outcome?.summary ?? '', 200)}${proseOf(r) ? `｜正文：${short(proseOf(r))}` : ''}`)
    const w1Open = (g: Game) => {
      const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'org_week1')
      return q ? q.open.map((o) => `${o.node}${(o as { block?: string | null }).block ? `［灰：${(o as { block?: string | null }).block}］` : ''}`).join('、') || '（沒有）' : '（任務簿沒有 org_week1）'
    }
    const leave = (g: Game) => { if (windowView(g.k, g.state)?.can_leave) { try { g.commit(leaveNode(g.k, g.state)) } catch { /* */ } } }

    /** 選「下去打」→ 看 ④a → 開 ④a → 開戰 → 打完。 */
    const diveRun = async (g: Game, P: Player, label: string) => {
      const res: { a4open?: boolean; a4locked?: string | null; start?: string; battle?: boolean; afterDeck?: string; fight?: string } = {}
      const e = forceNode(g, 'org_week1', '4')
      out.push(`- ④ 開點：${e ?? 'ok'}；${optLine(g)}`)
      const opts = windowView(g.k, g.state)?.options ?? []
      res.a4open = false
      if (!opts.some((x) => x.label === '下去打' && !x.locked)) { out.push('- 沒有可選的「下去打」'); return { ...res, opts } }
      const r4 = await P.narrate(() => actNode(g.k, g.state, '下去打'), `${label} ④ 下去打`)
      for (const l of repLine(r4)) out.push(`  - ${l}`)
      leave(g)
      await P.clear()
      out.push(`- 選完之後 org_week1 開著的點：${w1Open(g)}`)
      const e2 = forceNode(g, 'org_week1', '4a')
      const w = windowView(g.k, g.state)
      res.a4open = !e2 && !!w
      res.a4locked = w?.action?.locked ?? null
      out.push(`- ④a 開點：${e2 ?? 'ok'}；${optLine(g)}`)
      if (!w?.action || w.action.locked) return { ...res, opts }
      const n0 = g.state.reports.length
      try { await P.narrate(() => actNode(g.k, g.state), `${label} ④a 開戰`) } catch (err) { out.push(`  - 開戰出錯：${(err as Error).message}`) }
      const fresh = g.state.reports.slice(n0)
      for (const l of repLine(fresh)) out.push(`  - ${l}`)
      res.start = fresh.map((r) => `${r.outcome?.summary ?? ''} ${proseOf(r)}`).join(' ')
      res.battle = !!g.battle
      if (g.battle) {
        const allies = Object.values(g.battle.units as Record<string, { side: string; actor?: string; name?: string }>).filter((u) => u.side === 'ally').map((u) => u.actor ?? u.name)
        out.push(`  - 戰鬥 ${g.battle.mode}；我方 ${allies.join('、')}`)
        const pcu = Object.values(g.battle.units as Record<string, { actor?: string; ext?: Record<string, unknown>; ram?: unknown; stats?: unknown }>).find((u) => u.actor === g.state.pc)
        const dk2 = pcu?.ext?.deck as { grade?: number; firewall?: number; constructs?: Array<{ id: string; class?: string; grade?: number }> } | undefined
        out.push(`  - 主角在戰鬥裡的甲板：${dk2 ? `等級 ${dk2.grade}、防火牆 ${dk2.firewall}、構裝 ${(dk2.constructs ?? []).map((c) => `${c.id}(${c.class})`).join('、')}` : '（沒有 ext.deck）'}；unit 的 ext 鍵 ${Object.keys(pcu?.ext ?? {}).join('、')}；ext.net ${JSON.stringify(pcu?.ext?.net ?? null).slice(0, 160)}`)
        const n1 = g.state.reports.length
        const f = await fightOutSafe(g)
        await g.textsIdle()
        await P.clear()
        res.fight = `${f?.outcome}${f?.stuck ? `（${f.stuck}）` : ''}`
        out.push(`  - 打完：${res.fight}；之後的報告：${g.state.reports.slice(n1).map((r) => r.action).join('、')}`)
        const end = g.state.reports.slice(n1).filter((r) => proseOf(r)).at(-1)
        if (end) out.push(`  - 最後一則正文（${end.action}）：${short(proseOf(end))}`)
      }
      const dk = deckOf(g)
      res.afterDeck = `deck_grade ${dk.grade}、has_deck ${dk.hasDeck}`
      out.push(`- 打完之後：${res.afterDeck}；旗標 org_week1_net ${g.state.flags['story:org_week1_net'] === true}；org_week1 開著的點：${w1Open(g)}`)
      return { ...res, opts }
    }

    // ================= 1. 有橋、沒甲板（pleasure；corp、nomad 各一次） =================
    out.push('## 1. 有橋、沒有甲板：④ 只有「下去打」→ ④a 帶潛', '')
    const FIXER: Record<string, string> = {}
    for (const [i, origin] of (['pleasure', 'corp', 'nomad'] as const).entries()) {
      const { g, P, desc } = await newPc(origin, { bridge: true, deck: false }, 20261700 + i)
      out.push(`### ${origin}`, '', `- ${desc}`)
      const fx = (g.state.actors[g.state.pc!]?.ext.origin as { fixer?: string } | undefined)?.fixer
      FIXER[origin] = fx ?? '-'
      const r = await diveRun(g, P, origin)
      const onlyDive = r.opts.length === 1 && r.opts[0]!.label === '下去打'
      const escortLine = /帶你潛/.test(r.start ?? '')
      const ok = onlyDive && r.a4open === true && !r.a4locked && r.battle === true && escortLine && /deck_grade 0、has_deck false/.test(r.afterDeck ?? '')
      v(`1（${origin}）`, ok, `④ 選項只有下去打：${onlyDive}；④a 開得了、不灰：${r.a4open && !r.a4locked}；開戰：${r.battle}；開戰那一則有「帶你潛」：${escortLine}；打完 ${r.fight ?? '-'}、${r.afterDeck ?? '-'}；中間人 ${FIXER[origin]}`)
      out.push('')
    }

    // ================= 2. 照建議配置（沒有橋）：只看得到「在旁邊看」 =================
    out.push('## 2. 照建議配置建角（沒有橋）：④ 只有「在旁邊看中間人打」', '')
    out.push('照建議配置（flow.draftFor：出身 suggested 沒有 bridge，草稿不帶 bridge）與玩家在第 6 步按「我確定不要橋」（草稿 bridge: null）各做一次。', '')
    const CASES2 = [...(['pleasure', 'corp', 'nomad'] as const).map((o) => [o, null] as const), ...(['pleasure', 'corp', 'nomad'] as const).map((o) => [o, false] as const)]
    for (const [i, [origin, br]] of CASES2.entries()) {
      const { g, P, desc } = await newPc(origin, { bridge: br }, 20261710 + i)
      const tag = br === null ? '不要橋（bridge: null）' : '建議配置（不帶 bridge）'
      out.push(`### ${origin}・${tag}`, '', `- ${desc}`)
      const e = forceNode(g, 'org_week1', '4')
      out.push(`- ④ 開點：${e ?? 'ok'}；${optLine(g)}`)
      const opts = windowView(g.k, g.state)?.options ?? []
      const onlyWatch = opts.length === 1 && opts[0]!.label === '在旁邊看中間人打' && !opts[0]!.locked
      let rs: Report[] = []
      if (onlyWatch) rs = await P.narrate(() => actNode(g.k, g.state, '在旁邊看中間人打'), `${origin} ④ 在旁邊看`)
      for (const l of repLine(rs)) out.push(`  - ${l}`)
      const battle = !!g.battle
      leave(g)
      await P.clear()
      const net = g.state.flags['story:org_week1_net'] === true
      const openNow = w1Open(g)
      const e2 = forceNode(g, 'org_week1', '4a')
      const w2 = windowView(g.k, g.state)
      out.push(`- 之後：開戰 ${battle}；org_week1_net ${net}；開著的點 ${openNow}；硬開 ④a：${e2 ?? `開了（${optLine(g)}）`}；${desc.includes('ext.bridge null') ? '' : '（注意：ext.bridge 不是 null）'}`)
      const ok = onlyWatch && !battle && net && !/(^|、)4a/.test(openNow) && (!!e2 || !w2)
      v(`2（${origin}・${tag}）`, ok, `④ 只有在旁邊看：${onlyWatch}；不開戰：${!battle}；直接成功（org_week1_net）：${net}；④a 不出現：${!/(^|、)4a/.test(openNow)}（硬開：${e2 ?? '開得了'}）`)
      leave(g)
      out.push('')
    }

    // ================= 3. 有甲板（hive）：只有「下去打」，開戰沒有「帶你潛」 =================
    out.push('## 3. 有甲板（hive，照建議配置）', '')
    {
      const { g, P, desc } = await newPc('hive', {}, 20261720)
      out.push(`- ${desc}`)
      const r = await diveRun(g, P, 'hive')
      const onlyDive = r.opts.length === 1 && r.opts[0]!.label === '下去打'
      const noEscort = !/帶你潛/.test(r.start ?? '')
      v('3（hive）', onlyDive && r.battle === true && noEscort, `④ 只有下去打：${onlyDive}；開戰：${r.battle}；開戰那一則沒有「帶你潛」：${noEscort}；打完 ${r.fight ?? '-'}`)
      out.push('')
    }

    // ================= 4. 起始夥伴同行、主角沒甲板：夥伴留在外面 =================
    out.push('## 4. 起始夥伴同行、主角沒有甲板（pleasure、有橋）', '')
    {
      const { g, P, desc } = await newPc('pleasure', { bridge: true, deck: false }, 20261730)
      out.push(`- ${desc}`)
      if (!g.state.party.some((x) => x !== g.state.pc)) {
        const roster = ((g.state.actors[g.state.pc!]?.ext.origin as { roster?: string[] } | undefined)?.roster ?? []).filter((id) => g.state.actors[id])
        out.push(`- 出身名冊：${roster.join('、') || '（沒有）'}`)
        const mate = roster[0]
        if (mate) {
          try { await P.narrate(() => muster(g.k, g.state, { party: [mate] }), '召集') ; out.push(`- 正式召集 ${mate}；隊伍 ${g.state.party.join('、')}`) } catch (e) {
            out.push(`- 召集被擋：${(e as Error).message}；改用繞過`)
            sys(g, 'test.verify_party', [{ op: 'party', id: mate }], `（繞過）${mate} 入隊。`)
            out.push(`- （繞過）${mate} 入隊；隊伍 ${g.state.party.join('、')}`)
          }
        } else out.push('- 找不到起始夥伴')
      }
      const mates = g.state.party.filter((x) => x !== g.state.pc)
      const r = await diveRun(g, P, 'pleasure+夥伴')
      const names = mates.map((id) => g.state.actors[id]?.name ?? id)
      const stayOut = names.length > 0 && /外面|留在/.test(r.start ?? '') && names.some((n) => (r.start ?? '').includes(n))
      v('4（夥伴同行）', stayOut && r.battle === true, `隊伍夥伴 ${names.join('、') || '（沒有）'}；開戰：${r.battle}；開戰那一則寫夥伴留在外面：${stayOut}`)
      out.push('')
    }

    // ================= 5. org_under ③：沒甲板只有「守著身體」；有甲板兩個都在 =================
    out.push('## 5. org_under ③', '')
    for (const [i, deck] of [false, true].entries()) {
      const { g, P, desc } = await newPc('under', { deck }, 20261740 + i)
      out.push(`### 甲板：${deck ? '有' : '沒有'}`, '', `- ${desc}`)
      sys(g, 'test.verify_flags', [{ op: 'flag', key: 'story:org_under_zero', value: true }], '（繞過）設 org_under_zero。')
      if (g.state.location.block !== 'b_under_platform_market') {
        try { await P.narrate(() => arrive(g.k, g.state, 'b_under_platform_market'), '前往月台市') } catch (e) { out.push(`- 到不了月台市：${(e as Error).message}`) }
        await P.clear()
      }
      const e = forceNode(g, 'org_under', '3')
      out.push(`- ③ 開點：${e ?? 'ok'}；${optLine(g)}`)
      const labels = (windowView(g.k, g.state)?.options ?? []).filter((x) => !x.locked).map((x) => x.label)
      const ok = deck ? labels.includes('跟她下去') && labels.includes('守著身體') : labels.length === 1 && labels[0] === '守著身體'
      v(`5（${deck ? '有' : '沒有'}甲板）`, ok, `看得到（不灰）：${labels.join('、') || '（沒有）'}`)
      leave(g)
      out.push('')
    }

    // ================= 6. late-pleasure 的 fc_netvigil 1 照舊灰掉 =================
    out.push('## 6. late-pleasure 的 fc_netvigil 1', '')
    {
      const g = mk()
      const err = g.load(readFileSync(SAVES + 'late-pleasure.json', 'utf8'))
      if (err) throw new Error(`讀不了 late-pleasure：${err}`)
      applyContentOff(g.state as never)
      const P = new Player(g, ledger)
      await P.clear()
      const dk = deckOf(g)
      const e = forceNode(g, 'fc_netvigil', '1')
      const w = windowView(g.k, g.state)
      out.push(`- ext.bridge ${bridgeOf(g)}、deck_grade ${dk.grade}、has_deck ${dk.hasDeck}；開點 ${e ?? 'ok'}；${optLine(g)}`)
      const locked = w?.action?.locked ?? (e && /甲板/.test(e) ? e : null)
      v('6（fc_netvigil 1）', !!locked, `灰掉（開點被擋或動作灰）：${locked ?? '（沒灰）'}`)
    }

    const t = ledger.totals()
    const md = ['# 0s 重驗 0dn' + (DRY ? '（AI 關閉）' : ''), '', `自動產生（tests/real-ai/verify-0dn.test.ts；${new Date().toISOString()}）。開線、設旗標、入隊是標明的繞過（test.verify_*）；有沒有橋、甲板用建角草稿控制。`, '',
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '', '## 判定', '', ...verdicts, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}${DRY ? '0dn-dry' : '0dn'}.md`, md)
    if (!DRY) writeLedger('verify-0dn', ledger, { title: '0s 重驗 0dn 帳本' })
    expect(verdicts.length).toBeGreaterThan(0)
  }, 60 * 60 * 1000)
})
