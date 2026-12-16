// 0bw 流竄 AI 題材開關（dev/work/0bw-theme-filters.md）。內容：題材表對正式包；關掉「服從」時流竄 AI、任務、事件、體位標籤與 bq_jo_3 的跪姿。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, placeOfState, questMarkers, windowView } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { readStore, storeChange } from '../../src/features/quest/model'
import { sceneRawOf } from '../../src/features/scene'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

/** 眼前的事件走完（到街區、走路途中會開）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 照玩家的路走到任務點：把線寫成進行中（繞過開頭的條件）、前往街區、走到標記、開任務點。回傳任務點的視窗。 */
function openNode(g: Game, quest: string, node: string, block: string) {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
  if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); expect(r.status, r.reason).toBe('applied'); clearEvents(g) }
  g.launch(QUEST_ACTIVITY, { quest, node })
  return windowView(g.k, g.state)!
}



const withFlags = (g: Game, fs: string[], hour: number): void => {
  for (const f of fs) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
  g.state.time.hour = hour
}


/** 成功為止：回傳走完結算的草稿（commit 之前）與遊戲。 */
function succeed(prepare: (g: Game) => ReturnType<typeof openNode>, pick: number, max = 60): { g: Game; d: ReturnType<typeof actNode> } {
  for (let seed = 1; seed <= max; seed++) {
    const g = formalGame(seed)
    const win = prepare(g)
    const d = actNode(g.k, g.state, win.options[pick]!.label)
    if (d.outcome.result.startsWith('success') && (d.launch ?? []).some((l) => l.kind === 'scene')) return { g, d }
  }
  throw new Error(`${max} 個種子都沒擲成功`)
}
const jo = (g: Game) => { withFlags(g, ['bq_jo_2', 'bq_wait_jo_2'], 23); return openNode(g, 'bq_jo', 'bq_jo_3', 'b_hive_east') }


// 0bw（dev/work/0bw-theme-filters.md）：流竄 AI 的題材開關一次擋住各種寫法。不變式 2865。
import { THEMES, themeIsOff, themeOffTags } from '../../src/features/lure/themes'
import { allowed } from '../../src/features/lure/model'
import { tagsAllowed } from '../../src/core/rules/versions'

const spellings = (id: string) => themeOffTags(THEMES.find((t) => t.id === id)!)

describe('0bw 題材表對正式包', () => {
  it('傾向標籤（id、名字、軸）與表一一對得上（扮相軸的題材另看風格表，見 0iu-B）', () => {
    const tags = FORMAL.content.tendency_tag as Rec[]
    expect(THEMES.filter((t) => t.axis !== 'costume').map((t) => [t.id, t.name, t.axis])).toEqual(tags.map((t) => [t.id, t.name, t.axis]))
  })
  it('每個掛了題材標籤的流竄 AI，自稱都在表裡（它的 filter ai:<自稱> 會被擋）', () => {
    for (const a of FORMAL.content.rogue_ai as Rec[]) {
      if (!a.tag) continue
      const t = THEMES.find((x) => x.id === a.tag)!
      expect(t.ai as readonly string[], a.id).toContain(a.name)
      expect(a.filter).toBe(`ai:${a.name}`)
    }
  })
  it('正式包裡帶 tendency:<題材名> 的任務、事件、體位標籤都被對應題材的各種寫法擋掉；題材開著時不擋', () => {
    for (const t of THEMES) {
      const off = { contentOff: themeOffTags(t) }
      for (const [kind, es] of Object.entries(FORMAL.content)) for (const e of es as Rec[]) {
        const tags = [...((e.tags as string[]) ?? []), ...(e.tag ? [e.tag as string] : [])]
        if (!tags.some((x) => x === `tendency:${t.name}` || x === t.name || x === t.id)) continue
        expect(tagsAllowed(off, tags), `${kind}:${e.id}`).toBe(false)
        expect(tagsAllowed({ contentOff: [] }, tags)).toBe(true)
      }
    }
  })
})

describe('0bw 關掉「服從」', () => {
  it('流竄 AI「您的」不來；題材的每一種寫法單獨關都夠', () => {
    const ai = (FORMAL.content.rogue_ai as Rec[]).find((a) => a.id === 'ai_comply')! as never
    expect(allowed({ rules: { contentOff: [] } } as never, ai)).toBe(true)
    expect(allowed({ rules: { contentOff: spellings('tg_sub') } } as never, ai)).toBe(false)
    expect(themeIsOff(spellings('tg_sub'), THEMES.find((t) => t.id === 'tg_sub')!)).toBe(true)
    expect(themeIsOff([], THEMES.find((t) => t.id === 'tg_sub')!)).toBe(false)
  })
  it('bq_jo_3 的跪姿（標籤「服從」）退回面對面；tendency:服從 的任務與事件也擋', () => {
    const quests = (FORMAL.content.quest as Rec[]).filter((q) => (q.tags as string[] | undefined)?.includes('tendency:服從'))
    expect(quests.length).toBeGreaterThan(0)
    for (const q of quests) expect(tagsAllowed({ contentOff: spellings('tg_sub') }, q.tags as string[]), q.id).toBe(false)
    for (let seed = 1; seed <= 60; seed++) {
      const g = formalGame(seed)
      g.state.rules.contentOff = spellings('tg_sub').sort()
      const win = jo(g)
      const d = actNode(g.k, g.state, win.options[0]!.label)
      if (!d.outcome.result.startsWith('success') || !(d.launch ?? []).some((l) => l.kind === 'scene')) continue
      g.commit(d)
      expect(sceneRawOf(g.state)!.position).toBe('pos_face_to_face')
      return
    }
    throw new Error('60 個種子都沒擲成功')
  })
  it('開著時 bq_jo_3 照常是跪姿', () => {
    const { g, d } = succeed(jo, 0)
    g.commit(d)
    expect(sceneRawOf(g.state)!.position).toBe('pos_kneel')
  })
})
