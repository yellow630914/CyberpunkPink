// 說話視窗、稱呼與重擲（dev/work/0hp-talk-reroll.md）。不變式3092。
//   說話視窗與家園人分頁的「他」照那個人的性別（沒有性別是「對方」）；建角換性別，沒動過稱呼時稱呼跟著換；
//   親密度階段寫全名與起點；重擲鈕在回退旁邊、挑引擎說能重擲的那一步。
// 規則（誰能重擲、性別對應的字）都是引擎的；這裡看畫面有沒有照引擎的話接線。
import { describe, expect, it } from 'vitest'
import TalkSrc from '../../src/dialogs/TalkDialog.vue?raw'
import PeopleSrc from '../../src/components/home/PeoplePanel.vue?raw'
import NewGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import MainSrc from '../../src/screens/MainScreen.vue?raw'
import ChainSrc from '../../src/components/ChainBar.vue?raw'
import RerollSrc from '../../src/components/live/RerollButton.vue?raw'
import { heOf, stageFull } from '../../src/lib/peopleView'
import { STAGES } from '@engine/src/features/npcs'

describe('0hp 稱呼3092', () => {
  it('heOf 照性別，沒有性別是對方', () => {
    expect(heOf({ gender: 'female' })).toBe('她')
    expect(heOf({ gender: 'male' })).toBe('他')
    expect(heOf({ gender: 'femboy' })).toBe('他')
    expect(heOf({})).toBe('對方')
    expect(heOf(null)).toBe('對方')
  })
  it('說話視窗與家園人分頁沒有寫死的「他」', () => {
    for (const src of [TalkSrc, PeopleSrc]) {
      const text = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '')
      expect(text.replace(/其他|他們|他人|他方|\{\{[^}]*\}\}/g, '')).not.toMatch(/他/)
    }
  })
  it('建角：換性別時稱呼跟著換，玩家自己選過就不動', () => {
    expect(NewGameSrc).toContain('pronounTouched')
    expect(NewGameSrc).toMatch(/watch\(\(\) => basic\.gender/)
  })
})

describe('0hp 親密度階段全名', () => {
  it('每一段都有全名', () => {
    for (const s of STAGES) expect(stageFull(s).length).toBeGreaterThan(1)
    expect(stageFull({ id: 'stranger', name: '生' })).toBe('陌生')
    expect(TalkSrc).toContain('stageFull(stage)')
  })
})

describe('0hp 重擲鈕', () => {
  it('回退旁邊有重擲鈕，挑引擎說能重擲的那一步', () => {
    expect(MainSrc).toMatch(/<UndoButton \/><RerollButton \/>/)
    expect(RerollSrc).toContain('stepActions(s.id).reroll === null')
    expect(RerollSrc).toContain('e.reroll(rerollId.value)')
  })
  it('任務鏈列的重擲把步驟 id 一起交出去', () => {
    expect(ChainSrc).toContain("emit('reroll', now.id)")
    expect(MainSrc).toContain('@reroll="id => e.reroll(id)"')
  })
})
