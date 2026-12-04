// 驗收測試：M7-ui-body（cpp-ui；M7-ts-body 留下的介面落差）。建角第 1 步的胸、臉與身體欄位選項都讀引擎的 creationLook(...).body：
// 介面列得出的組合第 1 步都收得下；男性只列得出引擎允許的；換性別時選項與預設跟著引擎走；介面自己不留一份身體選項。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { pruneBodyPicks, randomBodyPicks } from '../../src/lib/bodyPick'
import type { BodyOptionsFor } from '../../src/lib/bodyPick'
import { GENDER_OPTIONS } from '../../src/lib/engineView'
import * as dataCreation from '../../src/data/creation'
import screenSrc from '../../src/screens/NewGameScreen.vue?raw'
import dataSrc from '../../src/data/creation.ts?raw'
import type { CreationDraft } from '@engine/src/features/creation'

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft
const fresh = () => { setActivePinia(createPinia()); return useEngine() }
const GENDERS = GENDER_OPTIONS.map((o) => o.id)
const row = (opts: ReturnType<ReturnType<typeof useEngine>['creation']['look']>['body'], f: string) => opts.find((o) => o.field === f)!
const withBody = (gender: string, body: Record<string, string>) => ({ ...DRAFT, gender, look: { body } }) as CreationDraft
const basicsBlock = (e: ReturnType<typeof useEngine>, d: CreationDraft) => e.creation.blocks(d).find((b) => b.step === 'basics')?.reason ?? null

describe('建角身體選項照引擎', () => {
  it('男性：胸只列平、臉只列陽剛與偏陽剛；預設是平與偏陽剛', () => {
    const e = fresh()
    const body = e.creation.look(withBody('male', {})).body
    expect(row(body, 'bust_size').options).toEqual(['平'])
    expect(row(body, 'face_gender').options).toEqual(['陽剛', '偏陽剛'])
    expect(row(body, 'bust_size').default).toBe('平')
    expect(row(body, 'face_gender').default).toBe('偏陽剛')
  })

  it('每個性別、介面列得出的每一種胸與臉的組合，送進第 1 步都收得下（其餘欄位的每個選項也是）', () => {
    const e = fresh()
    for (const g of GENDERS) {
      const free = e.creation.look(withBody(g, {})).body
      for (const bust of row(free, 'bust_size').options) {
        const faces = row(e.creation.look(withBody(g, { bust_size: bust })).body, 'face_gender').options
        expect(faces.length, `${g} 胸 ${bust}`).toBeGreaterThan(0)
        for (const face of faces) {
          const d = withBody(g, { bust_size: bust, face_gender: face })
          // 介面列得出的，從臉那一邊看也列得出（兩邊一致）
          expect(row(e.creation.look(d).body, 'bust_size').options, `${g} ${bust}/${face}`).toContain(bust)
          expect(basicsBlock(e, d), `${g} ${bust}/${face}`).toBeNull()
        }
      }
      for (const o of free.filter((x) => x.field !== 'bust_size' && x.field !== 'face_gender')) {
        for (const v of o.options) expect(basicsBlock(e, withBody(g, { [o.field]: v })), `${g} ${o.field}=${v}`).toBeNull()
      }
    }
  })

  it('不收的組合在引擎那邊還是擋（男性大胸）：介面的清單裡沒有', () => {
    const e = fresh()
    expect(basicsBlock(e, withBody('male', { bust_size: '大' }))).toBe('男性只能是平胸。')
    expect(row(e.creation.look(withBody('male', { bust_size: '大' })).body, 'bust_size').options).not.toContain('大')
  })

  it('換性別：預設跟著引擎走；沒選的欄位不送，由引擎補預設', () => {
    const e = fresh()
    const defaults = (g: string) => Object.fromEntries(e.creation.look(withBody(g, {})).body.map((o) => [o.field, o.default]))
    expect(defaults('female').bust_size).toBeNull()
    expect(defaults('male')).toMatchObject({ bust_size: '平', face_gender: '偏陽剛' })
    expect(defaults('femboy').bust_size).toBe('平')
    expect(e.newGame({ seed: 3, draft: { ...DRAFT, gender: 'male' } as never })).toEqual([])
    const body = (e.pc!.ext.profile as { look: { body: Record<string, string> } }).look.body
    expect(body).toMatchObject({ bust_size: '平', face_gender: '偏陽剛' })
  })

  it('換性別時拿掉不在新清單裡的選擇（男性的大胸、陽剛的臉換成男性之後）；胸臉不相容只拿掉前面那一格', () => {
    const e = fresh()
    const optionsFor = (g: string): BodyOptionsFor => (picks) => e.creation.look(withBody(g, picks)).body
    const stale = { bust_size: '大', face_gender: '女性化', waist_size: '細', waist_text: '自己寫的' }
    const r = pruneBodyPicks(stale, optionsFor('male'))
    expect(r.dropped.map((d) => d.field)).toEqual(['bust_size', 'face_gender'])
    expect(r.picks).toEqual({ waist_size: '細', waist_text: '自己寫的' })
    // 回到女性：清單全開，什麼都不拿
    expect(pruneBodyPicks(stale, optionsFor('female')).dropped).toEqual([])
    // 男娘：平胸配女性化的臉不收——只拿掉胸，臉留著
    const fb = pruneBodyPicks({ bust_size: '平', face_gender: '女性化' }, optionsFor('femboy'))
    expect(fb.dropped.length).toBeLessThanOrEqual(1)
    expect(basicsBlock(e, withBody('femboy', fb.picks as Record<string, string>))).toBeNull()
  })

  it('隨機：每個性別抽出來的身體，第 1 步都收得下', () => {
    const e = fresh()
    const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!
    for (const g of GENDERS) {
      for (let i = 0; i < 25; i++) {
        const picks = randomBodyPicks((p) => e.creation.look(withBody(g, p)).body, pick)
        expect(basicsBlock(e, withBody(g, picks)), `${g} ${JSON.stringify(picks)}`).toBeNull()
      }
    }
  })

  it('介面自己不留一份身體選項：資料檔沒有性別清單與胸、臉的選項，畫面讀引擎給的 body', () => {
    expect(Object.keys((dataCreation as unknown as { LOOKS: object }).LOOKS)).not.toContain('gender')
    expect(dataSrc).not.toMatch(/bust_size|face_gender|大胸|平胸/)
    expect(screenSrc).toMatch(/derived\.value\.body/)
    expect(screenSrc).toMatch(/pruneBodyPicks/)
    expect(screenSrc).toMatch(/randomBodyPicks/)
  })
})
