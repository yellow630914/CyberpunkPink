// fix-v016 S6：正式內容包的文字與事件（C 二 3～7、C 四 1～6、決定③⑧、A 0080）。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

type Rec = Record<string, any>
const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }
const get = (kind: string, id: string): Rec => pack.content[kind]!.find((e) => e.id === id)!
const node = (quest: string, id: string): Rec => get('quest', quest).nodes.find((n: Rec) => n.id === id)

describe('fix-v016 S6：正式內容', () => {
  it('九件攔路事件的敵對門檻是 40（決定⑧）', () => {
    const rows = pack.content.event!.filter((e) => /_standoff$/.test(e.id))
    expect(rows).toHaveLength(9)
    for (const e of rows) {
      const mins = [...JSON.stringify(e.requires).matchAll(/"min":(\d+)/g)].map((m) => Number(m[1]))
      expect(mins.length, e.id).toBeGreaterThan(0)
      expect(mins.every((n) => n === 40), e.id).toBe(true)
    }
  })
  it('三件保護費：殺價寫明談成每週 100，失敗不簽約（決定③）', () => {
    for (const id of ['hm_nb_protection', 'hm_nb_protection_sakura', 'hm_nb_protection_oldport']) {
      const o = get('event', id).options.find((x: Rec) => x.text.startsWith('殺價'))
      expect(o.text, id).toBe('殺價，談成每週 100')
      expect(o.outcomes.success[0], id).toMatchObject({ kind: 'bill', amount: 100 })
      expect(o.outcomes.fail, id).toEqual([])
    }
  })
  it('戰鬥點的字寫開打前的場面，打完的話在成功那一段', () => {
    for (const [q, n] of [['org_nomad', '3a'], ['org_pleasure', '3b'], ['org_sakura', '3b']] as const) {
      expect(node(q, n).text, q).not.toMatch(/戰利品|倒下/)
      expect(node(q, n).success.text, q).toBeTruthy()
    }
  })
  it('沒有把「某人在隊上時」直接印給玩家（任務點）；沒有室友、便當、汽車的方向盤', () => {
    for (const q of pack.content.quest!) for (const n of q.nodes ?? []) {
      const shown = JSON.stringify({ ...n, design_note: undefined })
      expect(shown, `${q.id}.${n.id}`).not.toMatch(/在隊上(?:時|的話)[，：]/)
    }
    expect(JSON.stringify(node('org_sakura', '4'))).not.toMatch(/室友|便當|打工/)
    expect(JSON.stringify(get('quest', 'org_nomad').nodes)).not.toMatch(/方向盤|你的駕駛座/)
  })
  it('護送只說一個人；沙暴不假設有義眼', () => {
    expect(get('commission_type', 'ct_type_escort').brief).not.toContain('一批貨')
    expect(get('event', 'ev_st_rust_sandstorm').text).not.toContain('義眼')
  })
})
