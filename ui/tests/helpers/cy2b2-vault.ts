// 0cy 2B-2：固定子網的畫面測試用的小夾具（取代示意包的「藍鯨的舊機房」）：一張兩層的固定子網與進它的潛網點。
// 誰看得到哪幾格、標記的名字與處理過了沒有都是引擎的；這裡只有地圖資料。
import type { ContentPack, SheetDef } from '@engine/src'
import { NET_LEGEND, markersInLayout } from '@engine/src'

export const CY_VAULT_NET = 'nm_cy_vault'
export const CY_VAULT_DECK = 'dk_cy'
export const CY_VAULT_SITE = 'site_cy_vault'

const netSheet = (id: string, name: string, layout: string[]): SheetDef => {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, legend: { ...NET_LEGEND } } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `節點 ${m.id}` })) } as SheetDef
}

export const CY_VAULT_PACK: ContentPack = {
  id: 'cy2b2_vault',
  content: {
    special_map: [{ id: 'm_cy_vault', kind: 'subnet', size: [9, 4], sheets: [netSheet('fa', '前庭', ['#######', '#E...g#', '#w#f###', '#######']), netSheet('fb', '舊機房', ['#########', '#E.a...g#', '##f###f##', '#########'])] }],
    deck: [{ id: 'dk_cy', name: '測試甲板', desc: '測試用的甲板。', grade: 1, slots: 2, firewall: 9, legal: 'free', ram: { max: 2, regen: 1 } }],
    net_map: [{ id: CY_VAULT_NET, name: '舊機房', region: 'subnet', grade: 1, faction: 'lonestar', map: 'm_cy_vault' }],
    net_site: [{ id: CY_VAULT_SITE, name: '舊機房的後門', kind: 'netrun', need: 'rental', desc: '一張手畫的兩層子網。', setup: { fixed: CY_VAULT_NET } }],
  } as unknown as ContentPack['content'],
}
