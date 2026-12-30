// v0.1.9-hotfix I2 第二輪：掃正式包與規則表的每一筆「只對某一類檢定（或某一類攻擊、花費、回復）加減」的修正，看它要的標籤有沒有地方會帶。
// SOURCES 是「誰會帶這個標籤」：file 是發的地方（相對 engine/src），那個檔裡要真的有這個字；skills 是那個檢定用的基本功（不寫就是不限）。
// 內容裡的檢定（技能效果的 op: check 與 attack、行動種類）帶的標籤自動收，不用寫在表裡。新內容用了新標籤、又沒有地方帶，這支就會紅。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
import { listOf, nodes, packContent } from '../helpers/0cs-pack'

type Rec = Record<string, any>
interface Source { file: string; skills?: string[]; word?: string }
const at = (file: string, skills?: string[], word?: string): Source => ({ file, ...(skills ? { skills } : {}), ...(word ? { word } : {}) })

const SOURCES: Record<string, Source[]> = {
  // 戰鬥外的檢定
  infiltrate: [at('features/commission/run.ts'), at('features/netrun/rounds.ts', ['stealth']), at('features/explore/contact.ts', ['stealth'])],
  crack: [at('features/explore/uses.ts', ['interface', 'mechanics']), at('features/netrun/nodes.ts', ['interface']), at('features/cyberware/crack.ts', ['cyberware'])],
  unlock: [at('features/explore/uses.ts', ['interface', 'mechanics']), at('features/netrun/nodes.ts', ['interface'])],
  mech_lock: [at('features/explore/uses.ts', ['mechanics']), at('features/scene/play.ts', ['mechanics'])],
  off_bench: [at('features/craft/swap.ts', undefined, 'OFF_BENCH_TAG')],
  first_aid: [at('features/medical/aid.ts', ['medicine'])],
  social: [at('features/scene/play.ts'), at('features/home/lodge.ts')],
  inspect: [at('features/auction/inspect.ts')],
  'cyber:work': [at('features/cyberware/surgery.ts', ['cyberware'])],
  footage: [at('features/media/model.ts')],
  write: [at('features/media/publish.ts')],
  stage: [at('features/channel/episode.ts')],
  live: [at('features/live/slot.ts')],
  scan: [at('features/security/scan.ts')],
  resist_contract: [at('features/contract/draft.ts', ['composure'], 'CONTRACT_RESIST_TAGS')],
  // 情境標籤（k.stats.addCheckTags；戰鬥裡 run.checkTags）
  net: [at('features/netrun/index.ts', undefined, 'NET_TAG'), at('core/battle/run.ts', undefined, 'NET_TAG')],
  hurt: [at('features/character/stats.ts', undefined, 'HURT_TAG'), at('core/battle/run.ts', undefined, 'HURT_TAG')],
  scene: [at('features/scene/play.ts')],
  'sync:deep': [at('features/scene/index.ts', undefined, 'SYNC_DEEP_TAG'), at('core/battle/run.ts', undefined, 'SYNC_DEEP_TAG')],
  watched: [at('core/rules/audience.ts', undefined, 'WATCHED_TAG')],
  'audience:1': [at('core/rules/audience.ts', undefined, 'audienceTags')],
  'audience:2': [at('core/rules/audience.ts', undefined, 'audienceTags')],
  carry: [at('features/deck/index.ts', undefined, 'carryTags')],
  'target:authority': [at('features/npcs/checkTags.ts', undefined, 'AUTHORITY_TAG')],
  // 戰鬥裡的檢定
  tease: [at('features/abilities/social.ts', ['seduce'])],
  hack: [at('features/hack/ops.ts', ['interface']), at('features/explore/uses.ts', ['interface']), at('features/netrun/nodes.ts')],
  admin: [at('features/netcombat/admin.ts', ['interface']), at('features/netrun/nodes.ts', ['interface'])],
  pin: [at('features/netcombat/out.ts', ['interface', 'brawl'])],
  subdue: [at('features/combat/tactics.ts', ['brawl'])],
  flee: [at('features/combat/tactics.ts', ['athletics', 'stealth'])],
  'resist:suppressed': [at('core/battle/run.ts', ['composure'])],
  provoked: [at('core/battle/run.ts', ['composure'])],
  resist_lure: [at('core/battle/rules.ts', undefined, 'RESIST_LURE')],
  resist_lace: [at('core/kernel.ts', undefined, 'RESIST_LACE')],
  resist_control: [at('core/battle/rules.ts', undefined, 'RESIST_CONTROL')],
  // 攻擊、傷害、花費、回復
  aimed: [at('core/battle/run.ts')], melee: [at('core/battle/run.ts'), at('features/combat/attack.ts')], burst: [at('core/battle/rules.ts')],
  pleasure: [at('core/battle/run.ts', undefined, 'typeId')], other: [at('core/battle/registry.ts')],
  swap: [at('features/combat/attack.ts')], net_swap: [at('features/netcombat/actions.ts')], drone: [at('features/summons/drones.ts')],
  net_break: [at('features/netcombat/jam.ts')], support: [at('features/summons/drones.ts')],
  medical: [at('features/combat/ops.ts', undefined, 'healTags')], 'item:medical': [at('features/combat/items.ts', undefined, 'item:')],
}
/** 用前綴發的（後面接資料的 id 或類別）。 */
const PREFIX: Array<[RegExp, Source, (rest: string) => boolean]> = [
  [/^place:(.+)$/, at('features/world/index.ts', undefined, 'place:'), (id) => all('district').some((d) => d.id === id)],
  [/^target:(.+)$/, at('features/npcs/checkTags.ts', undefined, 'TARGET_TAG_PREFIX'), (x) => all('faction').some((f) => f.class === x || f.id === x)],
  [/^position:(.+)$/, at('features/scene/index.ts', undefined, 'position:'), (x) => all('position').some((p) => p.tag === x || (p.tags ?? []).includes(x))],
  [/^hack:(.+)$/, at('features/hack/ops.ts', undefined, 'hack:'), (x) => all('quickhack').some((q) => q.class === x) || JSON.stringify(listOf('ability')).includes(`"hack:${x}"`)],
  [/^lace(:.+)?$/, at('core/kernel.ts', undefined, 'q.other?.tags'), () => true],
  [/^(sk_[a-z_]+)(\..+)?$/, at('core/battle/registry.ts', undefined, 'def.id'), (x) => listOf('ability').some((a) => a.id === x)],
]
/** 現在沒有地方會帶的（引擎還沒有那個檢定；docs/systems/DATA.md「檢定標籤」有記）：補上來源之後要從這裡拿掉。 */
const MISSING = ['drone_command', 'vs_faction:banquet']

const RULES = RULES_PACK.content as unknown as Record<string, Rec[]>
const all = (kind: string): Rec[] => [...listOf(kind), ...(RULES[kind] ?? [])]
const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** 內容自己帶標籤的檢定與攻擊：技能效果的 op、有 tags 的行動（含 action_tags）。 */
const FROM_CONTENT = new Map<string, Set<string>>()
const give = (tag: string, skill = '*'): void => void (FROM_CONTENT.get(tag) ?? FROM_CONTENT.set(tag, new Set()).get(tag)!).add(skill)
for (const kind of ['ability', 'item', 'quickhack', 'construct']) for (const e of all(kind)) for (const n of nodes(e)) {
  if (typeof n.op === 'string') for (const t of list(n.tags)) give(t, typeof n.skill === 'string' ? n.skill : '*')
  for (const t of list(n.action_tags)) give(t)
  if (kind === 'ability' && (n.do || n.attack || n.target)) for (const t of list(n.tags)) give(t)
}
for (const e of all('action_kind')) for (const t of list(e.tags)) give(t, e.skill ?? '*')

const hasSource = (tag: string, skills: string[]): boolean => {
  const ok = (s: Source): boolean => !s.skills || skills.length === 0 || s.skills.some((x) => skills.includes(x))
  if ((SOURCES[tag] ?? []).some(ok)) return true
  if (PREFIX.some(([re, , known]) => { const m = re.exec(tag); return !!m && known(m[1] ?? '') })) return true
  const mine = FROM_CONTENT.get(tag)
  return !!mine && (mine.has('*') || skills.length === 0 || skills.some((s) => mine.has(s)))
}

interface Want { who: string; what: string; tags: string[]; any: boolean; skills: string[] }
function wants(): Want[] {
  const out: Want[] = []
  const kinds = new Set([...Object.keys(packContent()), ...Object.keys(RULES)])
  for (const kind of kinds) for (const e of all(kind)) {
    const who = `${kind}/${String(e.id)}`
    for (const n of nodes(e)) {
      const add = (what: string, tags: string[], any: boolean, skills: string[] = []): void => { if (tags.length) out.push({ who, what, tags, any, skills }) }
      // 技能與共鳴的修正：tags 全部要有，tags_any 有一個就好
      if (typeof n.kind === 'string' && (n.value !== undefined || n.to !== undefined) && !('op' in n)) { add(n.kind, list(n.tags), false); add(n.kind, list(n.tags_any), true) }
      // 戰鬥外的檢定修正
      for (const m of [...(Array.isArray(n.out_mods) ? n.out_mods : []), ...(n.out?.check ? [n.out.check] : [])]) add('out', list(m.tags), false, m.skill ? [m.skill] : [])
      // 被動效果的 check：skills、tags、attrs 有一邊對上就算（有 skills 或 attrs 就一定有來源）；戰鬥修正的 mod
      if (n.check && typeof n.amount === 'number' && !n.check.skills && !n.check.attrs) add('check', list(n.check.tags), true)
      if (typeof n.mod === 'string' && typeof n.amount === 'number') add(n.mod, list(n.tags), true)
      // 特質：基本功與標籤兩邊都要對上
      if (n.checks && typeof n.checks.bonus === 'number') add('checks', list(n.checks.tags), true, list(n.checks.skills))
    }
  }
  return out
}

describe('不變式 5196：只對某一類檢定加減的修正，那一類檢定真的有地方會擲', () => {
  it('技能、共鳴、特質、裝備、義體、零件：每一個標籤都有來源（沒有的只有記下來的那幾個）', () => {
    const rows = wants()
    expect(rows.length).toBeGreaterThan(90)
    const bad = rows.filter((w) => (w.any ? !w.tags.some((t) => hasSource(t, w.skills)) : !w.tags.every((t) => hasSource(t, w.skills))))
    expect([...new Set(bad.filter((w) => !w.tags.every((t) => MISSING.includes(t))).map((w) => `${w.who} ${w.what} ${w.tags.join('+')}${w.skills.length ? `（${w.skills.join('、')}）` : ''}`))]).toEqual([])
    // 記下來的真的還有人在用；補了來源就要拿掉
    expect(MISSING.filter((t) => hasSource(t, []) || !bad.some((w) => w.tags.includes(t)))).toEqual([])
  })
  it('tags_any 裡的每一個也都有來源', () => {
    expect([...new Set(wants().filter((w) => w.any && w.what === 'save').flatMap((w) => w.tags.filter((t) => !hasSource(t, w.skills)).map((t) => `${w.who} ${t}`)))]).toEqual([])
  })
  it('來源表寫的檔案裡真的有那個標籤', () => {
    const src = (file: string): string => readFileSync(new URL(`../../src/${file}`, import.meta.url), 'utf8')
    const bad: string[] = []
    for (const [tag, rows] of Object.entries(SOURCES)) for (const s of rows) if (!src(s.file).includes(s.word ?? `'${tag}'`)) bad.push(`${tag} ${s.file}`)
    for (const [re, s] of PREFIX) if (!src(s.file).includes(s.word!)) bad.push(`${re} ${s.file}`)
    expect(bad).toEqual([])
  })
})
