// 待修 0gp（dev/work/0gp-prose-leftovers.md）：建角第 1 步「改造與風格」露出代號（「workwear 1」「street 1」「workwear日常服裝」）。
// 根因：gear 的 creation.look 回答把風格表的 id 原樣放進 tags 與那一句穿著的描寫；正式內容的風格 id 是英文代號，名字在風格表（style_tag）。
// 修法：tags 與句子都用風格表的名字，查不到才退回 id。內容一律用測試自帶的最小假資料。不變式 3041。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { creationFeature, creationLook } from '../../src/features/creation'
import { gearFeature } from '../../src/features/gear'
import { makeGame } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

const PACK: ContentPack = {
  id: 'style_name_test',
  content: {
    style_tag: [{ id: 'workwear', name: '工裝', desc: '工作服。' }, { id: 'street', name: '街頭', desc: '街頭的打扮。' }],
    item: [
      { id: 'it_wear_hive', name: '蜂巢的工裝', desc: '連身工裝。', category: 'clothing', grade: 1, size: 2, legal: 'free', price: 0, creation: false, style: { tag: 'workwear', value: 1 } },
      { id: 'it_jacket', name: '街頭夾克', desc: '一件夾克。', category: 'clothing', grade: 1, size: 2, legal: 'free', price: 250, style: { tag: 'street', value: 1 } },
      { id: 'it_cap', name: '鴨舌帽', desc: '一頂帽子。', category: 'clothing', grade: 1, size: 1, legal: 'free', price: 100, style: { tag: 'unlisted', value: 1 } },
    ],
    origin: [
      { id: 'nomad', name: '車族', line: '荒地上的人', skill_bonus: { streetwise: 1 }, status: 'citizen', home: '蜂巢四號塔的單位', favor: { choose_one: ['lonestar'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'], kit_free: [{ id: 'it_wear_hive' }] },
    ],
  },
} as unknown as ContentPack

const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22, pronoun: '她', origin: 'nomad', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'], ...over,
})

const game = () => makeGame({ scenario: 'beforeCreation', features: [characterFeature, gearFeature, creationFeature], content: [MINI_PACK, PACK], seed: 3 }).game

describe('0gp：建角的風格顯示名字，不露代號', () => {
  it('出身白給的那一套與選的衣服：tags 與穿著的句子都是風格表的名字', () => {
    const g = game()
    const look = creationLook(g.k, g.state, draft({ gear: [{ id: 'it_jacket' }] }))
    expect(look.style.tags).toEqual([['工裝', 1], ['街頭', 1]])
    expect(look.style.main).toBe('工裝')
    expect(look.style.line).toBe('她今天穿著出身那一區的工裝日常服裝，外面加上街頭夾克。')
    expect(JSON.stringify(look.style)).not.toMatch(/workwear|street/)
  })

  it('風格表查不到的名字：退回 id（不吞掉）', () => {
    const g = game()
    const look = creationLook(g.k, g.state, draft({ gear: [{ id: 'it_cap' }] }))
    expect(look.style.tags.map(([t]) => t)).toContain('unlisted')
  })
})
