// 0lc-B 第 3 項（dev/work/0lc-b.md；r42 重驗）：名冊派工、大請託結果等玩家看得到的句子不寫死「他」，照那個人的性別（heOf；性別不明是「對方」）。
import { describe, expect, it } from 'vitest'
import { DEAL_FAIL, DEAL_SUCCESS } from '@engine/src/features/npcs'
import { heOf } from '../../src/lib/peopleView'
import { termsText } from '../../src/lib/awayView'
import awayMenuSrc from '../../src/components/away/AwayMenu.vue?raw'
import awayLastSrc from '../../src/components/away/AwayLast.vue?raw'
import talkSrc from '../../src/dialogs/TalkDialog.vue?raw'
import holderSrc from '../../src/components/contract/HolderPanel.vue?raw'
import teachSrc from '../../src/components/TeachPanel.vue?raw'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

/** 去掉註解之後還寫死「他」的行（其他、他們、他人、他處、他方、其它不算；說明性的字串「他／她」也不算） */
const hardcoded = (src: string): string[] => src.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*|<!--)/.test(l) && /(?<![其])他(?![們人處方界／])/.test(l))

describe('0lc-B 第 3 項：代名詞照角色的性別', () => {
  it('4294 heOf：女性寫她、男性寫他、性別不明寫對方', () => {
    expect(heOf({ gender: 'female' })).toBe('她')
    expect(heOf({ gender: 'male' })).toBe('他')
    expect(heOf({ gender: 'futa' })).toBe('她')
    expect(heOf(null)).toBe('對方')
    expect(heOf({})).toBe('對方')
  })

  it('4294 派工選單的標題、上一週的分帳、契約分帳都帶這個人的人稱', () => {
    expect(awayMenuSrc).toContain('派{{ he }}去')
    expect(awayMenuSrc).toContain('heOf(e.people.npc(props.who))')
    expect(awayLastSrc).toContain('{{ heId(r.who) }}拿')
    expect(termsText({ terms: { label: '契約人', fee_share: 0.4 } }, '她')).toBe('照契約分帳（她拿 40%）')
    expect(termsText({ terms: { label: '契約人', fee_share: 0.4 } })).toBe('照契約分帳（對方拿 40%）')
  })

  it('4294 大請託的結果名字是引擎的共用字（對方），面板換成這個人的人稱', () => {
    for (const o of [...DEAL_SUCCESS, ...DEAL_FAIL]) expect(o.name, o.id).not.toMatch(/他/)
    expect(DEAL_SUCCESS.find((o) => o.id === 'agree_owe')!.name).toBe('答應，但要你記對方一筆人情')
    expect(talkSrc).toContain('outcomeName(o.success[0]')
    expect(talkSrc).toContain('split(NEUTRAL_PRONOUN).join(he.value)')
  })

  it('4294 這幾個面板的句子沒有寫死的「他」', () => {
    for (const [name, src] of [['AwayMenu', awayMenuSrc], ['AwayLast', awayLastSrc], ['TalkDialog', talkSrc], ['HolderPanel', holderSrc], ['TeachPanel', teachSrc], ['RosterDialog', rosterSrc]] as const) {
      expect(hardcoded(src), name).toEqual([])
    }
    // MainScreen 的右欄提示「點{他／她}」
    expect(mainSrc).toContain('「附近的人」點${heOf(e.people.npc(c.host.id))}')
  })
})
