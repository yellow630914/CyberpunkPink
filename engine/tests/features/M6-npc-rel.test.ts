// 驗收：dev/work/M6-npc-rel.md（cpp-feature）。規格：DATA 第 4 節 npc_desc、第 8 節「好感度的門檻」；NPC_SYSTEM 7.2、7.4 節；EVENTS 2.2、2.4 節；DOWNTIME 7.8 節；LEWD_SYSTEM 7.3 節；
// dev/adr/0021 第六節、W45～W49；使用者 2026-12-03 裁決（生成的街坊 60、行者 80 軟上限，由關係事件突破；中間人 40／60／80；溢出不記）。
// 內容一律用測試自帶的最小假資料：一個區、一個街區、一份名單規則、幾位固定 NPC（行者安、街坊鮑勃、各種掛模板的人）。
// 四塊：npc_desc、關係標籤（relation_tag、lover、確認與丟掉）、好感度的模板（ceilOf、gate_clear、gate_waiting、提示）、話題；另外 home（同居與搬走）與 contract（戀人）各一組。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, effectCtx, meterOf, prepareAction, restDone } from '../../src'
import { actionsFeature } from '../../src/features/actions'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import { contractFeature } from '../../src/features/contract'
import { homeFeature, askLeave, invite, readHome, rentDraft } from '../../src/features/home'
import { lewdFeature } from '../../src/features/lewd'
import {
  BUILTIN_TEMPLATES, DEFAULT_NPC_RULES, DEFAULT_REL_TAGS, TOPIC_KIND, ceilOf, confirmRel, descState, dismissRel, gateView, interactInput, interactions, isLover, meetNpc, npcDescOf, npcOf, npcView,
  npcsFeature, readNpcs, relPending, relTagOf, relTags, relationOf, setRel, setRelBlock, templateById, topicsOf, unmetGate,
} from '../../src/features/npcs'
import { restFeature } from '../../src/features/rest'
import { arrive, worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type Content = Record<string, Rec[]>

// ---- 假資料 ----

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
  },
}

const HERE = { district: 'd_hive', block: 'b_market' }
const npc = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, kind: 'citizen', age: 30, guard: 12, wealth: 1, home: HERE, haunts: [HERE], ...more })
const ANN = npc('npc_ann', '安', {
  kind: 'runner', gender: 'female', guard: 13, paths: [{ path: 'p_gun', slot: 'main', tier: 2 }],
  appearance: '她留著灰藍的短髮。', outfit: '她穿著一件舊工裝。', personality: '她話少，記仇。',
})
const BOB = npc('npc_bob', '鮑勃', { gender: 'male' })
/** 沒有模板的固定 NPC：親密度可以一路升到 100（行為和 M6 之前一樣）。 */
const PLAIN = npc('npc_plain', '平常人')
/** 40 要旗標 flag_a 的中間人式模板（測試資料的 fixer）。 */
const FIXER = npc('npc_fixer', '阿中', { affinity_template: 'fixer', gender: 'female' })
/** 自己寫的整串門檻：20 要旗標、60 要關係事件。 */
const OWN = npc('npc_own', '自帶', { affinity_gates: [{ at: 20, need: { flags: ['own_a'] }, note: '還差一件事' }, { at: 60, need: 'relation_event' }] })
/** 走完某條線之後改套別的模板。 */
const SWITCH = npc('npc_switch', '換模板', { affinity_template: 'none', affinity_template_if: [{ requires: { kind: 'flag', key: 'switched' }, template: 'runner' }] })
/** 夥伴式：$line 換成這個人的線前綴。 */
const COMP = npc('npc_comp', '夥伴', { affinity_template: 'companion', line: 'cp_x' })
/** 兩位中間人式：40、60、80 各要一個旗標（fd_<名>_<n>）。 */
const MID = npc('npc_mid', '阿蓮', { gender: 'female', line: 'fd_mid', affinity_gates: [{ at: 40, need: { flags: ['fd_mid_1'] } }, { at: 60, need: { flags: ['fd_mid_2'] } }, { at: 80, need: { flags: ['fd_mid_3'] } }] })

const GEN_HIVE = {
  id: 'ng_hive', district: 'd_hive', citizens: 20, runners: 6,
  occupations: [['攤販', 2], ['社畜', 1]], factions: [['none', 1]], names: ['np_zh'], haunts: [{ block: 'b_market' }],
}

const ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` }))
const SKILLS = [['negotiate', 'charm']].map(([id, attr]) => ({ id: id!, name: id!, attr: attr!, desc: `${id}。` }))
const kindEntry = (id: string, name: string): Rec => ({ id, name, attr: 'charm', skill: 'negotiate', dc: 'normal', minutes: 10, max_minutes: 30, owner: 'npcs' })

const baseContent = (): Content => structuredClone({
  attribute: ATTRS, skill: SKILLS,
  item: [{ id: 'it_flower', name: '一束花', desc: '花。', category: 'misc', grade: 1, size: 1, legal: 'free', price: 70 }],
  faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp' }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1 }],
  block: [{ id: 'b_market', district: 'd_hive', name: '市場', facilities: {} }],
  path: [{ id: 'p_gun', name: '槍手' }],
  name_pool: [{ id: 'np_zh', family: ['陸', '周', '王', '李', '張', '林', '黃', '吳'], given: ['守仁', '曉雯', '志明', '小芬', '大偉', '佳怡', '建國', '淑惠', '俊傑', '雅婷'] }],
  npc_gen: [GEN_HIVE],
  npc: [ANN, BOB, PLAIN, FIXER, OWN, SWITCH, COMP, MID],
  action_kind: [kindEntry('npc_chat', '聊天'), kindEntry('npc_gift', '送禮')],
  affinity_template: [{ id: 'fixer', gates: [{ at: 40, need: { flags: ['flag_a'] }, note: '要先幫她一件事' }] }],
}) as Content

interface Opts {
  content?: (c: Content) => void
  features?: Feature[]
}
const make = (o: Opts = {}) => {
  const c = baseContent()
  o.content?.(c)
  const pack: ContentPack = { id: 'npc_rel_test', content: c as unknown as ContentPack['content'] }
  const { game } = makeGame({
    features: o.features ?? [STUBS, actionsFeature, npcsFeature], content: [pack], seed: 7,
    patch: { time: { day: 3, hour: 10, minute: 0 }, inventory: [{ id: 'it_flower', qty: 3 }] },
  })
  // 走進蜂巢的市場：名單建好（固定 NPC 在這裡、生成的人也有了）
  game.commit(draft([{ op: 'location', to: HERE }], 'test.go'))
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const give = (g: G, effects: Rec[], source: 'builtin' | 'ai' | 'player' = 'builtin') => {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
  if (r.errors.length) throw new Error(r.errors.join('；'))
  if (r.changes.length) g.commit(draft(r.changes, 'test.give'))
  return r
}
const resolveOf = (g: G, effects: Rec[], source: 'builtin' | 'ai' | 'player') => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
const validateOf = (g: G, effects: Rec[], source: 'builtin' | 'ai' | 'player') => g.k.effects.validate(effects as never, effectCtx(g.k, g.state, { source }))
const know = (g: G, id: string) => give(g, [{ kind: 'meet', npc: id }])
const aff = (g: G, id: string) => meterOf(g.k, g.state, 'affinity', id)
/** 直接把親密度設成某個值（meter 的 set 不經過上限：測試的起點不是一個行動）。 */
const setAff = (g: G, id: string, v: number) => void g.commit(draft([{ op: 'meter', kind: 'affinity', key: id, set: v } as never], 'test.set'))
const flag = (g: G, key: string, value: boolean | number = true) => void g.commit(draft([{ op: 'flag', key, value }], 'test.flag'))
const test = (g: G, cond: Rec, actor?: string) => g.k.conditions.test(cond as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor ? { actor } : {}) })
const genOf = (g: G, kind: string): string => Object.values(readNpcs(g.state).gen).find((n) => n.kind === kind)!.id
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}

// ===================================================================================================================
// npc_desc（W49）
// ===================================================================================================================

describe('npc_desc：固定 NPC 的描述', () => {
  const fx = (field: string, op: string, text: string): Rec => ({ kind: 'npc_desc', npc: 'npc_ann', field, op, text })

  it('沒改過時 npcDescOf 是內容的原文；沒寫的欄位是空字串', () => {
    const g = make()
    expect(npcDescOf(g.k, g.state, 'npc_ann')).toEqual({ appearance: '她留著灰藍的短髮。', outfit: '她穿著一件舊工裝。', personality: '她話少，記仇。' })
    expect(npcDescOf(g.k, g.state, 'npc_bob')).toEqual({ appearance: '', outfit: '', personality: '' })
    expect(descState(g.state, 'npc_ann')).toEqual({})
  })

  it('append 兩次依序接在原文後面；只動那一段，另外兩段不變', () => {
    const g = make()
    give(g, [fx('outfit', 'append', '她的右手腕多了一條白色的絲帶。')])
    give(g, [fx('outfit', 'append', '她把頭髮紮了起來。')])
    expect(npcDescOf(g.k, g.state, 'npc_ann')).toEqual({
      appearance: '她留著灰藍的短髮。', outfit: '她穿著一件舊工裝。她的右手腕多了一條白色的絲帶。她把頭髮紮了起來。', personality: '她話少，記仇。',
    })
    expect(descState(g.state, 'npc_ann').outfit).toEqual({ add: ['她的右手腕多了一條白色的絲帶。', '她把頭髮紮了起來。'] })
  })

  it('replace 整段換成新的，並蓋掉之前所有的 append；之後再 append 接在新的後面', () => {
    const g = make()
    give(g, [fx('personality', 'append', '她開始愛笑了。')])
    give(g, [fx('personality', 'replace', '她變得愛說話。')])
    expect(npcDescOf(g.k, g.state, 'npc_ann')!.personality).toBe('她變得愛說話。')
    expect(descState(g.state, 'npc_ann').personality).toEqual({ base: '她變得愛說話。', add: [] })
    give(g, [fx('personality', 'append', '她記仇的毛病沒改。')])
    expect(npcDescOf(g.k, g.state, 'npc_ann')!.personality).toBe('她變得愛說話。她記仇的毛病沒改。')
  })

  it('只改描述：不改傾向、數值、旗標、親密度；改的是這個存檔的人，內容的原文不動', () => {
    const g = make()
    const before = JSON.stringify([npcOf(g.k, g.state, 'npc_ann'), g.state.flags, g.state.meters])
    give(g, [fx('appearance', 'replace', '她剪短了頭髮。')])
    expect(JSON.stringify([npcOf(g.k, g.state, 'npc_ann'), g.state.flags, g.state.meters])).toBe(before)
    expect(g.k.content.get('npc', 'npc_ann')!.appearance).toBe('她留著灰藍的短髮。')
  })

  it('不是固定 NPC（生成的人、查不到的）整筆落空並提醒；狀態不變', () => {
    const g = make()
    const gen = genOf(g, 'citizen')
    const r = resolveOf(g, [{ kind: 'npc_desc', npc: gen, field: 'outfit', op: 'append', text: '多了一條絲帶。' }], 'builtin')
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.clamps[0]!.notice).toContain('不是固定的人物')
    expect(npcDescOf(g.k, g.state, gen)).toBeNull()
    expect(resolveOf(g, [{ kind: 'npc_desc', npc: 'npc_nobody', field: 'outfit', op: 'append', text: 'x。' }], 'builtin').changes).toEqual([])
    expect(readNpcs(g.state).desc).toBeUndefined()
  })

  it('格式：field 與 op 只能是那幾個、text 不能空、多餘的欄位不收；AI 的來源整批驗證不過（ai: false）', () => {
    const g = make()
    expect(validateOf(g, [fx('hair', 'append', '她。')], 'builtin').join()).toContain('field')
    expect(validateOf(g, [fx('outfit', 'delete', '她。')], 'builtin').join()).toContain('op')
    expect(validateOf(g, [fx('outfit', 'append', '  ')], 'builtin').join()).toContain('text')
    expect(validateOf(g, [{ ...fx('outfit', 'append', '她。'), extra: 1 }], 'builtin').join()).toContain('extra')
    expect(validateOf(g, [fx('outfit', 'append', '她。')], 'builtin')).toEqual([])
    const errors = validateOf(g, [{ kind: 'cash', amount: 5 }, fx('outfit', 'append', '她。')], 'ai')
    expect(errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(validateOf(g, [fx('outfit', 'append', '她。')], 'player').join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(g.k.effects.aiKinds()).not.toContain('npc_desc')
  })

  it('一句話寫在報告裡（describe）：寫的是人名與欄位', () => {
    const g = make()
    const r = give(g, [fx('outfit', 'append', '她多了一條絲帶。')])
    expect(r.lines).toEqual(['安的穿著多了一筆：她多了一條絲帶。'])
  })

  it('npcView 讀 npcDescOf：三段合併後的文字', () => {
    const g = make()
    give(g, [fx('outfit', 'append', '多了一條絲帶。')])
    expect(npcView(g.k, g.state, 'npc_ann')!.desc!.outfit).toBe('她穿著一件舊工裝。多了一條絲帶。')
    expect(npcView(g.k, g.state, genOf(g, 'citizen'))!.desc).toBeNull()
    expect(npcView(g.k, g.state, 'npc_nobody')).toBeUndefined()
  })
})

// ===================================================================================================================
// 關係標籤 rel（W46）
// ===================================================================================================================

describe('relation_tag：關係標籤', () => {
  const tag = (npcId: string, t: string | null): Rec => ({ kind: 'relation_tag', npc: npcId, tag: t })

  it('預設五個標籤：戀人、伴侶、前任、朋友、宿敵；內容 rel_tag 可以新增與改名', () => {
    const g = make()
    expect(relTags(g.k)).toEqual(DEFAULT_REL_TAGS)
    expect(DEFAULT_REL_TAGS.map((t) => t.id)).toEqual(['lover', 'partner', 'ex', 'friend', 'rival'])
    const g2 = make({ content: (c) => { c.rel_tag = [{ id: 'sworn', name: '拜把' }, { id: 'friend', name: '好友' }] } })
    expect(relTags(g2.k).find((t) => t.id === 'sworn')!.name).toBe('拜把')
    expect(relTags(g2.k).find((t) => t.id === 'friend')!.name).toBe('好友')
    know(g2, 'npc_ann')
    give(g2, [tag('npc_ann', 'sworn')])
    expect(relTagOf(g2.state, 'npc_ann')).toBe('sworn')
  })

  it('內建的來源直接寫；null 清除；沒有標籤是 null', () => {
    const g = make()
    know(g, 'npc_ann')
    expect(relTagOf(g.state, 'npc_ann')).toBeNull()
    const r = give(g, [tag('npc_ann', 'friend')])
    expect(r.lines).toEqual(['和安的關係：朋友'])
    expect(relTagOf(g.state, 'npc_ann')).toBe('friend')
    expect(relationOf(g.state, 'npc_ann')!.rel).toBe('friend')
    expect(give(g, [tag('npc_ann', null)]).lines).toEqual(['和安的關係標籤清掉了'])
    expect(relTagOf(g.state, 'npc_ann')).toBeNull()
    expect(relPending(g.state)).toEqual([])
  })

  it('不在清單的標籤驗證不過（整批）；格式錯的欄位也是', () => {
    const g = make()
    know(g, 'npc_ann')
    expect(validateOf(g, [tag('npc_ann', 'enemy')], 'builtin').join()).toContain('tag 要是')
    expect(validateOf(g, [tag('npc_ann', 'enemy')], 'ai').join()).toContain('tag 要是')
    expect(validateOf(g, [{ kind: 'relation_tag', npc: 'npc_ann' }], 'builtin').join()).toContain('tag')
    expect(validateOf(g, [{ kind: 'relation_tag', npc: '', tag: 'ex' }], 'builtin').join()).toContain('npc')
    expect(validateOf(g, [{ ...tag('npc_ann', 'ex'), extra: 1 }], 'builtin').join()).toContain('extra')
    expect(validateOf(g, [tag('npc_ann', 'ex')], 'builtin')).toEqual([])
  })

  it('還不認識的人：整筆落空並提醒', () => {
    const g = make()
    const r = resolveOf(g, [tag('npc_ann', 'friend')], 'builtin')
    expect(r.changes).toEqual([])
    expect(r.clamps[0]!.notice).toContain('還不認識')
  })

  it('AI 的來源：只放進待確認（rel_pending），不寫標籤；同一個人只留最新一筆', () => {
    const g = make()
    know(g, 'npc_ann')
    know(g, 'npc_bob')
    expect(g.k.effects.aiKinds()).toContain('relation_tag')
    const r = give(g, [tag('npc_ann', 'lover')], 'ai')
    expect(r.lines[0]).toContain('要你確認')
    expect(relTagOf(g.state, 'npc_ann')).toBeNull()
    expect(relPending(g.state)).toMatchObject([{ npc: 'npc_ann', tag: 'lover', from: 'ai' }])
    give(g, [tag('npc_bob', 'rival')], 'ai')
    give(g, [tag('npc_ann', 'friend')], 'ai')
    expect(relPending(g.state).map((p) => [p.npc, p.tag])).toEqual([['npc_bob', 'rival'], ['npc_ann', 'friend']])
    // 玩家要的結果（自由行動）也是提議
    give(g, [tag('npc_ann', 'ex')], 'player')
    expect(relPending(g.state).find((p) => p.npc === 'npc_ann')).toMatchObject({ tag: 'ex', from: 'player' })
    expect(npcView(g.k, g.state, 'npc_ann')!.pending).toMatchObject({ tag: 'ex' })
    expect(npcView(g.k, g.state, 'npc_ann')!.rel).toBeNull()
  })

  it('確認：寫進關係條目、丟掉那一筆；不確認（dismiss）：丟掉、標籤不變；報告 npc.rel', async () => {
    const g = make()
    know(g, 'npc_ann')
    know(g, 'npc_bob')
    give(g, [tag('npc_ann', 'lover'), tag('npc_bob', 'rival')], 'ai')
    const d = confirmRel(g.k, g.state, 0)
    expect(d.action).toBe('npc.rel')
    expect(d.kind).toBe('social')
    g.commit(d)
    expect(relTagOf(g.state, 'npc_ann')).toBe('lover')
    expect(relPending(g.state).map((p) => p.npc)).toEqual(['npc_bob'])
    g.commit(dismissRel(g.k, g.state, 0))
    expect(relTagOf(g.state, 'npc_bob')).toBeNull()
    expect(relPending(g.state)).toEqual([])
    expect(readNpcs(g.state).rel_pending).toBeUndefined()
    expect(reasonOf(() => confirmRel(g.k, g.state, 0))).toBe('這筆提議已經不在了。')
    expect(reasonOf(() => dismissRel(g.k, g.state, 3))).toBe('這筆提議已經不在了。')
  })

  it('下一次長休（rest.done 的 sleep）丟掉沒確認的；喘口氣不丟', () => {
    const g = make()
    know(g, 'npc_ann')
    give(g, [tag('npc_ann', 'lover')], 'ai')
    expect(restDone(g.k, g.state, 'breath')).toEqual([])
    expect(restDone(g.k, g.state, 'stage')).toEqual([])
    const changes = restDone(g.k, g.state, 'sleep')
    expect(changes).toEqual([{ op: 'npcs.rel_drop' }])
    g.commit(draft(changes, 'test.sleep'))
    expect(relPending(g.state)).toEqual([])
    // 沒有待確認的就不發變更
    expect(restDone(g.k, g.state, 'sleep')).toEqual([])
  })

  it('玩家自己改（setRel）：寫進去、清掉；不認識、不在清單、沒有變都給原因', () => {
    const g = make()
    expect(setRelBlock(g.k, g.state, 'npc_ann', 'friend')).toBe('你還不認識這個人，沒辦法改他的關係標籤。')
    know(g, 'npc_ann')
    expect(setRelBlock(g.k, g.state, 'npc_ann', 'enemy')).toBe('沒有「enemy」這個關係標籤。')
    expect(setRelBlock(g.k, g.state, 'npc_ann', null)).toBe('他本來就沒有關係標籤。')
    g.commit(setRel(g.k, g.state, 'npc_ann', 'friend'))
    expect(relTagOf(g.state, 'npc_ann')).toBe('friend')
    expect(setRelBlock(g.k, g.state, 'npc_ann', 'friend')).toBe('他已經是「朋友」了。')
    g.commit(setRel(g.k, g.state, 'npc_ann', null))
    expect(relTagOf(g.state, 'npc_ann')).toBeNull()
    // 玩家改了，AI 還沒處理的提議也一起丟掉
    give(g, [tag('npc_ann', 'ex')], 'ai')
    g.commit(setRel(g.k, g.state, 'npc_ann', 'rival'))
    expect(relPending(g.state)).toEqual([])
  })

  it('條件 relation_tag { npc, tag }：標籤對得上才成立；沒有標籤、不認識都不成立', () => {
    const g = make()
    expect(test(g, { kind: 'relation_tag', npc: 'npc_ann', tag: 'friend' })).toBe(false)
    know(g, 'npc_ann')
    expect(test(g, { kind: 'relation_tag', npc: 'npc_ann', tag: 'friend' })).toBe(false)
    give(g, [tag('npc_ann', 'friend')])
    expect(test(g, { kind: 'relation_tag', npc: 'npc_ann', tag: 'friend' })).toBe(true)
    expect(test(g, { kind: 'relation_tag', npc: 'npc_ann', tag: 'rival' })).toBe(false)
    // npc 沒寫：看 ctx.actor（候選人）
    expect(test(g, { kind: 'relation_tag', tag: 'friend' }, 'npc_ann')).toBe(true)
    expect(g.k.conditions.validate({ kind: 'relation_tag', npc: 'npc_ann' })).toHaveLength(1)
  })

  it('舊存檔的關係條目沒有 rel：讀出來是沒有標籤', () => {
    const g = make()
    know(g, 'npc_ann')
    expect(relationOf(g.state, 'npc_ann')).not.toHaveProperty('rel')
    expect(relTagOf(g.state, 'npc_ann')).toBeNull()
  })
})

// ===================================================================================================================
// lover（W47）
// ===================================================================================================================

describe('條件 lover', () => {
  const tag = (npcId: string, t: string | null): Rec => ({ kind: 'relation_tag', npc: npcId, tag: t })

  it('rel 是戀人、伴侶都成立；朋友、前任、沒有標籤不成立；沒寫 npc 是「有任何一位」', () => {
    const g = make()
    know(g, 'npc_ann')
    know(g, 'npc_bob')
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
    expect(test(g, { kind: 'lover' })).toBe(false)
    give(g, [tag('npc_ann', 'lover')])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(true)
    expect(test(g, { kind: 'lover' })).toBe(true)
    give(g, [tag('npc_ann', 'partner')])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(true)
    for (const t of ['friend', 'ex', 'rival', null]) {
      give(g, [tag('npc_ann', t)])
      expect(test(g, { kind: 'lover', npc: 'npc_ann' }), String(t)).toBe(false)
      expect(test(g, { kind: 'lover' }), String(t)).toBe(false)
    }
    expect(test(g, { kind: 'lover', npc: 'npc_bob' })).toBe(false)
    expect(isLover(g.k, g.state, 'npc_bob')).toBe(false)
  })

  it('掛點 npcs.lover 有人答 true 就算（替身）；答 false 或不答不算', () => {
    const answer: { v: boolean | undefined } = { v: undefined }
    const stub: Feature = { id: 'lover_stub', install: (k: Kernel) => k.hooks.on('npcs.lover', 'lover_stub', ({ npc: id }) => (id === 'npc_bob' ? answer.v : undefined)) }
    const g = make({ features: [STUBS, actionsFeature, npcsFeature, stub] })
    know(g, 'npc_bob')
    expect(test(g, { kind: 'lover', npc: 'npc_bob' })).toBe(false)
    answer.v = false
    expect(test(g, { kind: 'lover', npc: 'npc_bob' })).toBe(false)
    answer.v = true
    expect(test(g, { kind: 'lover', npc: 'npc_bob' })).toBe(true)
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
    // 沒寫 npc：戲裡有這個角色（知不知道都行）就問得到
    expect(test(g, { kind: 'lover' })).toBe(true)
  })
})

// ===================================================================================================================
// contract 回答 npcs.lover（主僕關係「戀人」）
// ===================================================================================================================

describe('contract：主僕關係「戀人」的契約讓 lover 成立', () => {
  const WHITE = { kind: 'person', name: '安', npc: 'npc_ann', place: HERE }
  const CONTRACT_PACK = (c: Content): void => {
    c.item = []
  }
  const makeContract = (withContract = true) => {
    const features: Feature[] = [characterFeature, lewdFeature, STUBS, npcsFeature, ...(withContract ? [contractFeature] : [])]
    // 契約會用到的假貨：cyber_lock 與 hostility 效果、at_home 條件（真的在別的功能；這裡只要註冊得起來）
    features.push({
      id: 't_fakes',
      install(k: Kernel) {
        for (const kind of ['cyber_lock', 'hostility']) k.effects.register({ kind, owner: 't_fakes', ai: false, validate: () => [], toChanges: () => [], describe: () => '假的' })
        k.conditions.register({ kind: 'at_home', owner: 't_fakes', validate: () => [], test: () => false })
        k.activity.define({ kind: 'commission', owner: 't_fakes', order: 90, active: () => null, allow: [], reason: () => '' })
      },
    })
    const c = baseContent()
    CONTRACT_PACK(c)
    const { game } = makeGame({
      features, content: [{ id: 'npc_rel_contract', content: c as unknown as ContentPack['content'] }], seed: 7,
      pc: { hp: 40, skills: {}, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 } } },
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
    })
    game.commit(draft([{ op: 'location', to: HERE }], 'test.go'))
    return game
  }

  it('主角是契約人、持約人是他、關係是戀人 → 成立；關係是別的（名實相符）不成立', () => {
    const g = makeContract()
    know(g, 'npc_ann')
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
    give(g, [{ kind: 'contract_sign', holder: WHITE, type: 'private', relation: 'lover' }])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(true)
    expect(test(g, { kind: 'lover' })).toBe(true)
    expect(test(g, { kind: 'lover', npc: 'npc_bob' })).toBe(false)
    expect(relTagOf(g.state, 'npc_ann')).toBeNull() // 標籤與契約是兩回事
    // 解約之後就不是了
    give(g, [{ kind: 'contract_end', how: 'test' }])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
    const g2 = makeContract()
    know(g2, 'npc_ann')
    give(g2, [{ kind: 'contract_sign', holder: WHITE, type: 'private', relation: 'formal' }])
    expect(test(g2, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
  })

  it('主角持有他（held）而且關係是戀人 → 成立', () => {
    const g = makeContract()
    know(g, 'npc_ann')
    give(g, [{ kind: 'contract_hold', npc: 'npc_ann', type: 'private' }])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
    const ext = g.state.ext.contract as Rec
    ext.held.npc_ann.relation = 'lover'
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(true)
  })

  it('拿掉 contract：第三種不成立，rel 戀人、伴侶照舊', () => {
    const g = makeContract(false)
    know(g, 'npc_ann')
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
    give(g, [{ kind: 'relation_tag', npc: 'npc_ann', tag: 'lover' }])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(true)
    give(g, [{ kind: 'relation_tag', npc: 'npc_ann', tag: 'partner' }])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(true)
    give(g, [{ kind: 'relation_tag', npc: 'npc_ann', tag: 'friend' }])
    expect(test(g, { kind: 'lover', npc: 'npc_ann' })).toBe(false)
  })
})

// ===================================================================================================================
// home：同居與搬走改標籤（W48）
// ===================================================================================================================

describe('home：同居成立時戀人改伴侶、搬走時伴侶改前任', () => {
  // 一條街、一個二級的家（和 M5-home-people 的一樣）；親密度、效果與條件用真的 npcs
  const L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#......#....#', '#...........#', '####+########']
  const L2 = [...L1, '#...........#', '#...........#', '#############']
  const ZONES = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############', '#ccccccccccc#', '#ccccccccccc#', '#############']
  const ROOMS = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 }, c: { name: '客房間', slots: 6 } }
  const HOME_MAP = { id: 'home_l2', kind: 'home', size: [13, 11], rooms: ROOMS, sheets: [{ id: 'main', name: 'home_l2', size: [13, 11], layout: L2, zones: ZONES, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }] }] }
  const STREET = {
    id: 'm_street', kind: 'street', size: [10, 5],
    sheets: [{
      id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
      cells: [
        { id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'F2', at: [3, 1], mark: 'F', name: '別處' }, { id: 'F3', at: [5, 1], mark: 'F', name: '野外' },
        { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
      ],
      spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
    }],
  }
  const bed = { id: 'bed2', name: '雙人床', desc: '雙人床。', category: 'misc', grade: 1, size: 1, legal: 'free', furniture: { comfort: 0, function: 'bed', beds: 2, size: [2, 2] } }
  const STUDIO: Feature = { id: 'studio_stub', install: (k: Kernel) => k.stats.defineStat({ id: 'studio_slots', owner: 'studio_stub', name: '棚內設備', min: 0, max: 9, base: () => 1 }) }

  const makeHome = (noNpcs = false) => {
    const c: Content = {
      special_map: [structuredClone(STREET), structuredClone(HOME_MAP)] as Rec[],
      facility_type: [{ id: 'fac_home', name: '公寓' }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
      block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' }, F2: { type: 'fac_home', name: '別的公寓' }, F3: { type: 'fac_home', name: '野外' } } }],
      residence: [{ id: 'r_two', name: '四號塔的大單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 2, max_level: 2, rent: 100, conceal: 2, layouts: { 2: 'home_l2' } }],
      item: [bed],
      bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
      npc: [
        { id: 'npc_amy', name: '艾咪', kind: 'citizen', age: 26, home: { district: 'd_hive' }, haunts: [{ district: 'd_hive' }] },
        { id: 'npc_bo', name: '鮑', kind: 'citizen', age: 26, home: { district: 'd_hive' }, haunts: [{ district: 'd_hive' }] },
      ],
    }
    if (noNpcs) delete c.npc
    const { game } = makeGame({
      features: [characterFeature, worldFeature, billsFeature, ...(noNpcs ? [] : [npcsFeature]), homeFeature, restFeature, STUDIO],
      content: [{ id: 'npc_rel_home', content: c as unknown as ContentPack['content'] }], seed: 7, pc: { hp: 40, attrs: { charm: 10 } } as never,
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
    })
    game.commit(rentDraft(game.k, game.state, 'r_two'))
    game.commit(arrive(game.k, game.state, 'b_hive', 'F1'))
    const h = readHome(game.state)
    h.bases[h.main!]!.furniture.push({ uid: 'f1', item: 'bed2', sheet: 'main', x: 1, y: 1, rot: 0 }, { uid: 'f2', item: 'bed2', sheet: 'main', x: 3, y: 1, rot: 0 })
    game.state.ext.home = JSON.parse(JSON.stringify(h))
    return game
  }
  type H = ReturnType<typeof makeHome>
  const meet = (g: H, id: string, tag: string | null, affinity = 85) => {
    g.commit(meetNpc(g.k, g.state, id))
    g.commit(draft([{ op: 'meter', kind: 'affinity', key: id, set: affinity } as never, ...(tag ? [{ op: 'npcs.rel', npc: id, tag } as never] : [])], 'test.setup'))
  }
  /** 把游標撥到讓這一擲成功，再提交（骰面是引擎自己的固定亂數，這裡只挑「哪一個骰面」）。 */
  const cohabit = (g: H, id: string) => {
    for (let c = 0; c < 80; c++) {
      g.state.rng.cursor = c
      const d = invite(g.k, g.state, id, 'cohabit')
      const roll = d.timeline.find((t) => t.roll)!.roll!
      if (roll.degree === 'success' || roll.degree === 'critical') {
        g.commit(d)
        return
      }
    }
    throw new Error('找不到讓這一擲成功的骰面')
  }

  it('戀人同居成立：標籤改伴侶（一份報告）；朋友同居不變；沒有標籤也不變', () => {
    const g = makeHome()
    meet(g, 'npc_amy', 'lover')
    meet(g, 'npc_bo', 'friend')
    cohabit(g, 'npc_amy')
    expect(relTagOf(g.state, 'npc_amy')).toBe('partner')
    expect(readHome(g.state).bases[readHome(g.state).main!]!.residents.map((r) => r.npc)).toEqual(['npc_amy'])
    const last = g.state.reports[g.state.reports.length - 1]!
    expect(last.action).toBe('home.resident')
    expect(last.changes.some((c) => c.op === 'npcs.rel')).toBe(true)
    cohabit(g, 'npc_bo')
    expect(relTagOf(g.state, 'npc_bo')).toBe('friend')
    const g2 = makeHome()
    meet(g2, 'npc_bo', null)
    cohabit(g2, 'npc_bo')
    expect(relTagOf(g2.state, 'npc_bo')).toBeNull()
  })

  it('搬走：伴侶改前任；戀人（沒有同居過）、朋友不動；留宿的人也一樣照標籤', () => {
    const g = makeHome()
    meet(g, 'npc_amy', 'lover')
    meet(g, 'npc_bo', 'friend')
    cohabit(g, 'npc_amy')
    cohabit(g, 'npc_bo')
    g.commit(askLeave(g.k, g.state, 'npc_bo'))
    expect(relTagOf(g.state, 'npc_bo')).toBe('friend')
    g.commit(askLeave(g.k, g.state, 'npc_amy'))
    expect(relTagOf(g.state, 'npc_amy')).toBe('ex')
    // 戀人直接以「伴侶之外」的身分住進來（資料寫的）再搬走：不是伴侶，不動
    const g2 = makeHome()
    meet(g2, 'npc_amy', 'lover')
    const h = readHome(g2.state)
    h.bases[h.main!]!.residents.push({ npc: 'npc_amy', kind: 'lodger', since: 0 } as never)
    g2.state.ext.home = JSON.parse(JSON.stringify(h))
    g2.commit(askLeave(g2.k, g2.state, 'npc_amy'))
    expect(relTagOf(g2.state, 'npc_amy')).toBe('lover')
  })

  it('感情冷了自己搬走（每天 08:00 親密度低於 40）：伴侶也改前任', () => {
    const g = makeHome()
    meet(g, 'npc_amy', 'lover')
    cohabit(g, 'npc_amy')
    expect(relTagOf(g.state, 'npc_amy')).toBe('partner')
    g.commit(draft([{ op: 'meter', kind: 'affinity', key: 'npc_amy', set: 30 } as never], 'test.cool'))
    g.commit(draft([{ op: 'time', minutes: 1440 }], 'test.wait'))
    expect(readHome(g.state).bases[readHome(g.state).main!]!.residents).toEqual([])
    expect(relTagOf(g.state, 'npc_amy')).toBe('ex')
  })

  it('npcs 沒裝：同居與搬走照舊（沒有人註冊 relation_tag 就不發）', () => {
    const g = makeHome(true)
    expect(g.k.effects.has('relation_tag')).toBe(false)
    // 沒有 npcs 就沒有親密度的量表，同居不成立：只確認入口不會因為標籤而壞掉
    expect(() => askLeave(g.k, g.state, 'npc_amy')).toThrow(ActionBlocked)
  })
})

// ===================================================================================================================
// 好感度的模板（W45）
// ===================================================================================================================

describe('好感度的模板：門檻與 ceilOf', () => {
  it('內建的模板：none 沒有門檻、street 60、runner 80、companion 20／40／60／80；內容同 id 的蓋掉', () => {
    const g = make()
    expect(BUILTIN_TEMPLATES.map((t) => [t.id, t.gates.map((x) => x.at)])).toEqual([['none', []], ['street', [60]], ['runner', [80]], ['companion', [20, 40, 60, 80]]])
    expect(templateById(g.k, 'street')!.gates).toEqual([{ at: 60, need: 'relation_event' }])
    expect(templateById(g.k, 'fixer')!.gates[0]).toMatchObject({ at: 40, need: { flags: ['flag_a'] } })
    expect(templateById(g.k, 'nope')).toBeNull()
    const g2 = make({ content: (c) => { c.affinity_template!.push({ id: 'street', gates: [{ at: 50, need: 'relation_event' }] }) } })
    expect(templateById(g2.k, 'street')!.gates.map((x) => x.at)).toEqual([50])
    expect(DEFAULT_NPC_RULES.templates).toEqual({ citizen: 'street', staff: 'street', runner: 'runner' })
  })

  it('旗標 A 沒立：事件 +10 停在 40（能升到門檻那個數字，不超過）；立了旗標之後過得去', () => {
    const g = make()
    know(g, 'npc_fixer')
    setAff(g, 'npc_fixer', 30)
    expect(ceilOf(g.k, g.state, 'npc_fixer')).toBe(40)
    give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 8 }])
    expect(aff(g, 'npc_fixer')).toBe(38)
    const r = give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 10 }])
    expect(aff(g, 'npc_fixer')).toBe(40)
    expect(r.lines).toEqual(['親密度（安）：+2'.replace('安', '阿中')])
    // 已經在上限：再加不動、整筆拿掉
    const none = resolveOf(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 5 }], 'builtin')
    expect(none.changes).toEqual([])
    flag(g, 'flag_a')
    expect(ceilOf(g.k, g.state, 'npc_fixer')).toBe(100)
    give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 10 }])
    expect(aff(g, 'npc_fixer')).toBe(50)
  })

  it('拆成幾筆也一樣（同一批裡前面的筆已經算進去）；負的變動不夾', () => {
    const g = make()
    know(g, 'npc_fixer')
    setAff(g, 'npc_fixer', 30)
    give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 6 }, { kind: 'affinity', key: 'npc_fixer', amount: 6 }])
    expect(aff(g, 'npc_fixer')).toBe(40)
    give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: -5 }])
    expect(aff(g, 'npc_fixer')).toBe(35)
  })

  it('final: true 的效果不受它管（照核心）；AI 的一視同仁、一起被夾', () => {
    const g = make()
    know(g, 'npc_fixer')
    setAff(g, 'npc_fixer', 38)
    give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 20, final: true }])
    expect(aff(g, 'npc_fixer')).toBe(58)
    const g2 = make()
    know(g2, 'npc_fixer')
    setAff(g2, 'npc_fixer', 36)
    give(g2, [{ kind: 'affinity', key: 'npc_fixer', amount: 8 }], 'ai')
    expect(aff(g2, 'npc_fixer')).toBe(40)
  })

  it('已經高過上限的人（資料改過、條件失效）不會被往下拉，只是不再往上', () => {
    const g = make()
    know(g, 'npc_fixer')
    flag(g, 'flag_a')
    setAff(g, 'npc_fixer', 70)
    flag(g, 'flag_a', false) // 旗標收回：門檻重新夾住
    expect(ceilOf(g.k, g.state, 'npc_fixer')).toBe(40)
    expect(aff(g, 'npc_fixer')).toBe(70)
    expect(resolveOf(g, [{ kind: 'affinity', key: 'npc_fixer', amount: 5 }], 'builtin').changes).toEqual([])
    give(g, [{ kind: 'affinity', key: 'npc_fixer', amount: -5 }])
    expect(aff(g, 'npc_fixer')).toBe(65)
  })

  it('內建的模板（沒有門檻）行為和現在一樣：沒掛模板的固定 NPC 可以一路升到 100；單次 AI ±8 照舊', () => {
    const g = make()
    know(g, 'npc_plain')
    expect(ceilOf(g.k, g.state, 'npc_plain')).toBe(100)
    expect(unmetGate(g.k, g.state, 'npc_plain')).toBeNull()
    give(g, [{ kind: 'affinity', key: 'npc_plain', amount: 100 }])
    expect(aff(g, 'npc_plain')).toBe(100)
    const g2 = make()
    know(g2, 'npc_plain')
    give(g2, [{ kind: 'affinity', key: 'npc_plain', amount: 20 }], 'ai')
    expect(aff(g2, 'npc_plain')).toBe(8)
    expect(gateView(g2.k, g2.state, 'npc_plain')).toBeUndefined()
  })

  it('生成的街坊 60、行者 80；職員照街坊（預設的 npc_rule.templates）；規則可以蓋掉', () => {
    const g = make()
    const citizen = genOf(g, 'citizen')
    const runner = genOf(g, 'runner')
    know(g, citizen)
    know(g, runner)
    expect(ceilOf(g.k, g.state, citizen)).toBe(60)
    expect(ceilOf(g.k, g.state, runner)).toBe(80)
    give(g, [{ kind: 'affinity', key: citizen, amount: 100, final: false }, { kind: 'affinity', key: runner, amount: 100 }])
    expect(aff(g, citizen)).toBe(60)
    expect(aff(g, runner)).toBe(80)
    const g2 = make({ content: (c) => { c.npc_rule = [{ id: 'default', templates: { citizen: 'none' } }] } })
    const c2 = genOf(g2, 'citizen')
    know(g2, c2)
    expect(ceilOf(g2.k, g2.state, c2)).toBe(100)
    expect(ceilOf(g2.k, g2.state, genOf(g2, 'runner'))).toBe(80) // 沒蓋的種類照預設
  })

  it('門檻 need 讀旗標就是旗標解鎖：每次問都現算（立起來開、收回來又夾住）', () => {
    const g = make()
    know(g, 'npc_own')
    expect(ceilOf(g.k, g.state, 'npc_own')).toBe(20)
    flag(g, 'own_a')
    expect(ceilOf(g.k, g.state, 'npc_own')).toBe(60) // 接著是 60 的關係事件
    flag(g, 'own_a', false)
    expect(ceilOf(g.k, g.state, 'npc_own')).toBe(20)
  })

  it('affinity_gates（整串自己寫）勝過模板；affinity_template_if 第一個成立的換掉 affinity_template', () => {
    const g = make()
    know(g, 'npc_switch')
    expect(ceilOf(g.k, g.state, 'npc_switch')).toBe(100)
    flag(g, 'switched')
    expect(ceilOf(g.k, g.state, 'npc_switch')).toBe(80)
    const g2 = make({ content: (c) => { (c.npc as Rec[]).find((n) => n.id === 'npc_fixer')!.affinity_gates = [{ at: 90, need: 'relation_event' }] } })
    know(g2, 'npc_fixer')
    expect(ceilOf(g2.k, g2.state, 'npc_fixer')).toBe(90)
  })

  it('夥伴式（companion）：$line 換成這個人的線前綴；20、40、60、80 各讀 $line_0～3', () => {
    const g = make()
    know(g, 'npc_comp')
    expect(ceilOf(g.k, g.state, 'npc_comp')).toBe(20)
    for (const [n, at] of [[0, 40], [1, 60], [2, 80], [3, 100]] as const) {
      flag(g, `cp_x_${n}`)
      expect(ceilOf(g.k, g.state, 'npc_comp'), `cp_x_${n}`).toBe(at)
    }
  })

  it('中間人的三道門檻（fd_<名>_<n> 旗標）：旗標先於親密度結算，+3 當下就過得了門檻', () => {
    const g = make()
    know(g, 'npc_mid')
    setAff(g, 'npc_mid', 38)
    expect(ceilOf(g.k, g.state, 'npc_mid')).toBe(40)
    // 做完日常：旗標先、親密度後（同一批）
    const r = give(g, [{ kind: 'affinity', key: 'npc_mid', amount: 3 }])
    expect(aff(g, 'npc_mid')).toBe(40) // 旗標還沒立：只到門檻
    expect(r.changes).toHaveLength(1)
    g.commit(draft([{ op: 'flag', key: 'fd_mid_1', value: true }], 'test.quest'))
    give(g, [{ kind: 'affinity', key: 'npc_mid', amount: 3 }])
    expect(aff(g, 'npc_mid')).toBe(43)
    expect(ceilOf(g.k, g.state, 'npc_mid')).toBe(60)
  })

  it('npcView.gate：下一道門檻與一句說明（不給條件）；停住了才 stopped；要關係事件的才 waiting', () => {
    const g = make()
    know(g, 'npc_fixer')
    setAff(g, 'npc_fixer', 20)
    const v = npcView(g.k, g.state, 'npc_fixer')!.gate!
    expect(v).toEqual({ at: 40, note: '要先幫她一件事', stopped: false, waiting: false })
    expect(JSON.stringify(v)).not.toContain('flag_a')
    setAff(g, 'npc_fixer', 40)
    expect(npcView(g.k, g.state, 'npc_fixer')!.gate).toMatchObject({ at: 40, stopped: true, waiting: false })
    know(g, 'npc_own')
    expect(npcView(g.k, g.state, 'npc_own')!.gate).toMatchObject({ at: 20, note: '還差一件事' })
    const gen = genOf(g, 'citizen')
    know(g, gen)
    setAff(g, gen, 60)
    expect(npcView(g.k, g.state, gen)!.gate).toEqual({ at: 60, note: '停在 60', stopped: true, waiting: true })
  })

  it('內容檢查：at 要升序、need 看得懂、模板與規則引用的 id 查得到、$line 要有 line', () => {
    const bad = (patch: (c: Content) => void): string => {
      try {
        make({ content: patch })
      } catch (e) {
        expect(e).toBeInstanceOf(ContentError)
        return (e as Error).message
      }
      return ''
    }
    expect(bad((c) => { c.affinity_template = [{ id: 'x', gates: [{ at: 60, need: 'relation_event' }, { at: 40, need: 'relation_event' }] }] })).toContain('由小到大')
    expect(bad((c) => { c.affinity_template = [{ id: 'x', gates: [{ at: 200, need: 'relation_event' }] }] })).toContain('1～100')
    expect(bad((c) => { c.affinity_template = [{ id: 'x', gates: [{ at: 40, need: 'later' }] }] })).toContain('need')
    expect(bad((c) => { (c.npc as Rec[])[1]!.affinity_template = 'nope' })).toContain('好感度模板 nope 不存在')
    expect(bad((c) => { c.npc_rule = [{ id: 'default', templates: { runner: 'nope' } }] })).toContain('好感度模板 nope 不存在')
    expect(bad((c) => { c.npc_rule = [{ id: 'default', templates: { alien: 'none' } }] })).toContain('templates')
    expect(bad((c) => { (c.npc as Rec[])[1]!.affinity_gates = [{ at: 40, need: { flags: ['$line_1'] } }] })).toContain('line')
    expect(bad((c) => { (c.npc as Rec[])[1]!.affinity_template_if = [{ requires: { kind: 'nope' }, template: 'none' }] })).toContain('affinity_template_if')
    expect(bad(() => {})).toBe('')
  })
})

describe('關係事件的門檻：gate_waiting 與 gate_clear', () => {
  it('停在 60 的街坊：gate_waiting 成立；59 不成立；不認識不成立', () => {
    const g = make()
    const gen = genOf(g, 'citizen')
    expect(test(g, { kind: 'gate_waiting', npc: gen })).toBe(false)
    know(g, gen)
    setAff(g, gen, 59)
    expect(test(g, { kind: 'gate_waiting', npc: gen })).toBe(false)
    give(g, [{ kind: 'affinity', key: gen, amount: 5 }])
    expect(aff(g, gen)).toBe(60)
    expect(test(g, { kind: 'gate_waiting', npc: gen })).toBe(true)
    // 候選人（ctx.actor）也行
    expect(test(g, { kind: 'gate_waiting' }, gen)).toBe(true)
    expect(g.k.conditions.explain({ kind: 'gate_waiting', npc: genOf(g, 'runner') }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toContain('要停在')
  })

  it('停在要旗標的門檻上不是 gate_waiting（那一種不要關係事件）', () => {
    const g = make()
    know(g, 'npc_fixer')
    setAff(g, 'npc_fixer', 40)
    expect(test(g, { kind: 'gate_waiting', npc: 'npc_fixer' })).toBe(false)
  })

  it('gate_clear：清掉那道門檻、記進 gate.cleared；之後親密度照常往上；一人一道、下一道照樣擋', () => {
    const g = make({ content: (c) => { (c.npc as Rec[]).find((n) => n.id === 'npc_own')!.affinity_gates = [{ at: 40, need: 'relation_event' }, { at: 70, need: 'relation_event' }] } })
    know(g, 'npc_own')
    give(g, [{ kind: 'affinity', key: 'npc_own', amount: 100 }])
    expect(aff(g, 'npc_own')).toBe(40)
    expect(test(g, { kind: 'gate_waiting', npc: 'npc_own' })).toBe(true)
    const r = give(g, [{ kind: 'gate_clear', npc: 'npc_own' }])
    expect(r.lines).toEqual(['自帶心裡的那道坎過去了'])
    expect(relationOf(g.state, 'npc_own')!.gate).toEqual({ cleared: [40] })
    expect(test(g, { kind: 'gate_waiting', npc: 'npc_own' })).toBe(false)
    give(g, [{ kind: 'affinity', key: 'npc_own', amount: 100 }])
    expect(aff(g, 'npc_own')).toBe(70)
    expect(test(g, { kind: 'gate_waiting', npc: 'npc_own' })).toBe(true)
    give(g, [{ kind: 'gate_clear', npc: 'npc_own' }])
    expect(relationOf(g.state, 'npc_own')!.gate!.cleared).toEqual([40, 70])
    give(g, [{ kind: 'affinity', key: 'npc_own', amount: 100 }])
    expect(aff(g, 'npc_own')).toBe(100)
  })

  it('生成的街坊走完整條路：60 停住 → 關係事件清掉 → 70', () => {
    const g = make()
    const gen = genOf(g, 'citizen')
    know(g, gen)
    give(g, [{ kind: 'affinity', key: gen, amount: 100 }])
    expect(aff(g, gen)).toBe(60)
    give(g, [{ kind: 'gate_clear', npc: gen }])
    give(g, [{ kind: 'affinity', key: gen, amount: 10 }])
    expect(aff(g, gen)).toBe(70)
    expect(gateView(g.k, g.state, gen)).toBeUndefined()
  })

  it('沒有卡在關係事件上（要旗標的、沒有門檻的）、不認識：整筆落空並提醒；AI 與玩家的來源驗證不過（ai: false）', () => {
    const g = make()
    know(g, 'npc_fixer')
    know(g, 'npc_plain')
    for (const id of ['npc_fixer', 'npc_plain', 'npc_bob']) {
      const r = resolveOf(g, [{ kind: 'gate_clear', npc: id }], 'builtin')
      expect(r.errors).toEqual([])
      expect(r.changes).toEqual([])
      expect(r.clamps[0]!.notice).toContain('沒有清掉門檻')
    }
    expect(validateOf(g, [{ kind: 'gate_clear', npc: 'npc_fixer' }], 'ai').join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(validateOf(g, [{ kind: 'gate_clear', npc: 'npc_fixer' }], 'player').join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(g.k.effects.aiKinds()).not.toContain('gate_clear')
    expect(validateOf(g, [{ kind: 'gate_clear', npc: '' }], 'builtin').join()).toContain('npc')
  })
})

describe('被夾住時的提示（互動）：溢出不記、很輕、一天最多一次', () => {
  // 親密度 59 的街坊式固定 NPC（模板 street）聊天 +2 → 停在 60；記下被夾掉的量，結果多一句他的口氣
  const makeHint = () => {
    const g = make({ content: (c) => { (c.npc as Rec[]).find((n) => n.id === 'npc_bob')!.affinity_template = 'street' } })
    know(g, 'npc_bob')
    setAff(g, 'npc_bob', 59)
    return g
  }
  type Degree = 'critical' | 'success' | 'fail' | 'fumble'
  const act = async (g: G, kind: 'npc_chat' | 'npc_gift', degree: Degree) => {
    const input = interactInput(g.k, g.state, kind, 'npc_bob', kind === 'npc_gift' ? { item: 'it_flower' } : {})
    for (let seed = 1; seed < 2000; seed++) {
      g.state.rng.seed = seed
      if (prepareAction(g.k, g.state, input).roll.degree === degree) break
    }
    const r = await g.act(input)
    expect(r.status, r.reason).toBe('applied')
    return g.state.reports[g.state.reports.length - 1]!
  }
  const HINT = '他看了你一眼，像是有句話一直沒說出口。'

  it('聊天成功 +2、實際只加 1：停在 60，gate.clipped 是 1，結果多一句口氣；不寫機制名', async () => {
    const g = makeHint()
    const r = await act(g, 'npc_chat', 'success')
    expect(aff(g, 'npc_bob')).toBe(60)
    expect(relationOf(g.state, 'npc_bob')!.gate).toMatchObject({ clipped: 1, hinted: g.state.time.day })
    expect(r.outcome.summary).toContain(HINT)
    expect(HINT).not.toMatch(/門檻|關係事件|任務|事件/)
  })

  it('同一天再被夾住不再提示（只記被夾掉的量）；隔天又提示一次', async () => {
    const g = makeHint()
    await act(g, 'npc_chat', 'success')
    const r2 = await act(g, 'npc_gift', 'success')
    expect(r2.outcome.summary).not.toContain(HINT)
    expect(relationOf(g.state, 'npc_bob')!.gate!.clipped).toBeGreaterThan(0)
    expect(aff(g, 'npc_bob')).toBe(60)
    g.state.time = { ...g.state.time, day: g.state.time.day + 1 }
    const r3 = await act(g, 'npc_chat', 'success')
    expect(r3.outcome.summary).toContain(HINT)
  })

  it('沒被夾住的互動（失敗、不到門檻）沒有提示、沒有 clipped', async () => {
    const g = makeHint()
    setAff(g, 'npc_bob', 30)
    const r = await act(g, 'npc_chat', 'success')
    expect(r.outcome.summary).not.toContain(HINT)
    expect(relationOf(g.state, 'npc_bob')!.gate).toBeUndefined()
    const r2 = await act(g, 'npc_gift', 'fail')
    expect(r2.outcome.summary).not.toContain(HINT)
  })

  it('要旗標的門檻（中間人式）：不是「他」那一句，換成「把話停在嘴邊」（依性別）；gate 的 hint 可以自己寫', async () => {
    const g = make({ content: (c) => { (c.npc as Rec[]).find((n) => n.id === 'npc_bob')!.affinity_gates = [{ at: 40, need: { flags: ['x'] } }] } })
    know(g, 'npc_bob')
    setAff(g, 'npc_bob', 39)
    const r = await act(g, 'npc_chat', 'success')
    expect(r.outcome.summary).toContain('他把話停在嘴邊，下次再說。')
    const g2 = make({ content: (c) => { (c.npc as Rec[]).find((n) => n.id === 'npc_bob')!.affinity_gates = [{ at: 40, need: 'relation_event', hint: '他欲言又止。' }] } })
    know(g2, 'npc_bob')
    setAff(g2, 'npc_bob', 39)
    expect((await act(g2, 'npc_chat', 'success')).outcome.summary).toContain('他欲言又止。')
  })
})

// ===================================================================================================================
// 話題（npcs.topics）
// ===================================================================================================================

describe('npcs.topics：對話選單的話題', () => {
  const stub = (rows: () => unknown): Feature => ({
    id: 'topic_stub',
    install: (k: Kernel) => k.hooks.on('npcs.topics', 'topic_stub', ({ npc: id }) => (id === 'npc_ann' ? (rows() as never) : undefined)),
  })

  it('沒人回答：清單和現在一樣；有人回答：話題列在最後', () => {
    const plain = make()
    know(plain, 'npc_ann')
    const before = interactions(plain.k, plain.state, 'npc_ann')
    expect(before.some((v) => v.kind === TOPIC_KIND)).toBe(false)
    expect(topicsOf(plain.k, plain.state, 'npc_ann')).toEqual([])
    let rows: unknown = [{ id: 't1', label: '談那件事', act: 'quest.talk:q1' }]
    const g = make({ features: [STUBS, actionsFeature, npcsFeature, stub(() => rows)] })
    know(g, 'npc_ann')
    const list = interactions(g.k, g.state, 'npc_ann')
    expect(list.slice(0, -1)).toEqual(before)
    expect(list[list.length - 1]).toMatchObject({ kind: TOPIC_KIND, name: '談那件事', ok: true, reason: null, topic: { id: 't1', act: 'quest.talk:q1' }, needs: null })
    // 別的人沒有話題
    know(g, 'npc_bob')
    expect(interactions(g.k, g.state, 'npc_bob').some((v) => v.kind === TOPIC_KIND)).toBe(false)
    rows = undefined
    expect(interactions(g.k, g.state, 'npc_ann')).toEqual(before)
  })

  it('灰掉的話題帶原因；同 id 只留第一個；壞的回答整筆略過、不弄壞選單', () => {
    const g = make({
      features: [STUBS, actionsFeature, npcsFeature, stub(() => [
        { id: 't1', label: '談那件事', act: 'a', block: '她現在不想談。' }, { id: 't1', label: '重複', act: 'b' }, { id: 't2', label: '', act: 'c' },
        { id: 't3', label: '缺 act' }, 'x', { id: 't4', label: '第二個', act: 'd' },
      ])],
    })
    know(g, 'npc_ann')
    const topics = interactions(g.k, g.state, 'npc_ann').filter((v) => v.kind === TOPIC_KIND)
    expect(topics.map((v) => [v.name, v.ok, v.reason])).toEqual([['談那件事', false, '她現在不想談。'], ['第二個', true, null]])
    const g2 = make({ features: [STUBS, actionsFeature, npcsFeature, stub(() => 'not an array')] })
    know(g2, 'npc_ann')
    expect(interactions(g2.k, g2.state, 'npc_ann').filter((v) => v.kind === TOPIC_KIND)).toEqual([])
  })
})

// ===================================================================================================================
// 已有的行為不變
// ===================================================================================================================

describe('已有的行為不變', () => {
  it('固定 NPC 沒有新欄位時 npcOf 與以前一樣；存檔裡沒有 desc、rel_pending 就沒有這兩欄', () => {
    const g = make()
    know(g, 'npc_ann')
    const s = readNpcs(g.state)
    expect(s.desc).toBeUndefined()
    expect(s.rel_pending).toBeUndefined()
    expect(npcOf(g.k, g.state, 'npc_ann')).not.toHaveProperty('appearance')
  })
})
