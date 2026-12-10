// 0s 重驗 0dk 第 3 點（dev/work/0dk-net-battle-no-deck.md 驗收 3）：隊上有甲板的隊友、主角沒有甲板時，任務的 netfight 照常開戰，
// 隊友自己上場、主角留在外面（開戰那一則寫「你沒有甲板，這一場留在外面。」），打完回到任務點照舊。真 AI（Haiku）。
// 存檔 dev/reports/0s-saves/late-pleasure.json（主角沒有甲板）；隊友：存檔裡 deck_grade > 0 的 NPC，用標明的繞過（test.verify_party）入隊。
// 輸出：dev/reports/0s-verify/0dk-mate.md；帳本 dev/reports/0s-runs/verify-0dk-mate.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { QUEST_ACTIVITY, actNode, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { toMinutes } from '../../src/core'
import { installDraft as deckInstall } from '../../src/features/deck'
import { HAS_KEY, Ledger, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player, fightOutSafe } from './player'

const SAVES = '../dev/reports/0s-saves/'
const OUT = '../dev/reports/0s-verify/'
const sys = (g: Game, action: string, changes: unknown[], summary: string) =>
  g.commit({ kind: 'system', action, location: { ...g.state.location }, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } } as never)

describe.skipIf(!HAS_KEY)('0s 重驗 0dk 第 3 點', () => {
  it('隊友有甲板、主角沒有', async () => {
    const ledger = new Ledger()
    const out: string[] = []
    const deck = (g: Game, id: string) => (g.k.stats.hasStat('deck_grade') ? g.k.stats.stat(g.state, id, 'deck_grade') : 0)
    for (const [quest, node] of [['fc_netvigil', '1'], ['cp_mashiro', '1']] as const) {
      const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: 'closing' } })
      const err = g.load(readFileSync(SAVES + 'late-pleasure.json', 'utf8'))
      if (err) throw new Error(err)
      const P = new Player(g, ledger)
      await P.clear()
      const mate = g.state.party.find((x) => x !== g.state.pc) ?? (g.state.actors.npc_ray ? 'npc_ray' : undefined) // 後期存檔隊上沒人：帶起始夥伴雷
      out.push(`## ${quest} ${node}`, '')
      if (!mate) { out.push('- 存檔隊上沒有夥伴'); continue }
      // 繞過：給夥伴一副入門甲板（照 inner-sea.test.ts ensureDeck 的樣子），沒有橋就照主角的橋參數補
      const ext = g.state.actors[mate]!.ext as Record<string, unknown>
      const raw = (ext.cyber ?? {}) as { pieces?: unknown[] }
      const piece = { uid: 'cd_mate', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', parts: { chip: ['part_standard_chip_100', 'part_standard_chip_100'], software: 'part_balanced_alloc_100', power: 'part_standard_battery_100' }, state: 'new', sink: 5, at: 480 }
      const ch: unknown[] = [{ op: 'actor.ext', id: mate, key: 'cyber', value: { ...raw, pieces: [...(raw.pieces ?? []), piece] } }]
      const pcBridge = (g.state.actors[g.state.pc!]!.ext as Record<string, unknown>).bridge
      if (!ext.bridge && pcBridge) ch.push({ op: 'actor.ext', id: mate, key: 'bridge', value: pcBridge })
      const kit = ['cs_support_hotline_1', 'cs_light_blade_1', 'cs_static_1']
      ch.push(...kit.map((id) => ({ op: 'item', id, qty: 1 })))
      if (!g.state.party.includes(mate)) ch.push({ op: 'party', id: mate })
      sys(g, 'test.verify_mate_deck', ch, `（繞過）${mate} 補入門甲板${!ext.bridge ? '與橋' : ''}、背包補三件構裝。`)
      for (const id of kit) { try { g.commit(deckInstall(g.k, g.state, mate, id)) } catch (e) { out.push(`- 裝 ${id} 被擋：${(e as Error).message}`) } }
      out.push(`- 主角甲板 ${deck(g, g.state.pc!)}；夥伴 ${mate}（${g.state.actors[mate]?.name}）甲板 ${deck(g, mate)}、橋 ${(g.state.actors[mate]!.ext as Record<string, unknown>).bridge ? '有' : '沒有'}`)
      sys(g, 'test.verify_party', [...g.state.party.filter((x) => x !== g.state.pc && x !== mate).map((id) => ({ op: 'party', id, remove: true }))], `（繞過）隊上只留 ${mate}。`)
      const store = readStore(g.state)
      store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
      sys(g, 'test.verify_quest', [storeChange(store)], `（繞過）${quest} 寫成進行中。`)
      try { g.launch(QUEST_ACTIVITY, { quest, node }) } catch (e) { out.push(`- 開點被擋：${(e as Error).message}`); continue }
      const w = windowView(g.k, g.state)
      out.push(`- 隊伍：${g.state.party.join('、')}；動作 ${w?.action?.kind ?? '-'}，灰：${w?.action?.locked ?? '（沒灰）'}`)
      if (!w?.action || w.action.locked) continue
      const r0 = ledger.rows.length
      const reps = await P.narrate(() => actNode(g.k, g.state), '照做')
      const start = reps.at(-1)
      for (const x of reps) out.push(`- ${x === start ? '最後' : ''}報告：${x.action}｜${x.outcome?.summary ?? ''}`, `  - 正文前 200 字：${proseOf(x).slice(0, 200).replace(/\n+/g, ' ')}`)
      if (g.battle) {
        const us = (g.battle as unknown as { units?: unknown }).units
        const list = (Array.isArray(us) ? us : us && typeof us === 'object' ? Object.entries(us).map(([k, v]) => ({ id: k, ...(v as object) })) : []) as Array<{ id: string; side?: string; actor?: string }>
        const sides = JSON.stringify(list.map((u) => `${u.side ?? '?'}:${u.actor ?? u.id}`))
        out.push(`- 戰鬥 ${g.battle.mode}；單位 ${sides.slice(0, 300)}；主角在場：${sides.includes(`:${g.state.pc}"`) ? '是' : '否'}`)
        const r = await fightOutSafe(g)
        await g.textsIdle()
        out.push(`- 結果 ${r?.outcome}${r?.stuck ? `（${r.stuck}）` : ''}；narrate ${ledger.rows.slice(r0).filter((x) => x.task === 'narrate').length} 次`)
      } else out.push('- 沒開戰')
      const w2 = windowView(g.k, g.state)
      out.push(`- 打完：視窗 ${w2 ? `${w2.title ?? ''}／動作 ${w2.action?.kind ?? '-'}` : '（沒有）'}；任務日誌 ${JSON.stringify(readStore(g.state).active[quest]?.nodes ?? {}).slice(0, 200)}`, '')
    }
    const t = ledger.totals()
    const md = ['# 0s 重驗 0dk 第 3 點（隊友有甲板、主角沒有）', '', `自動產生（tests/real-ai/verify-0dk-mate.test.ts；${new Date().toISOString()}）。入隊、開線是標明的繞過。`, '', `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}`, '', ...out, ''].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}0dk-mate.md`, md)
    writeLedger('verify-0dk-mate', ledger, { title: '0s 重驗 0dk 第 3 點帳本' })
    expect(out.length).toBeGreaterThan(0)
  }, 40 * 60 * 1000)
})
