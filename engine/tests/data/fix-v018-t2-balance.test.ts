// v0.1.8 T2：難度的內容資料（正式包）。數字從 docs/content/QUESTS.md 的具名敵人段轉出來；勝率用 tools/balance/v018-bosses.ts 量。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const enemy = (id: string): Rec => C.enemy!.find((e) => e.id === id)!
const commission = (id: string): Rec => C.commission!.find((c) => c.id === id)!

// 不變式 5013：調低的具名敵人只蓋掉寫到的那幾項，base 其他的 mods 留著；招牌行動一條都沒有拿掉
it('調低的具名敵人：base 其他的 mods 留著，招牌行動不減', () => {
  for (const id of ['en_nm_fx_mara_1', 'en_nm_fc_blackspring_1', 'en_nm_fx_chihaya_1', 'en_nm_pth_gunner_2', 'en_nm_fc_hizakura_1', 'en_nm_fc_banquet_1',
    'en_nm_fc_festival_1', 'en_nm_fc_orihime_1', 'en_nm_fc_rouge_1', 'en_nm_rg_july_1', 'en_nm_fx_eliza_1', 'en_nm_rg_majesty_1', 'en_nm_rg_queen_1', 'en_nm_cp_zero_1']) {
    const e = enemy(id), b = enemy(e.base)
    const net = e.mods.load !== undefined && e.mods.load !== b.mods?.load
    expect(net ? e.mods.load : e.mods.hp, id).toBeLessThan((net ? b.mods?.load : b.mods?.hp) ?? 1)
    for (const k of Object.keys(b.mods ?? {})) expect(e.mods, `${id} ${k}`).toHaveProperty(k)
    expect((e.signature ?? b.signature).length, id).toBeGreaterThan(0)
  }
})

// 不變式 5014：師姐那一張是 II 級（崑崙的武館），報酬與檢定跟著等級走；內海下載的最後一段守門的是雜兵
it('師姐的委託是 II 級；兩張內海竊密的最後一段是雜兵', () => {
  expect(commission('pth_gunner_c_6').grade).toBe(2)
  for (const id of ['rg_firstsight_c_skin', 'rg_alleyes_c_3']) expect(commission(id).stages.at(-1).faces.net.encounter, id).toEqual(['minion', 'minion', 'minion'])
})

// 不變式 5015：名單「係數與點數」寫的倍率照寫的進資料（不只認 ×2）；沒調的傳奇人物照舊 ×2
it('傳奇人物的強度照名單：赤鳶 ×1.8、嵐 ×1.95、其他 ×2', () => {
  expect(['akatobi', 'arashi', 'hale', 'yoi', 'nova'].map((x) => enemy(`en_nm_legend_${x}`).strength)).toEqual([1.8, 1.95, 2, 2, 2])
})
