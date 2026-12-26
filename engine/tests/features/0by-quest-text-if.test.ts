// 0by（dev/work/0by-quest-flag-branches.md）：任務文字的條件分支 `text_if`。不變式 2873。
// 任務點、選項、結果（success／fail／alt）都可以寫 `text_if: [{ requires, text }]`：requires 成立的段落接在 `text` 後面給玩家讀（開視窗、結算、寫正文的請求都帶）。
// 組 1：內容是測試自帶的最小假資料（條件成立／不成立、flags／flags_none／flags_any、順序、只有分支沒有 text、載入檢查）。
// 組 2：讀正式包（bq_rosa_1、bq_ray_2、bq_mara_1、rg_tail 3）實際開任務點，玩家讀到的字有分支台詞。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { NODE_TAG, OPEN_ACTION, QUEST_ACTIVITY, actNode, openNode, placeOfState, questFeature, questMarkers, questProblems, questWarnings, windowView } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { readStore, storeChange } from '../../src/features/quest/model'
import { makeGame } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'ti_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'ti_stubs', ...INERT })
  },
}
const SUPPORT = {
  id: 'ti_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], npc: [{ id: 'npc_x', name: '小叉' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }] },
} as unknown as ContentPack

const HOME = { where: 'block', block: 'blk_home' }

/** 一條線：story 點 s（node 與 success 都有分支）、choice 點 c（選項與選項的結果有分支）、純分支點 p（沒有 text）。 */
const QUEST: Rec = {
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
  nodes: [
    {
      id: 's', title: '開場', kind: 'story', at: HOME,
      text: '小叉在門口等你。',
      text_if: [
        { requires: { flags: ['fx_a'] }, text: '她說昨天的事她記得。' },
        { requires: { flags_none: ['fx_a'] }, text: '她說你好像第一次來。' },
        { requires: { flags_any: ['fx_b', 'fx_c'] }, text: '她把外套披在椅背上。' },
      ],
      success: { set_flags: ['fx_done_s'], text: '她點點頭。', text_if: [{ requires: { flags: ['fx_a'] }, text: '她又補了一句：「還好你回來了。」' }] },
    },
    {
      id: 'c', title: '選一邊', kind: 'choice', at: HOME,
      options: [
        {
          label: '陪她', text: '坐在她旁邊。', text_if: [{ requires: { flags: ['fx_a'] }, text: '她把頭靠過來。' }],
          success: { set_flags: ['fx_stay'], text: '你們坐到天亮。', text_if: [{ requires: { flags: ['fx_b'] }, text: '她說這一次不用再數天。' }] },
        },
        { label: '離開', success: { set_flags: ['fx_go'], complete: 'good' } },
      ],
    },
    {
      id: 'p', title: '只有分支', kind: 'story', at: HOME,
      text_if: [{ requires: { flags: ['fx_a'] }, text: '只有這一句。' }],
      success: { set_flags: ['fx_done_p'] },
    },
  ],
  endings: [{ id: 'good', title: '好結局' }],
}

function rig(q: Rec = QUEST, flags: string[] = []): Game {
  const content = [SUPPORT, { id: 'ti_quests', content: { quest: [q] } } as unknown as ContentPack]
  const g = makeGame({ features: [STUBS, questFeature], content }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: q.id }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  for (const f of flags) g.state.flags[`story:${f}`] = true
  return g
}

const beat = (d: { timeline: Array<{ tag?: string; text: string }> }, tag: string): string => d.timeline.find((b) => b.tag === tag)?.text ?? ''

describe('0by text_if：任務點的分支（開視窗與 story 結算）', () => {
  it('旗標成立的段落接在 text 後面，不成立的不出現；flags、flags_none、flags_any 各一', () => {
    const d = openNode(rig(QUEST, ['fx_a']).k, rig(QUEST, ['fx_a']).state, 'fx_t', 's')
    expect(beat(d, OPEN_ACTION)).toBe('小叉在門口等你。她說昨天的事她記得。')
    const none = openNode(rig().k, rig().state, 'fx_t', 's')
    expect(beat(none, OPEN_ACTION)).toBe('小叉在門口等你。她說你好像第一次來。')
    const any = rig(QUEST, ['fx_c'])
    expect(beat(openNode(any.k, any.state, 'fx_t', 's'), OPEN_ACTION)).toBe('小叉在門口等你。她說你好像第一次來。她把外套披在椅背上。')
  })

  it('一段都不成立時 text 原樣（不多不少）；寫的順序就是讀的順序', () => {
    const g = rig(QUEST, ['fx_a', 'fx_b'])
    expect(beat(openNode(g.k, g.state, 'fx_t', 's'), OPEN_ACTION)).toBe('小叉在門口等你。她說昨天的事她記得。她把外套披在椅背上。')
    const plain = rig({ ...QUEST, nodes: [{ ...QUEST.nodes[0], text_if: [{ requires: { flags: ['fx_zz'] }, text: '不會出現。' }] }, QUEST.nodes[1]] })
    expect(beat(openNode(plain.k, plain.state, 'fx_t', 's'), OPEN_ACTION)).toBe('小叉在門口等你。')
  })

  it('story 點結算的摘要帶結果的分支（結果的 text_if 在結算前讀旗標）；寫正文的請求吃的就是這份摘要', () => {
    const yes = rig(QUEST, ['fx_a'])
    const d = openNode(yes.k, yes.state, 'fx_t', 's')
    expect(beat(d, NODE_TAG)).toBe('她點點頭。她又補了一句：「還好你回來了。」')
    expect(d.outcome.summary).toContain('小叉在門口等你。她說昨天的事她記得。')
    expect(d.outcome.summary).toContain('她又補了一句：「還好你回來了。」')
    const no = rig()
    expect(beat(openNode(no.k, no.state, 'fx_t', 's'), NODE_TAG)).toBe('她點點頭。')
  })

  it('這一步自己立的旗標不會讓它的分支成立（結算前讀狀態）', () => {
    const q: Rec = { ...QUEST, nodes: [{ id: 's', title: '開場', kind: 'story', at: HOME, text: '一句。', success: { set_flags: ['fx_self'], text: '結果。', text_if: [{ requires: { flags: ['fx_self'] }, text: '自己立的。' }], complete: 'good' } }] }
    const g = rig(q)
    expect(beat(openNode(g.k, g.state, 'fx_t', 's'), NODE_TAG)).toBe('結果。')
  })

  it('沒有 text 只有分支：成立時只讀分支；都不成立退回程式組的一句', () => {
    const g = rig(QUEST, ['fx_a'])
    expect(beat(openNode(g.k, g.state, 'fx_t', 'p'), OPEN_ACTION)).toBe('只有這一句。')
    const h = rig()
    expect(beat(openNode(h.k, h.state, 'fx_t', 'p'), OPEN_ACTION)).toBe('測試線：只有分支。')
  })
})

describe('0by text_if：視窗（windowView）與選項', () => {
  it('windowView 的 text 與選項的 text 都帶成立的分支；旗標變了視窗的字跟著變', () => {
    const g = rig()
    g.launch(QUEST_ACTIVITY, { quest: 'fx_t', node: 'c' })
    let w = windowView(g.k, g.state)!
    expect(w.options[0]).toMatchObject({ label: '陪她', text: '坐在她旁邊。' })
    g.state.flags['story:fx_a'] = true
    w = windowView(g.k, g.state)!
    expect(w.options[0]!.text).toBe('坐在她旁邊。她把頭靠過來。')
    expect(w.options[1]!.text).toBeUndefined()
  })

  it('選項的結果（success）的 text_if：選了之後結算的那一句帶分支', () => {
    for (const [flags, want] of [[[], '你們坐到天亮。'], [['fx_b'], '你們坐到天亮。她說這一次不用再數天。']] as const) {
      const g = rig(QUEST, [...flags])
      g.launch(QUEST_ACTIVITY, { quest: 'fx_t', node: 'c' })
      const d = actNode(g.k, g.state, '陪她')
      expect(beat(d, NODE_TAG)).toBe(want)
    }
  })

  it('story 點（沒有選項）的 windowView 也帶分支（用 launch 開不進視窗的 story 點，這裡直接改成 check 點驗）', () => {
    const q: Rec = { ...QUEST, nodes: [{ id: 'k', title: '檢定', kind: 'check', at: HOME, text: '門鎖著。', text_if: [{ requires: { flags: ['fx_a'] }, text: '你有鑰匙。' }], check: { attr: 'charm', skill: 'persuade', dc: 5 }, success: { complete: 'good' } }], endings: [{ id: 'good', title: '好結局' }] }
    const base = rig(q)
    base.launch(QUEST_ACTIVITY, { quest: 'fx_t', node: 'k' })
    expect(windowView(base.k, base.state)!.text).toBe('門鎖著。')
    base.state.flags['story:fx_a'] = true
    expect(windowView(base.k, base.state)!.text).toBe('門鎖著。你有鑰匙。')
  })
})

describe('0by text_if：載入檢查', () => {
  const problems = (nodeEdit: Rec): string[] => {
    const q: Rec = { ...QUEST, nodes: [{ ...QUEST.nodes[0], ...nodeEdit }, ...QUEST.nodes.slice(1)] }
    const g = rig()
    return questProblems(g.k, q as never, 'ready')
  }

  it('寫對的不報錯', () => {
    expect(problems({})).toEqual([])
  })

  it('不是陣列、不是物件、缺 requires、缺 text、多寫別的鍵、條件寫壞：每一種都點名欄位路徑', () => {
    expect(problems({ text_if: '她說' })).toEqual(['nodes[0].text_if：要是 [{ requires, text }]'])
    expect(problems({ text_if: ['x'] })).toEqual(['nodes[0].text_if[0]：要是 { requires, text }'])
    expect(problems({ text_if: [{ text: '一句。' }] }).join('｜')).toContain('nodes[0].text_if[0].requires：要寫條件')
    expect(problems({ text_if: [{ requires: { flags: ['fx_a'] } }] }).join('｜')).toContain('nodes[0].text_if[0].text：要是一句話')
    expect(problems({ text_if: [{ requires: { flags: ['fx_a'] }, text: '好。', when: {} }] }).join('｜')).toContain('nodes[0].text_if[0].when：不認得')
    expect(problems({ text_if: [{ requires: 'fx_a', text: '好。' }] }).join('｜')).toContain('nodes[0].text_if[0].requires')
  })

  it('選項與結果的 text_if 也查；結果寫壞的路徑帶 success', () => {
    const q: Rec = clone(QUEST)
    q.nodes[1].options[0].text_if = [{ text: '缺條件。' }]
    q.nodes[0].success.text_if = [{ requires: { flags: ['fx_a'] }, text: '' }]
    const g = rig()
    const p = questProblems(g.k, q as never, 'ready').join('｜')
    expect(p).toContain('nodes[1].options[0].text_if[0].requires')
    expect(p).toContain('nodes[0].success.text_if[0].text：要是一句話')
  })

  it('extra、結局的 reward、期限的 on_expire 不讀 text_if：寫了就報錯', () => {
    const q: Rec = clone(QUEST)
    q.nodes[0].extra = [{ set_flags: ['fx_e'], text: '反應。', text_if: [{ requires: { flags: ['fx_a'] }, text: '不會讀。' }] }]
    q.endings[0].reward = { text_if: [{ requires: { flags: ['fx_a'] }, text: '不會讀。' }] }
    const g = rig()
    const p = questProblems(g.k, q as never, 'ready')
    expect(p).toContain('nodes[0].extra[0].text_if：這裡不讀 text_if（只有任務點與選項的 success、fail、alt 讀）')
    expect(p).toContain('endings[0].reward.text_if：這裡不讀 text_if（只有任務點與選項的 success、fail、alt 讀）')
  })

  it('text_if 讀的旗標算「有人讀」：只在 text_if 裡讀的旗標，不被警告成「寫了沒有人讀」；讀了沒人寫的照樣警告', () => {
    const q: Rec = {
      ...QUEST,
      nodes: [
        { id: 'w', title: '寫', kind: 'story', at: HOME, success: { set_flags: ['fx_only'] } },
        { id: 'r', title: '讀', kind: 'story', at: HOME, requires: { flags: ['fx_only'] }, text: '字。', text_if: [{ requires: { flags: ['fx_only'] }, text: '只在分支裡讀。' }, { requires: { flags: ['fx_ghost'] }, text: '沒人寫。' }], success: { complete: 'good' } },
      ],
    }
    const g = rig(q)
    const warns = questWarnings(g.k).join('｜')
    expect(warns).not.toContain('寫了旗標 fx_only')
    expect(warns).toContain('讀了沒有任何地方寫得出來的旗標 fx_ghost')
  })
})

function clone<T>(x: T): T { return JSON.parse(JSON.stringify(x)) as T }

// ---- 組 2：正式包 ----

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
  leaveHome(g) // 0cg：開局人在家裡，先出門
  clearEvents(g)
  return g
}

/** 照玩家的路走到任務點：把線寫成進行中（繞過開頭的條件）、前往街區、走到標記、開任務點。回傳任務點的視窗。 */
function openFormal(g: Game, quest: string, node: string, block: string) {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
  if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); expect(r.status, r.reason).toBe('applied'); clearEvents(g) }
  g.launch(QUEST_ACTIVITY, { quest, node })
  return windowView(g.k, g.state)!
}

const setFlags = (g: Game, flags: string[]): void => { for (const f of flags) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true } }

describe('0by 正式世界：蘿莎 bq_rosa_1「糖」（0bl 報告三、1 的例子）', () => {
  const base = '蘿莎在三樓的窗邊替一個剛被客人打過的姐妹包紮完'
  it('結局是長輩們：讀到「今年大家都平安」，沒有妹妹線的那句', () => {
    const g = formalGame(7)
    g.state.time.hour = 21
    setFlags(g, ['fc_honey_end_elders'])
    const w = openFormal(g, 'bq_rosa', 'bq_rosa_1', 'b_kabuki42_mid_south')
    expect(w.text.startsWith(base)).toBe(true)
    expect(w.text).toContain('她說今年大家都平安，她覺得自己今天該笑。')
    expect(w.text).not.toContain('恩雅的事有了結果')
    expect(w.text).not.toContain('`')
  })

  it('結局是妹妹：讀到另一句；兩個都沒有：只有原本的敘事', () => {
    const g = formalGame(8)
    g.state.time.hour = 21
    setFlags(g, ['fc_honey_end_sister'])
    const w = openFormal(g, 'bq_rosa', 'bq_rosa_1', 'b_kabuki42_mid_south')
    expect(w.text).toContain('她說恩雅的事有了結果，她的肩膀終於可以放下來。')
    expect(w.text).not.toContain('今年大家都平安')
    const h = formalGame(9)
    h.state.time.hour = 21
    const v = openFormal(h, 'bq_rosa', 'bq_rosa_1', 'b_kabuki42_mid_south')
    expect(v.text).toBe('蘿莎在三樓的窗邊替一個剛被客人打過的姐妹包紮完，轉身要往你手裡塞糖，卻被你先把一顆糖放進她的手心。她愣了一下，說這個動作她的妹妹們從來沒有對她做過。')
  })
})

describe('0by 正式世界：flags_any 與 flags_none 的分支', () => {
  it('bq_ray_2：cp_ray_kept 或 cp_ray_his 任一個成立讀同一句（flags_any）', () => {
    const node = (FORMAL.content.quest!.find((q) => q.id === 'bq_ray')!.nodes as Rec[]).find((n) => n.id === 'bq_ray_2')!
    expect(node.text_if).toEqual([
      { requires: { flags: ['cp_ray_fixed'] }, text: '他的感覺沒有淡，他問你要不要上船。' },
      { requires: { flags_any: ['cp_ray_kept', 'cp_ray_his'] }, text: '他的感覺淡了，可是對你沒有，他說：「你是我唯一一個到第四個月還在的。」' },
    ])
  })

  it('bq_mara_1：有旗標讀一句，「沒有時」讀另一句（flags_none）；開任務點的那一拍實際讀到', () => {
    for (const [flags, yes, no] of [[['fx_mara_map_pc'], '那張圖現在有兩份', '圖在車隊手上就夠了'], [[], '圖在車隊手上就夠了', '那張圖現在有兩份']] as const) {
      const g = formalGame(11)
      const store = readStore(g.state)
      store.active.bq_mara = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
      g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
      g.state.time.hour = 21
      const blk = g.k.content.get('block', 'b_rustbelt_rose_station') as unknown as { district: string }
      g.state.location = { ...g.state.location, district: blk.district, block: 'b_rustbelt_rose_station' } as never
      setFlags(g, [...flags])
      const d = openNode(g.k, g.state, 'bq_mara', 'bq_mara_1')
      const text = beat(d, OPEN_ACTION)
      expect(text).toContain(yes)
      expect(text).not.toContain(no)
      expect(text.startsWith('營火邊只剩兩個人')).toBe(true)
    }
  })

  it('rg_tail 3（流竄 AI 的選擇點）：姐姐大人的結局旗標決定那三個晚上怎麼過', () => {
    const q = FORMAL.content.quest!.find((x) => x.id === 'rg_tail')!
    const n = (q.nodes as Rec[]).find((x) => x.id === '3')!
    expect(n.text_if.map((t: Rec) => t.requires)).toEqual([{ flags: ['rg_bigsis_end_schedule'] }, { flags_none: ['rg_bigsis_end_schedule'] }])
  })
})

describe('0by 正式世界的資料：text_if 的形狀', () => {
  const rows: Array<{ where: string; items: Rec[] }> = []
  for (const q of FORMAL.content.quest!) {
    for (const n of (q.nodes ?? []) as Rec[]) {
      if (n.text_if) rows.push({ where: `${q.id}.${n.id}`, items: n.text_if })
      for (const b of ['success', 'fail', 'alt']) if (n[b]?.text_if) rows.push({ where: `${q.id}.${n.id}.${b}`, items: n[b].text_if })
      for (const o of (n.options ?? []) as Rec[]) {
        if (o.text_if) rows.push({ where: `${q.id}.${n.id}.${o.label}`, items: o.text_if })
        for (const b of ['success', 'fail', 'alt']) if (o[b]?.text_if) rows.push({ where: `${q.id}.${n.id}.${o.label}.${b}`, items: o[b].text_if })
      }
    }
  }

  it('有分支的點共 67 個、115 段（盤點數字；改轉換器或設計書時要跟著改；0da 之後 22／45、0dp-3 加 23／46、0dp-7、0dp-5、0dp-5b 之後 35／64、0dp-6c 加 end_tape ④⑧⑨ 之後 38／71、0ja 母帶 ⑧ 加有／沒有 end_fest_arashi_secret 之後 38／73、0ja 畢業 ④ 加 hoko_message_carried 之後 38／74、0jb 加 fc_nora 3a、3b 之後 40／76、0me 加 org_oldport 4、fx_chihaya 2、fx_lu 4、cp_nana 3c、cp_rei 3a、cp_shiori 4 之後 46／86、fix-v016 S6 加「某人在隊上時」之後 59／102、v0.1.7 F7 fc_chrome 4b 之後 60／104、v0.1.7 F9 之後 67／115）', () => {
    expect(rows).toHaveLength(67)
    expect(rows.reduce((s, r) => s + r.items.length, 0)).toBe(115)
  })

  it('每一段只有 requires 與 text；text 是乾淨的敘事（沒有反引號、代號、設計用語）', () => {
    for (const r of rows) {
      for (const it of r.items) {
        expect(Object.keys(it).sort(), r.where).toEqual(['requires', 'text'])
        expect(Object.keys(it.requires).every((k) => ['flags', 'flags_any', 'flags_none', 'allies', 'all'].includes(k)), r.where).toBe(true)
        expect(it.text, r.where).not.toMatch(/`|[a-z]+_[a-z0-9_]+|DC|檢定|旗標|[+−]\s?\d/)
      }
    }
  })

  it('整個正式世界載入不報錯（strict 載入，含 text_if 的檢查）', () => {
    const g = formalGame(3)
    expect(g.k.content.has('quest', 'bq_rosa')).toBe(true)
  })
})

describe('0by 正式世界的轉換結果：玩家讀到的字沒有分支句的代號', () => {
  it('有 text_if 的點，text 裡不再留「有 … 時」的分支句，design_note 也不留已拆出的句子', () => {
    for (const q of FORMAL.content.quest!) {
      for (const n of (q.nodes ?? []) as Rec[]) {
        if (!n.text_if) continue
        expect(n.text ?? '', `${q.id}.${n.id}`).not.toMatch(/有\s*`/)
        expect(n.design_note ?? '', `${q.id}.${n.id}`).not.toContain(n.text_if[0].text)
      }
    }
  })

  it('cp_shiori 4a（0da）：DC 的加減進選項的 check.dc_if，節點的 DC 句與開場風向留在 design_note，台詞分支在「談條件」的失敗結果', () => {
    const q = FORMAL.content.quest!.find((x) => x.id === 'cp_shiori')!
    const n = (q.nodes as Rec[]).find((x) => x.id === '4a')!
    expect(n.text_if).toBeUndefined()
    expect(n.design_note).toContain('有 `cp_shiori_policy` 時 DC −3')
    expect(n.design_note).toContain('開場風向 −1')
    const deal = (n.options as Rec[]).find((o) => o.label === '談條件')!
    expect(deal.check.dc_if).toHaveLength(11)
    expect(deal.fail.text_if.map((t: Rec) => t.requires)).toEqual([{ flags: ['cp_shiori_onair'] }, { flags_none: ['cp_shiori_onair'] }])
  })
})
