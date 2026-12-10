// 0s 重驗 0dk（任務點的內海戰鬥只帶有橋＋有甲板的人；全隊沒甲板就灰掉；沒進展的回合不再寫正文）與
// 0da（cp_shiori 4a「談條件」的 DC 照旗標加減；談不成的兩種台詞；bq_rin_1 兩種結局的分支句）。真 AI（Haiku）。
// 存檔：dev/reports/0s-saves/late-pleasure.json（沒有甲板）、late-hive.json（有甲板）。開任務線與設旗標都是標明的繞過（test.verify_*）。
// 輸出：dev/reports/0s-verify/0dk-0da.md；帳本 dev/reports/0s-runs/verify-0dk-0da.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { QUEST_ACTIVITY, actNode, leaveNode, placeOfState, questMarkers, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { gridHere, toMinutes } from '../../src/core'
import { FORMAL, HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { arrive, enterFacility } from '../../src/features/world'
import { proseOf } from './flow'
import { Player, fightOutSafe } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

/** 繞過：把一條線寫成進行中，指定的任務點直接開（開點走正式的 launch）。 */
function forceNode(g: Game, quest: string, node: string, done: string[] = []): string | null {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: Object.fromEntries(done.map((d) => [d, { at: 0, branch: 'success' }])), picks: {}, clocks: {}, picked: {} } as never
  sys(g, 'test.verify_quest', [storeChange(store)], `（繞過）${quest} 寫成進行中。`)
  try { g.launch(QUEST_ACTIVITY, { quest, node }); return null } catch (e) { return (e as Error).message }
}

describe.skipIf(!HAS_KEY)('0s 重驗 0dk、0da', () => {
  it('0dk 與 0da', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const load = async (save: string) => {
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const err = g.load(readFileSync(SAVES + save, 'utf8'))
      applyContentOff(g.state as never) // OFF_TAGS=pc_unwilling：避開 E2（ev_ad_drug_spiked_honey 關不掉）
      if (err) throw new Error(`讀不了 ${save}：${err}`)
      const P = new Player(g, ledger)
      await P.clear()
      return { g, P }
    }
    const deckOf = (g: Game) => (g.k.stats.hasStat('deck_grade') && g.k.stats.stat(g.state, 'pc', 'deck_grade') > 0 ? '有' : '沒有')
    /** 照任務點的位置走過去（world.arrive 直接到街區＝繞過，進店照正式的做法），再開點。 */
    const goNode = async (g: Game, P: Player, quest: string, node: string, done: string[] = []): Promise<string | null> => {
      const q = (FORMAL.content.quest as unknown as Array<{ id: string; nodes: Array<{ id: string; at?: { where?: string; block?: string; facility?: string } }> }>).find((x) => x.id === quest)!
      const at = q.nodes.find((n) => n.id === node)?.at
      if (at?.where === 'block' && at.block && at.block !== g.state.location.block) { try { await P.narrate(() => arrive(g.k, g.state, at.block!), `前往 ${at.block}`) } catch (e) { return `到不了 ${at.block}：${(e as Error).message}` } await P.clear() }
      if (at?.facility && g.state.location.facility !== at.facility) {
        // 先走到店門口那一格（照玩家：看地圖上的任務標記走過去）
        const store0 = readStore(g.state)
        store0.active[quest] = store0.active[quest] ?? ({ since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never)
        sys(g, 'test.verify_quest', [storeChange(store0)], `（繞過）${quest} 寫成進行中。`)
        const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
        // 照玩家：看地圖上的 F 標記走過去（任務標記沒有就看街區圖上那一格）
        const here = gridHere(g.k, g.state)
        const fm = here?.sheet.marker(at.facility)
        const dest = mk?.at ? [mk.at.x, mk.at.y] as [number, number] : fm ? [fm.at[0], fm.at[1]] as [number, number] : null
        if (dest) { const r = g.gridMove(dest); if (r.status !== 'applied') return `走不到 ${at.facility}：${r.reason}`; await P.clear() }
        if (g.state.location.facility === at.facility) return forceNode(g, quest, node, done) // 站在街上的設施格（招呼站之類，沒有小地圖）就到了
        let why = ''
        for (let h = 0; h < 24; h++) {
          try { await P.narrate(() => enterFacility(g.k, g.state, at.facility!), '進店'); why = ''; break } catch (e) {
            why = (e as Error).message
            if (!why.includes('沒有開')) break
            sys(g, 'test.verify_wait', [{ op: 'time', minutes: 60 }], '（繞過）在門口等一小時。')
          }
        }
        if (why) return `進不了 ${at.block}/${at.facility}：${why}`
      }
      return forceNode(g, quest, node, done)
    }

    const ONLY = process.env.VER_ONLY === 'fail' // 只跑「談不成的台詞」，報告另存 0da-fail.md
    let bad = 0
    if (!ONLY) {
    // ---- 0dk 第 1 點：沒有甲板（late-pleasure）：越牆者灰掉、不開戰 ----
    out.push('## 0dk', '')
    for (const [save, quest, node] of [['late-pleasure.json', 'fc_netvigil', '1'], ['late-pleasure.json', 'cp_mashiro', '1'], ['late-pleasure.json', 'fx_lian', '3a'], ['late-hive.json', 'cp_mashiro', '1']] as const) {
      const { g } = await load(save)
      const err = await goNode(g, (await Promise.resolve(null), new Player(g, ledger)), quest, node)
      const w = windowView(g.k, g.state)
      out.push(`- ${save}（甲板：${deckOf(g)}）${quest} ${node}：開點 ${err ?? 'ok'}；動作 ${w?.action?.kind ?? '-'}，灰掉的原因：${w?.action?.locked ?? '（沒灰）'}；選項 ${(w?.options ?? []).map((o) => `${o.label}${o.locked ? `［灰：${o.locked}］` : ''}`).join('、') || '-'}`)
      if (w?.action && !w.action.locked) {
        try { g.commit(actNode(g.k, g.state)) } catch (e) { out.push(`  - 照做被擋：${(e as Error).message}`) }
        out.push(`  - 照做之後：戰鬥 ${g.battle ? '開了' : '沒開'}`)
      }
    }
    // ---- 0dk 第 2、4 點：有甲板（late-hive）：照常開戰；沒進展的回合只寫前 2 個 ----
    {
      const { g } = await load('late-hive.json')
      const err = forceNode(g, 'fc_netvigil', '1')
      const w = windowView(g.k, g.state)
      out.push(`- late-hive.json（甲板：${deckOf(g)}）fc_netvigil 1：開點 ${err ?? 'ok'}；動作 ${w?.action?.kind ?? '-'}，灰：${w?.action?.locked ?? '（沒灰）'}`)
      if (w?.action && !w.action.locked) {
        const r0 = ledger.rows.length
        g.commit(actNode(g.k, g.state))
        out.push(`  - 照做之後：戰鬥 ${g.battle ? `開了（${g.battle.mode}）` : '沒開'}`)
        const start = g.state.reports.at(-1)
        out.push(`  - 開戰那一則：${start?.action}｜${start?.outcome?.summary ?? ''}`)
        if (g.battle) {
          const r = await fightOutSafe(g)
          await g.textsIdle()
          const rounds = ledger.rows.slice(r0).filter((x) => x.task === 'narrate')
          out.push(`  - 結果 ${r?.outcome}${r?.stuck ? `（${r.stuck}）` : ''}；這場叫了 narrate ${rounds.length} 次`)
          const rep = g.state.reports.filter((x) => /^battle\.|combat/.test(x.action ?? '')).slice(-3)
          for (const x of rep) out.push(`  - ${x.action}：${(proseOf(x) || x.outcome?.summary || '').slice(0, 120)}`)
        }
      }
    }

    // ---- 0da：cp_shiori 4a 的 DC ----
    out.push('', '## 0da：cp_shiori 4a「談條件」的 DC', '', '| 來的路 | policy | reads | fought | DC | 期待 |', '|---|---|---|---|---|---|')
    const expectDc = (v: boolean, p: boolean, r: boolean, f: boolean) => 19 + (p ? -3 : 0) + (r ? -2 : 0) + (f ? 2 : 0) + (v ? 3 : 0)
    for (const v of [false, true]) {
      for (const p of [false, true]) for (const r of [false, true]) for (const f of [false, true]) {
        if (v && !p) continue // V 必有 P
        const { g } = await load('late-pleasure.json')
        const flags = [v ? 'cp_shiori_voice_lost' : 'cp_shiori_talk', ...(p ? ['cp_shiori_policy'] : []), ...(r ? ['cp_shiori_reads'] : []), ...(f ? ['cp_shiori_fought'] : [])]
        sys(g, 'test.verify_flags', [...flags.map((x) => ({ op: 'flag', key: `story:${x}`, value: true })), { op: 'meter', kind: 'affinity', key: 'npc_shiori', set: 80 }], `（繞過）${flags.join('、')}`)
        const err = await goNode(g, new Player(g, ledger), 'cp_shiori', '4a')
        const opt = windowView(g.k, g.state)?.options.find((o) => o.label === '談條件')
        const dc = opt?.check?.dc
        const want = expectDc(v, p, r, f)
        if (dc !== want) bad++
        out.push(`| ${v ? '公開直播失敗（voice_lost）' : '我去跟他談（talk）'} | ${p ? '有' : ''} | ${r ? '有' : ''} | ${f ? '有' : ''} | ${dc ?? `（${err ?? '沒有這個選項'}）`} | ${want}${dc === want ? '' : ' ✘'} |`)
      }
    }
    }
    // 談不成的兩種台詞（有／沒有 onair）：一直試到談不成為止（最多 6 次，每次重讀存檔）
    out.push('', '## 0da：談不成的台詞', '')
    for (const onair of [true, false]) {
      let got = ''
      for (let t = 0; t < 12 && !got; t++) {
        const { g, P } = await load('late-pleasure.json')
        // 繞過：談判基本功歸零，才看得到談不成（後期存檔 6 次都談成）
        const neg = g.state.actors[g.state.pc!]?.skills?.negotiate ?? 0
        if (neg > 0) sys(g, 'test.verify_skill', [{ op: 'actor.skill', id: g.state.pc, skill: 'negotiate', delta: -neg }], '（繞過）談判歸零。')
        const flags = ['cp_shiori_talk', 'cp_shiori_fought', ...(onair ? ['cp_shiori_onair'] : [])]
        sys(g, 'test.verify_flags', [...flags.map((x) => ({ op: 'flag', key: `story:${x}`, value: true })), { op: 'meter', kind: 'affinity', key: 'npc_shiori', set: 80 }, ...Array.from({ length: t }, () => ({ op: 'rng', advance: 1 }))], `（繞過）${flags.join('、')}`)
        const ferr = await goNode(g, P, 'cp_shiori', '4a')
        if (ferr || !windowView(g.k, g.state)) { got = `（開不了 4a：${ferr ?? '沒有視窗'}）`; break }
        const reps = await P.narrate(() => actNode(g.k, g.state, '談條件'), '談條件')
        const failed = g.state.flags['story:cp_shiori_deal_failed'] === true
        const dealt = g.state.flags['story:cp_shiori_end_deal'] === true
        const wv = windowView(g.k, g.state)
        const all = reps.map((x) => `${x.action}｜${x.outcome?.result ?? ''}｜${x.outcome?.summary ?? ''}｜正文：${proseOf(x).slice(0, 200)}`).join(' ／ ')
        if (failed) got = `談不成（第 ${t + 1} 次）；視窗文字：${wv?.text ?? '-'}；報告：${all}`
        else if (t === 11) got = `（12 次都談成：end_deal=${dealt}）最後一次：${all}`
        if (windowView(g.k, g.state)?.can_leave) { try { g.commit(leaveNode(g.k, g.state)) } catch { /* */ } }
      }
      out.push(`- onair ${onair ? '有' : '沒有'}：${got}`)
    }

    // ---- 0da：bq_rin_1 的分支句 ----
    if (!ONLY) {
    out.push('', '## 0da：bq_rin_1 的分支句', '')
    for (const flags of [['fc_tokko_end_rin'], ['fc_tokko_end_eighth_kasumi'], ['fc_tokko_end_eighth_yours'], ['fc_tokko_end_rin', 'fc_tokko_end_eighth_yours']]) {
      const { g } = await load('late-pleasure.json')
      const ALL = ['fc_tokko_end_rin', 'fc_tokko_end_eighth_kasumi', 'fc_tokko_end_eighth_yours']
      sys(g, 'test.verify_flags', ALL.map((x) => ({ op: 'flag', key: `story:${x}`, value: flags.includes(x) })), `（繞過）只留 ${flags.join('、')}`)
      const rerr = await goNode(g, new Player(g, ledger), 'bq_rin', 'bq_rin_1')
      if (rerr) out.push(`  - 開點：${rerr}`)
      out.push(`- ${flags.join('＋')}：${windowView(g.k, g.state)?.text ?? '（沒有視窗）'}`)
    }
    }

    const t = ledger.totals()
    const md = ['# 0s 重驗 0dk、0da', '', `自動產生（tests/real-ai/verify-0dk-0da.test.ts；${new Date().toISOString()}）。開線、設旗標是標明的繞過。`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}${ONLY ? '0da-fail' : '0dk-0da'}.md`, md)
    writeLedger('verify-0dk-0da', ledger, { title: '0s 重驗 0dk、0da 帳本' })
    expect(bad, '0da 的 DC 有不符').toBe(0)
  }, 60 * 60 * 1000)
})
