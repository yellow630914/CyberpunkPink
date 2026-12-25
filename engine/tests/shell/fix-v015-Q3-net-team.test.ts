// r53 甲 6（dev/work/fix-v015.md Q3；請求 0022）：潛入那一步，沒有橋的隊友在請求的 here 寫成「跟著你一起行動」。
// 寫正文讀的狀態還在現實；誰進去、誰留在外面要照這一份結束時（潛入）、開始時（登出）、接著開的活動（委託選內海面）算。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { clone, effectCtx } from '../../src'
import type { Change, ReportDraft } from '../../src'
import { allFeatures } from '../../src/features'
import { diveOptions, enter, exit, go, goBlock } from '../../src/features/dive'
import { sectionOf } from '../../src/shell/ai/fakeProvider'
import { hereTeamRow } from '../../src/shell/ai/promptData'
import { statusOf } from '../../src/shell/ai/people'
import { outsideOf } from '../../src/shell/narrated'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }

/** 主角與梅有橋、奈奈沒有橋，站在有潛艙店的地方。 */
function world() {
  const t = makeGame({
    seed: 5, features: allFeatures(), content: CONTENT, promptDefaults: PROMPT_DEFAULTS, fake: {} as never,
    pc: { attrs: STATS as never, ext: { bridge: BRIDGE } } as never,
    actors: [['nana', '奈奈', null], ['mei', '梅', BRIDGE]].map(([id, name, bridge]) => makeActor({ id: id as string, name: name as string, role: 'companion', attrs: STATS as never, ext: { bridge } })),
  })
  const g = t.game
  g.commit({ kind: 'event', action: 'event.q3', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'cash', delta: 100000 }] as Change[], outcome: { result: 'ok', summary: '測試' } })
  g.state.party = [g.state.pc!, 'nana', 'mei']
  return { ...t, g }
}
/** 站到潛艙店裡（有接入艙的設施）。 */
function toPod(g: ReturnType<typeof world>['g']): void {
  const types = C.facility_type!.filter((t) => ((t.functions ?? []) as string[]).includes('dive')).map((t) => t.id as string)
  for (const b of C.block!) for (const [marker, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) {
    if (!types.includes(f.type as string)) continue
    g.state.location = { district: b.district, block: b.id, facility: marker } as never
    if (diveOptions(g.k, g.state).ok) return
  }
  throw new Error('找不到能潛入的潛艙店')
}
const TEAM_IN = '隊伍：梅（跟著你一起行動）；奈奈沒有橋，留在內海外面'

describe('潛入與登出那一步的寫正文請求', () => {
  it('潛入：here 寫奈奈留在內海外面、梅跟著；登出：一樣，不寫奈奈跟著', async () => {
    const { g, fake } = world()
    toPod(g)
    for (const make of [enter, exit]) {
      const d = make(g.k, g.state)
      expect(outsideOf(g.k, g.state, d), d.action).toEqual(['nana'])
      fake!.requests.length = 0
      const r = await g.commitNarrated(d, { mode: 'new' })
      expect(r.status, r.reason).toBe('applied')
      await g.textIdle()
      const req = fake!.requestsFor('narrate')[0]!
      const data = sectionOf(req, 'here')!
      expect(data, d.action).toContain(TEAM_IN)
      expect(data, d.action).not.toContain('奈奈（跟著你')
      expect(sectionOf(req, 'cast'), d.action).toMatch(/nana：奈奈（.*沒有橋，人在內海外面/)
      expect(req.messages.map((m) => m.content).join('\n')).not.toContain('"outside"')
    }
    expect(hereTeamRow(g.state, g.k)).toBe('隊伍：奈奈、梅（跟著你一起行動）')
  })

  it('在內海裡走到另一個街區：here 是到了的地方，不是出發的地方（和一般移動同一條）', async () => {
    const { g, fake } = world()
    toPod(g)
    const from = g.state.location.block!
    g.commit(enter(g.k, g.state))
    const site = C.net_site!.find((s) => s.kind === 'block' && goBlock(g.k, g.state, s.id as string) === null)!
    const r = await g.commitNarrated(go(g.k, g.state, site.id as string), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    const req = fake!.requestsFor('narrate').at(-1)!
    const here = sectionOf(req, 'here')!
    expect(here).toContain(site.block)
    expect(here.split('\n').find((x) => x.startsWith('在：'))).not.toContain(from)
    expect(here).toContain(TEAM_IN)
  })
})

describe('委託選內海面：這一步還沒進去、接著開的活動才是內海', () => {
  const branch = (g: ReturnType<typeof world>['g'], setup: Rec): ReportDraft => ({
    kind: 'gig', action: 'commission.branch', location: clone(g.state.location), party: [], timeline: [], changes: [], outcome: { result: 'chosen', summary: '走內海面。' }, launch: [{ kind: 'face.net', setup }],
  }) as never
  it('照限定的人（有橋、有甲板的）算；沒有甲板的寫沒有甲板；不是內海的活動不算', () => {
    const { g } = world()
    expect(outsideOf(g.k, g.state, branch(g, { party: [g.state.pc!] }))).toEqual(['nana', 'mei'])
    expect(hereTeamRow(g.state, g.k, ['nana', 'mei'])).toBe('隊伍：沒有隊友，只有你一個人；奈奈沒有橋，留在內海外面；梅沒有甲板，留在內海外面')
    expect(outsideOf(g.k, g.state, branch(g, {}))).toEqual(['nana'])
    expect(outsideOf(g.k, g.state, { ...branch(g, {}), launch: [{ kind: 'face.opinion', setup: {} }] } as never)).toEqual([])
  })
  it('進去之後整趟都照同一份名單：沒有甲板的不寫成跟著', () => {
    const { g } = world()
    g.commit({ kind: 'event', action: 'event.q3', location: clone(g.state.location), party: [], timeline: [], changes: g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental', who: 'pc' }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).changes, outcome: { result: 'ok', summary: '測試' } })
    g.launch('netrun', { region: 'subnet', grade: 1, faction: 'kaleido', encounter: [], party: [g.state.pc!] }, { by: 'core' })
    expect(g.k.activity.active(g.state).some((a) => a.kind === 'netrun')).toBe(true)
    expect(hereTeamRow(g.state, g.k)).toContain('梅沒有甲板，留在內海外面')
    expect(statusOf(g.k, g.state, 'mei')).toContain('沒有甲板，人在內海外面')
  })
})
