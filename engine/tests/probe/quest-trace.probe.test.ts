// 探針：一條任務線從話題開頭 → 三個任務點（含 dress 鎖）→ 結局（旗標、計數器、mech_grant）→ feed 貼文 → later 隔天近況。
// 特別追：審查 dev/reviews/2026-12-03-M6.md 應修第 4 條——同一輪接續草稿（report.after／time.passed 的 followUps，全部從同一份 work 算、依序提交）
//   整份換掉的 ext（gear.wardrobe 的 locks／stash、quest 的 storeChange）會不會互相蓋掉；dress 的 until 鎖會不會留下來。
// 規格：dev/adr/0021 第四、五、八節（任務點的 dress、feed、later、quest.node 拍子是資料慣例）、M6-plan「收尾」、審查應修第 4 條；DATA 14.4～14.7；EVENTS 2.4.2。
// 情境：M6_SETUPS.quest_demo（示意線「何伯的鑰匙」：npc 開頭、key／lock／gate／loud／quiet／finale；站在四號塔巷子樓長室）；固定種子 6、AI 關閉。
// 要輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/quest-trace.probe.test.ts

import { writeFileSync } from 'node:fs'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Change, ProbeEvent, Report } from '../../src'
import { effectCtx, toMinutes } from '../../src'
import { locksOf } from '../../src/features/gear'
import { pendingLater, visiblePosts } from '../../src/features/later'
import { mechsOf } from '../../src/features/mech'
import { newsOf } from '../../src/features/npcs'
import { actNode, leaveNode, openNode, questLog, questMarkers, storyFlag, talkQuest, topicRows, windowView } from '../../src/features/quest'
import type { QuestLogEntry, QuestPlace } from '../../src/features/quest'
import type { Game } from '../../src/shell/game'
import { M6_BLOCKS, M6_DISTRICT, M6_HEBO, M6_QUEST, M6_SCARF, M6_SETUPS, m6World, passTime, standAt, summarize } from '../../src/testkit'
import { short, tracer } from './trace'
import type { Tracer } from './trace'

vi.setConfig({ testTimeout: 120_000 })
type Rec = Record<string, any>

const SECTIONS: Array<{ title: string; T: Tracer }> = []

const place = (facility?: string): QuestPlace => ({ district: M6_DISTRICT, block: M6_BLOCKS.lane, ...(facility ? { facility } : {}) }) as QuestPlace
const marks = (g: Game, facility?: string): string[] => questMarkers(g.k, g.state, place(facility)).filter((m) => m.quest === M6_QUEST).map((m) => m.node ?? 'start').sort()
const entry = (g: Game): QuestLogEntry | undefined => questLog(g.k, g.state).flatMap((x) => x.quests).find((q) => q.id === M6_QUEST)
const snapshot = (g: Game): string => {
  const e = entry(g)
  const locks = locksOf(g.state, 'pc').map((l) => `${l.id}（until ${JSON.stringify(l.until)}）`)
  return `${e ? `${e.status}${e.ending ? `/${(e.ending as Rec).id}` : ''}、完成 ${e.done.map((n) => n.node).join('→') || '無'}、錯過 ${e.missed.map((n) => n.node).join('、') || '無'}` : '線還沒開頭'}；鎖 ${locks.join('；') || '無'}`
}

// ---- 同一輪接續草稿的撞鍵偵測 ----
// 提交時 report.after 與 time.passed 的回答（接續草稿）全部從同一份 work 算，之後才依序提交（core/state/commit.ts 的 commitInto）。
// 探針事件裡 hook.call 是即時發的：同一次 hooks.run 的各擁有者緊鄰；接續草稿提交時的 report.before 掛鉤會把它們隔開。所以「連續的 report.after／time.passed 的 hook.call」就是同一輪的兄弟草稿。
// 兩份兄弟草稿寫同一個整份換掉的鍵（ext 的 key、gear.wardrobe 的 id、actor.ext 的 id＋key）就是撞鍵：後提交的那份用的是舊狀態。

interface Draft { action: string; kind: string; changes: Change[] }
const keysOf = (d: Draft): string[] => {
  const out = new Set<string>()
  for (const c of d.changes as Rec[]) {
    if (c.op === 'ext') out.add(`ext:${c.key}`)
    else if (c.op === 'gear.wardrobe') out.add(`gear.wardrobe:${c.id}`)
    else if (c.op === 'actor.ext') out.add(`actor.ext:${c.id}:${c.key}`)
  }
  return [...out]
}
interface Hit { key: string; owners: string[]; actions: string[] }
function collisions(events: readonly ProbeEvent[]): { hits: Hit[]; groups: number } {
  const hits: Hit[] = []
  let groups = 0
  let group: Array<{ owner: string; d: Draft }> = []
  const flush = (): void => {
    if (group.length > 1) {
      groups++
      const byKey = new Map<string, Array<{ owner: string; d: Draft }>>()
      for (const g of group) for (const key of keysOf(g.d)) byKey.set(key, [...(byKey.get(key) ?? []), g])
      for (const [key, list] of byKey) if (list.length > 1) hits.push({ key, owners: list.map((x) => x.owner), actions: list.map((x) => x.d.action) })
    }
    group = []
  }
  for (const e of events) {
    const d = e.data as Rec
    if (e.type === 'hook.call' && (d.hook === 'report.after' || d.hook === 'time.passed')) {
      if (Array.isArray(d.result)) for (const x of d.result as Draft[]) group.push({ owner: d.owner as string, d: x })
    } else flush()
  }
  flush()
  return { hits, groups }
}

/** 一步：T.step 照常記，再多記這一步的兄弟草稿與撞鍵。 */
async function stepC(g: Game, T: Tracer, name: string, fn: () => Report[]): Promise<{ reports: Report[]; hits: Hit[] }> {
  let hits: Hit[] = []
  const reports = await T.step(name, async () => {
    g.k.probe.start()
    const r = fn()
    const ev = g.k.probe.stop()
    const c = collisions(ev)
    hits = c.hits
    T.line(`- 兄弟草稿（同一輪的接續草稿）：${c.groups} 組有兩份以上；撞鍵 ${c.hits.length ? short(c.hits, 500) : '無'}`)
    return r
  })
  return { reports, hits }
}

afterAll(() => {
  const out = process.env.PROBE_OUT
  if (!out) return
  const L: string[] = [
    '# 探針紀錄：任務線「何伯的鑰匙」（2026-12-03）', '',
    '腳本：`engine/tests/probe/quest-trace.probe.test.ts`（輸出：`PROBE_OUT=<檔案> npx vitest run tests/probe/quest-trace.probe.test.ts`）。',
    '情境：`M6_SETUPS.quest_demo`（四號塔巷子樓長室，何伯在，線還沒開頭；種子 6、AI 關閉）。示意線 `oth_tw6_keys`：npc 開頭 → key（story）→ lock（check、期限 5 天）→ gate（choice、任務點的 dress 鎖到這一點結束）→ loud／quiet（互斥）→ finale（結局 good：mech_grant）。',
    '規格：dev/adr/0021 第四節（任務線）、第五節（feed、later）、第八節（dress）；DATA 14.4～14.7；EVENTS 2.4.2；審查 dev/reviews/2026-12-03-M6.md 應修第 4 條。', '',
  ]
  const all: string[] = []
  const notes: string[] = []
  for (const { title, T } of SECTIONS) {
    L.push(`# ${title}`, ...T.lines, '')
    all.push(...T.mismatches)
    notes.push(...T.notes)
  }
  L.push('# 記下的事（規格沒寫清楚、不算違反）', '', ...(notes.length ? notes.map((n) => `- ${n}`) : ['- （無）']), '', '# 和規格不一致的地方', '', ...(all.length ? all.map((n) => `- ${n}`) : ['- （這一輪沒有）']))
  writeFileSync(out, `${L.join('\n')}\n`)
})

describe('探針：任務線', () => {
  it('1 從話題開頭走到結局、feed、later', async () => {
    const { game: g } = M6_SETUPS.quest_demo({ seed: 6 })
    const T = tracer(g, () => snapshot(g))
    SECTIONS.push({ title: '一、話題開頭 → 三個任務點 → 結局 → feed → later', T })
    let totalHits: Hit[] = []
    const run = async (name: string, fn: () => Report[]): Promise<Report[]> => {
      const r = await stepC(g, T, name, fn)
      totalHits = totalHits.concat(r.hits)
      return r.reports
    }

    T.head('開頭之前')
    T.line(`- 何伯的話題：${short(topicRows(g.k, g.state, M6_HEBO))}；樓長室標記 ${short(marks(g, 'F1'))}；日誌 ${entry(g) ? '有' : '沒有'}`)
    T.same('Q1', '何伯有一個話題「quest:<線>」', [`quest:${M6_QUEST}`], topicRows(g.k, g.state, M6_HEBO).map((t) => t.id), 'dev/adr/0021 第四節「開頭」npc 列')

    T.head('話題開頭 → 領備用鑰匙（story 直接結算）')
    await run('quest.talk（話題開頭）', () => g.commit(talkQuest(g.k, g.state, M6_QUEST)))
    T.line(`- 開頭之後：${snapshot(g)}；開著的點 ${short(marks(g, 'F1'))}`)
    const t0 = g.state.time
    await run('openNode key（story：旗標、計數器、feed、xp）', () => g.commit(openNode(g.k, g.state, M6_QUEST, 'key')))
    T.line(`- 旗標 ${storyFlag('oth_tw6_key')} = ${short(g.state.flags[storyFlag('oth_tw6_key')])}；計數器 story:truth = ${g.state.counters['story:truth']}；counter_log = ${short((g.state.ext.quest as Rec)?.counter_log, 300)}`)
    T.line(`- later 佇列：${short(pendingLater(g.state), 400)}；貼文現在看得到：${short(visiblePosts(g.k, g.state, 0).map((p) => p.text))}`)
    T.same('Q2', 'key 的旗標立起來', true, !!g.state.flags[storyFlag('oth_tw6_key')], 'DATA 14.6 set_flags；0021 第四節（旗標 story:<名稱>）')
    T.same('Q3', '計數器 truth +1', 1, g.state.counters['story:truth'], 'DATA 14.6 counters')
    T.same('Q4', 'feed 排在兩小時後，現在看不到', [], visiblePosts(g.k, g.state, 0).filter((p) => p.who === M6_HEBO), 'DATA 14.6 feed.delay_hours；0021 第五節')
    const clock = (g.state.ext.quest as Rec)?.active?.[M6_QUEST]?.clocks
    T.line(`- lock 的期限計時（clocks）：${short(clock)}（key 的旗標第一次立起來時 quest 的 report.after 記下，0021 第四節）`)
    T.same('Q5', '旗標 oth_tw6_key 立起來時記下計時', true, typeof clock?.oth_tw6_key === 'number' || typeof clock?.[storyFlag('oth_tw6_key')] === 'number', '0021 第四節「期限 days 的起算：quest 在 report.after 看到 story:<from> 第一次立起來時記 clocks」')

    T.head('第二點：談價錢（check；DC 10；要 key 的旗標與 truth ≥ 1）')
    standAt(g, M6_BLOCKS.lane, 'F2')
    await run('openNode lock', () => g.commit(openNode(g.k, g.state, M6_QUEST, 'lock')))
    T.line(`- 視窗：${short(windowView(g.k, g.state), 500)}`)
    await run('actNode（check）', () => g.commit(actNode(g.k, g.state)))
    T.line(`- 之後：${snapshot(g)}；標記 ${short(marks(g))}`)

    T.head('第三點：後門（choice；任務點的 dress：紅圍巾，鎖到這一點結束）')
    standAt(g, M6_BLOCKS.lane, 'E1')
    await run('openNode gate（套用 dress）', () => g.commit(openNode(g.k, g.state, M6_QUEST, 'gate')))
    const lockNow = locksOf(g.state, 'pc')
    T.line(`- 開了之後的鎖：${short(lockNow, 500)}；穿著 ${short((g.state.actors.pc!.ext.gear as Rec).worn)}、飾品 ${short((g.state.actors.pc!.ext.gear as Rec).acc)}`)
    T.same('Q6', 'gate 開的時候圍巾鎖著：id quest:<線>:gate、by 何伯、until 這一點', { id: `quest:${M6_QUEST}:gate`, by: M6_HEBO, until: [{ k: 'node', quest: M6_QUEST, node: 'gate' }], item: M6_SCARF }, { id: lockNow[0]?.id, by: lockNow[0]?.by, until: lockNow[0]?.until, item: (lockNow[0]?.put as Rec | undefined)?.neck }, 'dev/adr/0021 第八節「任務點的 dress 欄位」；DATA 14.4')
    await run('actNode（選「從後巷繞」）', () => g.commit(actNode(g.k, g.state, '從後巷繞')))
    T.line(`- 之後：${snapshot(g)}；報告 ${short(g.state.reports.slice(-4).map((r) => r.action))}`)
    T.same('Q7', 'gate 結束：鎖到期換回（沒有留下的 node 鎖）', [], locksOf(g.state, 'pc'), '0021 第八節「期限 node」；EVENTS 2.4.2')
    T.same('Q8', 'gate 的拍子 quest.node 有 data { quest, node }', true, g.state.reports.some((r) => r.timeline.some((b) => b.tag === 'quest.node' && (b.data as Rec)?.node === 'gate' && (b.data as Rec)?.quest === M6_QUEST)), '0021 第四節「報告」（資料慣例）')

    T.head('兩小時後：feed 的貼文看得到')
    const pre = visiblePosts(g.k, g.state, 0).map((p) => p.text)
    await run('過 120 分鐘', () => passTime(g, 120))
    const post = visiblePosts(g.k, g.state, 0).map((p) => p.text)
    T.line(`- 之前：${short(pre)}；之後：${short(post)}（key 結算時間 ${short(t0)}）`)
    T.same('Q9', '兩小時後何伯的貼文出現', true, post.includes('樓長把一串舊鑰匙交給了新來的住戶。'), '0021 第五節（feed：算好出現的時間）')

    T.head('第四點：當眾宣布（loud；互斥關掉 quiet；計數器；later 24 小時）')
    standAt(g, M6_BLOCKS.lane, 'F3')
    await run('openNode loud', () => g.commit(openNode(g.k, g.state, M6_QUEST, 'loud')))
    T.line(`- 之後：${snapshot(g)}；wall = ${g.state.counters['story:wall']}、hizakura = ${g.state.counters['story:hizakura']}；later 佇列 ${short(pendingLater(g.state), 300)}`)
    T.same('Q10', '互斥：loud 做了，quiet 被關掉', ['quiet'], entry(g)!.missed.map((n) => n.node), 'DATA 14.7；0021 W29')
    T.same('Q11', '計數器 wall +1、hizakura −1', [1, -1], [g.state.counters['story:wall'], g.state.counters['story:hizakura']], 'DATA 14.6')

    T.head('結局 finale（complete: good → 獎勵 mech_grant）')
    await run('openNode finale', () => g.commit(openNode(g.k, g.state, M6_QUEST, 'finale')))
    T.line(`- 之後：${snapshot(g)}；機甲 ${short(mechsOf(g.state), 500)}`)
    T.same('Q12', '線完成、結局 good', { status: 'done', ending: 'good' }, { status: entry(g)?.status, ending: (entry(g)?.ending as Rec | undefined)?.id }, 'DATA 14.6 complete')
    T.same('Q13', 'mech_grant：標準機落在整備坑、機師主角、耐久滿', { frame: 'mf_tw6_std_1', pilot: 'pc', where: 'yard', durability_now: 33 }, { frame: mechsOf(g.state)[0]?.frame, pilot: mechsOf(g.state)[0]?.pilot, where: mechsOf(g.state)[0]?.where, durability_now: mechsOf(g.state)[0]?.durability_now }, 'dev/adr/0021 第十二節示意線；mech_grant（M6-mech-own）')

    T.head('隔天：later 生效，何伯多一則近況')
    T.line(`- 之前 later 佇列 ${short(pendingLater(g.state), 300)}；何伯近況 ${short(newsOf(g.state, M6_HEBO).map((n) => n.text))}`)
    await run('過 26 小時', () => passTime(g, 26 * 60))
    T.line(`- 之後 later 佇列 ${short(pendingLater(g.state), 300)}；何伯近況 ${short(newsOf(g.state, M6_HEBO).map((n) => n.text))}`)
    T.same('Q14', '隔天何伯的近況多一則', true, newsOf(g.state, M6_HEBO).map((n) => n.text).includes('何伯把後門的事講給整棟樓聽。'), '0021 第五節（later 的 life → npc_news）')
    T.same('Q15', 'later 生效一次後佇列空了', 0, pendingLater(g.state).length, '0021 第五節「到時間的一次生效」')

    T.head('整條走完：接續草稿撞鍵的總帳')
    T.line(`- 整條線 ${totalHits.length} 次撞鍵：${short(totalHits)}`)
    T.same('Q16', '示意線走一遍，沒有任何一輪的兄弟草稿寫同一個整份換掉的鍵', [], totalHits, '審查應修第 4 條（這一條是「正常走一遍會不會發生」）')
  })

  it('2 審查應修第 4 條：同一輪接續草稿蓋掉（gear.wardrobe 的 until 鎖）', async () => {
    // 內容：gate 的選項「從後巷繞」的結果多一個效果 contract_end（任務點的結果解除主角的契約——任務線解約是正當的內容寫法）；
    // 主角先簽一份有「指定服裝」規矩（dress，鎖 ct_<規矩>，穿白襯衫）的契約。gate 結束的同一份報告裡：
    //   gear 的 report.after（到期：node 鎖到期，從報告後的狀態算，此時 ct_ 鎖還在）與 contract 的 report.after（dressOff：契約已經不在了，換回 ct_ 鎖，此時 node 鎖還在）各出一份 gear.wardrobe（整份 locks 換掉）。
    const w = m6World()
    const quest = (w.content.quest as Rec[]).find((q) => q.id === M6_QUEST)!
    const gate = quest.nodes.find((n: Rec) => n.id === 'gate')
    gate.options[1].success.effects = [{ kind: 'contract_end', how: 'released' }]
    const { game: g } = M6_SETUPS.quest_demo({ seed: 6, world: w })
    const T = tracer(g, () => snapshot(g))
    SECTIONS.push({ title: '二、應修第 4 條：同一輪接續草稿——gear.wardrobe 的 until 鎖', T })
    T.head('做法')
    T.line('- 內容改一處：gate 的選項「從後巷繞」的結果多 `effects: [{ kind: "contract_end", how: "released" }]`（任務點的結果解約）；其餘不動。')
    T.line('- 主角先簽一份有指定服裝規矩的契約（contract_sign，規矩 dress 白襯衫，鎖 id `ct_<規矩>`），再走 key → lock → gate。')
    // 契約：holder 用何伯（場內的 npc）；規矩穿白襯衫（upper）；圍巾（neck）是 gate 的鎖，兩把鎖不同格
    const holder = { kind: 'person', name: '何伯', npc: M6_HEBO, place: { district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' } }
    const sign = g.k.effects.resolve([{ kind: 'contract_sign', holder, type: 'private', report_weekday: 2, rules: [{ kind: 'dress', value: 'shirt', dress: { items: [{ item: 'bp_tw6_shirt' }] } }] }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    T.line(`- contract_sign 解出：errors ${short(sign.errors)}；lines ${short(sign.lines)}；changes ${sign.changes.length} 筆`)
    expect(sign.errors).toEqual([])
    await T.step('contract_sign（指定服裝：白襯衫）', async () => g.commit({ kind: 'system', action: 'probe.sign', location: structuredClone(g.state.location), party: [], timeline: [], changes: sign.changes, outcome: { result: 'ok', summary: sign.lines.join('；') } }))
    T.line(`- 簽完：${snapshot(g)}`)
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual(['ct_shirt'])

    g.commit(talkQuest(g.k, g.state, M6_QUEST))
    g.commit(openNode(g.k, g.state, M6_QUEST, 'key'))
    standAt(g, M6_BLOCKS.lane, 'F2')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'lock'))
    g.commit(actNode(g.k, g.state))
    standAt(g, M6_BLOCKS.lane, 'E1')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'gate'))
    T.line(`- gate 開了之後：${snapshot(g)}`)
    expect(locksOf(g.state, 'pc').map((l) => l.id).sort()).toEqual([`quest:${M6_QUEST}:gate`, 'ct_shirt'].sort())

    T.head('gate 結束：同一份報告帶 quest.node 拍子與 contract_end')
    const { hits } = await stepC(g, T, 'actNode（選「從後巷繞」，結果解約）', () => g.commit(actNode(g.k, g.state, '從後巷繞')))
    const ids = locksOf(g.state, 'pc').map((l) => l.id)
    T.line(`- 之後：${snapshot(g)}`)
    T.line(`- 掛鉤登記的順序（report.after 的擁有者）：${g.k.hooks.owners('report.after' as never).join('、')}`)
    T.same('X0', '契約解除了', null, (g.state.ext.contract as Rec | undefined)?.mine ?? null, 'contract_end：清掉 mine')
    T.same('X1', '同一輪的兄弟草稿沒有撞鍵（gear.wardrobe 不被另一份蓋掉）', [], hits, '審查應修第 4 條；0021 第八節（疊鎖照 2.4.2、到期往下換）')
    T.same('X2', 'gate 結束後 node 鎖已到期、契約解除後 ct_ 鎖已換回：身上沒有任何鎖', [], ids, '0021 第八節「期限 node」「contract：解約或撤規矩時 undress」；EVENTS 2.4.2')

    T.head('接下來的報告：被蓋掉的鎖會不會自己好')
    for (const [i, name] of ['再過 10 分鐘', '再過 10 分鐘'].entries()) {
      await T.step(`${name}（第 ${i + 1} 次）`, async () => passTime(g, 10))
      T.line(`- ${snapshot(g)}`)
    }
    const stuck = locksOf(g.state, 'pc').filter((l) => l.until.some((u: Rec) => u.k === 'node'))
    T.same('X3', '到期過的 node 鎖不會留到之後（拍子只出現過一次）', 0, stuck.length, '0021 第八節；審查應修第 4 條情境 3')
    if (stuck.length) T.note('node 鎖留下來了：quest.node 的拍子只在 gate 結束那一份報告裡出現過，之後沒有任何報告會再讓它到期（直到整條線結束或手動 undress）')
    const quest2 = locksOf(g.state, 'pc')
    T.line(`- 最後身上的鎖：${short(quest2, 400)}；穿著 ${short((g.state.actors.pc!.ext.gear as Rec).worn)}、飾品 ${short((g.state.actors.pc!.ext.gear as Rec).acc)}`)
    // 結局之後鎖的 until 還在不在
    standAt(g, M6_BLOCKS.lane, 'F3')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'loud'))
    g.commit(openNode(g.k, g.state, M6_QUEST, 'finale'))
    T.line(`- 走到結局之後：${snapshot(g)}`)
  })

  it('2b 對照：同一份契約、gate 的結果沒有解約——鎖正常到期', async () => {
    const { game: g } = M6_SETUPS.quest_demo({ seed: 6 })
    const T = tracer(g, () => snapshot(g))
    SECTIONS.push({ title: '二之二、對照：有契約鎖、gate 結果不解約', T })
    const holder = { kind: 'person', name: '何伯', npc: M6_HEBO, place: { district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' } }
    const sign = g.k.effects.resolve([{ kind: 'contract_sign', holder, type: 'private', report_weekday: 2, rules: [{ kind: 'dress', value: 'shirt', dress: { items: [{ item: 'bp_tw6_shirt' }] } }] }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    g.commit({ kind: 'system', action: 'probe.sign', location: structuredClone(g.state.location), party: [], timeline: [], changes: sign.changes, outcome: { result: 'ok', summary: sign.lines.join('；') } })
    g.commit(talkQuest(g.k, g.state, M6_QUEST))
    g.commit(openNode(g.k, g.state, M6_QUEST, 'key'))
    standAt(g, M6_BLOCKS.lane, 'F2')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'lock'))
    g.commit(actNode(g.k, g.state))
    standAt(g, M6_BLOCKS.lane, 'E1')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'gate'))
    T.line(`- gate 開了之後：${snapshot(g)}`)
    await stepC(g, T, 'actNode（選「從後巷繞」，不解約）', () => g.commit(actNode(g.k, g.state, '從後巷繞')))
    T.same('X4', '對照：沒有解約時 gate 的鎖到期、契約的鎖還在', ['ct_shirt'], locksOf(g.state, 'pc').map((l) => l.id), '0021 第八節')
  })

  it('3 審查應修第 4 條：同一輪接續草稿蓋掉（quest 的 storeChange）', async () => {
    // 1) 先在真的流程裡找：lock 的期限 5 天到期（quest 的 tick 要把那一點關掉），同一次時間流過的 08:00 跨點又有 auto 開頭的另一條線（oth_tw6_floor）：兩份草稿都整份換 ext.quest。
    const { game: g } = M6_SETUPS.quest_demo({ seed: 6 })
    const T = tracer(g, () => snapshot(g))
    SECTIONS.push({ title: '三、應修第 4 條：同一輪接續草稿——quest 的 storeChange', T })
    g.commit(talkQuest(g.k, g.state, M6_QUEST))
    g.commit(openNode(g.k, g.state, M6_QUEST, 'key'))
    T.head('真的流程：key 之後一口氣過 6 天（lock 的期限 5 天；中間跨過 08:00，auto 開頭的線 oth_tw6_floor 也在這裡開）')
    const before = JSON.stringify((g.state.ext.quest as Rec).active)
    T.line(`- 之前：${snapshot(g)}；ext.quest.active 的線：${Object.keys((g.state.ext.quest as Rec).active).join('、')}；clocks ${short((g.state.ext.quest as Rec).active[M6_QUEST].clocks)}`)
    const { hits } = await stepC(g, T, '過 6 天', () => passTime(g, 6 * 24 * 60))
    const q = g.state.ext.quest as Rec
    T.line(`- 之後：ext.quest.active 的線 ${Object.keys(q.active).join('、')}；closed ${short(Object.keys(q.closed ?? {}))}；counter_log 長度 ${(q.counter_log ?? []).length}`)
    T.line(`- 示意線這一條：${short(q.active[M6_QUEST] ?? q.closed?.[M6_QUEST], 600)}`)
    void before
    T.same('Y1', '真的流程：兩份草稿都在同一輪、都整份換 ext.quest，但兩邊的結果都保住（deadline 關掉 lock、floor 開頭；quest/triggers.ts 的 afterTick 處理過）', { lock: 'closed', floor: true }, { lock: q.active[M6_QUEST]?.nodes?.lock, floor: 'oth_tw6_floor' in q.active }, '審查應修第 4 條；quest/triggers.ts 檔頭（tick 與開頭兩份草稿）')
    T.note(`同一輪兩份草稿都寫 ext.quest（${short(hits)}）：quest 自己的 tick 與 auto 開頭有先後處理（開頭那份在套了 tick 之後的狀態上算），兩邊都保住，不算違反`)

    // 2) 第三方（director 的 notice 開 bond 線、commission 結算接 start_quest、defeat 的結果；它們都是在掛鉤裡用 effects.resolve 算草稿）
    //    這一輪 tick 也有草稿（lock 的期限到了要關掉那一點）。探針用一個和它們同一種做法的掛鉤（time.passed 回一份只帶 counters 的草稿），看兩份草稿哪一份活下來。
    T.head('第三方功能的草稿：同一輪 tick（期限到、關掉 lock）與另一個功能的草稿（counters）都整份換 ext.quest')
    const { game: g2 } = M6_SETUPS.quest_demo({ seed: 6 })
    g2.commit(talkQuest(g2.k, g2.state, M6_QUEST))
    g2.commit(openNode(g2.k, g2.state, M6_QUEST, 'key'))
    // 避開 auto 開頭的線干擾：只過 5 天又 1 小時（lock 的期限剛好到；沒有跨到第 6 個 08:00 以外的新線——oth_tw6_floor 的 08:00 跨點仍會發生，下面一起記）
    // 只在第一次被叫的那一輪回草稿；同輪重算（dev/adr/0022 F1）用同一份 payload 再叫一次，照樣回（看 from 認那一輪，不用計數）
    let first: number | null = null
    g2.k.hooks.on('time.passed', 'probe_third', (({ state, from }: { state: any; from: any }) => {
      first ??= toMinutes(from)
      if (toMinutes(from) !== first) return undefined
      const r = g2.k.effects.resolve([{ kind: 'counters', values: { truth: 1 }, source: 'probe' }] as never, effectCtx(g2.k, state, { source: 'builtin' }))
      return [{ kind: 'system', action: 'probe.third', location: structuredClone(state.location), party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: r.lines.join('；') || '（無）' } }]
    }) as never)
    const logBefore = ((g2.state.ext.quest as Rec).counter_log ?? []).length
    const res = await stepC(g2, T, '過 6 天（tick 要關 lock；第三方同時 counters truth +1）', () => passTime(g2, 6 * 24 * 60))
    const q2 = g2.state.ext.quest as Rec
    T.line(`- 之後：示意線 ${short(q2.active[M6_QUEST], 500)}；counter_log ${logBefore} → ${(q2.counter_log ?? []).length}；story:truth = ${g2.state.counters['story:truth']}（key 給 1，第三方再 +1 應為 2）`)
    T.line(`- 撞鍵：${short(res.hits)}`)
    T.same('Y2', '第三方的 counters 寫進來了（story:truth = 2）', 2, g2.state.counters['story:truth'], 'DATA 14.6 counters')
    T.same('Y3', 'tick 關掉 lock 沒被蓋掉（nodes.lock = closed、expired 記下）', { lock: 'closed', expired: true }, { lock: q2.active[M6_QUEST]?.nodes?.lock, expired: q2.active[M6_QUEST]?.expired?.lock !== undefined }, '審查應修第 4 條情境 4；0021 第四節「期限」')
    T.same('Y5', '同一輪 quest 自己開頭的線 oth_tw6_floor（報告 quest.start 已經寫了「開始了」）還在 active', true, 'oth_tw6_floor' in q2.active, '0021 第四節「開頭」auto 列（每天 08:00 檢查）；報告與狀態一致（invariants：報告的 changes 套用後 = 狀態）')
    T.line(`- 第三方那份草稿的 ext.quest 是用同一輪開頭前的狀態算的：它的 changes 把 nodes.lock 寫回 open、拿掉 expired 與 oth_tw6_floor（見上面該報告的 changes）；下一份報告的 tick 又把 lock 關掉，floor 沒有人補回`)
    T.same('Y4', 'counter_log 有第三方的那一筆（計數器變了，紀錄跟著）', logBefore + 1, (q2.counter_log ?? []).length, '0021 第四節「counters：夾值算 applied、記 counter_log」')
    const sum = summarize(g2.k.probe.stop())
    void sum
    void leaveNode
    void toMinutes
  })

  // ---- 已確認的 bug 的重現（修好之後把 it.fails 改成 it）----

  // B113：同一輪兩份接續草稿都整份換掉 gear.wardrobe（gear 的到期與 contract 的 dressOff），後提交的用舊狀態、把已到期的 node 鎖寫回去
  it('B113：任務點的結果解約（contract_end）：gate 的 node 鎖與契約的 ct_ 鎖都要換回，身上沒有鎖', () => {
    const w = m6World()
    const gate = (w.content.quest as Rec[]).find((q) => q.id === M6_QUEST)!.nodes.find((n: Rec) => n.id === 'gate')
    gate.options[1].success.effects = [{ kind: 'contract_end', how: 'released' }]
    const { game: g } = M6_SETUPS.quest_demo({ seed: 6, world: w })
    const holder = { kind: 'person', name: '何伯', npc: M6_HEBO, place: { district: M6_DISTRICT, block: M6_BLOCKS.lane, facility: 'F1' } }
    const sign = g.k.effects.resolve([{ kind: 'contract_sign', holder, type: 'private', report_weekday: 2, rules: [{ kind: 'dress', value: 'shirt', dress: { items: [{ item: 'bp_tw6_shirt' }] } }] }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    g.commit({ kind: 'system', action: 'probe.sign', location: structuredClone(g.state.location), party: [], timeline: [], changes: sign.changes, outcome: { result: 'ok', summary: 'sign' } })
    g.commit(talkQuest(g.k, g.state, M6_QUEST))
    g.commit(openNode(g.k, g.state, M6_QUEST, 'key'))
    standAt(g, M6_BLOCKS.lane, 'F2')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'lock'))
    g.commit(actNode(g.k, g.state))
    standAt(g, M6_BLOCKS.lane, 'E1')
    g.commit(openNode(g.k, g.state, M6_QUEST, 'gate'))
    g.commit(actNode(g.k, g.state, '從後巷繞'))
    expect(locksOf(g.state, 'pc').map((l) => l.id)).toEqual([])
  })

  // B114：第三方功能的接續草稿（用 effects.resolve 在掛鉤裡算）與 quest 自己的草稿同一輪都整份換 ext.quest，後提交的蓋掉先提交的
  it('B114：同一輪第三方 counters 的草稿不蓋掉 quest 的期限關閉與 auto 開頭', () => {
    const { game: g } = M6_SETUPS.quest_demo({ seed: 6 })
    g.commit(talkQuest(g.k, g.state, M6_QUEST))
    g.commit(openNode(g.k, g.state, M6_QUEST, 'key'))
    // 只在第一次被叫的那一輪回草稿；同輪重算（dev/adr/0022 F1）用同一份 payload 再叫一次，照樣回（看 from 認那一輪，不用計數）
    let first: number | null = null
    g.k.hooks.on('time.passed', 'probe_third', (({ state, from }: { state: any; from: any }) => {
      first ??= toMinutes(from)
      if (toMinutes(from) !== first) return undefined
      const r = g.k.effects.resolve([{ kind: 'counters', values: { truth: 1 }, source: 'probe' }] as never, effectCtx(g.k, state, { source: 'builtin' }))
      return [{ kind: 'system', action: 'probe.third', location: structuredClone(state.location), party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: 'third' } }]
    }) as never)
    g.k.probe.start()
    passTime(g, 6 * 24 * 60)
    const reruns = g.k.probe.stop().filter((e) => e.type === 'commit.rerun').map((e) => e.data as Rec)
    const q = g.state.ext.quest as Rec
    expect(q.active[M6_QUEST].nodes.lock).toBe('closed')
    expect('oth_tw6_floor' in q.active, '報告 quest.start 已經說「二樓的檔案開始了」').toBe(true)
    // 第三方的那一筆也保住（重算之後在現在的狀態上算）：key 給 1、第三方 +1
    expect(g.state.counters['story:truth']).toBe(2)
    expect(reruns).toContainEqual(expect.objectContaining({ hook: 'time.passed', owner: 'probe_third', keys: ['ext:quest'] }))
  })
})
