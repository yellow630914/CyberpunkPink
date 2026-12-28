// v0.1.7 F5（dev/work/fix-v017-waves.md；B1、B2、決定 18）：世界書知道這場的對象與隊友。不變式 4834～4836
import { describe, expect, it } from 'vitest'
import type { Feature, LoreHit, LoreQuery } from '../../src'
import { answerLore, loreFeature } from '../../src/features/lore'
import { AUTO_BRIEF, autoBrief } from '../../src/features/lore/answer'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const E = (uid: number, o: { key?: string[]; sec?: string[]; name?: string; content?: string; order?: number; constant?: boolean; cpp?: Rec } = {}): Rec => ({
  id: `l${uid}`, uid, comment: o.name ?? `條目${uid}`, key: o.key ?? [], keysecondary: o.sec ?? [], content: o.content ?? `TEXT${uid}`, order: o.order ?? 100,
  constant: o.constant ?? false, disable: false, extensions: { cpp: { ...(o.cpp ?? {}) } },
})
const PEOPLE = [['a1', '安・貝爾'], ['a2', '白露'], ['a3', '陳石'], ['a4', '杜若']] as const
const setup = (entries: Rec[]) => {
  const { game } = makeGame({ features: [loreFeature], actors: PEOPLE.map(([id, name]) => makeActor({ id, name, role: 'npc' })), content: [{ id: 'f5', content: { lore_entry: entries as never } }] })
  const ask = (q: Partial<LoreQuery> = {}): LoreHit[] => answerLore(game.k, { state: game.state, task: 'narrate', target: 'narrate', adult: false, scan: '', budget: 6000, explain: true, ...q })
  return { game, ask }
}
const ROGUES: Feature = { id: 'f5_rogues', install: (k) => { k.content.defineKind({ kind: 'rogue_ai', owner: 'f5_rogues', validate: () => [] }) } }
const at = (hits: readonly LoreHit[], id: string) => hits.find((h) => h.id === id)
const sent = (hits: readonly LoreHit[]): string[] => hits.filter((h) => h.status === 'constant' || h.status === 'triggered').map((h) => h.id)
/** 第一段 200 字、合計超過 1,000 字的條目 */
const long = (mark: string): string => [`${mark}${'甲'.repeat(198)}。`, `${'乙'.repeat(499)}。`, `${'丙'.repeat(399)}。`].join('\n')
const first = (mark: string): string => long(mark).split('\n')[0]!

describe('不變式 4834：這場的對象一定進世界書、最先拿預算', () => {
  it('請求的字沒提到、短名、還差次關鍵字：對象的條目照樣送，全文', () => {
    const { ask } = setup([E(1, { key: ['安・貝爾', '安'], sec: ['診所'], content: long('A') })])
    expect(at(ask({ scan: '安點頭。' }), 'l1')!.status).toBe('idle')
    expect(at(ask({ scan: '安點頭。', cast: ['a1'] }), 'l1')).toMatchObject({ status: 'triggered', text: long('A') })
  })
  it('別的條目 order 在前、把 3,000 字用完：被擠掉的是別的，不是對象', () => {
    const { ask } = setup([E(1, { key: ['門'], order: 1, content: '字'.repeat(1500) }), E(2, { key: ['窗'], order: 2, content: '字'.repeat(1400) }), E(3, { key: ['安・貝爾'], order: 200, content: long('A') })])
    expect(sent(ask({ scan: '門 窗 安・貝爾' }))).not.toContain('l3')
    const hits = ask({ scan: '門 窗 安・貝爾', cast: ['a1'] })
    expect(at(hits, 'l3')).toMatchObject({ status: 'triggered', text: long('A') })
    expect(at(hits, 'l2')!.status).toBe('over_budget')
  })
  it('四位對象、全文合計放不下：照給的順序，前面的先給全文，後面的至少是短版，一位都不少', () => {
    const { ask } = setup(PEOPLE.map(([, name], i) => E(i + 1, { key: [name], content: long(`${i}`) })))
    const hits = ask({ cast: ['a3', 'a1', 'a4', 'a2'] })
    expect(sent(hits)).toEqual(['l3', 'l1', 'l4', 'l2'])
    expect(at(hits, 'l3')!.text).toBe(long('2'))
    expect(at(hits, 'l2')!.text.startsWith(first('1'))).toBe(true)
    expect(hits.reduce((n, h) => n + h.text.length, 0)).toBeLessThanOrEqual(3000)
  })
  it('流竄 AI 是對象時也一樣（資料裡的 id，不是角色）', () => {
    const { game } = makeGame({ features: [loreFeature, ROGUES], content: [{ id: 'f5r', content: { lore_entry: [E(1, { key: ['算盤'], content: '算盤的事' })], rogue_ai: [{ id: 'ra1', name: '算盤' }] } as never }] })
    const q = { state: game.state, task: 'narrate', target: 'narrate', adult: false, scan: '', budget: 6000, explain: true }
    expect(at(answerLore(game.k, q), 'l1')!.status).toBe('idle')
    expect(at(answerLore(game.k, { ...q, cast: ['ra1'] }), 'l1')).toMatchObject({ status: 'triggered', text: '算盤的事' })
  })
  it('出現條件、停用、成人的判斷照舊在前面：是對象也不送', () => {
    const { ask } = setup([E(1, { key: ['安・貝爾'], cpp: { gate: { flags: ['never_set'] } } }), E(2, { key: ['安・貝爾'], cpp: { adult: true } }), E(3, { key: ['安・貝爾'], cpp: { mode: 'off' } })])
    const hits = ask({ cast: ['a1'] })
    expect(['l1', 'l2', 'l3'].map((id) => at(hits, id)!.status)).toEqual(['gated', 'adult', 'off'])
  })
  it('只是提到他的條目（關鍵字含他的名字、標題不是他）不算他的條目', () => {
    const { ask } = setup([E(1, { name: '市警', key: ['市警', '安・貝爾'], content: long('P') })])
    expect(at(ask({ cast: ['a1'] }), 'l1')!.status).toBe('idle')
    expect(at(ask({ scan: '安・貝爾', cast: ['a2'] }), 'l1')).toMatchObject({ status: 'triggered', text: long('P') })
  })
})

describe('不變式 4835：不是對象的人送短版', () => {
  it('隊友不必提到名字也有，送第一段；隊友這場就是對象時送全文', () => {
    const { ask } = setup([E(1, { key: ['安・貝爾'], content: long('A') })])
    expect(at(ask({ mates: ['a1'] }), 'l1')).toMatchObject({ status: 'triggered', text: first('A') })
    expect(at(ask({ cast: ['a1'], mates: ['a1'] }), 'l1')!.text).toBe(long('A'))
  })
  it('只被提到名字的人送第一段；不是人物的條目照舊全文；條目自己寫的短版優先', () => {
    const { ask } = setup([E(1, { key: ['安・貝爾'], content: long('A') }), E(2, { key: ['門'], content: long('D') }), E(3, { key: ['白露'], content: long('B'), cpp: { brief: '寫好的短版' } })])
    const hits = ask({ scan: '門 安・貝爾 白露' })
    expect(['l1', 'l2', 'l3'].map((id) => at(hits, id)!.text)).toEqual([first('A'), long('D'), '寫好的短版'])
  })
  it('自動短版：本來就短的整條；第一段只有標題時接下一段；太長截在句尾；字原樣', () => {
    expect(autoBrief('短短一條。\n第二段。')).toBe('短短一條。\n第二段。')
    expect(autoBrief(`標題\n${'甲'.repeat(200)}。\n${'乙'.repeat(300)}。`)).toBe(`標題\n${'甲'.repeat(200)}。`)
    const cut = autoBrief(`${'甲'.repeat(299)}。${'乙'.repeat(299)}。`)
    expect(cut).toBe(`${'甲'.repeat(299)}。`)
    expect(autoBrief('甲'.repeat(900))).toHaveLength(AUTO_BRIEF)
  })
})

describe('不變式 4836：送過但這一次沒提到的人物排最後，其他送過的照舊留在前面', () => {
  const entries = [E(1, { key: ['白露'], order: 1, content: '字'.repeat(300) }), E(2, { key: ['門'], order: 1, content: '字'.repeat(300) }), E(3, { key: ['安・貝爾'], order: 200, content: long('A') }), E(4, { key: ['窗'], order: 300, content: '字'.repeat(1700) })]
  it('換了對象：先前那位讓出位置給對象與新提到的；送過的地方條目不動（請求的前段不變）', () => {
    const hits = setup(entries).ask({ scan: '窗', cast: ['a1'], keep: ['l1', 'l2'] })
    expect(sent(hits)).toEqual(['l3', 'l2'])
    expect([at(hits, 'l4')!.status, at(hits, 'l1')!.status]).toEqual(['over_budget', 'over_budget'])
    const roomy = setup([entries[0]!, entries[1]!, entries[2]!, E(4, { key: ['窗'], order: 300, content: '字'.repeat(1400) })]).ask({ scan: '窗', cast: ['a1'], keep: ['l1', 'l2'] })
    expect(sent(roomy)).toEqual(['l3', 'l2', 'l4'])
    expect(at(roomy, 'l1')!.status).toBe('over_budget')
  })
  it('預算夠時留著，不拿掉', () => {
    expect(sent(setup(entries.slice(0, 3)).ask({ cast: ['a1'], keep: ['l1', 'l2'] }))).toEqual(['l3', 'l2', 'l1'])
  })
})
