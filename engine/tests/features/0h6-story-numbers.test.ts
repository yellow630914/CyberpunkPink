// 待修 0h6：任務點的 text 原樣當 <story> 給 AI，PROMPTS H4 禁止正文寫 DC。給 AI 前（narration.story、next）把 DC、級別、倍率拿掉；
// 玩家在視窗讀到的字、資料、存檔都不動。不變式 3080：任務的 narration.story 與開場的 next 沒有「DC 數字」「I～V 級」「×倍率」，視窗給玩家讀的字照舊。
// 這是 H4 對所有寫字任務一視同仁的規則，不是審核：只認三種記號，不看字的內容；玩家自己寫的背景與別的來源的 story 不經過它。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { questEntry } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { forStory } from '../../src/features/quest/prose'
import { nodeStoryOf } from '../../src/features/quest/run'
import { startStory } from '../../src/features/quest/triggers'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const DESIGN_NUMBER = /DC\s*[+＋\-−－]?\s*\d|(?<![A-Za-z])(?:IV|V|I{1,3})\s*級|×\s*\d/

function formalGame(seed: number, quests: Rec[] = []): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }, ...(quests.length ? [{ id: 'fake', content: { quest: quests } }] : [])] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({
    seed, setup: (state, k) => {
      const lim = creationLimits(k, state)
      const arr = [...lim.attrArray].sort((a, b) => b - a)
      const attrs = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
      const attrPick: CreationDraft['attrPick'] = {}
      attrs.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
      const attrBonus: CreationDraft['attrBonus'] = {}
      let free = lim.attrFree
      for (let i = 0; free > 0 && i < 60; i++) { const a = attrs[i % attrs.length]!; if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue; attrBonus[a] = (attrBonus[a] ?? 0) + 1; free-- }
      const o = k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
      const favor = o?.favor?.choose_one?.[0]
      return buildCreationReport(k, state, { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft)
    },
  })
  return g
}

/** 線寫成進行中（不走路；只問字） */
function activate(g: Game, ...quests: string[]): void {
  const store = readStore(g.state)
  for (const quest of quests) store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
}

describe('0h6 forStory：拿掉 DC、級別、倍率', () => {
  const cases: Array<[string, string]> = [
    ['表演 DC 13 也行，取較高的。', '表演 也行，取較高的。'],
    ['（調查 DC 10，在他房間的書桌抽屜）', '（調查，在他房間的書桌抽屜）'],
    ['縫縫不在隊上時修橋的 DC −4。', '縫縫不在隊上時修橋。'],
    ['交涉（魅力）DC 19。', '交涉（魅力）。'],
    ['（找人與回收的小委託，I 級）', '（找人與回收的小委託）'],
    ['拿來一把卡住的 I 級武器', '拿來一把卡住的武器'],
    ['（智慧手槍，IV 級；崑崙大樓在冠冕區，IV 級以內）', '（智慧手槍；崑崙大樓在冠冕區）'],
    ['（I 級，兩層）', '（兩層）'],
    ['訂閱的成長 ×1.5', '訂閱的成長'],
    ['（安裝費 ×0.4）；同樣的零件', '（安裝費）；同樣的零件'],
  ]
  for (const [from, to] of cases) it(`「${from}」→「${to}」`, () => expect(forStory(from)).toBe(to))

  it('沒有這三種記號的字逐字不變：世界裡的數字（錢、時間、人數、樓層）、英文字、「高級」「一級棒」', () => {
    for (const t of ['價錢 C$400，三點半在四號塔七樓碰面。', 'Box x2 and ADC 5 are not marks.', '高級餐廳的一級棒招牌，第二級台階。', '平常的一句話。', '']) expect(forStory(t)).toBe(t)
  })
})

describe('0h6 正式包：給 AI 的任務字沒有設計數字，玩家的視窗照舊', () => {
  // 0me、v0.1.7 F6／F7／F9 起，正式包的本文把 DC、級別與倍率都搬走了，找不到例子；濾掉記號的行為改用自己帶的一條線測。
  it('本文還寫著「DC、級、倍率」的任務（自帶的假任務）：開頭與任務點給 AI 的字都沒有，資料的原文照舊', () => {
    const text = '門後面有兩層（I 級，兩層），調查 DC 10 找得到，工錢 ×1.5。'
    const fake = { id: 'oth_tq_numbers', title: '測試', line: 'other', start: { kind: 'auto', text }, nodes: [{ id: '1', title: '門', kind: 'story', text, success: { complete: true } }] }
    const g = formalGame(4, [fake])
    expect(startStory(questEntry(g.k, 'oth_tq_numbers')!).join('\n')).not.toMatch(DESIGN_NUMBER)
    activate(g, 'oth_tq_numbers')
    const story = nodeStoryOf(g.k, g.state, 'oth_tq_numbers', '1').join('\n')
    expect(story).toContain('兩層')
    expect(story).not.toMatch(DESIGN_NUMBER)
    expect((g.k.content.get('quest', 'oth_tq_numbers') as unknown as Rec).nodes[0].text).toBe(text)
  })

  it('org_hive 開頭與第 1 點（I 級的小委託）：startStory 與 nodeStoryOf 都沒有「I 級」', () => {
    const g = formalGame(4)
    const entry = questEntry(g.k, 'org_hive')!
    expect(startStory(entry).join('\n')).not.toMatch(DESIGN_NUMBER)
    activate(g, 'org_hive')
    const story = nodeStoryOf(g.k, g.state, 'org_hive', '1').join('\n')
    expect(story).toContain('找回控制板')
    expect(story).not.toMatch(DESIGN_NUMBER)
  })

  it('整個正式包：每一條任務線的開頭與每一個任務點的 story 都沒有設計數字', () => {
    const g = formalGame(4)
    let asked = 0
    activate(g, ...FORMAL.content.quest!.map((e) => e.id as string))
    for (const e of FORMAL.content.quest!) {
      const entry = questEntry(g.k, e.id as string)
      if (!entry) continue
      expect(startStory(entry).join('\n'), `${e.id} 開頭`).not.toMatch(DESIGN_NUMBER)
      for (const n of (e.nodes ?? []) as Rec[]) {
        const story = nodeStoryOf(g.k, g.state, e.id as string, n.id as string)
        if (story.length > 0) asked++
        expect(story.join('\n'), `${e.id}/${n.id}`).not.toMatch(DESIGN_NUMBER)
      }
    }
    expect(asked, '大部分的任務點問得到 story（不是全都被擋成空的）').toBeGreaterThan(500)
  }, 120_000)
})
