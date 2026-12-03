// 驗收測試：dev/work/M6-ui-look-merge.md（cpp-ui）。建角外觀欄位整理：身體併成一個區塊、臉型只有一格、沒有身材帶那一格、私處照引擎選項、送新格式。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { BUILD_FIGURE, BODY_DETAILS, LOOK_GROUPS } from '../../src/data/creation'
import screenSrc from '../../src/screens/NewGameScreen.vue?raw'
import adultSrc from '../../src/dialogs/character/AdultTab.vue?raw'

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const fresh = () => { setActivePinia(createPinia()); return useEngine() }
const lookOf = (e: ReturnType<typeof useEngine>) => (e.pc!.ext.profile as { look: Record<string, unknown> }).look

describe('建角外觀欄位整理', () => {
  it('畫面：沒有「身體的細節」大類與身材帶那一格；臉型只有 face_shape 那一格', () => {
    expect(LOOK_GROUPS.some((g) => g.name === '身體的細節')).toBe(false)
    expect(screenSrc).not.toMatch(/身體的細節/)
    expect(screenSrc).not.toMatch(/basic\.figure|basic\.face\b|privatesNote|basic\.privates/)
    expect(LOOK_GROUPS.flatMap((g) => g.fields).some((f) => f.k === 'face' || f.k === 'figure')).toBe(false)
    expect(screenSrc).toMatch(/data-face-field/)
  })

  it('畫面：每個部位一列（胸、腰、臀、大腿、足、手），私處在最後、受內容篩選', () => {
    expect(screenSrc).toMatch(/data-body-part/)
    expect(screenSrc).toMatch(/data-body-more/)
    expect(screenSrc.indexOf('data-body-part')).toBeLessThan(screenSrc.indexOf('data-private-group'))
    expect(screenSrc).toMatch(/v-if="st\.s\.filterIntimateBody"/)
    expect(BODY_DETAILS.map((d) => d.part)).toEqual(['胸', '腰', '臀', '大腿', '足', '手'])
  })

  it('引擎給的私處選項依性別：女 vulva、男 penis、扶他兩組（陰莖在前）', () => {
    const e = fresh()
    const keys = (gender: string) => e.creation.look({ ...DRAFT, gender } as never).private.groups.map((g) => g.key)
    expect(keys('female')).toEqual(['vulva'])
    expect(keys('male')).toEqual(['penis'])
    expect(keys('futa')).toEqual(['penis', 'vulva'])
  })

  it('look.figure 照體型帶；look.body 與私處新格式原樣進引擎', () => {
    for (const [build, figure] of Object.entries(BUILD_FIGURE)) {
      const e = fresh()
      expect(e.newGame({ seed: 3, draft: { ...DRAFT, look: { build, figure: BUILD_FIGURE[build] } } as never })).toEqual([])
      expect(lookOf(e).figure, build).toBe(figure)
    }
    const body = { bust_size: '大', bust_shape: '水滴', face_gender: '中性', face_shape: '瓜子', face_shape_text: '下巴很尖' }
    const priv = { vulva: { size: '中', shape: '花瓣狀' }, detail: '光滑', text: '一顆小痣' }
    const e = fresh()
    expect(e.newGame({ seed: 3, draft: { ...DRAFT, look: { body, private: priv } } as never })).toEqual([])
    expect(lookOf(e).body).toEqual(body)
    expect(lookOf(e).private).toEqual(priv)
  })

  it('原始碼：身材帶由 BUILD_FIGURE 帶、私處送新格式（不再送 options）', () => {
    expect(screenSrc).toMatch(/look\.figure = figureOf\(basic\.build\)/)
    expect(screenSrc).not.toMatch(/options:\s*basic/)
    expect(adultSrc).toMatch(/privateText\(/)
    expect(adultSrc).not.toMatch(/PRIVATE_OPTS|privates\?\.look|privates\?\.note/)
  })
})
