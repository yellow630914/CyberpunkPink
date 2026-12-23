// 0iu-B（dev/work/0iu-b.md）：「修女」題材開關、選項上的成人標記（🔞）依「選了會不會開成人場景」、rules 變更的 contentOff 先正規化再比。
// 新不變式（待編號）見 dev/work/0iu-b.md。資料要重建 pack.json 才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { ChangeError, gridPeople, placeOf, segmentOf, tagsAllowed } from '../../src/core'
import { allFeatures } from '../../src/features'
import { THEMES, themeIsOff, themeOffTags } from '../../src/features/lure/themes'
import { allowed } from '../../src/features/lure/model'
import { hiddenReason, skillOf } from '../../src/features/nightclass/model'
import { QUEST_ACTIVITY, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { compiledNode, optionVisible } from '../../src/features/quest/nodes'
import { buildIndex, canComplete } from '../../src/features/quest/check'
import { arrive } from '../../src/features/world'
import { chooseOption, eventView } from '../../src/features/director'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const STYLES = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/rules/style_tags.json', import.meta.url)), 'utf8')) as Rec[]
const quest = (id: string) => FORMAL.content.quest!.find((q) => q.id === id)!
const NUN = THEMES.find((t) => t.id === 'nun')!
const NUN_OFF = themeOffTags(NUN)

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

/** 正式世界、有主角（建角走完）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function newGame(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 1, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 0ju：任務點掛在人身上（歡場 3 在夢露）時，先去那個人的店、站到她旁邊（她晚上在半夢櫃台） */
function walkNextTo(g: Game, npc: string): void {
  g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'F1'))
  clearEvents(g)
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== 'prime'; i++) g.commit({ kind: 'system', action: 't', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 30 } as never], outcome: { result: 'ok', summary: 't' } }), clearEvents(g)
  g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'F1'))
  clearEvents(g)
  const at = gridPeople(g.k, g.state).find((p) => p.id === npc)!.at as [number, number]
  for (const to of [[at[0] - 1, at[1]], [at[0], at[1] + 1], [at[0], at[1] - 1], [at[0] + 1, at[1]]] as Array<[number, number]>) {
    if (g.gridMove(to).status !== 'applied') continue
    if (gridPeople(g.k, g.state).find((p) => p.id === npc)?.near) return
  }
  throw new Error(`走不到 ${npc} 旁邊`)
}

/** 把任務線寫成進行中、開一個任務點的視窗（繞過開頭的條件與走到標記），回傳視窗的畫面資料。 */
function openWindow(g: Game, qid: string, node: string, flags: string[] = [], nextTo?: string, site?: { site: string; entry: string }) {
  for (const f of flags) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
  const store = readStore(g.state)
  store.active[qid] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  g.commit({ kind: 'system', action: 'test.favor', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'meter', kind: 'favor', key: 'blackspring', set: 90 } as never, { op: 'meter', kind: 'rep', key: '_', set: 100 } as never], outcome: { result: 'ok', summary: '（繞過）好感。' } })
  // 0mf：告解室在外海平台上，要人在平台才開得了；進場時可能抽到把人吹回港口的事件，回去再進一次
  for (let i = 0; site && i < 8 && placeOf(g.state)?.id !== site.site; i++) { g.launch('site', site, { by: 'test', ref: site.site }); clearEvents(g) }
  if (site) expect(placeOf(g.state)?.id).toBe(site.site)
  else if (nextTo) walkNextTo(g, nextTo)
  else g.commit(arrive(g.k, g.state, 'b_rustbelt_factory_town'))   // 沒寫 at 的任務點要站在街區上
  clearEvents(g)
  g.launch(QUEST_ACTIVITY, { quest: qid, node })
  return windowView(g.k, g.state)
}

describe('0iu-B 修女題材開關（引擎的題材表）', () => {
  it('題材表多一列「修女」：扮相軸、id 是風格 id nun、流竄 AI 神父不在；對得上風格表與正式包的流竄 AI', () => {
    expect(NUN).toMatchObject({ id: 'nun', name: '修女', axis: 'costume', ai: ['神父不在'] })
    expect(NUN_OFF.sort()).toEqual(['nun', '修女', 'tendency:修女', 'ai:神父不在', 'rogue:神父不在'].sort())
    const style = STYLES.find((s) => s.id === 'nun')!
    expect([style.name, style.tendency]).toEqual([NUN.name, true])
    const ai = FORMAL.content.rogue_ai!.find((a) => a.name === '神父不在')!
    expect([ai.axis, ai.filter]).toEqual(['costume', 'ai:神父不在'])
    // 扮相軸的題材都在風格表裡（id 是風格 id、名字一樣、風格可以當傾向）
    for (const t of THEMES.filter((x) => x.axis === 'costume')) {
      const st = STYLES.find((s) => s.id === t.id)
      expect([st?.name, st?.tendency], t.id).toEqual([t.name, true])
    }
  })

  it('關掉「修女」：神父不在不來；rg_absolve、黑泉告解室的選項、契約農場的戰敗事件、夜課「不可以喔」都被擋；題材開著或別的題材關著時不擋', () => {
    const g = newGame()
    const ai = FORMAL.content.rogue_ai!.find((a) => a.id === 'ai_absolve')! as never
    const off = { rules: { ...g.state.rules, contentOff: NUN_OFF } } as never
    expect(allowed(off, ai)).toBe(false)
    expect(allowed({ rules: { contentOff: [] } } as never, ai)).toBe(true)
    expect(allowed({ rules: { contentOff: themeOffTags(THEMES.find((t) => t.id === 'tg_sub')!) } } as never, ai)).toBe(true)
    expect(themeIsOff(NUN_OFF, NUN)).toBe(true)
    expect(themeIsOff([], NUN)).toBe(false)

    expect(tagsAllowed({ contentOff: NUN_OFF }, quest('rg_absolve').tags)).toBe(false)
    expect(tagsAllowed({ contentOff: [] }, quest('rg_absolve').tags)).toBe(true)
    const farm = FORMAL.content.defeat_event!.find((e) => e.id === 'df_farm_fields')!
    expect(farm.tags).toContain('tendency:修女')
    expect(tagsAllowed({ contentOff: NUN_OFF }, farm.tags)).toBe(false)
    expect(tagsAllowed({ contentOff: ['tendency:痛'] }, farm.tags)).toBe(false)   // 本來就有的標籤照舊擋
    expect(tagsAllowed({ contentOff: [] }, farm.tags)).toBe(true)

    const skill = skillOf(g.k, 'nt_costume_not_allowed_2')!
    expect(hiddenReason(NUN_OFF, g.state.actors[g.state.pc!], skill)).toBe('這個技能被你的內容篩選關掉了。')
    expect(hiddenReason([], g.state.actors[g.state.pc!], skill)).not.toBe('這個技能被你的內容篩選關掉了。')
  })

  it('黑泉外海平台的告解室（fc_blackspring/2b）：「走進格窗的另一邊」在修女關掉時被藏，「只隔著格窗說話」照常；別的題材關掉不影響；整條線走得完', () => {
    const g = newGame()
    const cn = compiledNode(g.k, quest('fc_blackspring').nodes.find((n: Rec) => n.id === '2b') as never)
    const shown = (off: string[]) => cn.options.filter((o) => optionVisible(g.k, { ...g.state, rules: { ...g.state.rules, contentOff: off } }, o, new Set())).map((o) => o.label)
    expect(shown([])).toEqual(['走進格窗的另一邊', '只隔著格窗說話'])
    expect(shown(NUN_OFF)).toEqual(['只隔著格窗說話'])
    expect(shown(themeOffTags(THEMES.find((t) => t.id === 'tg_pain')!))).toEqual(['走進格窗的另一邊', '只隔著格窗說話'])
    const idx = buildIndex(g.k)
    const outside = new Set([...idx.writers.entries()].filter(([, who]) => [...who].some((w) => w !== 'fc_blackspring')).map(([f]) => f))
    const r = canComplete(idx.compiled.get('fc_blackspring')!, new Set(NUN_OFF), outside)
    expect(r.done).toBe(true)
    expect(r.reachable.has('3')).toBe(true)
  })
})

describe('0iu-B 選項的成人標記：依「選了會不會開成人場景」', () => {
  it('任務視窗的選項：有 adult_scene 的選項帶 adult: true，沒有的不帶（歡場的代班選項本身不進場景，不標）', () => {
    const g = newGame()
    const win = openWindow(g, 'fc_blackspring', '2b', ['fc_blackspring_returned'], undefined, { site: 'st_platform', entry: 'shuttle' })!
    expect(win.options.map((o) => [o.label, o.adult ?? false])).toEqual([['走進格窗的另一邊', true], ['只隔著格窗說話', false]])
    const g2 = newGame()
    const shift = openWindow(g2, 'org_pleasure', '3', ['org_pleasure_amber'], 'npc_monroe')!
    expect(shift.options.map((o) => o.label)).toEqual(['去帶子街', '在半夢代班接待那位編輯，要打一班人偶館的班', '在半夢陪那位編輯喝酒，坐下來聊一次，不用打工'])
    expect(shift.options.every((o) => o.adult === undefined)).toBe(true)
    for (const o of shift.options) expect(o.label).not.toContain('🔞')
  })

  it('修女關掉時，場景選項被藏、剩下的選項不帶 adult', () => {
    const g = newGame()
    g.state.rules.contentOff = [...NUN_OFF].sort()
    const win = openWindow(g, 'fc_blackspring', '2b', ['fc_blackspring_returned'], undefined, { site: 'st_platform', entry: 'shuttle' })!
    expect(win.options.map((o) => [o.label, o.adult ?? false])).toEqual([['只隔著格窗說話', false]])
  })

  it('正式包的任務選項名字不自己帶 🔞（記號由引擎的旗標給，不寫在名字上）', () => {
    const bad: string[] = []
    for (const q of FORMAL.content.quest!) for (const n of q.nodes ?? []) for (const o of n.options ?? []) if (String(o.label).includes('🔞')) bad.push(`${q.id}/${n.id}/${o.label}`)
    expect(bad).toEqual([])
  })

  it('事件視窗的選項：scene 旗標＝選項帶 adult_scene（代班事件兩個選項都會進場景，都標；沒有 adult_scene 的選項不標）', () => {
    const g = newGame()
    g.launch('event', { event: 'wa_col_everyone_choir' })   // 三個選項，只有 o1 帶 adult_scene
    const v = eventView(g.k, g.state)!
    expect(v.options.map((o) => [o.id, o.scene])).toEqual([['o1', true], ['o2', false], ['o3', false]])
    const raw = FORMAL.content.event!.find((e) => e.id === 'wa_col_everyone_choir')!.options as Rec[]
    expect(raw.map((o) => [o.id, o.adult_scene !== undefined])).toEqual([['o1', true], ['o2', false], ['o3', false]])
  })
})

describe('0iu-B rules 變更的 contentOff 先正規化再比', () => {
  const rulesDraft = (contentOff: unknown) => ({
    kind: 'system' as const, action: 'rules.content_off', location: { district: 'test', block: 'empty_room' }, party: [], timeline: [],
    changes: [{ op: 'rules', patch: { contentOff } }], outcome: { result: 'ok', summary: '改篩選' },
  })
  it('沒排序、有重複的標籤陣列照收，存進去的是排序去重後的值', () => {
    const g = newGame()
    g.commit(rulesDraft(['public', 'contract', 'public', 'nun']) as never)
    expect(g.state.rules.contentOff).toEqual(['contract', 'nun', 'public'])
  })
  it('不合格式的標籤（空字串、前後有空白）、不是字串的值照舊被拒、狀態不變', () => {
    const g = newGame()
    for (const bad of [['public', ''], [' public'], ['public', 3], 'public']) {
      expect(() => g.commit(rulesDraft(bad) as never), JSON.stringify(bad)).toThrow(ChangeError)
      expect(g.state.rules.contentOff).toEqual([])
    }
  })
})
