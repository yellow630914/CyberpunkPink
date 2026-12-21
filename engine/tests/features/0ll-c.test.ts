// 0ll-C（r46 回報：結果小窗與文字）的引擎那一半：正式包上的驗收。
// ① 計程車表：人站的那一站標 here（不報價）；② 委託標題的地點跟著簡報寫的那一個（護送寫區名、用 {place} 的寫副本地圖）；
// ③ 判定的 pronoun 規則：提到主角一律寫「你」（r46 錯 14）；④ 談判與近況的 <cast>／<person> 帶代名詞（r44 錯 7）；⑤ 空手提示不寫第幾步。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { generate } from '../../src/features/fixer'
import type { FixerEntry } from '../../src/features/fixer'
import { stationsOf, transitView } from '../../src/features/transit'
import { JUDGE_PRONOUN_RULE } from '../../src/shell/ai/freeAction'

vi.setConfig({ testTimeout: 280_000 })
type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const readJson = (rel: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/prompts/${rel}`, import.meta.url)), 'utf8')) as Rec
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
  return g
}

describe('0ll-C ①：計程車表標出人現在站的那一站（here）', () => {
  it('站在車站的設施格上：那一站 here、其餘不是；不在站上：沒有 here', () => {
    const g = formalGame(3)
    expect(transitView(g.k, g.state).taxi.destinations.some((d) => d.here)).toBe(false)
    const st = stationsOf(g.k).find((s) => s.name === '冠冕中央')!
    g.state.location = { ...g.state.location, district: 'crown', block: st.block, facility: st.at } as never
    const d = transitView(g.k, g.state).taxi.destinations
    expect(d.filter((x) => x.here).map((x) => x.name)).toEqual(['冠冕中央'])
    const here = d.find((x) => x.here)!
    expect(here.reason).toContain('已經在')
    expect(d.filter((x) => !x.here).length).toBe(d.length - 1)
  })
})

describe('0ll-C ②：委託標題的地點跟著簡報', () => {
  it('護送（簡報講 {district}）：標題寫區名，不寫副本地圖的名字；簡報也講同一個區', () => {
    const g = formalGame(3)
    const fixer = g.k.content.get<FixerEntry>('fixer', 'fx_chihaya')!
    const districtName = String((g.k.content.get('district', 'sakuramachi') as Rec).name)
    let n = 0
    for (let i = 0; i < 12 && n < 4; i++) {
      const o = generate(g.k, g.state, { fixer, seed: `0ll-c/escort/${i}`, type: 'ct_type_escort' })
      if (!o) continue
      n++
      expect(o.title).toBe(`護送・${districtName}`)
      expect(o.brief).toContain(districtName)
      expect(o.commission.name).toBe(o.title)
    }
    expect(n).toBeGreaterThan(0)
  })
  it('簡報用 {place} 的類型（奪取）：標題照舊寫副本地圖那一處，簡報也講它', () => {
    const g = formalGame(3)
    const fixer = g.k.content.get<FixerEntry>('fixer', 'fx_kuga')!
    let n = 0
    for (let i = 0; i < 12 && n < 3; i++) {
      const o = generate(g.k, g.state, { fixer, seed: `0ll-c/seize/${i}`, type: 'ct_type_seize' })
      if (!o) continue
      n++
      expect(o.title).toBe(`奪取（實體）・${o.commission.place}`)
      expect(o.brief).toContain(String(o.commission.place))
    }
    expect(n).toBeGreaterThan(0)
  })
})

describe('0ll-C ③：判定的 pronoun 規則 —— 提到主角一律寫「你」', () => {
  it('程式的退路文字與 judge.json 一字不差，寫明視角是第二人稱、寫「你」', () => {
    expect(readJson('tasks/judge.json').sections.pronoun).toBe(JUDGE_PRONOUN_RULE)
    expect(JUDGE_PRONOUN_RULE).toContain('第二人稱')
    expect(JUDGE_PRONOUN_RULE).toContain('提到主角一律寫「你」')
    expect(JUDGE_PRONOUN_RULE).not.toContain('提到主角時用它')
  })
})

describe('0ll-C ④：談判與近況的人物行帶代名詞，規則叫 AI 照它寫', () => {
  it('npc_act 的 <cast>：小麥（女）寫「代名詞：她」；任務的規則與 npc_news 都有照代名詞寫的那一條，沒有「你扮演他」', () => {
    const g = formalGame(3)
    const def = g.k.forms.get('npc_act')!
    const inp = def.input(g.state, { npc: 'npc_xiaomai' }) as { sections: Array<[string, string]> }
    const cast = inp.sections.find(([t]) => t === 'cast')![1]
    expect(cast).toContain('代名詞：她')
    for (const f of ['npc_act', 'npc_news']) {
      const j = readJson(`tasks/${f}.json`)
      const all = JSON.stringify(j.sections)
      expect(all, f).toContain('括號裡的代名詞（她或他）')
      expect(all, f).not.toContain('你扮演他')
    }
  })
})

describe('0ll-C ⑤：建角空手提示不寫第幾步', () => {
  it('正式包建角：身上沒武器的提示指名「錢與裝備」，沒有「第 9 步」', async () => {
    const { noWeaponCreationNote } = await import('../../src/features/gear')
    const g = formalGame(3)
    const t = noWeaponCreationNote(g.k, 250)
    expect(t).toContain('錢與裝備')
    expect(t).not.toMatch(/第 ?9 ?步/)
  })
})
