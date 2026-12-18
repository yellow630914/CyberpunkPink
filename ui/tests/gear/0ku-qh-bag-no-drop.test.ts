// 0ku-QH（使用者 2026-12-18）：背包詳情裡一直灰著寫「還沒有開放。」的「丟掉」占位鈕拿掉（引擎沒有丟棄行動）。
// 選到東西時，詳情的按鈕只剩真的做得到的（裝上、放進快取格、使用、學會、組裝成品的換零件／拆解／染色）；畫面與原始碼都沒有「丟掉」。
import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import BagDialog from '../../src/dialogs/BagDialog.vue'
import bagSrc from '../../src/dialogs/BagDialog.vue?raw'

const PACK: ContentPack = {
  id: 'ui_bag_nodrop',
  content: {
    item: [{ id: 'it_medgel', name: '測試凝膠', desc: '一管凝膠。', category: 'consumable', grade: 1, size: 0, legal: 'free', use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 8 }] } }],
  },
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

describe('0ku-QH：背包詳情沒有「丟掉」占位鈕', () => {
  it('選到一樣東西：詳情在、有它真的做得到的按鈕，沒有「丟掉」也沒有「還沒有開放。」；原始碼也沒有', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK] })
    expect(e.createCharacter(DRAFT)).toEqual([])
    expect(e.commit({ summary: '放進背包。', changes: [{ op: 'item', id: 'it_medgel', qty: 3 }] })).toBeNull()
    const app = createSSRApp(BagDialog, { entryId: 1, select: 'it_medgel' })
    app.use(pinia)
    const page = await renderToString(app)
    expect(page).toContain('data-detail')
    expect(page).toContain('測試凝膠')
    expect(page).not.toContain('丟掉')
    expect(page).not.toContain('還沒有開放。')
    expect(bagSrc).not.toContain('丟掉')
    expect(bagSrc).not.toContain('NOT_YET')
  })
})
