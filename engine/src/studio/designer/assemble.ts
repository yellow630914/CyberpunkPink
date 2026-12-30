// 任務設計師（dev/adr/0125 決定第 2、3 節；QD-2）：列結果格，把三個階段的稿組成一筆 DATA 第 14 節的 quest。
// AI 不寫旗標、complete、id：程式照大綱的 after 與 ends 接。不夾值、不掃字（最高準則）：AI 交的數字與字原樣組進去。純函式、同一份輸入組出來的一樣。

import type { ContentEntry } from '../../core'
import { SEGMENT_IDS } from '../../core'
import type {
  DesignerCatalog, DesignerEffect, DesignerNode, DesignerOption, DesignerOutline, DesignerPlace, DesignerScene, DesignerSettings, DesignerSlot, DesignerSlotReward,
} from '../../shell/ai/questDesigner'
import { DESIGNER_EFFECTS, canRetry, resolvePlaces } from '../../shell/ai/questDesigner'
import { stepFlag } from '../world/questSteps'
import { uniqueId } from '../world/view'

type Rec = Record<string, unknown>

/** 前綴對應的線（story_rule.prefixes 已登記的那四個）。 */
const LINE_OF_PREFIX: Readonly<Record<string, string>> = { oth: 'other', fx: 'fixer', cp: 'partner', fc: 'faction' }

/**
 * 結果格：結局 `end:<key>` 在前（照結局的順序）；再照大綱的順序：不是 choice 的點 `beat:<key>`，choice 的每個選項 `beat:<key>:<n>`（n 從 1 起）。
 * 失敗那一邊第一版不給報酬。
 */
export function rewardSlots(outline: DesignerOutline, nodes: readonly DesignerNode[]): DesignerSlot[] {
  const out: DesignerSlot[] = []
  for (const e of outline.endings) out.push({ slot: `end:${e.key}`, label: `結局「${e.key}」（${e.title}）` })
  for (const b of outline.beats) {
    if (b.kind !== 'choice') {
      out.push({ slot: `beat:${b.key}`, label: `任務點「${b.key}」（${b.title}）成功` })
      continue
    }
    const options = nodes.find((n) => n.key === b.key)?.options ?? []
    options.forEach((o, i) => out.push({ slot: `beat:${b.key}:${i + 1}`, label: `任務點「${b.key}」第 ${i + 1} 個選項「${o.label}」` }))
  }
  return out
}

/** 一個效果換成物件寫法（DATA 14.6）：affinity、favor、hostility、standing 寫 key；item 寫 id、qty；time 寫 hours。 */
export function effectOf(e: DesignerEffect): Rec {
  if (e.kind === 'item') return { kind: 'item', id: e.item, qty: e.qty }
  if (e.kind === 'time') return { kind: 'time', hours: e.amount }
  const spec = DESIGNER_EFFECTS[e.kind]
  if (spec?.who === 'npc' || spec?.who === 'faction') return { kind: e.kind, key: e.who, amount: e.amount }
  if (spec === undefined && e.who !== '') return { kind: e.kind, key: e.who, amount: e.amount }
  return { kind: e.kind, amount: e.amount }
}

/** 一個報酬格的 xp 與 effects（0 與空的不寫）。 */
function rewardPart(r: DesignerSlotReward | undefined): Rec {
  const out: Rec = {}
  if (!r) return out
  if (typeof r.xp === 'number' && r.xp !== 0) out.xp = r.xp
  if (Array.isArray(r.effects) && r.effects.length > 0) out.effects = r.effects.map(effectOf)
  return out
}

function startOf(o: DesignerOutline): Rec {
  const s = o.start
  const out: Rec = { kind: s.kind }
  const put = (k: string, v: string): void => { if (v !== '') out[k] = v }
  switch (s.kind) {
    case 'npc': put('npc', s.npc); put('notice', s.text); break
    case 'block': put('block', s.block); put('facility', s.facility); put('text', s.text); break
    case 'board': put('text', s.text); put('district', s.district); put('block', s.block); break
    case 'door': put('text', s.text); put('npc', s.npc); break
    case 'auto': put('notice', s.text); break
  }
  return out
}

function placeOf(p: DesignerPlace): Rec | null {
  switch (p.where) {
    case 'block': return { where: 'block', block: p.id, ...(p.facility !== '' ? { facility: p.facility } : {}) }
    case 'npc': return { where: 'npc', npc: p.id }
    case 'site': return { where: 'site', site: p.id, ...(p.floor > 0 ? { floor: p.floor } : {}) }
    default: return null
  }
}

/** 真的有限時段：不是空的、也不是六個都有。 */
export const someTimes = (time: readonly string[] | undefined): boolean => time !== undefined && time.length > 0 && !SEGMENT_IDS.every((s) => time.includes(s))

/** 那一區比敵人的範圍低時壓到那一區的等級（v0.1.8 S4）；不用壓就是 undefined（遊戲自己照那一區打，最高到他的範圍）。組裝與目錄（catalog.ts）都用這一條。 */
export const pressedGrade = (here: number | undefined, low: number | undefined): number | undefined => (here !== undefined && low !== undefined && here < low ? here : undefined)

/** 「任一」的接點：前面有好幾點、做完任一個就開。 */
const anyJoin = (b: DesignerOutline['beats'][number]): boolean => b.need === 'any' && b.after.length > 1

/**
 * 任一的接點做完一條，其餘的收起來（遊戲現成的 missable：做完的那一點立了旗標，寫在 closed_by 的點就關掉）。
 * 收得起來的是後面全部接在含這一點的「任一」上的點，和只通往那些點的前幾步；別處還用得到的、這一點自己的前面幾步不收。
 */
function missableOf(outline: DesignerOutline, nodeIdOf: ReadonlyMap<string, string>, flagOf: (key: string) => string): Rec[] {
  const beats = outline.beats.map((b) => ({ ...b, after: [...new Set(b.after.filter((k) => nodeIdOf.has(k)))] }))
  const next = new Map(beats.map((b) => [b.key, beats.filter((x) => x.after.includes(b.key))]))
  const before = (key: string, seen = new Set<string>()): Set<string> => {
    for (const k of beats.find((b) => b.key === key)?.after ?? []) if (!seen.has(k)) { seen.add(k); before(k, seen) }
    return seen
  }
  const closers = new Map<string, string[]>()
  for (const done of beats) {
    if (!next.get(done.key)!.some(anyJoin)) continue
    const mine = before(done.key), shut = new Set<string>()
    for (let grew = true; grew;) {
      grew = false
      for (const b of beats) {
        const after = next.get(b.key)!
        if (b.key === done.key || shut.has(b.key) || mine.has(b.key) || after.length === 0 || before(b.key).has(done.key)) continue
        if (after.every((x) => shut.has(x.key) || (anyJoin(x) && x.after.includes(done.key)))) { shut.add(b.key); grew = true }
      }
    }
    for (const key of shut) closers.set(key, [...(closers.get(key) ?? []), flagOf(done.key)])
  }
  return beats.filter((b) => closers.has(b.key)).map((b) => ({ node: nodeIdOf.get(b.key)!, closed_by: closers.get(b.key)! }))
}

/** 組裝要看的目錄：區與敵人的等級、街區與要地在哪一區。 */
export type FoeCatalog = Pick<DesignerCatalog, 'districts' | 'blocks' | 'sites' | 'enemies'>

/** 這個地點打起來是幾級（戰鬥照所在區的等級；core 的 areaGrade）：街區與要地照它的區；不指定地方、跟著人走的，照選的區裡最高的。 */
function placeGrade(cat: FoeCatalog, settings: DesignerSettings, p: DesignerPlace): number | undefined {
  const spot = p.where === 'block' ? cat.blocks.find((b) => b.id === p.id) : p.where === 'site' ? cat.sites.find((s) => s.id === p.id) : undefined
  const ids = spot ? [spot.district] : settings.districts
  const grades = cat.districts.filter((d) => ids.includes(d.id)).flatMap((d) => (d.grade !== undefined ? [d.grade] : []))
  return grades.length > 0 ? Math.max(...grades) : undefined
}

/** keep 是放過世界包的 id：前綴對得上就沿用，不取新的。給了 catalog 時，那一區的等級比敵人的範圍低，foes 就寫那一區的等級（v0.1.8 S4；不寫的話遊戲照敵人範圍的最低一級打）。 */
export function assembleQuest(
  parts: { settings: DesignerSettings; outline: DesignerOutline; nodes: readonly DesignerNode[]; rewards: readonly DesignerSlotReward[]; catalog?: FoeCatalog },
  taken: ReadonlySet<string>,
  keep?: string,
): ContentEntry {
  const { settings, outline, nodes, rewards, catalog } = parts
  const adult = Array.isArray(settings.tags) && settings.tags.length > 0
  const id = keep?.startsWith(`${settings.prefix}_`) ? keep : uniqueId(`${settings.prefix}_${outline.slug}`, taken)
  const nodeIdOf = new Map(outline.beats.map((b, i) => [b.key, String(i + 1)]))
  const flagOf = (key: string): string => stepFlag(id, nodeIdOf.get(key) ?? key)
  // 有別的點在 after 指到它的點才立旗標；沒有的是葉子
  const referenced = new Set(outline.beats.flatMap((b) => b.after.filter((k) => nodeIdOf.has(k))))
  const okEnding = outline.endings.find((e) => !e.failed) ?? outline.endings[0]
  const failEnding = outline.endings.find((e) => e.failed) ?? okEnding
  const slot = new Map<string, DesignerSlotReward>()
  for (const r of rewards) if (!slot.has(r.slot)) slot.set(r.slot, r)

  const sceneOf = (s: DesignerScene | undefined): Rec => {
    if (!adult || !s || s.when === '') return {}
    const out: Rec = {
      adult_scene: { when: s.when, gate: 'ai', nature: s.nature, role: s.role, goal: 'none', circles: [['$pc', s.partner !== '' ? s.partner : '$a']] },
    }
    if (s.partner === '') out.cast = [{ role: 'a', ...(s.partner_gender !== '' ? { gen: { gender: s.partner_gender } } : {}) }]
    return out
  }

  /** 一個點（或選項）的成功與失敗兩邊 */
  const sides = (key: string, d: Pick<DesignerOption, 'success' | 'fail' | 'retry' | 'ends' | 'fail_ends' | 'check' | 'fight'>, reward: DesignerSlotReward | undefined): Rec => {
    const leaf = !referenced.has(key)
    const risky = d.check.attr !== '' || d.fight.foes.length > 0
    const win: Rec = {}
    if (d.success !== '') win.text = d.success
    if (!leaf) win.set_flags = [flagOf(key)]
    const complete = d.ends !== '' ? d.ends : leaf ? okEnding?.key : undefined
    if (complete) win.complete = complete
    Object.assign(win, rewardPart(reward))
    const out: Rec = { success: win }
    if (canRetry(d)) {
      // 可以再試：遊戲現成的 fail.retry（那一句照念，任務點還開著）。舊稿什麼都沒寫的不用寫，沒有 fail 就是可以再試
      if (risky && d.retry === true) out.fail = { ...(d.fail !== '' ? { text: d.fail } : {}), retry: true }
    } else if (risky || d.fail !== '' || d.fail_ends !== '') {
      const lose: Rec = {}
      if (d.fail !== '') lose.text = d.fail
      if (!leaf && d.fail_ends === '') lose.set_flags = [flagOf(key)]
      const failComplete = d.fail_ends !== '' ? d.fail_ends : leaf ? failEnding?.key : undefined
      if (failComplete) lose.complete = failComplete
      out.fail = lose
    }
    return out
  }

  const checkOf = (c: DesignerNode['check']): Rec | null => (c.attr !== '' ? { attr: c.attr, skill: c.skill, dc: c.dc } : null)
  const combatOf = (f: DesignerNode['fight'], at: DesignerPlace): Rec | null => {
    if (f.foes.length === 0) return null
    const here = catalog && placeGrade(catalog, settings, at)
    const foes = f.foes.map((x) => {
      const grade = pressedGrade(here, catalog?.enemies.find((e) => e.id === x.en)?.grade)
      return { en: x.en, n: x.n, ...(grade !== undefined ? { grade } : {}) }
    })
    return { foes, ...(f.defeat !== '' ? { defeat: f.defeat } : {}) }
  }

  const places = resolvePlaces(outline, nodes)
  const questNodes = outline.beats.map((b, i) => {
    const d = nodes.find((n) => n.key === b.key)
    const node: Rec = { id: String(i + 1), title: b.title, kind: b.kind }
    if (b.gist !== '') node.design_note = b.gist
    const at = placeOf(places[i]!)
    if (at) node.at = at
    const need = b.after.filter((k) => nodeIdOf.has(k))
    // 任一個就開的寫 flags_any；時段寫成核心條件 time（六個都有等於不限）
    const requires: Rec = {
      ...(need.length > 0 ? { [anyJoin({ ...b, after: need }) ? 'flags_any' : 'flags']: need.map(flagOf) } : {}),
      ...(someTimes(b.time) ? { time: { segment: [...b.time!] } } : {}),
    }
    if (Object.keys(requires).length > 0) node.requires = requires
    if (!d) return node
    if (d.text !== '') node.text = d.text
    if (b.kind === 'choice') {
      node.options = d.options.map((o, j) => {
        const opt: Rec = { label: o.label }
        if (o.text !== '') opt.text = o.text
        const c = checkOf(o.check)
        if (c) opt.check = c
        const f = combatOf(o.fight, places[i]!)
        if (f) opt.combat = f
        Object.assign(opt, sides(b.key, o, slot.get(`beat:${b.key}:${j + 1}`)), sceneOf(o.scene))
        return opt
      })
      Object.assign(node, sceneOf(d.scene))
      return node
    }
    const c = checkOf(d.check)
    if (c) node.check = c
    const f = combatOf(d.fight, places[i]!)
    if (f) node.combat = f
    Object.assign(node, sides(b.key, d, slot.get(`beat:${b.key}`)), sceneOf(d.scene))
    return node
  })

  const endings = outline.endings.map((e) => {
    const out: Rec = { id: e.key, title: e.title }
    if (e.summary !== '') out.summary = e.summary
    const reward = rewardPart(slot.get(`end:${e.key}`))
    if (Object.keys(reward).length > 0) out.reward = reward
    if (e.failed) out.failed = true
    return out
  })

  const quest: Rec = { id }
  if (outline.title !== '') quest.title = outline.title
  if (outline.summary !== '') quest.summary = outline.summary
  quest.line = LINE_OF_PREFIX[settings.prefix] ?? 'other'
  if (adult) quest.tags = [...settings.tags]
  quest.start = startOf(outline)
  quest.nodes = questNodes
  const missable = missableOf(outline, nodeIdOf, flagOf)
  if (missable.length > 0) quest.missable = missable
  quest.endings = endings
  return quest as ContentEntry
}
