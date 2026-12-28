// 0dp-5：畢業小線（oth_graduation）（dev/work/0dp-5.md；不變式 3495～3504寫在那一張工單第四節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「畢業」；舊附錄 12.2 節（git show 9c83042b^:docs/world/STORY_QUESTS.md 第 285～526 行）；SITES 4.1、4.2；NPCS 光、阿徹、真白、榊冬華、燈；dev/work/0dp.md B2。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { convertRequires } from '../../src/features/quest/convert'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const Q = (): Rec => quest('oth_graduation')
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const nodeOf = (qid: string, id: string): Rec => quest(qid).nodes.find((n: Rec) => n.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const readText = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8')

const ENTRY_FLAGS = ['cp_mashiro_secret', 'cp_akari_secret', 'fc_guard_che_secret']
const ENDINGS = ['end_public', 'end_return', 'end_trade']
const ENDING_FLAGS = ['oth_graduation_end_public', 'oth_graduation_end_return', 'oth_graduation_end_trade']
const BACKUP = ['oth_graduation_backup_given', 'oth_graduation_backup_taken']

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

/** 這條線每個地方立的旗標（任務點的結果與選項）。 */
function flagsSet(): Set<string> {
  const out = new Set<string>()
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (Array.isArray(v.set_flags)) for (const f of v.set_flags) out.add(String(f))
    Object.values(v).forEach(walk)
  }
  walk(Q().nodes)
  return out
}
/** 這條線讀的旗標：任務點與選項的 requires（flags、flags_any、flags_none），加上 text_if 讀的。 */
function flagsRead(opts: { startToo?: boolean } = {}): Set<string> {
  const out = new Set<string>()
  const cond = (c: unknown): void => {
    if (!isRec(c)) return
    for (const key of ['flags', 'flags_any', 'flags_none']) if (Array.isArray(c[key])) for (const f of c[key]) out.add(String(f))
  }
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    if (isRec(v.requires)) cond(v.requires)
    if (Array.isArray(v.text_if)) for (const t of v.text_if) cond(t.requires)
    Object.values(v).forEach(walk)
  }
  walk(Q().nodes)
  if (opts.startToo) cond(Q().start.requires)
  return out
}
const okReq = (req: Rec | undefined, f: Set<string>): boolean => {
  if (!req) return true
  if ((req.flags ?? []).some((x: string) => !f.has(x))) return false
  if (req.flags_any && !req.flags_any.some((x: string) => f.has(x))) return false
  if ((req.flags_none ?? []).some((x: string) => f.has(x))) return false
  return true
}
/** 從一組旗標出發走遍這條線（只看旗標條件），回傳每條走到結局的路徑結束時的旗標集合。skip：拿掉某個點。 */
function paths(start: string[], skip?: string): Array<Set<string>> {
  const out: Array<Set<string>> = []
  const seen = new Set<string>()
  const walk = (f: Set<string>, done: Set<string>): void => {
    const key = [...f].sort().join(',') + '|' + [...done].sort().join(',')
    if (seen.has(key)) return
    seen.add(key)
    for (const n of Q().nodes as Rec[]) {
      if (n.id === skip || done.has(n.id) || !okReq(n.requires, f)) continue
      const branches: Rec[] = n.kind === 'choice' ? (n.options as Rec[]).filter((o) => okReq(o.requires, f)).map((o) => o.success) : [n.success]
      for (const r of branches) {
        const nf = new Set(f)
        for (const x of (r?.set_flags ?? []) as string[]) nf.add(x)
        if (r?.complete) out.push(nf)
        else walk(nf, new Set([...done, n.id]))
      }
    }
  }
  walk(new Set(start), new Set())
  return out
}
/** 從一組旗標出發，哪些旗標會立起（不管走哪個選項；能走到的選項都算）。 */
function reach(start: string[]): Set<string> {
  const known = new Set<string>(start)
  for (let again = true; again; ) {
    again = false
    for (const n of Q().nodes as Rec[]) {
      if (!okReq(n.requires, known)) continue
      const rs: Rec[] = n.kind === 'choice' ? (n.options as Rec[]).filter((o) => okReq(o.requires, known)).map((o) => o.success) : [n.success]
      for (const r of rs) for (const f of (r?.set_flags ?? []) as string[]) if (!known.has(f)) (known.add(f), (again = true))
    }
  }
  return known
}
/** 節點裡所有玩家看得到的字：正文、text_if、選項、結局的 reward.text。 */
function playerText(): string[] {
  const out: string[] = []
  for (const n of Q().nodes as Rec[]) {
    out.push(n.text, n.title)
    for (const t of (n.text_if ?? []) as Rec[]) out.push(t.text)
    for (const o of (n.options ?? []) as Rec[]) out.push(o.label)
  }
  for (const e of Q().endings as Rec[]) out.push(e.title, e.reward.text)
  return out.filter((s): s is string => typeof s === 'string')
}

describe('不變式 3495 甲：畢業小線進包——oth_graduation、line other、八點、每點有正文、沒有標籤', () => {
  it('不變式 3495 甲：oth_graduation 在包裡、line 是 other、八點、每點有正文、沒有標籤', () => {
    const q = Q()
    expect(q).toBeTruthy()
    expect(q.line).toBe('other')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'])
    expect(q.nodes.every((n: Rec) => typeof n.text === 'string' && n.text.length > 40)).toBe(true)
    expect(q.tags).toBeUndefined()
  })

  it('不變式 3495 甲：筆數——quest 202（0dp-5、0dp-4、0dp-5b、0ix、0dp6a 各加一條、0dp6b 加了白槌之夜、0dp6c 加了母帶）、lore_entry 328、event 830（之後 0cs、0js 等加了城市與系列事件）', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0kq-XC：詞條的四件事件（cm_*）進包 +4
  })

  it('不變式 3495 甲：玩家看得到的字裡沒有設計備註、工單、舊附錄與旗標名', () => {
    for (const s of playerText()) {
      expect(s, s.slice(0, 30)).not.toMatch(/工單|設計備註|舊附錄|旗標|oth_graduation|`/)
    }
    for (const n of Q().nodes as Rec[]) expect(n.design_note, n.id).toContain('工單 0dp5 設計備註')
  })
})

describe('不變式 3496 乙：開頭——auto，三個別條線的旗標任一個都開', () => {
  it('不變式 3496 乙：開頭是 auto，讀 cp_mashiro_secret、cp_akari_secret、fc_guard_che_secret 任一個（flags_any，不帶 story:）', () => {
    const s = Q().start
    expect(s.kind).toBe('auto')
    expect(s.requires).toEqual({ flags_any: ENTRY_FLAGS })
    expect(JSON.stringify(s)).not.toContain('story:')
  })

  it('不變式 3496 乙：三個入口旗標各有別條線的任務點寫它（真白 ①、燈 ①、親衛隊 3d）', () => {
    expect(nodeOf('cp_mashiro', '1').success.set_flags).toContain('cp_mashiro_secret')
    expect(nodeOf('cp_akari', '1').success.set_flags).toContain('cp_akari_secret')
    expect(nodeOf('fc_guard', '3d').success.set_flags).toContain('fc_guard_che_secret')
    for (const f of ENTRY_FLAGS) expect(idx.writers.has(f), f).toBe(true)
  })

  it('不變式 3496 乙：立刻跑——三個旗標都沒有時開頭不成立，立任何一個就成立', () => {
    const ctx = (): never => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc ?? '' }) as never
    const conv = convertRequires(g.k, Q().start.requires)
    expect(conv.problems).toEqual([])
    const holds = (): boolean => conv.conditions.every((c) => g.k.conditions.test(c, ctx()))
    expect(holds()).toBe(false)
    const set = (flag: string): void => {
      const r = g.k.effects.resolve([{ kind: 'flag', key: 'story:' + flag, value: true }] as never, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
      expect(r.errors).toEqual([])
      g.commit({ kind: 'action', action: 'test.0dp-5', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試' } } as never)
    }
    set('cp_akari_secret')
    expect(holds(), '只有燈的合約也開').toBe(true)
  })
})

describe('不變式 3497 丙：旗標——讀的都有人寫、立的有人讀或是結局、前綴對', () => {
  it('不變式 3497 丙：讀的都有人寫（本線或別條線）；立的有人讀（含 text_if）或是結局；全部 oth_graduation_ 開頭', () => {
    const set = flagsSet()
    const read = flagsRead()
    const outside = ['cp_mashiro_flew', 'cp_mashiro_taken', 'rg_encore_tape', 'fc_guard_che_secret', 'hoko_message_carried'] // hoko_message_carried 由事件 si_hoko_message「答應她」寫（0ja）
    for (const f of read) expect(set.has(f) || outside.includes(f), `讀 ${f} 沒有人寫`).toBe(true)
    for (const f of set) {
      if (ENDING_FLAGS.includes(f)) continue
      expect(read.has(f), `立 ${f} 沒有人讀、也不是結局`).toBe(true)
    }
    for (const f of set) expect(f.startsWith('oth_graduation_'), f).toBe(true)
    for (const f of [...set, ...read]) expect(f).not.toMatch(/^story:|^grd_/)
    expect(JSON.stringify(Q())).not.toMatch(/\bgrd_[a-z_]+\b/)
  })

  it('不變式 3497 丙：讀的別條線的旗標在任務索引裡都有寫入者（0iq 的規則）；載入檢查沒有問題', () => {
    for (const f of flagsRead({ startToo: true })) expect(idx.writers.has(f), `讀 ${f}`).toBe(true)
    expect(allQuestProblems(g.k).filter((p) => p.includes('oth_graduation'))).toEqual([])
  })
})

describe('不變式 3498 丁：地點照規格——劇場、四號塔、帶子街、社宅群、機甲墳場、分館 3F 與 B1', () => {
  it('不變式 3498 丁：①⑧ 在緋櫻劇場、② 在四號塔 F6、③ 在帶子街、④ 在社宅群、⑤ 在機甲墳場、⑥ 在分館 3F、⑦ 在分館 B1', () => {
    expect(node('1').at).toEqual({ where: 'block', block: 'b_sakuramachi_theater', facility: 'F1' })
    expect(node('8').at).toEqual({ where: 'block', block: 'b_sakuramachi_theater', facility: 'F1' })
    expect(node('2').at).toEqual({ where: 'block', block: 'b_hive_tower4', facility: 'F6' })
    expect(node('3').at).toMatchObject({ where: 'block', block: 'b_kabuki42_mid_south' })
    expect(node('4').at).toEqual({ where: 'block', block: 'b_sakuramachi_dorms' })
    expect(node('5').at).toEqual({ where: 'block', block: 'b_rustbelt_mech_graveyard' })
    const annex = FORMAL.content.site!.find((s) => s.id === 'st_service_annex')!
    const floorNo = (id: string): number => (annex.floors as Rec[]).findIndex((f) => f.id === id) + 1
    expect(node('6').at).toEqual({ where: 'site', site: 'st_service_annex', floor: floorNo('f3') })
    expect(node('7').at).toEqual({ where: 'site', site: 'st_service_annex', floor: floorNo('b1') })
    expect(floorNo('b1')).toBe(4)
  })

  it('不變式 3498 丁：順序——① 開頭、② 讀 ask、③ 讀 records、④ 讀 tape、⑤ 讀 alumna、⑥ 讀 echo、⑦ 讀 toka、⑧ 讀備份三個旗標任一個', () => {
    const need = (id: string): unknown => node(id).requires
    expect(need('1')).toBeUndefined()
    expect(need('2')).toEqual({ flags: ['oth_graduation_ask'] })
    expect(need('3')).toEqual({ flags: ['oth_graduation_records'] })
    expect(need('4')).toEqual({ flags: ['oth_graduation_tape'] })
    expect(need('5')).toEqual({ flags: ['oth_graduation_alumna'], has_bridge: true })   // v0.1.7 F9：接上鏈路要有橋
    expect(need('6')).toEqual({ flags: ['oth_graduation_echo'] })
    expect(need('7')).toEqual({ flags: ['oth_graduation_toka'] })
    expect(need('8')).toEqual({ flags_any: [...BACKUP, 'oth_graduation_backup_burned'] })
    expect(node('1').success.set_flags).toEqual(['oth_graduation_ask', 'oth_graduation_che'])
  })
})

describe('不變式 3499 戊：沒有戰鬥、成人場景、檢定、計數器、血腥與懷孕，也不新增人物與物品', () => {
  it('不變式 3499 戊：沒有戰鬥、成人場景、檢定、計數器；字眼乾淨；結局不碰計數器', () => {
    const s = JSON.stringify(Q())
    expect(Q().nodes.some((n: Rec) => ['combat', 'netfight', 'commission', 'check'].includes(n.kind))).toBe(false)
    expect(s).not.toContain('adult_scene')
    expect(s).not.toContain('"check"')
    expect(s).not.toContain('"counters"')
    expect(s).not.toContain('counter')
    expect(s).not.toMatch(/血|懷孕|懷了|孕/)
    expect(Q().nodes.map((n: Rec) => n.kind)).toEqual(['story', 'story', 'story', 'story', 'story', 'story', 'choice', 'choice'])
  })

  it('不變式 3499 戊：近似處理——沒有新增鳴海雫的 NPC、紀念帶的物品；雫與紀念帶只在正文出現', () => {
    expect(FORMAL.content.npc!.some((n) => JSON.stringify(n).includes('鳴海雫'))).toBe(false)
    expect(FORMAL.content.item!.some((i) => JSON.stringify(i).includes('畢業紀念帶'))).toBe(false)
    expect(node('5').text).toContain('鳴海雫')
    expect(node('3').text).toContain('紀念帶')
    expect(JSON.stringify(Q().nodes)).not.toMatch(/"hours"|"weekday"|"city_event"/)
  })
})

describe('不變式 3500 己：結局恰好三個，各由大公演（⑧）的一個選項走到', () => {
  it('不變式 3500 己：結局三個，各由 ⑧ 的一個選項立旗標並 complete；結局之外沒有別的點寫 complete；舊附錄的沒趕上不是結局', () => {
    const q = Q()
    expect(q.endings.map((e: Rec) => e.id).sort()).toEqual(ENDINGS)
    const opts = node('8').options as Rec[]
    expect(opts).toHaveLength(3)
    expect(opts.map((o) => o.success.complete).sort()).toEqual(ENDINGS)
    expect(opts.map((o) => o.success.set_flags[0]).sort()).toEqual(ENDING_FLAGS)
    expect(JSON.stringify(q.nodes.filter((n: Rec) => n.id !== '8'))).not.toContain('"complete"')
    expect(playerText().join('')).not.toMatch(/沒趕上/)
    expect(JSON.stringify([...flagsSet(), ...q.endings.map((e: Rec) => e.id)])).not.toMatch(/late|miss/)
  })

  it('不變式 3500 己：「還回來」「交易」要有備份（給或拿都行）；「全城都看到」要先認識阿徹（oth_graduation_che）', () => {
    const by = (flag: string): Rec => (node('8').options as Rec[]).find((o) => o.success.set_flags[0] === flag)!
    expect(by('oth_graduation_end_return').requires).toEqual({ flags_any: BACKUP })
    expect(by('oth_graduation_end_trade').requires).toEqual({ flags_any: BACKUP })
    expect(by('oth_graduation_end_public').requires).toEqual({ flags: ['oth_graduation_che'] })
  })

  it('不變式 3500 己：報酬——每個結局歷練點 60、沒有其他效果、不碰計數器', () => {
    for (const e of Q().endings as Rec[]) {
      expect(e.reward.xp, e.id).toBe(60)
      expect(Object.keys(e.reward).sort(), e.id).toEqual(['text', 'xp'])
      expect(JSON.stringify(e.reward), e.id).not.toContain('counter')
    }
  })
})

describe('不變式 3501 庚：墓園三選一——給、拿、燒；燒掉之後只剩「全城都看到」', () => {
  it('不變式 3501 庚：⑦ 三個選項各立一個備份旗標；燒掉的緋櫻重工好感 +15（舊附錄原文 +30，v0.1.7 F16 查出偏大，減半）；另外兩個沒有別的效果、沒有檢定', () => {
    const opts = node('7').options as Rec[]
    expect(opts.map((o) => o.success.set_flags)).toEqual([['oth_graduation_backup_given'], ['oth_graduation_backup_taken'], ['oth_graduation_backup_burned']])
    expect(opts[0]!.success.effects).toBeUndefined()
    expect(opts[1]!.success.effects).toBeUndefined()
    expect(opts[2]!.success.effects).toEqual([{ kind: 'favor', key: 'hizakura', amount: 15 }])
    for (const o of opts) {
      expect(o.check).toBeUndefined()
      expect(o.requires).toBeUndefined()
    }
  })

  it('不變式 3501 庚：燒掉備份時，⑧ 只剩「全城都看到」可選；有備份時三個都可選（全城都看到要 che）', () => {
    const avail = (f: string[]): string[] => (node('8').options as Rec[]).filter((o) => okReq(o.requires, new Set(f))).map((o) => o.success.complete).sort()
    expect(avail(['oth_graduation_backup_burned', 'oth_graduation_che'])).toEqual(['end_public'])
    expect(avail(['oth_graduation_backup_burned'])).toEqual([])
    expect(avail(['oth_graduation_backup_given', 'oth_graduation_che'])).toEqual(ENDINGS)
    expect(avail(['oth_graduation_backup_taken'])).toEqual(['end_return', 'end_trade'])
  })

  it('不變式 3501 庚：⑦ 與 ⑧ 的 text_if 讀別條線的旗標（真白被帶走、備份燒掉、阿徹的託付），正文不指名旗標', () => {
    expect(node('7').text_if).toEqual([{ requires: { flags: ['cp_mashiro_taken'] }, text: expect.stringContaining('真白') }])
    expect(node('8').text_if.map((t: Rec) => t.requires.flags[0])).toEqual(['oth_graduation_backup_burned', 'fc_guard_che_secret'])
    expect(node('1').text_if[0].requires).toEqual({ flags: ['fc_guard_che_secret'] })
    expect(node('4').text_if[0].requires).toEqual({ flags: ['rg_encore_tape'] })
    expect(node('4').text_if[0].text).toContain('早乙女汐')
    expect(node('5').text_if[0].requires).toEqual({ flags: ['cp_mashiro_flew'] })
  })
})

describe('不變式 3502 辛：路線可達——靠任何一個入口旗標，三個結局都走得到；每條路都經過機甲裡的人與墓園', () => {
  it('不變式 3502 辛：只靠一個入口旗標，除了「全城都看到」以外的結局，旗標都立得起來；che 在第一點立，所以三個入口都走得到三個結局', () => {
    for (const entry of ENTRY_FLAGS) {
      const known = reach([entry])
      for (const f of flagsSet()) expect(known.has(f), `${entry}：${f}`).toBe(true)
      for (const f of ENDING_FLAGS) expect(known.has(f), `${entry}：${f}`).toBe(true)
    }
    const all = paths(['cp_akari_secret'])
    const ends = new Set(all.flatMap((p) => ENDING_FLAGS.filter((f) => p.has(f))))
    expect([...ends].sort()).toEqual(ENDING_FLAGS)
  })

  it('不變式 3502 辛：每條走到結局的路都經過 ⑤ 與 ⑦：拿掉任何一個，結局都到不了', () => {
    for (const skip of ['1', '2', '3', '4', '5', '6', '7']) expect(paths(['cp_mashiro_secret'], skip), `拿掉 ${skip}`).toEqual([])
    for (const p of paths(['fc_guard_che_secret'])) {
      expect(p.has('oth_graduation_echo')).toBe(true)
      expect([...BACKUP, 'oth_graduation_backup_burned'].some((f) => p.has(f))).toBe(true)
    }
  })

  it('不變式 3502 辛：走一次主路——燈的合約開頭，給備份，到「還回來」；每個結局都走得到各自的旗標', () => {
    const main = paths(['cp_akari_secret']).filter((p) => p.has('oth_graduation_end_return') && p.has('oth_graduation_backup_given'))
    expect(main.length).toBeGreaterThan(0)
    const p = main[0]!
    for (const f of ['oth_graduation_ask', 'oth_graduation_che', 'oth_graduation_records', 'oth_graduation_tape', 'oth_graduation_alumna', 'oth_graduation_echo', 'oth_graduation_toka']) expect(p.has(f), f).toBe(true)
    expect(paths(['fc_guard_che_secret']).some((q) => q.has('oth_graduation_end_public') && q.has('oth_graduation_backup_burned'))).toBe(true)
    expect(paths(['cp_mashiro_secret']).some((q) => q.has('oth_graduation_end_trade') && q.has('oth_graduation_backup_taken'))).toBe(true)
  })
})

describe('不變式 3503 壬：去重——真白、燈、親衛隊、安可、千早的線已經寫的，這條線不重寫', () => {
  it('不變式 3503 壬：舊附錄 G1（碼頭、家政課來找人）不重寫：正文沒有碼頭的相遇與擋、帶她跑、不管的選擇；真白與燈的線仍是原來的點數', () => {
    const s = playerText().join('')
    expect(s).not.toMatch(/鏽梯|替她擋|帶她跑|家政課來找人/)
    expect(quest('cp_mashiro').nodes.length).toBe(3)
    expect(quest('cp_akari').nodes.map((n: Rec) => n.id)).toContain('1')
    expect(nodeOf('fc_guard', '3d').success.set_flags).toEqual(['fc_guard_che_secret'])
  })

  it('不變式 3503 壬：舊附錄 G4（千早與橘靜）不寫：這條線沒有讀千早與橘靜的旗標，也沒有他們的點', () => {
    const s = [...flagsSet(), ...flagsRead({ startToo: true }), ...playerText(), ...(Q().nodes as Rec[]).map((n) => JSON.stringify(n.at))].join(' ')
    expect(s).not.toMatch(/fx_chihaya|os_tachibana|fd_chihaya|白手套|家臣錄|千早|橘靜/)
  })

  it('不變式 3503 壬：不重掛阿徹的秘密——只讀 fc_guard_che_secret，沒有任何點寫它', () => {
    expect(flagsSet().has('fc_guard_che_secret')).toBe(false)
    expect(flagsRead({ startToo: true }).has('fc_guard_che_secret')).toBe(true)
  })
})

describe('不變式 3504 癸：秘密——阿徹那條仍掛 fc_guard，沒有新增世界書揭露；其餘 off 的三條不變', () => {
  const gates = (): Rec => JSON.parse(readText('../../../tools/import/lore/reveal_gates.json')).gates as Rec

  it('不變式 3504 癸：阿徹（lore_secret_060）的門仍是 story:fc_guard_che_secret、reveal_gates 仍指到 fc_guard；畢業線只當光與冬華兩條秘密的來源（0jb）', () => {
    const e = FORMAL.content.lore_entry!.find((x) => x.id === 'lore_secret_060')!
    expect(e.extensions.cpp.mode).toBe('keyword')
    expect(e.extensions.cpp.gate).toEqual({ flags: ['story:fc_guard_che_secret'] })
    expect(gates()['NPCS:1573']).toMatchObject({ flags: ['fc_guard_che_secret'], basis: 'line', quest: 'fc_guard' })
    const fromGrad = Object.entries(gates()).filter(([, v]) => (v as Rec).quest === 'oth_graduation').map(([k]) => k).sort()
    expect(fromGrad).toEqual(['NPCS:1116', 'NPCS:1138'])   // 0jb：光、冬華
    const gated = FORMAL.content.lore_entry!.filter((e2) => JSON.stringify(e2.extensions?.cpp?.gate ?? {}).includes('oth_graduation')).map((e2) => e2.id).sort()
    expect(gated).toEqual(['lore_secret_039', 'lore_secret_040'])
  })

  it('不變式 3504 癸：沒有還是 off 的世界書秘密（宵、諾瓦由 0dp-4 接上，嵐由 0dp6a 接上）', () => {
    const off = FORMAL.content.lore_entry!.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off')
    expect(off.map((e) => e.id).sort()).toEqual([])
  })

  it('不變式 3504 癸：光與冬華的秘密（lore_secret_039、040）0jb 改掛畢業線（光讀 ⑤ 的 oth_graduation_echo、冬華讀 ⑥ 的 oth_graduation_toka），不再讀一夜情線的完成旗標', () => {
    const gate = (id: string): unknown => FORMAL.content.lore_entry!.find((x) => x.id === id)!.extensions.cpp.gate
    expect(gate('lore_secret_039')).toEqual({ flags: ['story:oth_graduation_echo'] })
    expect(gate('lore_secret_040')).toEqual({ flags: ['story:oth_graduation_toka'] })
  })
})
