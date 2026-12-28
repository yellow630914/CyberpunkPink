// v0.1.8 S4（dev/work/fix-v018-waves.md；SD-9 重驗 B 組）：設計師的戰鬥。
//   foes 可以寫等級（現實與內海同一個檢查），開戰照寫的算；設計師組裝時，那一區比敵人的範圍低就寫那一區的等級；敵人清單寫勢力；combat 那一句寫明打輸先接敵方自己的戰敗事件。

import { describe, expect, it, vi } from 'vitest'
import { Game, buildView, clone, sectionOf } from '../../src'
import { allFeatures } from '../../src/features'
import { actNode } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { startBattle } from '../../src/core/battle/step'
import { battleSetupWithOrigin } from '../../src/core/action/coreActivities'
import { assembleQuest, designerCatalog } from '../../src/studio'
import { seriesCatalog } from '../../src/studio/designer/series/catalog'
import { QUEST_DESIGNER_RULES } from '../../src/shell/ai/questDesigner'
import type { DesignerNode, DesignerOutline, DesignerSettings } from '../../src/shell/ai/questDesigner'
import { makeGame } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { byId, listOf, nodes as walk, packContent, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 200_000 })

const view = buildView({ builtin: [RULES_PACK, { id: 'base', content: packContent() }] as never, packs: [] } as never)
const SET: DesignerSettings = { request: '寫一條任務。', prefix: 'oth', districts: ['oldport'], people: [], tags: [] }
const catalog = (districts: string[]) => designerCatalog(view, { ...SET, districts })
const blockIn = (district: string): string => listOf('block').find((b) => b.district === district)!.id as string

const NO_CHECK = { attr: '', skill: '', dc: 0 }
const at = (where: '' | 'block' | 'site' | 'npc', id: string) => ({ where, id, facility: '', floor: 0 })
/** 一條兩點的線：第一點是戰鬥、第二點的選項也有戰鬥，地點照給的。 */
function quest(districts: string[], place: ReturnType<typeof at>, foes: Array<{ en: string; n: number }>, withCatalog = true): Rec {
  const outline: DesignerOutline = {
    title: '碼頭', summary: '', slug: 'dock', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '' },
    beats: [{ key: 'a', title: '打', kind: 'combat', at: place, who: [], after: [], gist: '' }, { key: 'b', title: '選', kind: 'choice', at: place, who: [], after: ['a'], gist: '' }],
    endings: [{ key: 'ok', title: '完', summary: '', failed: false }],
  }
  const fight = { foes, defeat: '' }, none = { foes: [], defeat: '' }
  const side = { text: '', success: '贏了。', fail: '', ends: '', fail_ends: '' }
  const nodes: DesignerNode[] = [
    { key: 'a', check: NO_CHECK, fight, options: [], ...side },
    { key: 'b', check: NO_CHECK, fight: none, options: [{ label: '動手', check: NO_CHECK, fight, ...side }, { label: '算了', check: NO_CHECK, fight: none, ...side }], ...side, success: '' },
  ]
  return assembleQuest({ settings: { ...SET, districts }, outline, nodes, rewards: [], ...(withCatalog ? { catalog: catalog(districts) } : {}) }, new Set()) as Rec
}
const foesOf = (q: Rec): Rec[][] => [q.nodes[0].combat.foes, q.nodes[1].options[0].combat.foes]
const lowOf = (id: string): number => { const e = byId('enemy').get(id)!; return Math.min(...((e.grades ?? byId('enemy').get(e.base as string)!.grades) as number[])) }

describe('不變式 5008：設計師的任務，敵人不比那一區難', () => {
  const MIN2 = { en: 'en_rouge_collector', n: 3 }, FROM1 = { en: 'en_drone_patrol', n: 1 }
  it('I 級區挑到 II～III 級的寫 grade 1（任務點與選項都寫），範圍含 I 級的不寫；照街區、要地的區；不指定地方照選的區', () => {
    const want = [{ ...MIN2, grade: 1 }, FROM1]
    for (const place of [at('block', blockIn('oldport')), at('site', listOf('site').find((s) => s.district === 'oldport')!.id as string), at('', ''), at('npc', 'npc_x')]) {
      expect(foesOf(quest(['oldport'], place, [MIN2, FROM1])), place.where).toEqual([want, want])
    }
  })
  it('選了兩區：I 級區的街區寫 1，II 級區的不寫；不知道在哪裡的照高的那一區', () => {
    const both = ['oldport', 'kabuki42']
    expect(foesOf(quest(both, at('block', blockIn('oldport')), [MIN2]))[0]).toEqual([{ ...MIN2, grade: 1 }])
    expect(foesOf(quest(both, at('block', blockIn('kabuki42')), [MIN2]))[0]).toEqual([MIN2])
    expect(foesOf(quest(both, at('', ''), [MIN2]))[0]).toEqual([MIN2])
  })
  it('沒給目錄照舊不寫；每一區的清單每一位，組出來的等級都不超過那一區', () => {
    expect(foesOf(quest(['oldport'], at('', ''), [MIN2], false))[0]).toEqual([MIN2])
    for (const d of listOf('district')) {
      const list = catalog([d.id as string]).enemies
      const rows = foesOf(quest([d.id as string], at('', ''), list.map((e) => ({ en: e.id, n: 1 }))))[0]!
      for (const f of rows) expect(f.grade ?? lowOf(f.en as string), `${d.id} ${f.en}`).toBeLessThanOrEqual(d.grade as number)
    }
  })
})

describe('不變式 5009：任務點的 foes 寫了等級，開戰照寫的算；沒寫照舊', () => {
  /** 開這一場，回敵人的 [id, 等級]。 */
  function open(node: Rec): Array<[string, number]> {
    const content = structuredClone(packContent()) as Record<string, Rec[]>
    content.quest = [{
      id: 'oth_s4', title: '測試', summary: '', line: 'other', start: { kind: 'auto' }, nodes: [{ id: '1', title: '打', success: { complete: 'ok' }, ...node }], endings: [{ id: 'ok', title: '完' }],
    }]
    for (const kind of ['lore_entry', 'guide']) delete content[kind]
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, ai: { ai: 0 } } as never)
    const st = clone(packGame(1).state)
    st.location = { district: 'oldport' } as never
    g.k.changes.applyAll(st, [
      { op: 'actor.ext', id: 'pc', key: 'cyber', value: { pieces: [{ uid: 'D1', bp: 'cyb_starter_deck_100', kind_of: 'blueprint', slot: 'brain', sink: 0, at: 0, parts: {} }] } },
      { op: 'item', id: 'cs_starter_pistol_1', qty: 1 }, { op: 'actor.ext', id: 'pc', key: 'deck', value: { slots: ['cs_starter_pistol_1'] } },
    ] as never)
    const s = readStore(st)
    s.active.oth_s4 = { since: 0, via: 'auto', nodes: { 1: 'open' }, picks: {}, clocks: {}, picked: {} } as never
    s.window = { quest: 'oth_s4', node: '1', step: 'open' } as never
    g.k.changes.applyAll(st, [storeChange(s)])
    const l = actNode(g.k, st).launch!.find((x) => x.kind === 'battle')!
    g.k.changes.applyAll(st, startBattle(g.k, st, battleSetupWithOrigin(l.setup as never, l.origin as never)).changes)
    return Object.values(st.battle!.units).filter((u) => u.side === 'foe').map((u) => [u.enemy as string, u.grade as number])
  }
  it('現實：II～III 級的雜兵寫 grade 1 照 I 級，沒寫照 II 級；一場裡各算各的，蓋過整場的 grade', () => {
    const foes = [{ en: 'en_rouge_collector', grade: 1, n: 2 }, { en: 'en_rouge_collector' }]
    expect(open({ kind: 'combat', combat: { foes } })).toEqual([['en_rouge_collector', 1], ['en_rouge_collector', 1], ['en_rouge_collector', 2]])
    expect(open({ kind: 'combat', combat: { foes, grade: 3 } }).map((x) => x[1])).toEqual([1, 1, 3])
  })
  it('內海：照人數縮減之後，留下的那一個帶著自己的等級', () => {
    expect(open({ kind: 'netfight', netfight: { foes: [{ en: 'en_lace_pink_maid', n: 2 }, { en: 'en_lace_pink_steward', grade: 1 }] } })).toEqual([['en_lace_pink_steward', 1]])
  })
  it('正式包的任務一筆都沒有寫（內建任務的等級不變）', () => {
    const fights = [...walk(listOf('quest'))].flatMap((x) => [x.combat, x.netfight]).filter((x) => x?.foes) as Rec[]
    expect(fights.length).toBeGreaterThan(100)
    expect(fights.flatMap((x) => x.foes as Rec[]).filter((f) => f.grade !== undefined)).toEqual([])
  })
})

describe('不變式 5010：設計師看得到敵人是誰的人，也知道打輸先接什麼', () => {
  it('敵人清單寫勢力的名字，沒有勢力的不寫；系列用同一份', () => {
    const note = (id: string) => catalog(['oldport']).enemies.find((e) => e.id === id)?.note
    expect(note('en_rouge_collector')).toBe('雜兵，II～III 級，胭脂堂')
    expect(note('en_drone_patrol')).toBe('雜兵，I～III 級')
    expect(seriesCatalog(view, { request: '寫一個系列。', districts: ['oldport'], person: '', quests: 1, events: 1, tags: [] }).enemies).toEqual(catalog(['oldport']).enemies)
  })
  it('請求裡：清單的一行帶勢力，組名帶人數的參考；combat 那一句寫打輸會先接敵方自己的戰敗事件、失敗只寫事情沒辦成', () => {
    const { game } = makeGame({ promptDefaults: PROMPT_DEFAULTS })
    const outline = { title: '', summary: '', slug: 'x', start: { kind: 'auto', npc: '', block: '', facility: '', district: '', text: '' }, beats: [], endings: [] }
    const p = game.prompts.preview('quest_designer', { stage: 'nodes', settings: SET, catalog: catalog(['oldport']), outline, keys: [] } as never, {})
    const user = sectionOf(p.request, 'catalog')!
    expect(user).toContain('en_rouge_collector 收數的（雜兵，II～III 級，胭脂堂）')
    expect(user).toContain('敵人（一個人打同級的雜兵：1 個幾乎都贏，2 個有贏有輸，3 個多半會輸）：\n')
    expect(user).not.toContain('"grade"')
    const rule = QUEST_DESIGNER_RULES.nodes.find((x) => x.startsWith('6. combat'))!
    expect(rule).toContain('打輸會先接敵方自己的戰敗事件，fail 只寫事情沒辦成。')
    expect(p.composed.blocks.map((b: Rec) => b.text).join('\n')).toContain(rule)
  })
})

