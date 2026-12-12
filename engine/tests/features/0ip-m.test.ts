// 0ip-M（batch10 返工：其他）引擎與資料端：
//   H. 委託副本的 stage 觸發點在選好路、這一段開起來之後才放，不在選面那一份（押金第 1 段選完「現實」還沒選路就跳出沒交代的茶水間事件）。
//   I. 守衛組的名字（encounter_name、encounter_why）不指名「這一組裡不可能出現的種類」：遭遇框抬頭寫「打手」，下面列「地下層的野犬」對不上。
// 新不變式（待編號）見 dev/work/0ip-m.md 第三節；每條的測試標題開頭寫「0ip-M 不變式 H／I」。
// 跑法：npx vitest run tests/features/0ip-m.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Report } from '../../src'
import { chooseBranch, chooseFace } from '../../src/features/commission'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeWorldGame>['game']

const triggersOf = (rs: Report[]): Rec[] => rs.flatMap((r) => (r.triggers ?? []) as Rec[])

function officeGame(): G {
  const g = makeWorldGame({ world: testWorld() }).game
  g.launch('commission', { def: 'cm_tw_office' }, { by: 'fixer', ref: 'fx_1' })
  return g
}

describe('0ip-M 不變式 H：stage 觸發點在選好路（chooseBranch）那一份，選面（chooseFace）那一份不帶', () => {
  it('選完面：沒有 stage 觸發點（還在選路，不跳事件）；按「出發」選好路：帶一筆，where 的 stage、last、face、map 不變', () => {
    const g = officeGame()
    const faced = g.commit(chooseFace(g.k, g.state, 'meat'))
    expect(triggersOf(faced).filter((t) => t.point === 'stage')).toEqual([])
    const branched = g.commit(chooseBranch(g.k, g.state, 'assault', {}))
    const stage = triggersOf(branched).filter((t) => t.point === 'stage')
    expect(stage).toHaveLength(1)
    expect(stage[0]!.where).toMatchObject({ stage: 1, last: false, face: 'meat' })
    expect(typeof stage[0]!.where.map).toBe('string')
  })

  it('每一段都一樣：到最後一個階段，選好路那一份才帶 stage 3、last true', () => {
    const g = officeGame()
    ;(g.state.ext.commission as Rec).stage = 3
    expect(triggersOf(g.commit(chooseFace(g.k, g.state, 'meat'))).filter((t) => t.point === 'stage')).toEqual([])
    const stage = triggersOf(g.commit(chooseBranch(g.k, g.state, 'assault', {}))).filter((t) => t.point === 'stage')
    expect(stage[0]!.where).toMatchObject({ stage: 3, last: true })
  })
})

// ---- I：守衛組的名字 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
/** 守衛的名字或交代裡指名了「這一種人」的詞：寫了就要這一組可能出現的敵人裡有人叫這個 */
const KIND_WORDS = ['打手', '保鑣', '保全', '守衛', '衛兵', '警衛', '槍手', '殺手', '刀手']
/** 交代（why）裡也查的詞：只有「這一種人」的說法；保全、守衛、警衛這類在交代裡常是主角自己的偽裝身分（「認不出你這個新來的保全」），不查 */
const WHY_WORDS = ['打手', '保鑣', '槍手', '殺手', '刀手']
const NOT_FIELD = ['lace', 'program', 'mech']

describe('0ip-M 不變式 I：守衛組的名字與交代不指名這一組裡不可能出現的種類', () => {
  const enemies = FORMAL.content.enemy ?? []
  const pool = (faction: string, ranks: string[]): string[] => enemies.filter((e) => e.faction === faction && ranks.includes(e.rank) && !e.named && !NOT_FIELD.includes(e.kind)).map((e) => String(e.name))

  it('正式包每個現實面的 encounter_name、encounter_why：指名了某種人，那個勢力、那些位階的敵人裡要有人的名字帶這個詞', () => {
    const bad: string[] = []
    let seen = 0
    for (const c of FORMAL.content.commission ?? []) {
      for (const [i, st] of ((c.stages ?? []) as Rec[]).entries()) {
        const f = st.faces?.meat as Rec | undefined
        if (!f || (f.encounter_name === undefined && f.encounter_why === undefined)) continue
        seen += 1
        const names = pool(String(c.target_faction), (f.encounter ?? []) as string[])
        for (const word of KIND_WORDS) {
          const said = `${f.encounter_name ?? ''}${WHY_WORDS.includes(word) ? (f.encounter_why ?? '') : ''}`
          if (said.includes(word) && !names.some((n) => n.includes(word))) bad.push(`${c.id} 第 ${i + 1} 段：寫了「${word}」，但 ${c.target_faction} 的敵人只有 ${names.join('、')}`)
        }
      }
    }
    expect(seen).toBeGreaterThan(0)
    expect(bad).toEqual([])
  })

  it('押金（fx_lian_c_1a）：第 1、2 段的守衛叫「欠租人找來看門的人」，交代寫野良；野良的雜兵是扒手、信差、野犬，沒有人叫打手', () => {
    const c = (FORMAL.content.commission ?? []).find((x) => x.id === 'fx_lian_c_1a')!
    for (const n of [0, 1]) {
      const meat = c.stages[n].faces.meat as Rec
      expect(meat.encounter_name).toBe('欠租人找來看門的人')
      expect(meat.encounter_why).toContain('野良')
      expect(JSON.stringify(meat)).not.toContain('打手')
    }
    expect(pool('nora', ['minion']).some((n) => n.includes('打手'))).toBe(false)
  })
})
