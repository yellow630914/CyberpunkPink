// 0s 重驗 0e4（dev/work/0e4-event-role-check.md）：引擎載入時檢查事件的 $a～$d。
// 這支不用 AI：用正式包建一局看載入報告（錯誤 0、警告裡有沒有 $角色 的），再疊一個玩家的包（三件從正式包複製的事件：
// 缺 cast 的、有 cast 的、只在文字裡用到的），看只剔除那一件、包照常載入、文字的只多一句警告（最高準則：格式檢查，不是審核）。
// 一般遊戲（真 AI）另外跑 campaign.test.ts（CAMP_STEPS=30 -t hive），結果寫進報告。輸出 dev/reports/0s-verify/0e4-load.md（報告由人整理成 0e4.md）。
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { allFeatures } from '../../src/features'
import { makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { FORMAL } from './kit'

const OUT = '../dev/reports/0s-verify/'
const content = () => [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never
const ROLE = /\$[a-d](?![a-z])/

describe('0s 重驗 0e4 載入檢查', () => {
  it('正式包與玩家的包的載入報告', () => {
    const out: string[] = []
    let bad = 0
    const g = new Game({ features: allFeatures(), content: content(), strict: true, ai: { ai: false }, fakeProvider: null } as never)
    const lr = g.loadReport
    const roleW = lr.warnings.filter((w) => /cast 沒有 [a-d]/.test(w.msg))
    out.push('## 正式包', '', `- 包：${lr.packs.map((p) => `${p.id} ${p.status} applied ${p.applied} excluded ${p.excluded.length}`).join('；')}`, `- 警告共 ${lr.warnings.length} 條；其中 $角色 的 ${roleW.length} 條`)
    for (const w of roleW) out.push(`  - ${w.kind}/${w.id}：${w.msg}`)
    // 分類其他警告（看有沒有新種類）
    const kinds = new Map<string, number>()
    for (const w of lr.warnings) { const key = w.msg.replace(/「[^」]*」/g, '「…」').replace(/（[^）]*）/g, '').replace(/[A-Za-z0-9_.$\/\[\]-]+/g, 'X').slice(0, 30); kinds.set(key, (kinds.get(key) ?? 0) + 1) }
    out.push('- 警告的種類（前 30 字；英數代號換成 X、引號與括號內拿掉）：')
    for (const [k, n] of [...kinds].sort((a, b) => b[1] - a[1])) out.push(`  - ${n}×　${k}`)

    const ev = (FORMAL.content.event ?? []) as Array<Record<string, unknown>>
    const smug = ev.find((e) => e.id === 'si_mech_smuggler')!
    const neigh = ev.find((e) => e.id === 'ev_ms_returned_neighbor')!
    const noCast = (e: Record<string, unknown>, id: string) => { const c = structuredClone(e); delete c.cast; c.id = id; return c }
    const player = makePack('player', {
      event: [noCast(smug, 'ev_p_bad'), { ...structuredClone(smug), id: 'ev_p_ok' }, noCast(neigh, 'ev_p_text')],
    } as Record<string, unknown[]>, { id: 'p_0e4', name: '重驗 0e4 的包' })
    const g2 = new Game({ features: allFeatures(), content: content(), packs: [player], strict: true, ai: { ai: false }, fakeProvider: null } as never)
    const lr2 = g2.loadReport
    const row = lr2.packs.find((p) => p.id === 'p_0e4')
    out.push('', '## 玩家的包（三件：缺 cast 的 ev_p_bad、有 cast 的 ev_p_ok、只在文字裡用 $a 的 ev_p_text）', '', `- 包的狀態：${row?.status}；套上 ${row?.applied}；剔除 ${row?.excluded.map((x) => x.id).join('、') || '（沒有）'}`)
    for (const x of row?.excluded ?? []) out.push(`  - ${x.id}：${x.problems.join('／')}`)
    const pw = lr2.warnings.filter((w) => w.pack === 'p_0e4' && ROLE.test(w.msg))
    out.push(`- 這個包的 $角色 警告：${pw.length} 條`)
    for (const w of pw) out.push(`  - ${w.kind}/${w.id}：${w.msg}`)
    const okA = row?.status === 'partial' && row.excluded.map((x) => x.id).join() === 'ev_p_bad'
    const okB = pw.some((w) => w.id === 'ev_p_text') && !pw.some((w) => w.id === 'ev_p_ok')
    out.push(`- 只剔除缺 cast 的那一件、包照常載入：${okA ? '✔' : '✘'}`, `- 只在文字裡的只多警告、有 cast 的不報：${okB ? '✔' : '✘'}`)
    if (!okA) bad++
    if (!okB) bad++
    if (lr.packs.some((p) => p.status !== 'ok')) bad++

    mkdirSync(OUT, { recursive: true })
    writeFileSync(`${OUT}0e4-load.md`, ['# 0s 重驗 0e4 載入報告（自動產生）', '', `tests/real-ai/verify-0e4.test.ts；${new Date().toISOString()}`, '', ...out, ''].join('\n'))
    expect(bad).toBe(0)
  })
})
