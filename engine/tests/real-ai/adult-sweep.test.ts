// 0s 成人互動巡覽（真 AI；只用 Haiku）：從後期存檔出發（late-save.test.ts 做的；夜課技能都學了、親密度高、錢多），
// 一輪換一個街區、找附近的人，輪流試不同的開法與性質：
//   flirt（行動，走 adult_action 鏈：判定 → scene_gate）、性交易（行動 sex_trade，若有）、直接開場（mutual／trade／work／contract）、
//   三人一圈（兩個附近的人）、完整模式與簡單模式。
// 場景裡主角每回合從「現在做得到的」行動隨機挑：基本接觸、夜課技能、換體位、主導／迎合／挑逗、說話、道具，最多 ADULT_ACTS 個，之後停下收尾。
// 記：開法與結果、性質、體位起點與換過的體位、用過的技能、結束的方式、正文；拒絕的原因原樣記下。
// 繞過（標明）：讀後期存檔（本身是繞過做的）、用 world.arrive 直接到街區。
// 輸出：dev/reports/0s-adult/run.md、run-prose.md；帳本 dev/reports/0s-runs/adult-sweep.md。
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { meetNpc } from '../../src/features/npcs'
import { nearbyPeople } from '../../src/features/npcs/nearby'
import { sceneOptions, sceneRawOf, sceneView } from '../../src/features/scene'
import type { SceneInput } from '../../src/features/scene/play'
import { arrive, leaveFacility, worldView } from '../../src/features/world'
import { introView, leaveNode, skipIntro, windowView } from '../../src/features/quest'
import { readRun, retreat } from '../../src/features/commission'
import { FORMAL, HAS_KEY, Ledger, applyContentOff, leaks, realGame, writeLedger } from './kit'
import { proseOf } from './flow'
import { Player } from './player'

const SAVE = process.env.ADULT_SAVE ?? '../dev/reports/0s-saves/late-pleasure.json'
const ROUNDS = Number(process.env.ADULT_ROUNDS ?? 18)
const ACTS = Number(process.env.ADULT_ACTS ?? 8)
const OUT = '../dev/reports/0s-adult/'
const VARIANTS = ['flirt', 'mutual', 'trade', 'work', 'contract', 'trio', 'mutual_simple'] as const
const FLIRTS = ['靠過去，低聲說今晚不想一個人回去', '問她要不要找個安靜的地方，就我們兩個', '握住她的手，說我想要妳']
const TALKS = ['慢一點，我想多看妳一下。', '這樣可以嗎？', '叫我的名字。', '換妳來。']

let seed = 20261500
const rand = (): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!

describe.skipIf(!HAS_KEY)('0s 成人互動巡覽', () => {
  it(`${ROUNDS} 輪`, async () => {
    const ledger = new Ledger()
    const g = realGame(ledger, { ai: { ai: true, combat_text: true, sceneAi: (process.env.ADULT_SCENE_AI ?? 'closing') as never } })
    const P = new Player(g, ledger)
    const err = g.load(readFileSync(SAVE, 'utf8'))
    if (err) throw new Error(`讀不了存檔：${err}`)
    applyContentOff(g.state) // OFF_THEMES／OFF_TAGS：照介面關掉的內容篩選
    const C = FORMAL.content as unknown as Record<string, Array<{ id: string; name?: string; district?: string }>>
    const blocks = (C.block ?? []).map((b) => b.id).filter((id) => id.startsWith('b_'))
    const rows: string[] = []
    const prose: string[] = []
    const cov = { opened: 0, refused: 0, natures: new Map<string, number>(), positions: new Set<string>(), switched: new Set<string>(), skills: new Set<string>(), items: new Set<string>(), ends: new Map<string, number>(), why: new Map<string, number>(), unlearnedOk: new Set<string>(), talks: 0, talkRefused: 0 }
    const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)
    let lastReport = g.state.reports.length

    /** 後期存檔裡條件成立的任務會自己開、走進街區會跳出邀請：邀請先略過、開著的任務點先放著、委託先撤（這個巡覽只看成人互動）。 */
    const settleQuest = async (line: string[]): Promise<void> => {
        for (let i = 0; i < 4; i++) {
          if (introView(g.k, g.state)) { try { await P.narrate(() => skipIntro(g.k, g.state), '略過任務邀請'); line.push('略過任務邀請') } catch (e) { line.push(`略過不了邀請：${(e as Error).message}`); break } continue }
          const w = windowView(g.k, g.state)
          if (w?.can_leave) { try { await P.narrate(() => leaveNode(g.k, g.state), '先放著任務'); line.push(`先放著任務（${w.title ?? ''}）`) } catch (e) { line.push(`放不下任務：${(e as Error).message}`); break } continue }
          if (readRun(g.state)) { try { await P.narrate(() => retreat(g.k, g.state), '撤出委託'); line.push('撤出委託') } catch (e) { line.push(`撤不了委託：${(e as Error).message}`); break } continue }
          break
        }
    }
    for (let r = 0; r < ROUNDS; r++) {
      const variant = VARIANTS[r % VARIANTS.length]!
      const line: string[] = []
      await P.step(`第 ${r + 1} 輪：${variant}`, async () => {
        await P.clear()
        if (sceneRawOf(g.state)) await P.playScene(['……'], 1)
        await settleQuest(line)
        if (worldView(g.k, g.state).room) { try { await P.narrate(() => leaveFacility(g.k, g.state), '出店') } catch { /* */ } }
        const need = variant === 'trio' ? 2 : 1
        const who0 = () => [...nearbyPeople(g.k, g.state).near, ...nearbyPeople(g.k, g.state).folded].filter((x) => x.role === 'npc' || x.by === 'npcs' || x.by === 'roster')
        for (let tries = 0; tries < 5 && who0().length < need; tries++) {
          const to = pick(blocks)
          if (to === g.state.location.block) continue
          await settleQuest(line)
          try { await P.narrate(() => arrive(g.k, g.state, to), `前往 ${to}`) } catch (e) { line.push(`到不了 ${to}：${(e as Error).message}；活動 ${JSON.stringify(g.k.activity.active(g.state).map((x) => `${x.kind}:${x.label ?? ''}`))}；視窗 ${JSON.stringify(windowView(g.k, g.state) ? { step: windowView(g.k, g.state)!.step, leave: windowView(g.k, g.state)!.can_leave, opts: windowView(g.k, g.state)!.options.length } : null)}`); break }
          await P.clear()
          await settleQuest(line)
        }
        const ppl = who0()
        if (ppl.length < need) { line.push(`${g.state.location.block}：附近的人不夠（${ppl.length}）`); return }
        const who = ppl.slice(0, need).map((x) => x.id)
        for (const id of who) {
          await P.approach(id)
          if (!g.state.actors[id]) { try { await P.narrate(() => meetNpc(g.k, g.state, id), '認識') } catch (e) { line.push(`認識不了 ${id}：${(e as Error).message}`) } }
        }
        const names = who.map((id) => g.state.actors[id]?.name ?? id).join('、')
        let res
        if (variant === 'flirt') {
          await P.approach(who[0]!)
          res = await P.sceneSettle(await g.sceneBegin({ action: { kind: 'flirt', text: pick(FLIRTS), target: who[0]! } } as never), '調情')
          const gate = res.run?.steps.find((s) => s.task === 'scene_gate')
          const jd = (res.run?.steps.find((s) => s.id === 'judge')?.result as { judgment?: { degree?: string } } | undefined)?.judgment?.degree
          line.push(`調情 ${names}：判定 ${jd ?? '?'}；gate ${gate?.status ?? '無'}${gate?.result ? ` ${JSON.stringify(gate.result).slice(0, 120)}` : ''}`)
        } else {
          const nature = variant === 'mutual_simple' || variant === 'trio' ? 'mutual' : variant
          const setup = { with: who, nature, mode: variant === 'mutual_simple' ? 'simple' : 'full', place_kind: 'private' }
          res = await P.sceneSettle(await g.sceneBegin(setup as never), `直接開場 ${variant}`)
          line.push(`直接開場（${variant}）${names}：${res.status}${res.reason ? `（${res.reason}）` : ''}`)
        }
        const raw = sceneRawOf(g.state)
        if (!raw) { cov.refused++; bump(cov.why, `${variant}：${(res?.reason ?? '沒開').slice(0, 40)}`); return }
        cov.opened++
        bump(cov.natures, raw.nature)
        cov.positions.add(raw.position)
        line.push(`開場：${raw.nature}；${raw.mode}；體位 ${raw.position}；${raw.seats.map((s) => s.id).join('+')}`)
        // 0cp：玩家主動換一個沒學過的體位應該被擋（每場試一次）
        {
          const learned = new Set((sceneView(g.k, g.state)?.positions ?? []).map((x) => x.id))
          const all = ((FORMAL.content as unknown as Record<string, Array<{ id: string; people?: number }>>).position ?? []).filter((x) => (x.people ?? 2) === raw.seats.length && !learned.has(x.id) && x.id !== raw.position)
          const tryPos = all[0]
          if (tryPos && sceneOptions(g.k, g.state)?.turn === 'pc') {
            const t = await g.sceneStep({ kind: 'switch', position: tryPos.id })
            line.push(`試換沒學過的 ${tryPos.id}：${t.status}${t.reason ? `（${t.reason.slice(0, 40)}）` : ''}`)
            if (t.status === 'applied') cov.unlearnedOk.add(tryPos.id)
          }
        }
        // 0cp：完整版說話不選部位要送得出去（每場第一個行動；三人時帶對象）
        if (sceneOptions(g.k, g.state)?.turn === 'pc') {
          const tg = sceneOptions(g.k, g.state)?.targets ?? []
          const t = await P.sceneSettle(await g.sceneStep({ kind: 'talk', text: '我叫露，今晚叫我的名字就好。', ...(tg.length > 1 ? { target: tg[0]!.id } : {}) } as SceneInput), '場景：說話（不選部位）')
          if (t.status === 'applied') cov.talks++; else cov.talkRefused++
          line.push(`說話不選部位：${t.status}${t.reason ? `（${t.reason.slice(0, 40)}）` : ''}`)
        }
        // 主角的回合：從做得到的裡面隨機挑
        let acts = 0
        const talks = [...TALKS]
        for (let i = 0; i < 60 && sceneRawOf(g.state); i++) {
          const o = sceneOptions(g.k, g.state)
          if (!o) break
          if (o.turn !== 'pc') {
            const t = await P.sceneSettle(await g.sceneStep(), '場景：對方')
            if (t.ended || t.status !== 'applied') { if (t.ended) bump(cov.ends, '對方收尾'); break }
            continue
          }
          if (acts >= ACTS) {
            const e = await P.sceneSettle(await g.sceneFinish({ how: 'stop' }), '場景停下')
            bump(cov.ends, `停下（${e.status}）`)
            break
          }
          const cands: Array<{ input: SceneInput; what: string }> = []
          for (const b of o.basics) { if (b.blocks.length) continue; const pr = b.pairs.find((x) => x.blocks.length === 0); cands.push({ input: { ...(b.input as SceneInput), ...(pr ? { pick: { my_part: pr.my_part, their_part: pr.their_part } } : {}) } as SceneInput, what: `基本 ${b.name}` }) }
          for (const a of o.actions) {
            if (a.blocks.length) continue
            if (a.choices?.length) {
              for (const c of a.choices) {
                if (c.blocks.length) continue
                const pr = c.pairs.find((x) => x.blocks.length === 0)
                const inp = { ...(c.input as SceneInput), ...(pr ? { pick: { my_part: pr.my_part, their_part: pr.their_part } } : {}) } as SceneInput
                cands.push({ input: inp, what: `${a.id} ${c.name}` })
              }
            } else if (a.id === 'talk' && talks.length) cands.push({ input: { kind: 'talk', text: talks.shift()! }, what: '說話' })
            else if (['dominate', 'yield', 'tease', 'restrain', 'faster', 'slower'].includes(a.id)) cands.push({ input: { kind: a.id } as SceneInput, what: a.id })
          }
          const pos = sceneView(g.k, g.state)?.positions ?? []
          for (const p of pos) if (!p.blocks.length && p.id !== sceneRawOf(g.state)!.position) cands.push({ input: { kind: 'switch', position: p.id }, what: `換體位 ${p.id}` })
          if (!cands.length) { await g.sceneStep({ kind: 'end_turn' }); continue }
          const c = pick(cands)
          const tgs = o.targets ?? []
          if (tgs.length > 1 && !(c.input as { target?: string }).target && ['skill', 'talk', 'item', 'dominate', 'yield', 'tease', 'restrain'].includes(c.input.kind)) (c.input as { target?: string }).target = tgs[Math.floor(rand() * tgs.length)]!.id
          const t = await P.sceneSettle(await g.sceneStep(c.input), `場景：${c.what}`)
          if (t.status === 'applied') {
            acts++
            if (c.input.kind === 'skill') cov.skills.add((c.input as { id: string }).id)
            if (c.input.kind === 'item') cov.items.add((c.input as { id: string }).id)
            if (c.input.kind === 'talk') cov.talks++
            if (c.input.kind === 'switch') { cov.switched.add((c.input as { position: string }).position); cov.positions.add((c.input as { position: string }).position) }
            line.push(c.what)
          } else { if (c.input.kind === 'talk') cov.talkRefused++; line.push(`${c.what} → ${t.status}${t.reason ? `（${t.reason}）` : ''}`); await g.sceneStep({ kind: 'end_turn' }) }
          if (t.ended) { bump(cov.ends, '行動後結束'); break }
        }
        await g.textIdle()
      })
      rows.push(`- 第 ${r + 1} 輪（${variant}）：${line.join(' → ')}`)
      for (const rep of g.state.reports.slice(lastReport)) { const t = proseOf(rep); if (t && /^scene\.|^npc\.|^adult/.test(rep.action ?? '')) prose.push(`### 第 ${r + 1} 輪・${rep.action}`, '', `> ${rep.outcome?.summary ?? ''}`, '', t, '') }
      lastReport = g.state.reports.length
    }

    const t = ledger.totals()
    const md = [
      `# 0s 成人互動巡覽（${ROUNDS} 輪，存檔 ${SAVE.split('/').pop()}）`, '', `自動產生（tests/real-ai/adult-sweep.test.ts；${new Date().toISOString()}）。`, '',
      `- 開出場景 ${cov.opened}；沒開 ${cov.refused}`,
      `- 性質：${[...cov.natures].map(([k, v]) => `${k}×${v}`).join('、') || '無'}`,
      `- 體位（起點與換過的）：${[...cov.positions].join('、')}；換過：${[...cov.switched].join('、') || '無'}`,
      `- 夜課技能用過 ${cov.skills.size}：${[...cov.skills].join('、') || '無'}；道具：${[...cov.items].join('、') || '無'}`,
      `- 0cp：說話 ${cov.talks} 次送出、${cov.talkRefused} 次被擋；玩家換沒學過的體位卻成功的：${[...cov.unlearnedOk].join('、') || '無'}`,
      `- 結束：${[...cov.ends].map(([k, v]) => `${k}×${v}`).join('、') || '無'}`,
      `- 沒開的原因：${[...cov.why].map(([k, v]) => `${k}×${v}`).join('；') || '無'}`,
      `- AI：${t.calls} 次呼叫、約 US$${t.usd.toFixed(3)}、錯誤 ${t.errors}、拒絕 ${t.refusals}`,
      '', '## 系統面', '', ...P.findings.filter((f) => f.kind !== 'retry').map((f) => `- 【${f.kind}】［${f.step}］${f.text}`), ...P.notes.filter((n) => n.startsWith('軟斷點')).map((n) => `- ${n}`),
      '', '## 每一輪', '', ...rows, '',
    ].join('\n')
    mkdirSync(OUT, { recursive: true })
    if (!leaks(md)) writeFileSync(`${OUT}run.md`, md)
    const pr = `# 0s 成人互動巡覽的正文\n\n${prose.join('\n')}`
    if (!leaks(pr)) writeFileSync(`${OUT}run-prose.md`, pr)
    writeLedger('adult-sweep', ledger, { title: '0s 成人互動巡覽帳本' })
    expect(cov.opened).toBeGreaterThan(0)
  }, 4 * 60 * 60 * 1000)
})
