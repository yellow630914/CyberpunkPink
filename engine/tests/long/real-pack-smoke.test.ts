// 真的總包冒煙（總指揮 2026-12-06）：用轉換器的總包（tools/import/out/all.pack.json）開一局；所有條件 test／explain、每件事件與每件戰敗事件的每個選項各跑一次。放長冒煙（tests/long，不進主套件，約 90 秒）；跑法：npx vitest run --config vitest.long.config.ts real-pack-smoke。要先跑過 tools/import/build_all.py。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BASE_PACK, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { chooseOption, eventView } from '../../src/features/director'

type Rec = Record<string, unknown>
const all = JSON.parse(readFileSync(fileURLToPath(new URL('../../../tools/import/out/all.pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const base = { ...BASE_PACK.content, ...all.content } as Record<string, unknown>

/** 找出一筆內容裡所有看起來是條件的東西（requires、needs、if、when、cond、condition） */
function conds(x: unknown, out: unknown[] = [], key = ''): unknown[] {
  if (Array.isArray(x)) { for (const v of x) conds(v, out, key); return out }
  if (x && typeof x === 'object') {
    const r = x as Rec
    if (['requires', 'needs', 'if', 'when', 'cond', 'condition'].includes(key) && typeof r.kind === 'string') out.push(r)
    for (const [k, v] of Object.entries(r)) conds(v, out, k)
  }
  return out
}

/**
 * 用具的 scene.needs 可以寫 { kind: 'target', of: 條件 }（「對方……」）：這是場景自己讀的包裝，不是登記的條件種類（features/scene/index.ts 的格式檢查、play.ts 的 needs），
 * 真正拿去問的是裡面的 of。只在這個位置拆，別的地方寫 target 照樣算錯。
 */
function sceneNeeds(kind: string, row: Rec): Set<unknown> {
  const needs = kind === 'item' ? (row.scene as Rec | undefined)?.needs : undefined
  return new Set(Array.isArray(needs) ? needs : [])
}

describe('真的總包冒煙', () => {
  it('載入、所有條件 test／explain 不丟例外、存讀', () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: base }] } as never)
    const warns = g.contentWarnings()
    console.log('warnings', warns.length)
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: 'pc' }
    const bad: string[] = []
    let n = 0
    for (const [kind, rows] of Object.entries(all.content)) {
      for (const row of rows) {
        const needs = sceneNeeds(kind, row)
        for (const raw of conds(row)) {
          n++
          const c = needs.has(raw) && (raw as Rec).kind === 'target' ? (raw as Rec).of : raw
          try { g.k.conditions.test(c as never, ctx); g.k.conditions.explain(c as never, ctx) } catch (e) { bad.push(`${kind}/${String(row.id)}：${JSON.stringify(c).slice(0, 120)} → ${(e as Error).message}`) }
        }
      }
    }
    console.log('conditions', n, 'bad', bad.length)
    for (const b of bad.slice(0, 40)) console.log(b)
    const snap = g.save('manual')
    expect(g.load(snap)).toBeNull()
    expect(bad).toEqual([])
  })
  it('每一件事件開起來、每個選項選一次，不丟非預期的例外', () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: base }] } as never)
    const snap = g.save('manual')
    const crash: string[] = []
    const blocked: Record<string, number> = {}
    let opened = 0, chosen = 0
    const note = (e: unknown, where: string) => {
      const err = e as Error
      const name = err?.constructor?.name ?? 'x'
      if (name === 'ActionBlocked' || name === 'ContentError') { const key = err.message.replace(/[a-z_0-9]{6,}/g, '#').slice(0, 60); blocked[key] = (blocked[key] ?? 0) + 1; if (/grade/.test(err.message)) console.log('GRADE', where, err.message); return }
      crash.push(`${where} → ${name}: ${err?.message}\n${(err?.stack ?? '').split('\n').slice(1, 4).join('\n')}`)
    }
    for (const ev of all.content.event ?? []) {
      const id = String(ev.id)
      g.load(snap)
      let ids: string[] = []
      try { g.launch('event', { event: id }); const v = eventView(g.k, g.state); if (!v) continue; opened++; ids = v.options.map((o) => o.id) } catch (e) { note(e, `${id} open`); continue }
      for (const o of ids) {
        g.load(snap)
        try { g.launch('event', { event: id }); g.commit(chooseOption(g.k, g.state, o)); chosen++ } catch (e) { note(e, `${id}/${o}`) }
      }
    }
    console.log('opened', opened, 'chosen', chosen, 'crash', crash.length)
    console.log(JSON.stringify(Object.entries(blocked).sort((a, b) => b[1] - a[1]).slice(0, 25), null, 1))
    for (const c of crash.slice(0, 30)) console.log(c)
    expect(crash).toEqual([])
  }, 600000)
  it('每一件戰敗事件進得去、事件視窗的選項選一次', () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: base }] } as never)
    const snap = g.save('manual')
    const crash: string[] = []
    const blocked: Record<string, number> = {}
    let entered = 0, viewed = 0, chosen = 0
    const note = (e: unknown, where: string) => {
      const err = e as Error
      const name = err?.constructor?.name ?? 'x'
      if (name === 'ActionBlocked' || name === 'ContentError') { const key = err.message.replace(/[a-z_0-9]{6,}/g, '#').slice(0, 70); blocked[key] = (blocked[key] ?? 0) + 1; return }
      crash.push(`${where} → ${name}: ${err?.message}\n${(err?.stack ?? '').split('\n').slice(1, 4).join('\n')}`)
    }
    for (const ev of all.content.defeat_event ?? []) {
      const id = String(ev.id)
      g.load(snap)
      let ids: string[] = []
      try { g.launch('defeat.entry', { reason: 'smoke', event: id }); entered++; const v = eventView(g.k, g.state); if (!v) continue; viewed++; ids = v.options.map((o) => o.id) } catch (e) { note(e, `${id} enter`); continue }
      for (const o of ids) {
        g.load(snap)
        try { g.launch('defeat.entry', { reason: 'smoke', event: id }); g.commit(chooseOption(g.k, g.state, o)); chosen++ } catch (e) { note(e, `${id}/${o}`) }
      }
    }
    console.log('defeat entered', entered, 'viewed', viewed, 'chosen', chosen, 'crash', crash.length)
    console.log(JSON.stringify(Object.entries(blocked).sort((a, b) => b[1] - a[1]).slice(0, 20), null, 1))
    for (const c of crash.slice(0, 30)) console.log(c)
    expect(crash).toEqual([])
  }, 600000)
  it('每一條任務線的第一個任務點開一次（IMP-38）：只許被擋下（ActionBlocked），不許丟別的例外', () => {
    const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: base }] } as never)
    const snap = g.save('manual')
    const crash: string[] = []
    let lines = 0, opened = 0, blocked = 0
    for (const q of all.content.quest ?? []) {
      const nodes = q.nodes as Rec[] | undefined
      if (!nodes?.length) { crash.push(`${String(q.id)}：沒有任務點`); continue }
      lines++
      g.load(snap)
      try { g.launch('quest', { quest: String(q.id), node: String(nodes[0]!.id) }); opened++ } catch (e) {
        const name = (e as Error)?.constructor?.name ?? 'x'
        if (name === 'ActionBlocked') blocked++
        else crash.push(`${String(q.id)}/${String(nodes[0]!.id)} → ${name}: ${(e as Error)?.message}`)
      }
    }
    console.log('quest lines', lines, 'opened', opened, 'blocked', blocked, 'crash', crash.length)
    for (const c of crash.slice(0, 30)) console.log(c)
    expect(crash).toEqual([])
  }, 600000)
})
