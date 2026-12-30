// v0.1.9-hotfix I2-1：技能說明寫了某一個戰場的效果，資料裡那個戰場要真的有東西（說明不多寫引擎沒做的）。
// 來源：engine/data/rules/abilities.json（遊戲裡看到的說明）與 docs/content/SKILL_TREES.md（三個戰場的欄位、每棵樹下方的「預備與日常」）。
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const read = (p: string): string => readFileSync(new URL(p, import.meta.url), 'utf8')
const ALL = JSON.parse(read('../../data/rules/abilities.json')) as Rec[]
const DOC = read('../../../docs/content/SKILL_TREES.md').split('\n')

type Half = 'meat' | 'net' | 'opinion'
const WORD: Record<Half, RegExp> = { meat: /現實/, net: /內海/, opinion: /輿論|編輯點|聲量|風向/ }
/** 效果不寫在那個戰場的欄位、從別的地方給的：編輯點照路數的階（opinion/desk.ts 的 pathBonus）、第一回合的編輯點走衍生數值、解剖走日常。 */
const BY_PATH = ['sk_socialite_in_character', 'sk_fixer_face', 'sk_idol_cheer_on']
const has = (a: Rec, h: Half): boolean =>
  !!a[h] || !!a.prep?.[h]
  || (h === 'opinion' && (BY_PATH.includes(a.id) || (a.stats ?? []).some((s: Rec) => String(s.stat).startsWith('opinion_'))))
  || (h === 'meat' && a.daily?.kind === 'dissect')
const HALVES: Half[] = ['meat', 'net', 'opinion']

describe('不變式 5200：技能的說明寫到哪個戰場，資料裡那個戰場就有效果', () => {
  it('遊戲裡的說明（text、預備與日常的 text）：216 個技能都沒有多寫的戰場', () => {
    expect(ALL.length).toBe(216)
    const bad = ALL.flatMap((a) => {
      const text = [a.text, a.prep?.text, a.daily?.text].filter(Boolean).join(' ')
      return HALVES.filter((h) => WORD[h].test(text) && !has(a, h)).map((h) => `${a.name}/${h}`)
    })
    expect(bad).toEqual([])
  })

  it('SKILL_TREES 的三個戰場欄位：寫了字的，資料都有', () => {
    const bad: string[] = []
    let rows = 0
    for (const line of DOC) {
      const c = line.trim().replace(/^\||\|$/g, '').split('|').map((x) => x.trim())
      const a = c.length === 10 ? ALL.find((x) => x.name === c[0]!.replace(/\*/g, '')) : undefined
      if (!a) continue
      rows++
      HALVES.forEach((h, i) => { if (c[7 + i] !== '—' && !has(a, h)) bad.push(`${a.name}/${h}`) })
    }
    expect(rows).toBe(216)
    expect(bad).toEqual([])
  })

  it('SKILL_TREES 的「預備與日常」：預備技能寫到的戰場，資料的 prep 都有', () => {
    const bad: string[] = []
    let rows = 0
    for (const line of DOC) {
      const a = ALL.find((x) => x.kind === 'prep' && line.startsWith(`- **${x.name}**（預備`))
      if (!a) continue
      rows++
      for (const h of HALVES) if (WORD[h].test(line) && !has(a, h)) bad.push(`${a.name}/${h}`)
    }
    expect(rows).toBe(4)
    expect(bad).toEqual([])
  })

  it('後門只寫這一次潛入的起始值；千面寫的是引擎做了的那一半（現實第二回合）', () => {
    const of = (id: string): string => ALL.find((a) => a.id === id)!.text
    expect(of('sk_netrunner_backdoor')).toContain('−15 起算')
    expect(of('sk_netrunner_backdoor')).not.toContain('下次')
    expect(of('sk_socialite_thousand_faces')).toContain('延長到第二回合')
  })
})
