// 任務設計師（dev/adr/0125 決定第 2、3 節；QD-2）：列結果格，把三個階段的稿組成一筆 DATA 第 14 節的 quest。
// AI 不寫旗標、complete、id：程式照大綱的 after 與 ends 接。不夾值、不掃字（最高準則）：AI 交的數字與字原樣組進去。純函式、同一份輸入組出來的一樣。

import type { ContentEntry } from '../../core'
import type {
  DesignerCatalog, DesignerEffect, DesignerNode, DesignerOption, DesignerOutline, DesignerPlace, DesignerScene, DesignerSettings, DesignerSlot, DesignerSlotReward,
} from '../../shell/ai/questDesigner'
import { DESIGNER_EFFECTS } from '../../shell/ai/questDesigner'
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

const NO_PLACE: DesignerPlace = { where: '', id: '', facility: '', floor: 0 }

/** 一個任務點的成人場景裡寫明的對象（臨時對象 $a 之類不算）。 */
function scenePartners(n: DesignerNode | undefined): string[] {
  const out: string[] = []
  const add = (s: DesignerScene | undefined): void => { if (s && s.when !== '' && s.partner !== '' && !s.partner.startsWith('$')) out.push(s.partner) }
  add(n?.scene)
  for (const o of n?.options ?? []) add(o.scene)
  return out
}

/**
 * 每個任務點最後落在哪裡（QD-7；跟 outline.beats 同順序）：
 * ①大綱寫了地點就照它；②沒寫的沿用它先做完的那一點（after 裡第一個有地點的）、再沒有就沿用上一點；
 * ③還沒有就是綁的人（who 的第一位、再來是場景的對象）所在的地方（where: npc）；都沒有才留空。
 * door 開頭、找上門的人就站在門口：不用先做完什麼（after 空的）、又綁在那個人身上的任務點不綁地點（她已經在這裡，不必再去她平常待的地方找）。
 */
export function resolvePlaces(outline: DesignerOutline, nodes: readonly DesignerNode[]): DesignerPlace[] {
  const door = outline.start.kind === 'door' ? outline.start.npc : ''
  const byKey = new Map<string, DesignerPlace>()
  const out: DesignerPlace[] = []
  const has = (p: DesignerPlace | undefined): p is DesignerPlace => p !== undefined && p.where !== ''
  outline.beats.forEach((b, i) => {
    let p: DesignerPlace = has(b.at) ? { ...b.at } : { ...NO_PLACE }
    if (door !== '' && b.at.where === 'npc' && b.at.id === door && b.after.length === 0) p = { ...NO_PLACE }
    else if (!has(p)) {
      const from = b.after.map((k) => byKey.get(k)).find(has) ?? (has(out[i - 1]) ? out[i - 1] : undefined)
      if (from) p = { ...from }
      else {
        const who = [...b.who, ...scenePartners(nodes.find((n) => n.key === b.key))].find((x) => typeof x === 'string' && x !== '' && !x.startsWith('$'))
        if (who) p = { where: 'npc', id: who, facility: '', floor: 0 }
      }
    }
    byKey.set(b.key, p)
    out.push(p)
  })
  return out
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

/** 給了 catalog 時，那一區的等級比敵人的範圍低，foes 就寫那一區的等級（v0.1.8 S4；不寫的話遊戲照敵人範圍的最低一級打）。 */
export function assembleQuest(
  parts: { settings: DesignerSettings; outline: DesignerOutline; nodes: readonly DesignerNode[]; rewards: readonly DesignerSlotReward[]; catalog?: FoeCatalog },
  taken: ReadonlySet<string>,
): ContentEntry {
  const { settings, outline, nodes, rewards, catalog } = parts
  const adult = Array.isArray(settings.tags) && settings.tags.length > 0
  const id = uniqueId(`${settings.prefix}_${outline.slug}`, taken)
  const nodeIdOf = new Map(outline.beats.map((b, i) => [b.key, String(i + 1)]))
  const flagOf = (key: string): string => `${id}_${nodeIdOf.get(key) ?? key}`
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
  const sides = (key: string, d: Pick<DesignerOption, 'success' | 'fail' | 'ends' | 'fail_ends'>, reward: DesignerSlotReward | undefined): Rec => {
    const leaf = !referenced.has(key)
    const hasFail = d.fail !== '' || d.fail_ends !== ''
    const win: Rec = {}
    if (d.success !== '') win.text = d.success
    if (!leaf) win.set_flags = [flagOf(key)]
    const complete = d.ends !== '' ? d.ends : leaf ? okEnding?.key : undefined
    if (complete) win.complete = complete
    Object.assign(win, rewardPart(reward))
    const out: Rec = { success: win }
    if (hasFail) {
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
      const low = catalog?.enemies.find((e) => e.id === x.en)?.grade
      return { en: x.en, n: x.n, ...(here !== undefined && low !== undefined && here < low ? { grade: here } : {}) }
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
    if (need.length > 0) node.requires = { flags: need.map(flagOf) }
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
  quest.endings = endings
  return quest as ContentEntry
}
