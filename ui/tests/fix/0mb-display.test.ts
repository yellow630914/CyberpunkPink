// 工單 0mb：介面的顯示（C9-003 年齡不明、C10-X1 車輛說明、圖庫存不進去的原因）。
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import { useEngine } from '../../src/stores/engine'
import { traitLines } from '../../src/lib/vehicleView'
import { uploadFailText } from '../../src/lib/imageView'
import pack from '../../../engine/packs/base/pack.json'

type Rec = Record<string, any>
const C = (pack as unknown as { content: Record<string, Rec[]> }).content

describe('0mb 介面的顯示', () => {
  it('不變式 4484：固定人物的內容沒寫年齡時畫面寫「年齡不明」，不寫引擎補的 25；有寫的照寫；引擎裡仍是成年人', () => {
    setActivePinia(createPinia())
    const e = useEngine(); e.newGame({ seed: 11 })
    const none = C.npc!.find((n) => n.age === undefined)
    const has = C.npc!.find((n) => n.age !== undefined)!
    if (none) {
      expect(e.people.ageText(none.id)).toBe('年齡不明')
      expect(e.people.npc(none.id)!.age).toBeGreaterThanOrEqual(18)
    }
    expect(e.people.ageText(has.id)).toBe(`${has.age} 歲`)
    expect(e.people.ageText('no_such_npc')).toBe('')
  })
  it('不變式 4485：車輛寫在 note 的說明，車行看得到', () => {
    const v = C.vehicle!.find((x) => x.traits?.[0]?.note)!
    expect(traitLines(v.traits)).toEqual([v.traits[0].note])
  })
  it('不變式 4486：上傳存不進圖庫時照原因說：空間滿了、寫不進去', () => {
    expect(uploadFailText(Object.assign(new Error('x'), { name: 'QuotaExceededError' }))).toContain('儲存空間滿了')
    expect(uploadFailText(new Error('壞了'))).toContain('圖庫寫不進去')
  })
})
