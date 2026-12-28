// 白箱（M6 收尾・丙）：features/quest 的載入檢查（check.ts）。
// 規格：docs/systems/DATA.md 14.12 節「載入時的驗證」的每一列（錯誤與警告）；14.3（開頭）、14.4（任務點）、14.5（期限）、14.8（計數器）、14.9（variants）。
// 做法：拿 DATA 14.13 的樣本（fx_lian，測試資料）每次弄壞一個地方，問 questProblems（load／ready）與 questWarnings，訊息要點名欄位路徑。
// 只補 M6-quest／M6-legend 的驗收測試沒走到的分支（覆蓋率報告列出來的），不重複它們已經測的。
// 內容是測試自帶的最小假資料；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { clone } from '../../src'
import { questFeature, questProblems, questWarnings } from '../../src/features/quest'
import { buildIndex } from '../../src/features/quest/check'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const NPCS = [{ id: 'npc_lian', name: '連' }, { id: 'npc_joe', name: '喬' }]
const FACTIONS = [{ id: 'f_hiz', name: '緋櫻會', short: '緋櫻', class: 'corp' }]
const BLOCKS = [{ id: 'blk_home', name: '老街' }, { id: 'blk_pier', name: '碼頭' }]
const DISTRICTS = [{ id: 'd_old', name: '舊城' }]
const ENEMIES = [{ id: 'en_thug', name: '打手' }, { id: 'en_lian_guard', name: '連的保鏢', npc: 'npc_lian' }]
const COMMISSIONS = [{ id: 'cm_lian', series: 'fx_lian' }, { id: 'cm_other', series: 'fx_other' }, { id: 'cm_end', series: 'end_finale' }]
const SKILLS = [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }]
const SUPPORT: ContentPack = {
  id: 'qc_support',
  content: { npc: NPCS, faction: FACTIONS, block: BLOCKS, district: DISTRICTS, enemy: ENEMIES, commission: COMMISSIONS, skill: SKILLS } as unknown as ContentPack['content'],
}

/** DATA 14.13 的樣本（測試資料）：去見、二選一、收尾。 */
const LIAN: Rec = {
  id: 'fx_lian', title: '連的委託', summary: '中間人連想請你幫個忙。', line: 'fixer',
  start: { kind: 'npc', npc: 'npc_lian' },
  nodes: [
    { id: 'n1', title: '去見連', kind: 'story', success: { set_flags: ['fx_lian_met'], counters: { wall: 1 } } },
    {
      id: 'n2', title: '選一邊', kind: 'choice', requires: { flags: ['fx_lian_met'] },
      options: [{ label: '幫連', success: { set_flags: ['fx_lian_help'] } }, { label: '拒絕', success: { set_flags: ['fx_lian_refuse'] } }],
    },
    { id: 'n3', title: '收尾', kind: 'story', requires: { flags_any: ['fx_lian_help', 'fx_lian_refuse'] }, success: { complete: 'good' } },
  ],
  endings: [{ id: 'good', title: '連記得你', reward: { set_flags: ['end_lian_good'] } }],
}

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'qc_stubs',
  install(k) {
    for (const kind of ['enemy', 'commission', 'block', 'district', 'event']) k.content.defineKind({ kind, owner: 'qc_stubs', ...INERT })
    k.meters.define({ kind: 'affinity', owner: 'qc_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
  },
}

function rig(o: { quests?: Rec[]; extra?: ContentPack[] } = {}) {
  const quests = o.quests ?? [LIAN]
  const content = [SUPPORT, ...(quests.length ? [{ id: 'qc_data', content: { quest: quests } } as unknown as ContentPack] : []), ...(o.extra ?? [])]
  return makeGame({ features: [STUBS, questFeature], content }).game
}
type G = ReturnType<typeof rig>

/** 樣本複本，再用 edit 改壞一個地方。 */
/** 弄壞資料用的寬鬆型別（欄位故意寫成錯的型別）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Q = { [key: string]: any; nodes: Array<Record<string, any>>; start: any; endings: any }
const bad = (edit: (q: Q) => void): Rec => {
  const q = clone(LIAN) as Q
  edit(q)
  return q
}
const G0 = rig()
const probs = (e: Rec, phase: 'load' | 'ready' = 'ready', g: G = G0): string[] => questProblems(g.k, e, phase)
const expectHas = (list: string[], needle: string): void => {
  expect(list.some((m) => m.includes(needle)), `找不到「${needle}」；拿到：\n${list.join('\n')}`).toBe(true)
}

// ===================================================================================================================

describe('樣本本身沒有錯（基準）', () => {
  it('DATA 14.13 樣本：load 與 ready 都沒有錯誤', () => {
    expect(probs(LIAN, 'load')).toEqual([])
    expect(probs(LIAN)).toEqual([])
  })
})

describe('DATA 14.12「id 格式、唯一；前綴有登記；line 與前綴對得上」與 14.2 的欄位', () => {
  const cases: Array<[string, (q: Q) => void, string]> = [
    ['線的欄位不認得', (q) => { q.foo = 1 }, 'foo：不認得的欄位'],
    ['id 只有前綴', (q) => { q.id = 'fx_' }, 'id：前綴後面還要有名字'],
    ['只記旗標的前綴（lg_）不能當線的 id', (q) => { q.id = 'lg_x'; q.line = 'legend' }, 'id：前綴 lg_ 只記旗標'],
    ['line 不是九種之一', (q) => { q.line = 'side' }, 'line：要是 origin'],
    ['title 不是字串', (q) => { q.title = 3 }, 'title：要是字串'],
    ['summary 不是字串', (q) => { q.summary = ['x'] }, 'summary：要是字串'],
    ['repeatable 不是布林', (q) => { q.repeatable = 'yes' }, 'repeatable：要是 true 或 false'],
  ]
  for (const [name, edit, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(bad(edit), 'load'), needle))
})

describe('DATA 14.12「complete 指到不存在的結局；結局的 reward 裡不能再寫 complete」與結局的格式', () => {
  const cases: Array<[string, (q: Q) => void, string]> = [
    ['endings 不是陣列', (q) => { q.endings = { id: 'good' } }, 'endings：要是結局的陣列'],
    ['結局 id 格式不對', (q) => { q.endings[0]!.id = 'Good' }, 'endings[0].id：要是小寫英文、數字、底線'],
    ['結局 id 重複', (q) => { q.endings.push({ id: 'good' }) }, 'endings[1].id：good 重複'],
    ['結局 title 不是字串', (q) => { q.endings[0]!.title = 1 }, 'endings[0].title：要是字串'],
    ['結局 summary 不是字串', (q) => { q.endings[0]!.summary = 1 }, 'endings[0].summary：要是字串'],
    ['結局有不認得的欄位', (q) => { q.endings[0]!.next = 'x' }, 'endings[0].next：不認得'],
    ['結局的 reward 寫 complete', (q) => { q.endings[0]!.reward = { complete: 'good' } }, 'endings[0].reward.complete：結局的報酬不能再結束線'],
    ['complete: true 但有兩個結局、都不叫 done', (q) => { q.endings.push({ id: 'bad' }); q.nodes[2]!.success = { complete: true } }, 'nodes[2].success.complete：寫 true 的話'],
  ]
  for (const [name, edit, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(bad(edit), 'load'), needle))

  // B077（已修，M6 收尾修正批・丙）：格式檢查看原始的 endings，不是物件的那一筆報錯（endingsOf 只給執行時用、濾掉壞的）
  it('B077：結局的一筆不是物件（endings: ["good"]）要報錯，不能默默改成預設結局 done', () => {
    expectHas(probs(bad((q) => { q.endings = ['good']; q.nodes[2]!.success = { complete: true } }), 'load'), 'endings[0]：要是 { id, title, summary?, reward? }')
  })
  it('B077 修好之後：endings: ["good"] ＋ complete: true 報「endings[0]：要是 { id, … }」，不會悄悄變成預設結局 done；混著壞的一筆時，好的那一筆的路徑對得上原本的位置', () => {
    const p = probs(bad((q) => { q.endings = ['good']; q.nodes[2]!.success = { complete: true } }), 'load')
    expect(p.some((m) => m.startsWith('endings[0]：要是 { id, title, summary?, reward? }'))).toBe(true)
    const mixed = probs(bad((q) => { q.endings = [7, { id: 'good', title: 5 }] }), 'load')
    expectHas(mixed, 'endings[0]：要是 { id, title, summary?, reward? }')
    expectHas(mixed, 'endings[1].title：要是字串')
  })
  it('結局的一筆不是物件、complete 指名字：報那一筆不是物件，也報 complete 指到不存在的結局 good（B077 之後）', () => {
    const p = probs(bad((q) => { q.endings = ['good'] }), 'load')
    expectHas(p, 'endings[0]：要是 { id, title, summary?, reward? }')
    expectHas(p, 'nodes[2].success.complete：指到不存在的結局 good')
  })

  it('complete: true、線只有一個結局：不算錯（DATA 14.4）', () => {
    expect(probs(bad((q) => { q.nodes[2]!.success = { complete: true } }), 'load')).toEqual([])
  })
})

describe('DATA 14.12「start.kind 是七種之一，必填的欄位都在」（14.3）', () => {
  const cases: Array<[string, Rec, string]> = [
    ['start 不是物件', 'npc' as unknown as Rec, 'start：要是 { kind, … }'],
    ['start 有不認得的欄位', { kind: 'auto', npcs: ['npc_lian'] }, 'start.npcs：不認得'],
    ['notice 不是一句話', { kind: 'auto', notice: '' }, 'start.notice：要是一句話'],
    ['block 開頭沒寫 block', { kind: 'block' }, 'start.block：要是街區的 id'],
    ['board 沒寫 text', { kind: 'board', district: 'd_old' }, 'start.text：要是牆報上的一行字'],
    ['board 的 text 超過 board_text_max（40）', { kind: 'board', district: 'd_old', text: '字'.repeat(41) }, 'start.text：最多 40 個字（拿到 41）'],
    ['board 沒寫 district 也沒寫 block', { kind: 'board', text: '找人。' }, 'start：board 要寫 district 或 block'],
    ['board 的 district 不是字串', { kind: 'board', text: '找人。', block: 'blk_home', district: 3 }, 'start.district：要是區的 id'],
    ['board 的 block 不是字串', { kind: 'board', text: '找人。', district: 'd_old', block: 3 }, 'start.block：要是街區的 id'],
    ['rogue 開頭沒寫 rogue', { kind: 'rogue' }, 'start.rogue：要是流竄 AI 的 id'],
    ['bond 的 weight 是 0', { kind: 'bond', weight: 0 }, 'start.weight：要是 1 以上的整數'],
    ['bond 的 where 不是物件', { kind: 'bond', where: 'street' }, 'start.where：要是 { 鍵: 值 }'],
    ['bond 的 when 不是物件', { kind: 'bond', when: 'night' }, 'start.when：要是 { time?, weekday? }'],
  ]
  for (const [name, start, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(bad((q) => { q.start = start }), 'load'), needle))

  it('board 的 district 查不到（ready 才查引用）', () => {
    const q = bad((x) => { x.start = { kind: 'board', text: '找人。', district: 'd_none' } })
    expect(probs(q, 'load').some((m) => m.includes('d_none'))).toBe(false)
    expectHas(probs(q), 'start.district：查不到區 d_none')
  })
  it('board 只寫 block（查得到）：沒有錯', () => {
    expect(probs(bad((q) => { q.start = { kind: 'board', text: '找人。', block: 'blk_home' } }))).toEqual([])
  })
})

describe('DATA 14.12「任務點 id 線內唯一；選項 label 唯一；choice 2～4 個」與 14.4 的欄位', () => {
  const cases: Array<[string, (q: Q) => void, string]> = [
    ['nodes 是空陣列', (q) => { q.nodes = [] }, 'nodes：要是任務點的陣列（至少一個）'],
    ['任務點不是物件', (q) => { q.nodes.unshift('n0' as unknown as Rec) }, 'nodes[0]：要是任務點的物件'],
    ['任務點有不認得的欄位', (q) => { q.nodes[0]!.place = 'x' }, 'nodes[0].place：不認得'],
    ['任務點 id 有大寫', (q) => { q.nodes[0]!.id = 'N1' }, 'nodes[0].id：要是小寫英文、數字、底線'],
    ['任務點 id 重複', (q) => { q.nodes[1]!.id = 'n1' }, 'nodes[1].id：n1 在這條線裡重複'],
    ['任務點沒有 title', (q) => { delete q.nodes[0]!.title }, 'nodes[0].title：要是日誌上的名字'],
    ['kind 不是七種之一', (q) => { q.nodes[0]!.kind = 'talk' }, 'nodes[0].kind：要是 story'],
    ['at 不是 { where }（load 只查寫法）', (q) => { q.nodes[0]!.at = 'blk_home' }, 'nodes[0].at：要是 { where, … }'],
    ['allies 是空陣列', (q) => { q.nodes[0]!.allies = [] }, 'nodes[0].allies：要是隊友的 id 陣列（至少一個）'],
    ['dress 不是物件', (q) => { q.nodes[0]!.dress = 'uniform' }, 'nodes[0].dress：要是效果 dress 的格式'],
    ['key 不是布林', (q) => { q.nodes[0]!.key = 1 }, 'nodes[0].key：要是 true 或 false'],
    ['text 是空字串', (q) => { q.nodes[0]!.text = ' ' }, 'nodes[0].text：要是一句話'],
    ['grade 是 6', (q) => { q.nodes[0]!.grade = 6 }, 'nodes[0].grade：要是 1～5 的整數'],
    ['story 沒寫 success', (q) => { delete q.nodes[0]!.success }, 'nodes[0].success：kind 是 story 的任務點要寫 success'],
    ['extra 不是陣列', (q) => { q.nodes[0]!.extra = { requires: {} } }, 'nodes[0].extra：要是 [{ requires, …結果的欄位 }]'],
    ['choice 只有一個選項', (q) => { (q.nodes[1]!.options as Rec[]).pop() }, 'nodes[1].options：要是 2～4 個選項'],
    ['choice 五個選項', (q) => { q.nodes[1]!.options = ['a', 'b', 'c', 'd', 'e'].map((l) => ({ label: l, success: {} })) }, 'nodes[1].options：要是 2～4 個選項'],
    ['選項不是物件', (q) => { (q.nodes[1]!.options as unknown[])[0] = '幫連' }, 'nodes[1].options[0]：要是 { label, … }'],
    ['選項有不認得的欄位', (q) => { (q.nodes[1]!.options as Rec[])[0]!.id = 'help' }, 'nodes[1].options[0].id：不認得'],
    ['選項沒有 label', (q) => { delete (q.nodes[1]!.options as Rec[])[0]!.label }, 'nodes[1].options[0].label：要是選項的文字'],
    ['選項 label 重複', (q) => { (q.nodes[1]!.options as Rec[])[1]!.label = '幫連' }, 'nodes[1].options[1].label：「幫連」在這一點重複'],
    ['選項接兩個動作', (q) => { (q.nodes[1]!.options as Rec[])[0]!.check = { attr: 'charm', skill: 'persuade', dc: 12 }; (q.nodes[1]!.options as Rec[])[0]!.combat = { foes: [{ en: 'en_thug' }] } }, 'nodes[1].options[0]：一個選項最多接一個動作（拿到 check、combat）'],
    ['kind 是 choice 卻寫了 check', (q) => { q.nodes[1]!.check = { attr: 'charm', skill: 'persuade', dc: 12 } }, 'nodes[1].check：kind 是 choice 的任務點不用 check'],
  ]
  for (const [name, edit, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(bad(edit), 'load'), needle))
})

describe('DATA 14.12「動作欄位齊全」：check、combat／netfight、opinion、commission（14.4）', () => {
  const node = (n: Rec): Rec => bad((q) => { q.nodes[0] = { id: 'n1', title: '動作', success: { set_flags: ['fx_lian_met'] }, ...n } })
  const cases: Array<[string, Rec, string, ('load' | 'ready')?]> = [
    ['check 任務點沒寫 check', { kind: 'check' }, 'nodes[0].check：kind 是 check 的任務點要寫 check'],
    ['check 不是物件', { kind: 'check', check: 12 }, 'nodes[0].check：要是 { attr, skill, dc, dc_if? }'],
    ['check 的屬性不是 1.1 節的 id', { kind: 'check', check: { attr: 'luck', skill: 'persuade', dc: 12 } }, 'nodes[0].check.attr：要是屬性的 id'],
    ['check 沒寫基本功', { kind: 'check', check: { attr: 'charm', dc: 12 } }, 'nodes[0].check.skill：要是基本功的 id'],
    ['check 的基本功查不到（ready）', { kind: 'check', check: { attr: 'charm', skill: 'shoot', dc: 12 } }, 'nodes[0].check.skill：查不到基本功 shoot', 'ready'],
    ['check 的 dc 不是整數', { kind: 'check', check: { attr: 'charm', skill: 'persuade', dc: 12.5 } }, 'nodes[0].check.dc：要是整數'],
    ['dc_if 不是陣列', { kind: 'check', check: { attr: 'charm', skill: 'persuade', dc: 12, dc_if: { dc: 10 } } }, 'nodes[0].check.dc_if：要是 [{ requires, dc }]'],
    ['dc_if 的一列不是物件', { kind: 'check', check: { attr: 'charm', skill: 'persuade', dc: 12, dc_if: [10] } }, 'nodes[0].check.dc_if[0]：要是 { requires, dc }'],
    ['dc_if 的 dc 不是整數', { kind: 'check', check: { attr: 'charm', skill: 'persuade', dc: 12, dc_if: [{ requires: { flags: ['fx_lian_met'] }, dc: 'x' }] } }, 'nodes[0].check.dc_if[0].dc：要是整數'],
    ['check 有不認得的欄位', { kind: 'check', check: { attr: 'charm', skill: 'persuade', dc: 12, bonus: 2 } }, 'nodes[0].check.bonus：不認得'],
    ['combat 不是物件', { kind: 'combat', combat: 'en_thug' }, 'nodes[0].combat：要是 { foes, … }'],
    ['combat 的 foes 是空的', { kind: 'combat', combat: { foes: [] } }, 'nodes[0].combat.foes：要是 [{ en, n?, grade? }]（至少一個敵人）'],
    ['foes 的一筆不是 { en }', { kind: 'combat', combat: { foes: ['en_thug'] } }, 'nodes[0].combat.foes[0]：要是 { en: "<敵人的 id>", n?, grade? }'],
    ['foes 的 n 是 0', { kind: 'combat', combat: { foes: [{ en: 'en_thug', n: 0 }] } }, 'nodes[0].combat.foes[0].n：要是 1 以上的整數'],
    ['foes 的 grade 是 6', { kind: 'combat', combat: { foes: [{ en: 'en_thug', grade: 6 }] } }, 'nodes[0].combat.foes[0].grade：要是 1～5 的整數'],
    ['netfight 的 foes 的 grade 不是整數', { kind: 'netfight', netfight: { foes: [{ en: 'en_thug', grade: 'I' }] } }, 'nodes[0].netfight.foes[0].grade：要是 1～5 的整數'],
    ['foes 的敵人查不到（ready）', { kind: 'combat', combat: { foes: [{ en: 'en_none' }] } }, 'nodes[0].combat.foes[0].en：查不到敵人 en_none', 'ready'],
    ['combat 寫了 region（那是 netfight 的）', { kind: 'combat', combat: { foes: [{ en: 'en_thug' }], region: 'r1' } }, 'nodes[0].combat.region：不認得（combat 只有 foes、defeat、map、grade）'],
    ['netfight 寫了 map（那是 combat 的）', { kind: 'netfight', netfight: { foes: [{ en: 'en_thug' }], map: 'm1' } }, 'nodes[0].netfight.map：不認得（netfight 只有 foes、defeat、region、grade、escort）'],
    ['defeat 不是 id', { kind: 'combat', combat: { foes: [{ en: 'en_thug' }], defeat: 3 } }, 'nodes[0].combat.defeat：要是戰敗事件的 id'],
    ['map 不是 id', { kind: 'combat', combat: { foes: [{ en: 'en_thug' }], map: 3 } }, 'nodes[0].combat.map：要是場地（special_map）的 id'],
    ['region 不是 id', { kind: 'netfight', netfight: { foes: [{ en: 'en_thug' }], region: '' } }, 'nodes[0].netfight.region：要是固定區的 id'],
    ['戰鬥的 grade 是 0', { kind: 'combat', combat: { foes: [{ en: 'en_thug' }], grade: 0 } }, 'nodes[0].combat.grade：要是 1～5 的整數'],
    ['opinion 沒寫 setup', { kind: 'opinion', opinion: {} }, 'nodes[0].opinion：要是 { setup: {…} }'],
    ['commission 不是 id', { kind: 'commission', commission: 3 }, 'nodes[0].commission：要是委託的 id'],
    ['commission 查不到（ready）', { kind: 'commission', commission: 'cm_none' }, 'nodes[0].commission：查不到委託 cm_none', 'ready'],
    // 0cs-3：series 也可以是系列的 id；系列功能沒裝時不擋（DATA 第 9 節），這一條拿掉
    //     ['commission 的 series 不是這條線（ready）', { kind: 'commission', commission: 'cm_other' }, 'nodes[0].commission：委託 cm_other 的 series 要是這條線的 id（fx_lian），拿到 "fx_other"', 'ready'],
  ]
  for (const [name, n, needle, phase] of cases) it(`${name}（錯誤）`, () => expectHas(probs(node(n), phase ?? 'load'), needle))

  it('combat 的敵人查得到、沒有 npc 欄位：沒有錯（基準）', () => {
    expect(probs(node({ kind: 'combat', combat: { foes: [{ en: 'en_thug', n: 2, grade: 1 }], grade: 3 } }))).toEqual([])
  })
  it('commission 的委託 series 是這條線：沒有錯（基準）', () => {
    expect(probs(node({ kind: 'commission', commission: 'cm_lian' }))).toEqual([])
  })
})

describe('DATA 14.12「deadline」（14.5）', () => {
  const dl = (deadline: unknown) => bad((q) => { q.nodes[0]!.deadline = deadline })
  const cases: Array<[string, unknown, string]> = [
    ['deadline 不是物件', 3, 'nodes[0].deadline：要是 { kind, … }'],
    ['kind 不是 city_event 或 days', { kind: 'week', on_expire: 'wait' }, 'nodes[0].deadline.kind：要是 city_event 或 days'],
    ['days 沒有 from', { kind: 'days', days: 3, on_expire: 'wait' }, 'nodes[0].deadline.from：要是期限從哪個旗標立起算起'],
    ['days ≤ 0', { kind: 'days', from: 'fx_lian_met', days: 0, on_expire: 'wait' }, 'nodes[0].deadline.days：要是大於 0 的整數'],
    ['沒寫 on_expire', { kind: 'days', from: 'fx_lian_met', days: 3 }, 'nodes[0].deadline.on_expire：要寫 "wait" 或一個結果'],
    ['期限有不認得的欄位', { kind: 'days', from: 'fx_lian_met', days: 3, on_expire: 'wait', hours: 2 }, 'nodes[0].deadline.hours：不認得'],
    ['city_event 的 event 是空陣列', { kind: 'city_event', event: [], on_expire: 'wait' }, 'nodes[0].deadline.event：要是大事的 id 或它的陣列'],
  ]
  for (const [name, d, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(dl(d), 'load'), needle))

  it('一條線兩個任務點帶 deadline（錯誤）', () => {
    const q = bad((x) => {
      x.nodes[0]!.deadline = { kind: 'days', from: 'fx_lian_met', days: 3, on_expire: 'wait' }
      x.nodes[1]!.deadline = { kind: 'days', from: 'fx_lian_met', days: 3, on_expire: 'wait' }
    })
    expectHas(probs(q, 'load'), 'nodes：一條線最多一個任務點帶 deadline（拿到 n1、n2')
  })
  it('city_event：有大事的內容種類時，查不到的大事 id 是錯誤（ready）', () => {
    const CITY: Feature = { id: 'qc_city', install: (k) => k.content.defineKind({ kind: 'city_event', owner: 'qc_city', ...INERT }) }
    const g = makeGame({ features: [STUBS, questFeature, CITY], content: [SUPPORT, { id: 'qc_ce', content: { city_event: [{ id: 'ce_flood' }] } } as unknown as ContentPack] }).game
    expectHas(probs(dl({ kind: 'city_event', event: ['ce_flood', 'ce_none'], on_expire: 'wait' }), 'ready', g), 'nodes[0].deadline.event：查不到城市大事 ce_none')
    expect(probs(dl({ kind: 'city_event', event: 'ce_flood', on_expire: 'wait' }), 'ready', g)).toEqual([])
  })
  it('on_expire 的結果裡的 complete 不算「走得完」（DATA 14.12：期限的 on_expire 結果裡的 complete 不算）', () => {
    const q = bad((x) => {
      x.nodes[2]!.success = { set_flags: ['fx_lian_done'] }
      x.nodes[0]!.deadline = { kind: 'days', from: 'fx_lian_met', days: 3, on_expire: { complete: 'good' } }
    })
    expectHas(probs(q, 'load'), 'nodes：沒有任何任務點的結果寫了 complete（線走不完）')
  })
})

describe('DATA 14.12「variants」與傳奇線（14.9）', () => {
  const LEG = (nodes: Rec[], more: Rec = {}): Rec => ({
    id: 'end_finale', title: '終幕', summary: '終幕。', line: 'legend', start: { kind: 'auto' }, nodes,
    endings: [{ id: 'open', title: '牆開了' }, { id: 'shut', title: '牆封了' }], ...more,
  })
  const final = (variants: unknown, more: Rec = {}): Rec => LEG([{ id: 'fin', title: '終幕', kind: 'commission', variants, ...more }])
  const V = (id: string, ending: string, when?: Rec, more: Rec = {}): Rec => ({ id, commission: 'cm_end', ending, ...(when ? { when } : {}), ...more })
  const W5 = { counters: { wall: { min: 5 } } }
  const cases: Array<[string, Rec, string]> = [
    ['寫了 variants 又寫 commission', final([V('a', 'open', W5), V('b', 'shut')], { commission: 'cm_end' }), 'nodes[0]：寫了 variants 就不寫 commission'],
    ['variants 是空陣列', final([]), 'nodes[0].variants：要是 [{ id, when?, commission, ending }]'],
    ['版本不是物件', final(['a', V('b', 'shut')]), 'nodes[0].variants[0]：要是 { id, when?, commission, ending }'],
    ['版本 id 格式不對', final([V('A', 'open', W5), V('b', 'shut')]), 'nodes[0].variants[0].id：要是小寫英文、數字、底線'],
    ['版本 id 重複', final([V('a', 'open', W5), V('a', 'shut')]), 'nodes[0].variants[1].id：a 在這一點重複'],
    ['版本沒寫 commission', final([{ id: 'a', ending: 'open', when: W5 }, V('b', 'shut')]), 'nodes[0].variants[0].commission：要是委託的 id'],
    ['版本沒寫 ending', final([{ id: 'a', commission: 'cm_end', when: W5 }, V('b', 'shut')]), 'nodes[0].variants[0].ending：要是結局的 id'],
    ['版本的 ending 查不到', final([V('a', 'nowhere', W5), V('b', 'shut')]), 'nodes[0].variants[0].ending：查不到結局 nowhere'],
    ['版本有不認得的欄位', final([V('a', 'open', W5, { weight: 2 }), V('b', 'shut')]), 'nodes[0].variants[0].weight：不認得'],
    ['兩個預設版', final([V('a', 'open'), V('b', 'shut')]), 'nodes[0].variants：預設版（不寫 when 的那一個）只能有一個（拿到 2 個）'],
    ['預設版不在最後', final([V('a', 'open'), V('b', 'shut', W5)]), 'nodes[0].variants：預設版（不寫 when 的那一個）只能放最後一個（現在在第 1 個）'],
    ['傳奇線寫 repeatable: true', LEG([{ id: 'fin', title: '終幕', kind: 'story', success: { complete: 'open' } }], { repeatable: true }), 'repeatable：傳奇一律不能重複'],
    ['傳奇線寫 deadline', LEG([{ id: 'fin', title: '終幕', kind: 'story', success: { complete: 'open' }, deadline: { kind: 'days', from: 'end_x', days: 3, on_expire: 'wait' } }]), 'nodes：傳奇線不寫 deadline'],
    ['傳奇線寫 missable', LEG([{ id: 'fin', title: '終幕', kind: 'story', success: { complete: 'open', set_flags: ['end_a'] } }], { missable: [{ flag: 'end_a', closed_by: ['end_b'] }] }), 'exclusive、missable：傳奇線不寫'],
  ]
  for (const [name, q, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(q, 'load'), needle))

  it('版本的 commission 查不到（ready 才查）', () => {
    expectHas(probs(final([V('a', 'open', W5), { id: 'b', commission: 'cm_none', ending: 'shut' }])), 'nodes[0].variants[1].commission：查不到委託 cm_none')
  })
  it('沒有委託副本的內容種類時，版本的 commission 說「還沒有委託副本的內容種類」（ready）', () => {
    const g = makeGame({ features: [questFeature], content: [] }).game
    expectHas(probs(final([V('a', 'open', W5), V('b', 'shut')]), 'ready', g), 'nodes[0].variants[0].commission：還沒有委託副本的內容種類（commission）')
  })
})

describe('DATA 14.12「exclusive 每組 ≥ 2 個旗標、都是這條線自己寫得出來的；missable 的 flag／node 存在，closed_by 的旗標有人寫」', () => {
  const cases: Array<[string, (q: Q) => void, string, ('load' | 'ready')?]> = [
    ['exclusive 不是陣列', (q) => { q.exclusive = 'fx_lian_help' }, 'exclusive：要是 [[旗標, 旗標, …], …]'],
    ['exclusive 一組只有一個旗標', (q) => { q.exclusive = [['fx_lian_help']] }, 'exclusive[0]：每一組要有 2 個以上的旗標名'],
    ['exclusive 的旗標不是這條線寫的', (q) => { q.exclusive = [['fx_lian_help', 'fx_other_x']] }, 'exclusive[0]：旗標 fx_other_x 不是這條線自己寫得出來的'],
    ['missable 不是陣列', (q) => { q.missable = { flag: 'fx_lian_help' } }, 'missable：要是 [{ flag, closed_by }]'],
    ['missable 的一筆不是物件', (q) => { q.missable = ['fx_lian_help'] }, 'missable[0]：要是 { flag, closed_by } 或 { node, closed_by }'],
    ['missable 同時寫 flag 與 node', (q) => { q.missable = [{ flag: 'fx_lian_help', node: 'n2', closed_by: ['fx_lian_refuse'] }] }, 'missable[0]：flag 和 node 要寫一個'],
    ['missable 兩個都沒寫', (q) => { q.missable = [{ closed_by: ['fx_lian_refuse'] }] }, 'missable[0]：flag 和 node 要寫一個'],
    ['missable 的 flag 不是旗標名', (q) => { q.missable = [{ flag: 'story:fx_lian_help', closed_by: ['fx_lian_refuse'] }] }, 'missable[0].flag：要是旗標名'],
    ['missable 的 flag 不是這條線寫的', (q) => { q.missable = [{ flag: 'fx_other_y', closed_by: ['fx_lian_refuse'] }] }, 'missable[0].flag：旗標 fx_other_y 不是這條線自己寫得出來的'],
    ['missable 的 node 不存在', (q) => { q.missable = [{ node: 'n9', closed_by: ['fx_lian_refuse'] }] }, 'missable[0].node：這條線沒有任務點 n9'],
    ['missable 的 closed_by 是空的', (q) => { q.missable = [{ node: 'n2', closed_by: [] }] }, 'missable[0].closed_by：要是旗標名的陣列（至少一個）'],
    ['missable 的 closed_by 沒有任何地方寫（ready）', (q) => { q.missable = [{ node: 'n2', closed_by: ['fx_nobody_writes'] }] }, 'missable[0].closed_by：旗標 fx_nobody_writes 沒有任何地方寫得出來', 'ready'],
  ]
  for (const [name, edit, needle, phase] of cases) it(`${name}（錯誤）`, () => expectHas(probs(bad(edit), phase ?? 'load'), needle))

  it('missable 的 closed_by 由事件寫（{ kind: flag, key: story:…, value: true }）：ready 不算錯', () => {
    const ev = { id: 'ev_close', flag_write: [{ kind: 'flag', key: 'story:fx_lian_late', value: true }] }
    const g = rig({ extra: [{ id: 'qc_ev', content: { event: [ev] } } as unknown as ContentPack] })
    expect(probs(bad((q) => { q.missable = [{ node: 'n2', closed_by: ['fx_lian_late'] }] }), 'ready', g)).toEqual([])
  })
})

describe('DATA 14.12「tags 是第 1 節裡有的標籤；帶 adult_scene 要有對應的標籤」', () => {
  const ADULT = { when: 'now' }
  const cases: Array<[string, (q: Q) => void, string]> = [
    ['線的 tags 不是陣列', (q) => { q.tags = 'ntr' }, 'tags：要是標籤的陣列'],
    ['任務點的 tags 有不認得的標籤', (q) => { q.nodes[0]!.tags = ['gore'] }, 'nodes[0].tags：不認得標籤 gore'],
    ['任務點的 adult_scene 不是物件', (q) => { q.nodes[0]!.adult_scene = 'yes'; q.nodes[0]!.tags = ['ntr'] }, 'nodes[0].adult_scene：要是成人場景的格式'],
    ['任務點帶 adult_scene 卻沒有任何標籤', (q) => { q.nodes[0]!.adult_scene = ADULT }, 'nodes[0].adult_scene：帶成人場景的任務點要有對應的標籤'],
    ['選項的 adult_scene 不是物件', (q) => { (q.nodes[1]!.options as Rec[])[0]!.adult_scene = 1; (q.nodes[1]!.options as Rec[])[0]!.tags = ['ntr'] }, 'nodes[1].options[0].adult_scene：要是成人場景的格式'],
    ['選項帶 adult_scene 卻沒有任何標籤', (q) => { (q.nodes[1]!.options as Rec[])[0]!.adult_scene = ADULT }, 'nodes[1].options[0].adult_scene：帶成人場景的選項要有對應的標籤'],
    // M7-small-12：一條路徑上最多一個。任務點帶了、選項又帶才擋，訊息掛在那個選項上（原本是「任務點與選項合計」、掛在任務點上）
    ['任務點帶了成人場景、選項又帶（一條路徑兩個）', (q) => { q.tags = ['ntr']; q.nodes[1]!.adult_scene = ADULT; (q.nodes[1]!.options as Rec[])[0]!.adult_scene = ADULT }, 'nodes[1].options[0].adult_scene：任務點已經帶了成人場景，選項不能再帶'],
  ]
  for (const [name, edit, needle] of cases) it(`${name}（錯誤）`, () => expectHas(probs(bad(edit), 'load'), needle))

  it('ai:／rogue:／tendency: 開頭的標籤收（流竄 AI 與傾向題材）', () => {
    expect(probs(bad((q) => { q.tags = ['ai:毛線', 'rogue:帳房', 'tendency:tg_x'] }), 'load')).toEqual([])
  })
  it('線本身有 tags：任務點的成人場景不用自己再寫標籤', () => {
    expect(probs(bad((q) => { q.tags = ['ntr']; q.nodes[0]!.adult_scene = ADULT }), 'load')).toEqual([])
  })
  it('任務點沒帶時，每個選項各帶一個成人場景照收（選項互斥，一條路徑一個；M7-small-12）', () => {
    expect(probs(bad((q) => { q.tags = ['ntr']; for (const o of q.nodes[1]!.options as Rec[]) o.adult_scene = ADULT }), 'load')).toEqual([])
  })
})

describe('DATA 14.12「counters 的 delta 沒超過 14.8 節的上限（2）」', () => {
  it('結果的 counters 一次 +3：錯誤', () => {
    expectHas(probs(bad((q) => { q.nodes[0]!.success = { set_flags: ['fx_lian_met'], counters: { wall: 3 } } }), 'load'), 'nodes[0].success.counters.wall：每次的變動最多 2（拿到 3')
  })
  it('效果的寫法 ["counters", { wall: 3 }]：一樣算超過（錯誤）', () => {
    expectHas(probs(bad((q) => { q.nodes[0]!.success = { set_flags: ['fx_lian_met'], effects: [['counters', { wall: 3 }]] } }), 'load'), 'nodes[0].success.counters.wall：每次的變動最多 2')
  })
  it('同一個結果兩種寫法加起來超過（counters 1 ＋ 效果 2 = 3）：錯誤', () => {
    expectHas(probs(bad((q) => { q.nodes[0]!.success = { set_flags: ['fx_lian_met'], counters: { wall: 1 }, effects: [['counters', { wall: 2 }]] } }), 'load'), 'nodes[0].success.counters.wall：每次的變動最多 2（拿到 3')
  })
})

describe('DATA 14.12 的警告（questWarnings）', () => {
  const warn = (quests: Rec[], extra: ContentPack[] = []): string[] => questWarnings(rig({ quests, extra }).k)

  it('沒有任何任務線：沒有警告', () => {
    expect(questWarnings(rig({ quests: [] }).k)).toEqual([])
  })
  it('summary 為空、title 為空（警告）', () => {
    const w = warn([bad((q) => { q.title = ''; q.summary = '' })])
    expectHas(w, '任務線 fx_lian：title 是空的')
    expectHas(w, '任務線 fx_lian：summary 是空的')
  })
  it('期限綁在城市大事、但沒有人定義 city_event（W30，警告不是錯誤）', () => {
    const q = bad((x) => { x.nodes[0]!.deadline = { kind: 'city_event', event: 'ce_flood', on_expire: 'wait' } })
    expect(probs(q)).toEqual([])
    expectHas(warn([q]), '有任務點的期限綁在城市的大事上，但沒有人定義城市大事（city_event）')
  })
  it('同一個計數器被這條線一路推超過範圍的一半（wall −6～12，一半 9；結果的 counters 寫法）', () => {
    const nodes = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, title: `推${i}`, kind: 'story', success: { counters: { wall: 2 }, ...(i === 4 ? { complete: 'good' } : {}) } }))
    expectHas(warn([bad((q) => { q.nodes = nodes })]), '計數器 wall 被這條線一路推下去合計 +10，超過範圍（-6～12）的一半（9）')
  })
  // B075（已修，M6 收尾修正批・丙）：「推超過一半」和 delta 上限共用同一個「這份結果推了哪些計數器」（outcomePushes）
  it('B075：效果的寫法 ["counters", { wall: 2 }] 一路推到 +10，也要警告超過一半', () => {
    const nodes = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, title: `推${i}`, kind: 'story', success: { effects: [['counters', { wall: 2 }]], ...(i === 4 ? { complete: 'good' } : {}) } }))
    expectHas(warn([bad((q) => { q.nodes = nodes })]), '計數器 wall 被這條線一路推下去合計 +10')
  })
  it('B075 修好之後：效果寫法一路推到 +10，載入沒有錯（每一次 +2 都在上限內），警告有；兩種寫法混著推（counters 欄位 +1、效果 +1 同一份結果）算 +2', () => {
    const nodes = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, title: `推${i}`, kind: 'story', success: { effects: [['counters', { wall: 2 }]], ...(i === 4 ? { complete: 'good' } : {}) } }))
    const q = bad((x) => { x.nodes = nodes })
    expect(probs(q)).toEqual([])
    expect(warn([q]).some((m) => m.includes('計數器 wall 被這條線'))).toBe(true)
    const mixed = Array.from({ length: 5 }, (_, i) => ({ id: `p${i}`, title: `推${i}`, kind: 'story', success: { counters: { wall: 1 }, effects: [['counters', { wall: 1 }]], ...(i === 4 ? { complete: 'good' } : {}) } }))
    expectHas(warn([bad((x) => { x.nodes = mixed })]), '計數器 wall 被這條線一路推下去合計 +10')
  })
  it('計數器有人推、有任務線的條件讀它：不警告「沒有人讀」（基準：讀它的是任務線）', () => {
    const reader = bad((q) => { q.id = 'fx_read'; q.nodes[0]!.requires = { counters: { wall: { min: 1 } } } })
    const w = warn([LIAN, reader])
    expect(w.some((m) => m.startsWith('計數器 wall') && m.includes('沒有任何條件讀它'))).toBe(false)
  })
  // B076（已修，M6 收尾修正批・丙）：索引用 STORY_FLAG_PREFIX.length 切鍵（原本 slice(7) 把 story:wall 記成 all）
  it('B076：事件的條件讀計數器（{ kind: counter, key: story:wall }）算「有人讀」，不再警告 wall 沒有人讀', () => {
    const ev = { id: 'ev_wall', requires: [{ kind: 'counter', key: 'story:wall', min: 3 }] }
    const w = warn([LIAN], [{ id: 'qc_ev', content: { event: [ev] } } as unknown as ContentPack])
    expect(w.filter((m) => m.startsWith('計數器 wall'))).toEqual([])
  })
  it('B076 修好之後的索引：事件讀 story:wall，counterReaders 裡是 wall、沒有 all', () => {
    const ev = { id: 'ev_wall', requires: [{ kind: 'counter', key: 'story:wall', min: 3 }] }
    const g = rig({ extra: [{ id: 'qc_ev', content: { event: [ev] } } as unknown as ContentPack] })
    const idx = buildIndex(g.k)
    expect([...idx.counterReaders.keys()]).toContain('wall')
    expect(idx.counterReaders.has('all')).toBe(false)
  })
  it('事件寫 ["flag", "story:x", false]（清掉）不算寫了旗標；寫 true 算', () => {
    const g = rig({ extra: [{ id: 'qc_ev', content: { event: [{ id: 'ev_a', out: [['flag', 'story:fx_off', false]] }, { id: 'ev_b', out: [['flag', 'story:fx_on', true]] }] } } as unknown as ContentPack] })
    const idx = buildIndex(g.k)
    expect(idx.writers.has('fx_off')).toBe(false)
    expect([...(idx.writers.get('fx_on') ?? [])]).toEqual(['event/ev_b'])
  })
})

describe('可以重複的事件不能帶 counters（DATA 14.8、14.12）', () => {
  it('有 repeat_days 又帶 counters 效果的事件：ready 的錯誤點名 event/<id>', () => {
    // ready 有錯就整批擋（W21）：開局本身丟 ContentError
    const events = [{ id: 'ev_rep', repeat_days: 3, out: [['counters', { wall: 1 }]] }, { id: 'ev_once', out: [['counters', { wall: 1 }]] }]
    let msg = ''
    try { rig({ extra: [{ id: 'qc_ev', content: { event: events } } as unknown as ContentPack] }) } catch (e) { msg = String((e as Error).message) + JSON.stringify((e as { problems?: unknown }).problems ?? '') }
    expect(msg).toContain('event/ev_rep：可以重複的事件（有 repeat_days）不能帶 counters')
    expect(msg).not.toContain('ev_once')
    // 沒有 repeat_days 的那一筆單獨載入：照收
    expect(() => rig({ extra: [{ id: 'qc_ev', content: { event: [events[1]] } } as unknown as ContentPack] })).not.toThrow()
  })
})
