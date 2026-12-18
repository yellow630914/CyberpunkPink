// 0ku-1：正式包的說明與商店（第 1、2、10、12、13、15 項）與後車廂的名字（第 9 項）。
import { describe, expect, it } from 'vitest'
import { stockOf } from '../../src/features/trade'
import { itemName } from '../../src/features/vehicles/model'
import { packGame } from '../helpers/0cs-pack'
import { listOf } from '../helpers/0cs-pack'

const byId = (kind: string, id: string) => listOf(kind).find((x) => x.id === id)!

describe('0ku-1 說明對得上引擎', () => {
  it('第 1 項：靜電 III 級起要深檔、IV 級要全檔，資料與說明一致（停兩個構裝在全檔）', () => {
    for (const g of [3, 4]) expect(byId('construct', `cs_static_${g}`).desc).toMatch(/III 級起（深檔以上）：停用兩回合/)
    expect(byId('construct', 'cs_static_4').desc).toMatch(/IV 級（全檔）：一次停用兩個構裝/)
    expect(byId('construct', 'cs_static_1').desc).not.toMatch(/兩回合/)
    expect(byId('construct', 'cs_static_4').ultimate.jam_count).toBe(2)
    expect(byId('construct', 'cs_static_4').advanced.jam_turns).toBe(2)
  })
  it('第 2 項：審判／懺悔都寫「標準檔以下不能用」，資料的 min_gear 是 deep；沒有「淺檔不能用」', () => {
    for (const id of ['cs_judgment_3', 'cs_confession_3']) {
      expect(byId('construct', id).desc, id).toMatch(/標準檔以下不能用/)
      expect(byId('construct', id).desc, id).not.toMatch(/淺檔不能用/)
      expect(byId('construct', id).min_gear, id).toBe('deep')
    }
  })
  it('第 10、12 項：活尾說明寫在場景裡用在對方身上；感覺記錄器不再說「感官帶」是成品', () => {
    expect(byId('item', 'it_toy_living_tail').desc).toMatch(/用在對方身上/)
    expect(byId('item', 'it_toy_living_tail').desc).not.toMatch(/戴的人多一個尾/)
    expect(byId('item', 'it_toy_sensory_tape_patch').desc).toMatch(/素材與剪片/)
    expect(byId('item', 'it_toy_sensory_tape_patch').desc).not.toMatch(/結束後是一段感官帶/)
  })
  it('第 15 項：崑崙的智慧武器說明寫出智慧武器的特性（鎖槍、電磁）', () => {
    for (const id of ['wpn_azure_phoenix_3', 'wpn_swallow_3', 'wpn_bixi_3', 'wpn_white_rainbow_3', 'wpn_singing_phoenix']) {
      expect(byId('blueprint', id).desc, id).toMatch(/智慧武器：快駭「鎖槍」鎖得住它/)
    }
  })
})

describe('0ku-1 第 13 項：胸針鏡頭與髮飾麥克風在商店固定有貨', () => {
  it('櫻町劇場 3 樓、歌舞伎町 42 號上棟 6 樓的商店每一天都有', () => {
    const g = packGame(7)
    for (const id of ['s_sakuramachi_theater_f3', 's_kabuki42_upper_f6']) {
      const shop = g.k.content.list<{ id: string }>('shop').find((s) => s.id === id)!
      expect(shop, id).toBeTruthy()
      for (const day of [0, 1, 2, 9, 30]) {
        const ids = stockOf(g.k, { ...g.state, time: { ...g.state.time, day } } as never, shop as never).map((r) => r.item)
        expect(ids, `${id} day ${day}`).toEqual(expect.arrayContaining(['acc_brooch_camera', 'acc_hair_clip_mic']))
      }
    }
  })
})

describe('0ku-1 第 9 項：後車廂的名字不露代號', () => {
  it('設計圖、零件、構裝都查得到名字；查不到才退回代號', () => {
    const g = packGame(7)
    expect(itemName(g.k, 'wpn_generic_pistol_frame_v1')).toBe('通用手槍框 初版')
    expect(itemName(g.k, 'cs_static_1')).toBe('構裝「靜電」')
    expect(itemName(g.k, 'it_toy_hemp_rope')).not.toBe('it_toy_hemp_rope')
    expect(itemName(g.k, 'no_such_thing')).toBe('no_such_thing')
  })
})
