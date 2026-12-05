// L6 功能 npcs：生成的人的義體、外貌的句子、風格與每週的穿著（NPC_SYSTEM 4.3、4.6、13.9～13.11；dev/work/NPC-GEN-1.md；dev/adr/0053）。純函式。
//
// 只有用 13.8 寫法（職業列是物件）的名單才走這裡（generate.ts 判斷）；文字全部來自規則表 npc_rule 的 looks（內建預設是空的，空的就不寫句子）。
// 組字（drawLookText，13.9）：
//   部位照 LOOK_PARTS 的順序，每個部位從這個人的身材帶抽一句；胸照性別抽〔乳〕或〔平〕，男娘有胸（look.body.bust_size 不是平）時抽「做過」的那一句；
//   寫了疤、刺青、痣（looks.marks）的句子之後，後面的部位不再抽寫了同一種的句子；
//   外露的義體（4.6 抽到的、有外觀的牌子）最多 looks.cyber.show 句：眼換掉臉那一句、手臂換掉手、軀幹換掉腰、腿換掉腿，耳與喉接在髮後面；
//   臉後面接年紀（男 35、其他 50 歲以上）與鬍子（男 40%）；髮後面接獸耳、臀後面接獸尾。
//   {他} 照性別換字，{身高} 照性別的範圍抽。不在執行時掃禁字（最高準則；問題 Q1）：內建詞庫由測試掃。
// 穿著（outfitLine）：照風格（職業 → 勢力 → 區的主場 → 預設）抽衣服、鞋、飾品各一個片語，加上職業或身分帶的東西；亂數是（種子、人、第幾週），每週換一套。

import type { Rng } from '../../core'
import type { BeastAttitude, BeastSchool, BridgeLevel, CyberRow, CyberRules, LookContract, LookPart, LookRules } from './genRules'
import { BEAST_SCHOOLS, BRIDGE_LEVELS, LOOK_PARTS } from './genRules'
import type { GenEntry } from './model'

/** 一件義體：[部位, 牌子 id, 等級]。 */
export type CyberPiece = [string, string, number]

/** 模板的 {鍵} 換成 vars 裡的字；沒有的鍵原樣留著（測試抓得到）。 */
export const fillTemplate = (t: string, vars: Readonly<Record<string, string>>): string => t.replace(/\{([^{}]+)\}/g, (m, key: string) => vars[key] ?? m)

const MARK_HEAD = /^〔[^〕]*〕/

/** 牌子：$faction 是這個人的勢力（在 makers 裡才算），否則 fallback_brand。 */
export function resolveBrand(rules: Pick<CyberRules, 'makers' | 'fallback_brand'>, brand: string, faction: string | undefined): string {
  if (brand !== '$faction') return brand
  return faction !== undefined && rules.makers.includes(faction) ? faction : rules.fallback_brand
}

/** 4.6 節：照義體列抽件數，部位照剩下的槽數加權（抽滿的不再抽），牌子從那一列抽，等級照 cyber.grade。 */
export function drawCyberware(rng: Rng, rules: CyberRules, row: CyberRow, faction: string | undefined): CyberPiece[] {
  if (row.bridgeless) return []
  const n = rng.int(row.count[0], row.count[1])
  const left: Record<string, number> = { ...rules.slots }
  const brands = row.brands.length > 0 ? row.brands : [rules.fallback_brand]
  const out: CyberPiece[] = []
  for (let i = 0; i < n; i++) {
    const open = Object.entries(left).filter(([, c]) => c > 0)
    if (open.length === 0) break
    const [slot] = rng.weighted(open, ([, c]) => c)
    left[slot]!--
    out.push([slot, resolveBrand(rules, rng.pick(brands), faction), rng.int(rules.grade[0], rules.grade[1])])
  }
  return out
}

/** 這一區對某一派的態度（npc_gen.beast；沒寫是 normal）。 */
export function attitudeOf(entry: Pick<GenEntry, 'beast'> | undefined, school: BeastSchool): BeastAttitude {
  const b = entry?.beast
  if (b === undefined) return 'normal'
  return typeof b === 'string' ? b : (b[school] ?? 'normal')
}

/** 獸化：先抽派別，再照那一派在這一區的態度擲（野良這類 always 的勢力不擲），最後抽系。系表是空的回 null。 */
export function drawBeast(rng: Rng, rules: LookRules['beast'], entry: Pick<GenEntry, 'beast'> | undefined, faction: string | undefined): { school: BeastSchool; line: string; locked?: boolean } | null {
  const lines = Object.keys(rules.lines)
  const schools = BEAST_SCHOOLS.map((s): [BeastSchool, number] => [s, rules.schools[s] ?? 0]).filter(([, w]) => w > 0)
  if (lines.length === 0 || schools.length === 0) return null
  const [school] = rng.weighted(schools, (x) => x[1])
  const always = faction !== undefined && rules.always.includes(faction)
  if (!always && !rng.chance(rules.chance[attitudeOf(entry, school)] ?? 0)) return null
  const line = rng.pick(lines)
  const locked = school === 'mech' && rng.chance(rules.locked_chance)
  return { school, line, ...(locked ? { locked: true } : {}) }
}

export interface LookInput {
  gender: string
  age: number
  figure: string
  body: Readonly<Record<string, string>>
  district: string
  faction?: string
  occupation?: string
  entry?: Pick<GenEntry, 'beast' | 'styles'>
  cyberware: readonly CyberPiece[]
}

export interface LookText {
  parts: string[]
  beast: { school: BeastSchool; line: string; locked?: boolean } | null
  style?: string
  /** 髮那一句（連同接在它後面的義體與獸耳）之後的位置：後頸的光紋插在這裡（M7-engine-I Q9）；沒有髮那一句是 undefined */
  hairEnd?: number
}

/** 風格：職業（style_by_occupation）→ 勢力（style_by_faction）→ 區的主場（npc_gen.styles 抽一個）→ outfit.fallback_style。都不在 looks.styles 裡回 undefined。 */
export function chooseStyle(rng: Rng, rules: LookRules, o: Pick<LookInput, 'faction' | 'occupation' | 'entry'>): string | undefined {
  const has = (s: string | undefined): s is string => s !== undefined && s in rules.styles
  const occ = o.occupation
  const byJob = occ !== undefined ? rules.style_by_occupation.find(([keys]) => keys.some((x) => occ.includes(x)))?.[1] : undefined
  if (has(byJob)) return byJob
  const byFaction = o.faction !== undefined ? rules.style_by_faction[o.faction] : undefined
  if (has(byFaction)) return byFaction
  const home = (o.entry?.styles ?? []).filter(has)
  if (home.length > 0) return rng.pick(home)
  return has(rules.outfit.fallback_style) ? rules.outfit.fallback_style : undefined
}

/** 外貌的句子、獸化與風格（13.9～13.11）。looks.parts 是空的回 parts 空陣列（呼叫的人不寫）。 */
export function drawLookText(rng: Rng, rules: LookRules, o: LookInput): LookText {
  const he = rules.pronoun[o.gender] ?? '他'
  const range = rules.height[o.gender] ?? [155, 180]
  const height = rng.int(range[0], range[1])
  const vars = { 他: he, 身高: String(height) }
  const beast = drawBeast(rng, rules.beast, o.entry, o.faction)

  // 外露的義體：有外觀的牌子、有對應部位的，部位不重複，最多 show 句
  const at = new Map<LookPart, string[]>()
  const after = new Map<LookPart, string[]>()
  const c = rules.cyber
  if (c.template !== '' && c.show > 0) {
    const seen = new Set<string>()
    const visible = o.cyberware.filter(([slot, brand]) => {
      if (seen.has(slot) || c.brands[brand] === undefined || !c.views.some((v) => v.slot === slot)) return false
      seen.add(slot)
      return true
    })
    for (const [slot, brand] of visible.slice(0, c.show)) {
      const view = rng.pick(c.views.filter((v) => v.slot === slot))
      const used = c.used !== '' && rng.chance(c.used_chance)
      const line = fillTemplate(c.template, { ...vars, 部位: view.part, 牌子: c.names[brand] ?? brand, 義體: view.noun, 外觀: used ? c.used : c.brands[brand]! })
      const into = view.after || at.has(view.at) ? after : at
      into.set(view.at, [...(into.get(view.at) ?? []), line])
    }
  }

  // 獸耳與獸尾（同一個顏色或毛色）
  const b = rules.beast
  const beastLines: { ear?: string; tail?: string } = {}
  if (beast) {
    const color = b.colors.length > 0 ? rng.pick(b.colors) : ''
    const furs = b.furs[beast.line] ?? []
    const fur = furs.length > 0 ? rng.pick(furs) : color
    const mech = beast.school === 'mech'
    const look = fillTemplate(mech ? b.mech : b.bio, { 顏色: color, 毛色: fur })
    const tailLook = fillTemplate(mech ? b.mech_tail : b.bio_tail, { 顏色: color, 毛色: fur })
    const mood = b.lines[beast.line]!
    const note = beast.locked && b.locked_districts.includes(o.district) && b.locked_note !== '' ? `，${fillTemplate(b.locked_note, vars)}` : ''
    const ear = beast.locked ? b.ear_locked : b.ear
    if (ear !== '') beastLines.ear = fillTemplate(ear, { ...vars, 系: beast.line, 派別的樣子: look, 情緒: mood.mood, 動作: mood.move, 註: note })
    if (b.tail !== '') beastLines.tail = fillTemplate(b.tail, { ...vars, 系: beast.line, 派別的樣子: tailLook })
  }

  const usedMarks = new Set<string>()
  const pickPart = (part: LookPart): string | undefined => {
    const byFigure = rules.parts[part] ?? {}
    let list = byFigure[o.figure] ?? []
    if (part === 'chest') {
      const femboyBust = o.gender === 'femboy' && o.body.bust_size !== undefined && o.body.bust_size !== '平'
      if (femboyBust) {
        const figs = rules.implant.figures.includes(o.figure) ? [o.figure] : rules.implant.figures
        const done = figs.flatMap((f) => byFigure[f] ?? []).filter((s) => s.startsWith('〔乳〕') && s.includes(rules.implant.mark))
        list = done.length > 0 ? done : list.filter((s) => s.startsWith('〔乳〕'))
      } else {
        const want = rules.flat.includes(o.gender) ? '〔平〕' : '〔乳〕'
        const marked = list.filter((s) => s.startsWith(want))
        if (marked.length > 0) list = marked
      }
    }
    if (list.length === 0) return undefined
    const fresh = list.filter((s) => !rules.marks.some((m) => usedMarks.has(m) && s.includes(m)))
    const s = rng.pick(fresh.length > 0 ? fresh : list)
    for (const m of rules.marks) if (s.includes(m)) usedMarks.add(m)
    return fillTemplate(s.replace(MARK_HEAD, ''), vars)
  }

  const parts: string[] = []
  let hairEnd: number | undefined
  for (const part of LOOK_PARTS) {
    const replaced = at.get(part)
    if (replaced) parts.push(...replaced)
    else {
      const s = pickPart(part)
      if (s !== undefined) parts.push(s)
    }
    parts.push(...(after.get(part) ?? []))
    if (part === 'face') {
      const old = o.age >= (o.gender === 'male' ? rules.age.male_from : rules.age.other_from)
      if (old && rules.age.lines.length > 0) parts.push(fillTemplate(rng.pick(rules.age.lines), vars))
      if (rules.beard.genders.includes(o.gender) && rules.beard.lines.length > 0 && rng.chance(rules.beard.chance)) parts.push(fillTemplate(rng.pick(rules.beard.lines), vars))
    }
    if (part === 'hair' && beastLines.ear) parts.push(beastLines.ear)
    if (part === 'hair') hairEnd = parts.length
    if (part === 'hips' && beastLines.tail) parts.push(beastLines.tail)
  }
  const style = chooseStyle(rng, rules, o)
  return { parts, beast, ...(style !== undefined ? { style } : {}), ...(hairEnd !== undefined ? { hairEnd } : {}) }
}

/**
 * 後頸光紋的級別（M7-engine-I Q9／DN7；NPC_SYSTEM 13.11，總指揮暫定）：statuses 是他的身分（生成時傳他抽到的那一個；沒抽到才傳那一列的身分欄）：
 * 裡面有 manage_status 的一律管理級；其餘照第一個查 by_status 抽；
 * 表上沒有那個身分、沒有身分回 null（不抽）。管理級再擲 cover_chance 看遮不遮。呼叫的人用外貌那一條亂數、在外貌的句子都抽完之後才抽（不改到前面的句子）。
 */
export function drawBridgeLevel(rng: Rng, rules: LookContract, statuses: readonly string[]): { level: BridgeLevel; covered: boolean } | null {
  if (statuses.length === 0) return null
  const w = statuses.some((s) => rules.manage_status.includes(s)) ? [0, 0, 0, 1] : rules.by_status[statuses[0]!]
  if (!w || w.reduce((a, b) => a + b, 0) <= 0) return null
  const [level] = rng.weighted(BRIDGE_LEVELS.map((l, i): [BridgeLevel, number] => [l, w[i] ?? 0]), (x) => x[1])
  return { level, covered: level === 'manage' && rng.chance(rules.cover_chance) }
}

/** 光紋那一句（讀取級、沒有不寫；模板空的不寫）。 */
export function bridgeMarkLine(rules: LookContract, level: BridgeLevel, covered: boolean, vars: Record<string, string>): string | undefined {
  const t = level === 'limit' ? rules.lines.limit : level === 'manage' ? (covered ? rules.lines.covered : rules.lines.manage) : ''
  return t !== '' ? fillTemplate(t, vars) : undefined
}

/** 一週的穿著（13.11 的風格）：衣服、鞋、飾品各抽一個，加上職業或身分帶的東西。沒有模板或風格不在表上回空字串。 */
export function outfitLine(rng: Rng, rules: LookRules, o: { gender: string; style: string | undefined; occupation?: string; status?: string }): string {
  const set = o.style !== undefined ? rules.styles[o.style] : undefined
  if (!set || rules.outfit.template === '') return ''
  const he = rules.pronoun[o.gender] ?? '他'
  const line = fillTemplate(rules.outfit.template, { 他: he, 衣服: rng.pick(set.wear), 鞋: rng.pick(set.shoes), 飾品: rng.pick(set.extras) })
  const about = `${o.occupation ?? ''} ${o.status ?? ''}`
  const carry = rules.outfit.carry_by_occupation.find(([keys]) => keys.some((x) => about.includes(x)))?.[1]
  return carry !== undefined && rules.outfit.carry !== '' ? `${line}${fillTemplate(rules.outfit.carry, { 他: he, 東西: carry })}` : line
}
