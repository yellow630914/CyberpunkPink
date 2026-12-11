// 0hw（dev/work/0hw-commission-leftovers.md）：委託畫面的殘項與內容。
// 不變式 3096：stackName 查不到內容的未登錄零件那一疊，寫「未登錄零件」，不露 unreg_part。
// 不變式 3097：正式包每一件委託的輿論對手（opinion_setup.opponent 與各階段輿論面的 opponent）都在 pr_opponent（或是通用公關、或整筆內嵌）。
// 不變式 3098：正式包每一個分支沒寫 name 時 branchName 也是中文，不露英文 id。
// 不變式 3099：任務日誌的 next：進行中、沒有開著的任務點時，列出只差時間、親密度這類條件的下一點與說明句；有開著的點或差的是前面任務點時不給。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { branchName } from '../../src/features/commission'
import { questLog } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { createKernel } from '../../src/core'
import { makeState } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

describe('不變式 3096：未登錄零件那一疊的名字', () => {
  it('stackName 沒有內容時寫「未登錄零件」；別的查不到的 id 照寫 id', () => {
    const k = createKernel()
    expect(k.content.stackName('unreg_part')).toBe('未登錄零件')
    expect(k.content.stackName('zz_none')).toBe('zz_none')
  })

  it('變更 item 的摘要也寫中文（紀錄不再是「得到 unreg_part ×1」）', () => {
    const k = createKernel()
    expect(k.changes.describe(makeState(), [{ op: 'item', id: 'unreg_part', qty: 1 }])).toEqual(['得到 未登錄零件 ×1'])
  })
})

describe('不變式 3097：正式包的輿論對手都找得到', () => {
  it('每件委託的 opinion_setup.opponent 與各階段輿論面的 opponent 都在 pr_opponent', () => {
    const have = new Set(FORMAL.content.pr_opponent!.map((e) => e.id as string))
    const miss: string[] = []
    const chk = (where: string, o: unknown): void => {
      if (o === undefined) return
      if (o && typeof o === 'object' && Array.isArray((o as Rec).actions)) return
      const id = typeof o === 'string' ? o : (o as Rec).id
      if (id !== 'pr_generic' && !have.has(id)) miss.push(`${where}：${String(id)}`)
    }
    for (const c of FORMAL.content.commission!) {
      chk(c.id, c.opinion_setup?.opponent)
      ;(c.stages ?? []).forEach((s: Rec, i: number) => chk(`${c.id}#${i + 1}`, s.faces?.opinion?.opponent))
    }
    expect(miss).toEqual([])
  })
})

describe('不變式 3098：分支的名字不露英文 id', () => {
  it('正式包每一個分支（有沒有寫 name 都算）的顯示名含中文', () => {
    const bad: string[] = []
    for (const c of FORMAL.content.commission!) {
      for (const [i, s] of (c.stages ?? []).entries()) {
        for (const [face, f] of Object.entries<Rec>(s.faces ?? {})) {
          for (const b of f.branches ?? []) {
            if (!/[一-鿿]/.test(branchName(b))) bad.push(`${c.id}#${i + 1}/${face}/${b.id}`)
          }
        }
      }
    }
    expect(bad).toEqual([])
  })
})

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}

describe('不變式 3099：任務日誌寫出下一步（0ga P5）', () => {
  it('阿蓮「帳」押金做完：沒有開著的點，下一步是「第一筆借款」，說明句寫親密度要到哪', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
    const s = readStore(g.state)
    s.active.fx_lian = { since: 0, via: 'test', nodes: { '1': 'done', '1a': 'done' }, picks: {}, clocks: {}, picked: {} }
    g.state.flags['story:fx_lian_terms'] = true
    g.state.flags['story:fx_lian_first_job'] = true
    g.state.flags['story:fx_lian_rules'] = true
    g.commit({ kind: 'gig', action: 'quest.act', location: structuredClone(g.state.location), party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'x', summary: '（測試）' } } as never)
    const q = questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'fx_lian')!
    expect(q.status).toBe('active')
    expect(q.open).toEqual([])
    expect(q.next?.map((n) => n.node)).toEqual(['2'])
    expect(q.next![0]!.why).toContain('親密度')
    expect(q.next![0]!.why).toMatch(/\S/)
    expect(q.next![0]!.why).not.toMatch(/fx_lian|npc_lian/)
    // 後面的點（旗標還沒有）不列
    expect(q.next!.some((n) => n.node === '3')).toBe(false)
  })
})
