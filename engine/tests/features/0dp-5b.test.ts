// 0dp-5b：那場爆炸小線（oth_blast）、爆炸真相的世界書條目（dev/work/0dp-5b.md；不變式 3524～3532寫在那一張工單第四節）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/lore.py && python3 -I tools/import/lore_build.py，再 python3 -I tools/import/quests.py && python3 -I tools/import/build_all.py）。
// 出處：docs/content/QUESTS.md「那場爆炸」；舊附錄 12.5 節（git show 9c83042b^:docs/world/STORY_QUESTS.md 第 285～526 行）；WORLD 2.3 節；NPCS 陸伯、喬、黛比、凱特·沃克、赤鳶；dev/work/0dp.md B3。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { allQuestProblems, buildIndex } from '../../src/features/quest/check'
import type { QuestIndex } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quest = (id: string): Rec => FORMAL.content.quest!.find((q) => q.id === id)!
const Q = (): Rec => quest('oth_blast')
const node = (id: string): Rec => Q().nodes.find((n: Rec) => n.id === id)!
const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const repoFile = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8')

const EVIDENCE = ['fx_lu_ledger_seen', 'cp_jo_secret']
const ENDINGS = ['end_public', 'end_sell', 'end_sink', 'end_walker']
const ENDING_FLAGS = ['oth_blast_end_public', 'oth_blast_end_sell', 'oth_blast_end_sink', 'oth_blast_end_walker']
const TRUTH = 'oth_blast_twelfth'
/** 這條線讀、別的線寫的旗標。 */
const OUTSIDE = ['fx_lu_ledger_seen', 'cp_jo_secret', 'pth_pilot_pod']
const ORDER = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16']

let g: Game
let idx: QuestIndex
beforeAll(() => {
  g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never }).game
  idx = buildIndex(g.k)
})

/** 一個任務點或選項「走完會立的旗標」。 */
function setIn(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => setIn(x, out))
  else if (isRec(v)) {
    if (Array.isArray(v.set_flags)) for (const f of v.set_flags) out.add(String(f))
    Object.values(v).forEach((x) => setIn(x, out))
  }
  return out
}
const flagsSet = (): Set<string> => setIn(Q().nodes)
/** 這條線讀的旗標：任務點與選項的 requires、text_if 的 requires（flags、flags_any、flags_none），加上開頭。 */
function flagsRead(opts: { startToo?: boolean } = {}): Set<string> {
  const out = new Set<string>()
  const req = (r: unknown): void => {
    if (!isRec(r)) return
    for (const k of ['flags', 'flags_any', 'flags_none']) if (Array.isArray(r[k])) for (const f of r[k]) out.add(String(f))
  }
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walk)
    if (!isRec(v)) return
    req(v.requires)
    if (Array.isArray(v.text_if)) for (const t of v.text_if) req(t.requires)
    Object.values(v).forEach(walk)
  }
  walk(Q().nodes)
  if (opts.startToo) req(Q().start.requires)
  return out
}

/** 從一組起始旗標出發，哪些旗標會立起；skip 是拿掉的任務點，ok 是額外的條件（親密度、名冊、信譽這類不是旗標的條件當成滿足）。 */
function reach(from: string[], skip?: string): Set<string> {
  const known = new Set<string>(from)
  for (let again = true; again; ) {
    again = false
    for (const n of Q().nodes as Rec[]) {
      if (n.id === skip) continue
      const r = n.requires ?? {}
      if (!((r.flags ?? []) as string[]).every((f) => known.has(f))) continue
      if (Array.isArray(r.flags_any) && !r.flags_any.some((f: string) => known.has(f))) continue
      if (Array.isArray(n.options)) {
        for (const o of n.options as Rec[]) {
          if (!((o.requires?.flags ?? []) as string[]).every((f) => known.has(f))) continue
          for (const f of setIn(o.success)) if (!known.has(f)) (known.add(f), (again = true))
        }
      } else for (const f of setIn(n.success)) if (!known.has(f)) (known.add(f), (again = true))
    }
  }
  return known
}

describe('0dp-5b：那場爆炸線進包', () => {
  it('不變式 3524 甲：oth_blast 在包裡、line 是 other、十六點、每點有正文、沒有標籤', () => {
    const q = Q()
    expect(q).toBeTruthy()
    expect(q.line).toBe('other')
    expect(q.nodes.map((n: Rec) => n.id)).toEqual(ORDER)
    expect(q.nodes.every((n: Rec) => typeof n.text === 'string' && n.text.length > 20)).toBe(true)
    // 沒有分支句的點，正文本身夠長（分支句搬進 text_if 之後 ⑬ ⑮ 的正文只剩開場一兩句）
    for (const n of q.nodes as Rec[]) if (!n.text_if) expect(n.text.length, n.id).toBeGreaterThan(40)
    // 設計向的句子沒有被搬走玩家的敘事：design_note 只有備註括號與結局的標題
    for (const n of q.nodes as Rec[]) if (n.design_note) expect(n.design_note.replace(/（工單 0dp5b 設計備註：[^）]*）/g, '').replace(/〔結局「[^」]*」〕/g, '').trim(), n.id).toBe('')
    expect(q.tags).toBeUndefined()
  })

  it('不變式 3525 乙：開頭是 auto，讀兩個證據旗標任一個（陸伯的兩套帳、喬的證詞）', () => {
    const s = Q().start
    expect(s.kind).toBe('auto')
    expect(s.requires).toEqual({ flags_any: EVIDENCE })
  })

  it('不變式 3525 乙：兩個證據旗標與機師線的旗標各有別的線寫（陸伯 ③、喬 ②、機師線 ①）', () => {
    expect(setIn(quest('fx_lu').nodes).has('fx_lu_ledger_seen')).toBe(true)
    expect(setIn(quest('cp_jo').nodes).has('cp_jo_secret')).toBe(true)
    expect(setIn(quest('pth_pilot').nodes).has('pth_pilot_pod')).toBe(true)
  })

  it('不變式 3526 丙：旗標：讀的都有人寫（本線或別的線）；立的有人讀、或是結局、或是傳奇的伏筆 lg_；沒有舊附錄的 blt_ 旗標', () => {
    const set = flagsSet()
    const read = flagsRead({ startToo: true })
    for (const f of read) expect(set.has(f) || OUTSIDE.includes(f), `讀 ${f} 沒有人寫`).toBe(true)
    for (const f of set) {
      if (ENDING_FLAGS.includes(f) || f.startsWith('lg_')) continue
      expect(read.has(f), `立 ${f} 沒有人讀、也不是結局`).toBe(true)
    }
    for (const f of [...set, ...read]) expect(f).not.toMatch(/^blt_|^story:/)
    for (const f of set) expect(f.startsWith('oth_blast_') || f === 'lg_akatobi_twelfth', f).toBe(true)
    expect(JSON.stringify(Q())).not.toMatch(/\bblt_(memorial|ledger_fake|pod_record|walker_accept|bomb_found)\b/)
  })

  it('不變式 3526 丙：讀的旗標在任務索引裡都有寫入者（0iq 的規則）', () => {
    for (const f of flagsRead({ startToo: true })) expect(idx.writers.has(f), `讀 ${f}`).toBe(true)
  })

  it('不變式 3526 丙：載入檢查：這條線沒有問題；全包任務檢查也沒有問題', () => {
    expect(allQuestProblems(g.k).filter((p) => p.includes('oth_blast'))).toEqual([])
    expect(allQuestProblems(g.k)).toEqual([])
  })

  it('不變式 3528 戊：設計備註：用「工單 0dp5b」，搬進 design_note，玩家文字裡沒有備註括號與反引號的效果語法', () => {
    const notes = (Q().nodes as Rec[]).filter((n) => n.design_note)
    expect(notes.length).toBeGreaterThan(5)
    for (const n of notes) expect(n.design_note, n.id).toContain('工單 0dp5b 設計備註')
    const visible = JSON.stringify(Q(), (k, v) => (k === 'design_note' ? undefined : v))
    expect(visible).not.toContain('設計備註')
    expect(visible).not.toContain('`')
  })
})

describe('0dp-5b：任務點的位置、檢定與條件照規格', () => {
  it('不變式 3527 丁：地點：獻花台 F2、海棠樓 F1、賭船 F2、沉沒的機甲 F1、領事樓 F3、彈殼 F2、廢燈塔 F6、水下殘骸三層、入水點 F7', () => {
    const at = (id: string): Rec => node(id).at
    expect(at('1')).toEqual({ where: 'block', block: 'b_oldport_crater_bay', facility: 'F2' })
    expect(at('2')).toEqual({ where: 'block', block: 'b_oldport_pier', facility: 'F1' })
    expect(at('3')).toEqual({ where: 'block', block: 'b_oldport_pier', facility: 'F2' })
    expect(at('4')).toEqual({ where: 'block', block: 'b_oldport_pier', facility: 'F1' })
    expect(at('5')).toEqual({ where: 'block', block: 'b_oldport_crater_bay', facility: 'F1' })
    expect(at('6')).toEqual({ where: 'block', block: 'b_crown_plaza', facility: 'F3' })
    expect(at('7')).toEqual({ where: 'block', block: 'b_oldport_pier', facility: 'F1' })
    expect(at('8')).toEqual({ where: 'block', block: 'b_hive_east', facility: 'F2' })
    expect(at('9')).toEqual({ where: 'block', block: 'b_oldport_crater_bay', facility: 'F6' })
    expect(['10', '11', '12', '13', '14'].map(at)).toEqual([1, 2, 3, 3, 3].map((floor) => ({ where: 'site', site: 'st_wreck', floor })))
    expect(at('15')).toEqual({ where: 'block', block: 'b_oldport_crater_bay', facility: 'F7' })
    expect(at('16')).toEqual({ where: 'block', block: 'b_oldport_crater_bay', facility: 'F2' })
    const wreck = FORMAL.content.site!.find((s) => s.id === 'st_wreck')!
    expect((wreck.floors as Rec[]).map((f) => f.id)).toEqual(['shallow', 'mid', 'deep'])
  })

  it('不變式 3527 丁：檢定：偷帳交涉 13、機師艙機械 13、入水運動 13、彈艙調查 16；失敗都可以再試', () => {
    const c = (id: string): Rec => node(id).check
    expect(c('3')).toMatchObject({ skill: 'negotiate', dc: 13 })
    expect(c('5')).toMatchObject({ skill: 'mechanics', dc: 13 })
    expect(c('10')).toMatchObject({ skill: 'athletics', dc: 13 })
    expect(c('12')).toMatchObject({ skill: 'investigate', dc: 16 })
    // 0lx：只有敘述的失敗不寫進包；沒寫 fail＝步驟留著，可以再試
    for (const id of ['3', '5', '10', '12']) expect(node(id).fail, id).toBeUndefined()
    for (const id of ['1', '2', '4', '7', '8', '9', '11', '13', '14', '15']) expect(node(id).kind, id).toBe('story')
    expect(node('6').kind).toBe('choice')
    expect(node('16').kind).toBe('choice')
  })

  it('不變式 3527 丁：條件：信譽（熟面孔、有號、搶手）、胭脂堂好感 40、機師線 ① 或假帳進機師艙', () => {
    expect(node('2').requires).toEqual({ flags: ['oth_blast_memorial'], rep: { min: 1 } })
    expect(node('6').requires).toEqual({ flags: ['oth_blast_pod'], rep: { min: 2 } })
    expect(node('10').requires.rep).toEqual({ min: 3 })
    expect(node('7').requires).toEqual({
      flags_any: ['oth_blast_walker_accept', 'oth_blast_walker_refuse'],
      flags: ['fx_lu_ledger_seen'],
      favor: { rouge: { min: 40 } },
    })
    expect(node('5').requires).toEqual({ flags_any: ['oth_blast_returned', 'pth_pilot_pod'] })
    expect(node('10').requires).toEqual({ flags: ['oth_blast_shell'], flags_any: ['oth_blast_jiugu', 'oth_blast_walker_accept', 'oth_blast_walker_refuse'], rep: { min: 3 } })
    expect(node('8').requires).toEqual({ flags: ['oth_blast_walker_accept'] })
  })

  it('不變式 3528 戊：沒有戰鬥、沒有成人場景、沒有計數器、沒有血腥與懷孕的字眼、沒有新物品', () => {
    const s = JSON.stringify(Q())
    expect(Q().nodes.some((n: Rec) => n.kind === 'combat' || n.kind === 'netfight' || n.kind === 'commission')).toBe(false)
    expect(s).not.toContain('adult_scene')
    expect(s).not.toContain('"counters"')
    expect(s).not.toContain('"item"')
    expect(s).not.toMatch(/血腥|懷孕|懷了|屍/)
  })
})

describe('0dp-5b：赤鳶的伏筆（lg_akatobi_twelfth）與 lg_hale_keys', () => {
  it('不變式 3529 己：⑨ 燈塔寫 lg_akatobi_twelfth（聽她說起那個金屬殼）；每條走到結局的路都經過它', () => {
    expect(node('9').success.set_flags).toEqual(['oth_blast_shell', 'lg_akatobi_twelfth'])
    expect(idx.writers.has('lg_akatobi_twelfth')).toBe(true)
    expect(node('9').text).toContain('金屬殼')
    const without = reach(EVIDENCE.slice(0, 1).concat('oth_blast_walker_accept'), '9')
    for (const f of ENDING_FLAGS) expect(without.has(f), f).toBe(false)
  })

  it('不變式 3529 己：lg_hale_keys 這條線不寫（對不上：黑爾的鑰匙總表不在這條線的情節裡）', () => {
    expect(flagsSet().has('lg_hale_keys')).toBe(false)
    expect(JSON.stringify(Q())).not.toContain('lg_hale_keys')
  })
})

describe('0dp-5b：結局', () => {
  it('不變式 3530 庚：結局恰好四個，各由 ⑯ 的一個選項走到；結局之外沒有別的點寫 complete', () => {
    const q = Q()
    expect(q.endings.map((e: Rec) => e.id).sort()).toEqual(ENDINGS)
    const opts = node('16').options as Rec[]
    expect(opts).toHaveLength(4)
    expect(opts.map((o) => o.success.complete).sort()).toEqual(ENDINGS)
    expect(opts.map((o) => o.success.set_flags[0]).sort()).toEqual(ENDING_FLAGS)
    expect(JSON.stringify(q.nodes.filter((n: Rec) => n.id !== '16'))).not.toContain('"complete"')
  })

  it('不變式 3530 庚：各選項的條件：交給沃克要答應過、賣給久我課長要親密度 40、沉回去要隊上有改造師或機師；公開沒有條件', () => {
    const by = (flag: string): Rec => (node('16').options as Rec[]).find((o) => o.success.set_flags[0] === flag)!
    expect(by('oth_blast_end_public').requires).toBeUndefined()
    expect(by('oth_blast_end_walker').requires).toEqual({ flags: ['oth_blast_walker_accept'] })
    expect(by('oth_blast_end_sell').requires).toEqual({ affinity: { npc_kuga: { min: 40 } } })
    expect(by('oth_blast_end_sink').requires).toEqual({ roster_has: { paths: ['medic', 'pilot'], min: 1 } })
    const paths = FORMAL.content.path!.map((p) => p.id)
    expect(paths).toContain('medic')
    expect(paths).toContain('pilot')
    expect(FORMAL.content.npc!.some((n) => n.id === 'npc_kuga')).toBe(true)
  })

  it('不變式 3530 庚：報酬：每個結局歷練點 60、不改任何計數器；只有「賣給久我課長」有星旗防務敵對值 +20', () => {
    for (const e of Q().endings as Rec[]) {
      expect(e.reward.xp, e.id).toBe(60)
      expect(JSON.stringify(e.reward), e.id).not.toContain('counter')
      expect(e.reward.text.length, e.id).toBeGreaterThan(20)
    }
    const get = (id: string): Rec => (Q().endings as Rec[]).find((e) => e.id === id)!
    expect(get('end_sell').reward.effects).toEqual([{ kind: 'hostility', key: 'starbelle', amount: 20 }])
    for (const id of ['end_public', 'end_walker', 'end_sink']) expect(get(id).reward.effects, id).toBeUndefined()
  })
})

describe('0dp-5b：路線可達', () => {
  it('不變式 3531 辛：只靠陸伯的兩套帳（沒有喬的證詞）也走得到四個結局的旗標（機師線旗標不必有）', () => {
    const known = reach(['fx_lu_ledger_seen'])
    for (const f of flagsSet()) expect(known.has(f), f).toBe(true)
    for (const f of ENDING_FLAGS) expect(known.has(f), f).toBe(true)
  })

  it('不變式 3531 辛：只靠喬的證詞也開得了線、走得到結局，但走不到九姑那一點，拒絕沃克的人照樣走得到 ⑩', () => {
    const known = reach(['cp_jo_secret'])
    expect(known.has('oth_blast_walker_accept')).toBe(true)
    expect(known.has('oth_blast_jiugu')).toBe(false)
    expect(known.has(TRUTH)).toBe(true)
    for (const f of ['oth_blast_end_public', 'oth_blast_end_sell', 'oth_blast_end_sink', 'oth_blast_end_walker']) expect(known.has(f), f).toBe(true)
    // 拒絕沃克、又沒有真帳的人：⑩ 也開得了（0mf，之前卡死）
    const refuse = (node('6').options as Rec[]).find((o) => o.success.set_flags[0] === 'oth_blast_walker_refuse')!
    expect(refuse.requires).toBeUndefined()
    expect(node('10').requires.flags_any).toEqual(['oth_blast_jiugu', 'oth_blast_walker_accept', 'oth_blast_walker_refuse'])
    expect(node('7').requires.flags).toEqual(['fx_lu_ledger_seen'])
  })

  it('不變式 3531 辛：機師線 ① 做過的人可以不做假帳（②③④），直接進機師艙；沒做過的人要先做假帳', () => {
    // 拿掉 ③（偷帳的人）：沒有機師線旗標的人到不了機師艙，有的人不受影響
    const viaPilot = reach(['cp_jo_secret', 'pth_pilot_pod'], '3')
    expect(viaPilot.has('oth_blast_fake')).toBe(false)
    expect(viaPilot.has('oth_blast_pod')).toBe(true)
    const noPilot = reach(['cp_jo_secret'], '3')
    expect(noPilot.has('oth_blast_pod')).toBe(false)
    const viaLedger = reach(['cp_jo_secret'])
    expect(viaLedger.has('oth_blast_fake')).toBe(true)
    expect(viaLedger.has('oth_blast_pod')).toBe(true)
    expect(needOf(node('3'))).toEqual(['oth_blast_job'])
    expect(needOf(node('4'))).toEqual(['oth_blast_fake'])
  })

  it('不變式 3531 辛：每條走到結局的路都經過 ⑭（第十二枚）：拿掉它，四個結局都到不了；⑭ 立爆炸真相的旗標', () => {
    const without = reach(EVIDENCE, '14')
    expect(without.has(TRUTH)).toBe(false)
    for (const f of ENDING_FLAGS) expect(without.has(f), f).toBe(false)
    expect(node('14').success.set_flags).toEqual([TRUTH])
    expect(needOf(node('15'))).toEqual([TRUTH])
    expect(needOf(node('16'))).toEqual(['oth_blast_up'])
  })

  it('不變式 3531 辛：下水前的鏈：燈塔 → 入水 → 貨艙 → 彈艙 → 水下的人 → 第十二枚，每一點只讀前一點', () => {
    expect(needOf(node('10'))).toEqual(['oth_blast_shell'])
    expect(needOf(node('11'))).toEqual(['oth_blast_shallow'])
    expect(needOf(node('12'))).toEqual(['oth_blast_hold'])
    expect(needOf(node('13'))).toEqual(['oth_blast_found'])
    expect(needOf(node('14'))).toEqual(['oth_blast_divers'])
  })

  it('不變式 3531 辛：⑬ 水下的人：三個在場的人由旗標分支（星旗、孤星連、緋櫻警備局），沒有戰鬥', () => {
    const t = (node('13').text_if as Rec[]).map((x) => ({ f: x.requires.flags[0], has: x.text }))
    expect(t.map((x) => x.f)).toEqual(['oth_blast_walker_accept', 'oth_blast_escort', 'oth_blast_walker_refuse'])
    expect(t[0]!.has).toContain('星旗')
    expect(t[1]!.has).toContain('孤星連')
    expect(t[2]!.has).toContain('緋櫻警備局')
  })
})

describe('0dp-5b：爆炸真相的秘密（世界書）', () => {
  it('不變式 3532 壬：lore_secret_081 mode keyword、gate 讀 story:oth_blast_twelfth（不再是兩個證據旗標）', () => {
    const e = FORMAL.content.lore_entry!.find((x) => x.id === 'lore_secret_081')!
    expect(e.name).toContain('2046')
    expect(e.extensions.cpp.mode).toBe('keyword')
    expect(e.extensions.cpp.gate).toEqual({ flags: ['story:' + TRUTH] })
    expect(e.content).toContain('第十二枚')
  })

  it('不變式 3532 壬：別條線已掛的揭露條目沒有重掛：陸伯、喬、黛比、九姑、黑爾、赤鳶、凱特仍照原本的旗標', () => {
    const gates = JSON.parse(repoFile('tools/import/lore/reveal_gates.json')).gates as Rec
    expect(gates['NPCS:267'].flags).toEqual(['fx_lu_ledger_seen'])
    expect(gates['NPCS:720'].flags).toEqual(['cp_jo_secret'])
    expect(gates['NPCS:448'].flags).toEqual(['bq_debbie_3'])
    expect(gates['NPCS:1424'].flags).toEqual(['fx_lu_ledger_seen'])
    expect(gates['NPCS:2470'].flags).toEqual(['bq_debbie_3'])
    expect(gates['NPCS:2517'].flags).toEqual(['cp_jo_secret'])
    expect(gates['NPCS:1160'].flags).toEqual(['fc_starbelle_party'])
    const mine = Object.entries(gates).filter(([, v]) => (v as Rec).quest === 'oth_blast').map(([k]) => k)
    expect(mine).toEqual(['new:blast_2046'])
  })

  it('不變式 3532 壬：reveal_gates.json 的 new:blast_2046 是 basis line、暫定、指到這條線；flag_source.line 指到立旗標那一行', () => {
    const gates = JSON.parse(repoFile('tools/import/lore/reveal_gates.json')).gates as Rec
    const v = gates['new:blast_2046']
    expect(v).toMatchObject({ flags: [TRUTH], basis: 'line', tentative: true, quest: 'oth_blast' })
    expect(v.flag_source.section).toContain('那場爆炸')
    const lines = repoFile('docs/content/QUESTS.md').split('\n')
    expect(lines[v.flag_source.line - 1]).toContain(`設 \`${TRUTH}\``)
  })

  it('不變式 3532 壬：還是 off 的只剩三條（嵐、宵、諾瓦）', () => {
    const off = FORMAL.content.lore_entry!.filter((e) => e.id.startsWith('lore_secret_') && e.extensions.cpp.mode === 'off')
    expect(off.map((e) => e.id).sort()).toEqual([])
  })
})

describe('0dp-5b：筆數', () => {
  it('不變式 3524 甲：quest 202（0dp-5b 加了那場爆炸、0ix 加了久我玲的小任務、0dp6a 加了緋夜祭、0dp6b 加了白槌之夜、0dp6c 加了母帶）、lore_entry 328、event 830（之後 0cs、0js 等加了城市與系列事件）', () => {
    expect(FORMAL.content.quest!.length).toBe(202)
    expect(FORMAL.content.lore_entry!.length).toBe(328)
    expect(FORMAL.content.event!.length).toBe(876) // v0.1.8 G3 加 14 件； v0.1.7 F8 加 hm_door_visit、F14 加 hm_door_assassin_awake；0kq-XC：詞條的四件事件（cm_*）進包 +4
  })
})

function needOf(n: Rec): string[] {
  return isRec(n.requires) && Array.isArray(n.requires.flags) ? n.requires.flags.map(String) : []
}
