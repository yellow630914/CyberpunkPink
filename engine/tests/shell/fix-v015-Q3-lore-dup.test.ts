// r53 丁（dev/work/fix-v015.md Q3；請求 0066、0022）：同一個地方的「樣子」在 <place> 與同名的 <lore> 各寫一次。整行逐字相同的只留地點那一份，不少任何資訊。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { loreBlock, pickScene } from '../../src/shell/ai/scene'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const NARRATE = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/prompts/tasks/narrate.json', import.meta.url)), 'utf8')) as Rec
const { game: g } = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never })
const HIVE = C.district!.find((d) => d.name === '蜂巢')!
const pick = (where: Rec[], lore: Rec[]) =>
  pickScene({ k: g.k, state: g.state, task: 'narrate', target: 'narrate', adult: false, recipe: NARRATE.recipe, tune: {}, who: [], where, lore, sticky: false } as never).items
const text = (items: Rec[], kind: string): string => items.filter((i) => i.kind === kind).map((i) => i.text).join('\n\n')

describe('同名的地點與世界書', () => {
  const entry = C.lore_entry!.find((e) => e.name === '蜂巢')!
  const hit = { id: entry.id, name: entry.name, text: entry.content, status: 'triggered' }
  const look = `樣子：${HIVE.look}`

  it('樣子只出現一次（在 <place>）；世界書其餘每一行照舊、順序不變；兩塊合起來沒有少任何一行', () => {
    expect(entry.content.split('\n')).toContain(look)
    const items = pick([{ kind: 'district', id: HIVE.id }], [hit])
    const place = text(items, 'place'), lore = text(items, 'lore')
    expect(place).toContain(look)
    expect(`${place}\n${lore}`.split(look)).toHaveLength(2)
    expect(lore).toBe(loreBlock({ name: '蜂巢', text: entry.content.split('\n').filter((l: string) => l !== look).join('\n') }))
    for (const l of (entry.content as string).split('\n')) expect(`${place}\n${lore}`).toContain(l)
  })
  it('請求裡沒有那個地點、地點的名字不同：世界書一字不動', () => {
    expect(text(pick([{ kind: 'nope', id: 'x' }], [hit]), 'lore')).toBe(loreBlock(hit as never))
    expect(text(pick([{ kind: 'district', id: HIVE.id }], [{ ...hit, name: '別的地方' }]), 'lore')).toBe(loreBlock({ name: '別的地方', text: entry.content }))
  })
  it('只差幾個字的行不算重複；整筆都重複就不放那一塊', () => {
    const some = pick([{ kind: 'district', id: HIVE.id }], [{ ...hit, text: `${look}\n${look}又一句。` }])
    expect(text(some, 'lore')).toBe(loreBlock({ name: '蜂巢', text: `${look}又一句。` }))
    expect(pick([{ kind: 'district', id: HIVE.id }], [{ ...hit, text: look }]).some((i) => i.kind === 'lore')).toBe(false)
  })
})
