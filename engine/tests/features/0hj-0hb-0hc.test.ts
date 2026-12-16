// 驗收測試：dev/work/0hj-0hb-0hc.md。不變式 3085。
//   0hj 同名衣服按「實例」算：背包裡有兩條一樣的褲子，夥伴穿一條，主角照樣能穿另一條；只有一條才說「現在在誰身上」；
//   0hb 「任務：代班」（org_pleasure 3c）不再直接給「拿到記憶卡」：要打工遇到編輯、接待成功才給；事件的選項照打工選的做法出現；
//   0hc 出身的中間人從開場就認識（名冊的 originRosterDrafts 補 meet）。
// 跑法：npx vitest run tests/features/0hj-0hb-0hc.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { equip, equipBlock, gearFeature, gearOf } from '../../src/features/gear'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

// ---- 0hj ----

const PACK: ContentPack = {
  id: 'hj',
  content: {
    item: [
      { id: 'wear_pants', name: '灰西裝窄管褲', category: 'clothing', desc: '下身衣物。', grade: 1, price: 190, legal: 'free', size: 1, style: { tag: 'corporate', value: 1 }, covers: ['lower'], exposure: 0 },
      { id: 'acc_ring', name: '銀戒', category: 'accessory', desc: '戒指。', grade: 1, price: 50, legal: 'free', size: 1, tags: ['acc:ring'] },
    ] as never,
  },
}
const setup = (qty: number, extra: Array<{ id: string; qty: number }> = []) => {
  const g = makeGame({
    features: [characterFeature, gearFeature], content: [PACK], pc: {},
    patch: { inventory: [{ id: 'wear_pants', qty }, ...extra] },
  }).game
  const pc = g.state.pc!
  g.state.actors.ray = { ...structuredClone(g.state.actors[pc]!), id: 'ray', name: '雷', gender: 'male', role: 'companion', ext: { gear: { worn: { lower: 'wear_pants' } } } } as never
  g.state.party.push('ray')
  return { g, pc }
}

describe('0hj 同名衣服按實例算', () => {
  it('兩條一樣的褲子，雷穿一條：主角照樣能穿另一條', () => {
    const { g, pc } = setup(2)
    expect(gearOf(g.state, 'ray').worn.lower).toBe('wear_pants')
    expect(equipBlock(g.k, g.state, pc, 'wear_pants')).toBeNull()
    g.commit(equip(g.k, g.state, pc, 'wear_pants'))
    expect(gearOf(g.state, pc).worn.lower).toBe('wear_pants')
  })

  it('只有一條，雷穿著：主角被擋，原因寫是誰（雷是男的寫「他」）', () => {
    const { g, pc } = setup(1)
    expect(equipBlock(g.k, g.state, pc, 'wear_pants')).toBe('灰西裝窄管褲現在在雷身上，要先請他卸下。')
  })

  it('性別是女的寫「她」；沒寫性別寫「他」（引擎固定字，不影響 AI 正文）', () => {
    const { g, pc } = setup(1)
    g.state.actors.ray!.gender = 'female' as never
    expect(equipBlock(g.k, g.state, pc, 'wear_pants')).toContain('請她卸下')
  })

  it('替夥伴穿：日誌那一句前面寫是誰', () => {
    const { g } = setup(2)
    g.state.actors.ray!.ext = { gear: {} } as never
    const d = equip(g.k, g.state, 'ray', 'wear_pants')
    expect(d.outcome.summary).toMatch(/^雷：穿上/)
  })

  it('兩個一樣的飾品，雷戴一個：主角能戴另一個；只有一個就擋', () => {
    const { g, pc } = setup(1, [{ id: 'acc_ring', qty: 2 }])
    g.state.actors.ray!.ext = { gear: { acc: { any1: 'acc_ring' } } } as never
    expect(equipBlock(g.k, g.state, pc, 'acc_ring')).toBeNull()
    g.state.inventory.find((s) => s.id === 'acc_ring')!.qty = 1
    expect(equipBlock(g.k, g.state, pc, 'acc_ring')).not.toBeNull()
  })
})

// ---- 0hb、0hc：正式包 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function newFormal(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
}
function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

describe('0hb 代班：資料', () => {
  const q = FORMAL.content.quest!.find((x) => x.id === 'org_pleasure')!
  const node = (id: string) => q.nodes.find((x: any) => x.id === id)
  const ev = FORMAL.content.event!.find((x) => x.id === 'ev_q_org_pleasure_editor')!
  const flagsOf = (list: any[] | undefined) => (list ?? []).filter((e) => e.kind === 'flag').map((e) => e.key)

  it('3c 不再直接給 org_pleasure_got（還沒打工就不能交）', () => {
    expect(flagsOf(node('3c').success?.effects ?? node('3c').effects)).not.toContain('story:org_pleasure_got')
    // 0jn：3c 只是「等」旗標（wait_for），它自己不立旗標
    expect(JSON.stringify({ ...node('3c'), wait_for: undefined, design_note: undefined })).not.toContain('org_pleasure_got')
  })

  it('編輯事件：兩個選項各看打工的做法（chip／awake），成功才給 org_pleasure_got，失敗重新排進去', () => {
    const [o1, o2] = ev.options
    const needs = (o: any) => (Array.isArray(o.need) ? o.need : [o.need]).filter(Boolean)
    expect(needs(o1)).toEqual(expect.arrayContaining([{ kind: 'shift_mode', job: 'jb_hanmu_doll', mode: 'chip' }]))
    expect(needs(o2)).toEqual([{ kind: 'shift_mode', job: 'jb_hanmu_doll', mode: 'awake' }])
    for (const o of [o1, o2]) {
      expect(flagsOf(o.outcomes.success)).toContain('story:org_pleasure_got')
      // 0iw-A：失敗那一筆帶給玩家看的一句話（event_seed.text；dev/work/0iw-a.md 第 2 節）
      // 0js-A：先 meet（編輯留下來），再把自己和 $a 一起排回去（下一班是同一位）
      expect(o.outcomes.fail).toEqual([{ kind: 'meet', npc: '$a' }, { kind: 'event_seed', id: 'ev_q_org_pleasure_editor', tokens: { a: '$a' }, text: '這一班沒談出結果，下一班那位編輯還會再來。' }])
    }
  })

  it('3e 做完的字提醒下一步在家裡', () => {
    expect(JSON.stringify(node('3e'))).toMatch(/回.{0,6}(家|隔間)/)
  })
})

describe('0hb 條件 shift_mode', () => {
  it('登錄了，且看上一次打工選的做法', () => {
    const g = newFormal()
    g.newGame({ seed: 20261121, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'pleasure')) })
    const test = (job: string, mode: string) => g.k.conditions.test({ kind: 'shift_mode', job, mode } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    // 沒打過工：不成立
    expect(test('jb_hanmu_doll', 'awake')).toBeFalsy()
    const w = ((g.state.ext as any).work ??= { jobs: {} })
    w.jobs.jb_hanmu_doll = { ...(w.jobs.jb_hanmu_doll ?? {}), last: { mode: 'awake', hours: 2, degree: null, amount: 0, pay: 'cred', stage: 0, at: 0 } }
    expect(test('jb_hanmu_doll', 'awake')).toBeTruthy()
    expect(test('jb_hanmu_doll', 'chip')).toBeFalsy()
  })
})

describe('0hc 出身的中間人從開場就認識', () => {
  it('歡場出身：中間人是已存在的角色（不是「還不認識」）', () => {
    const g = newFormal()
    g.newGame({ seed: 20261121, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'pleasure')) })
    const origin = (g.state.actors[g.state.pc!]!.ext as any).origin
    const fixer = g.k.content.get<{ id: string; npc?: string }>('fixer', origin.fixer)
    expect(fixer?.npc).toBeTruthy()
    expect(g.state.actors[fixer!.npc!], '中間人已是角色').toBeTruthy()
  })
})
