// 參數表的例子用的最小世界（M7-data-params、M7-engine-H 共用；原本寫在 M7-data-params.test.ts，M7-engine-H 搬出來給「只驗格式」的驗收一起用）。
import type { ContentPack } from '../../src'

/**
 * 例子引用、CORE_PACK 又沒有的內容（每一種只放例子用到的那一筆，最小的寫法）。
 * 藥 it_x_drug（會成癮）、區 hive 與街區 b_hive_2（含地圖）、店 s_x、拍賣行 ah_x、流竄 AI ra_x、惡意韌體 mw_x、機甲骨架 mf_x、
 * 夜課技能 ns_x、調校 tn_x（另有一般版 tn_x_plain、要指定人的 tn_x_target）、車 vh_x、傾向標籤 submissive、義體的設計圖 bp_x、城市的大事 ce_x。
 */
export const PARAM_WORLD: ContentPack = {
  id: 'params_world',
  content: {
    item: [{
      id: 'it_x_drug', name: '醒腦劑', desc: '一劑。', category: 'drug', grade: 1, size: 0, legal: 'register',
      drug: { duration: { minutes: 60 }, effects: [{ attr: 'body', amount: 1 }], addiction: { per_dose: 20, withdrawal: { days: 3, effects: [{ attr: 'body', amount: -1 }] } } },
    }],
    district: [{ id: 'hive', name: '蜂巢', grade: 1, blocks: ['b_hive_2'] }],
    special_map: [{ id: 'map_hive_2', name: '蜂巢二號街', kind: 'block', sheets: [{ id: 'main', name: '主圖', size: [3, 3], layout: ['#E#', '#.#', '###'], cells: [{ id: 'E1', at: [1, 0], mark: 'E', name: '入口' }] }] }],
    block: [{ id: 'b_hive_2', district: 'hive', name: '蜂巢二號街', kind: 'block', map: 'map_hive_2' }],
    shop: [{ id: 's_x', type: 'market_stall', name: '攤子', district: 'hive' }],
    auction_house: [{ id: 'ah_x', name: '拍賣行', weekday: 5, segment: 'prime', lots: [3, 5], kinds: ['part'], bidders: [2, 4], member: {} }],
    rogue_ai: [{ id: 'ra_x', name: '流竄 AI', filter: 'ai:x', lore: { origin: '原名', want: '想要的', ties: '處得來的', home: '群落' } }],
    malware: [{ id: 'mw_x', name: '蠕蟲', desc: '一種韌體。', stages: { latent: { effects: [] }, active: { effects: [] }, spread: { effects: [] } } }],
    mech_frame: [{ id: 'mf_x', name: '偵察機', grade: 1, durability: 20, armor_bonus: 1, ap_bonus: 0, duration: 3, hardpoints: [1, 1, 1], backlash: [10, 25, 50, null] }],
    night_skill: [{ id: 'ns_x', name: '夜課' }],
    tuning: [
      { id: 'tn_x', name: '靜水', desc: '一種調校。', effects: [] },
      // 效果 tuning_fuse 的 to（換成的一般版）與效果 tuning 的 target（要指定人的調校；M7-tuning-engine）
      { id: 'tn_x_plain', name: '靜水・一般', desc: '一般版。', effects: [] },
      { id: 'tn_x_target', name: '忠犬', desc: '要指定一個人。', effects: [], target: 'person' },
    ],
    vehicle: [{ id: 'vh_x', name: '拼裝機車', class: 'motorcycle', brand: 'junk', grade: 1, price: 1800, trip_min: 14, cargo: 1, cover_hp: 20 }],
    tendency_tag: [{ id: 'submissive', name: '順從', axis: 'relation' }],
    city_event: [{ id: 'ce_x', name: '測試的大事', text: '街上出了一件事。', days: 2 }],
    blueprint: [
      { id: 'bp_x', kind: 'cyberware', name: '皮下裝甲', desc: '一片皮下裝甲。', brand: 'hz', grade: 1, legal: 'free', price: 900, require: [], optional: [], slot: 'torso', invasiveness: 'light', sink_cost: 2 },
      // 效果 gear_give 要有完整原廠零件的設計圖（fix-long T1）
      { id: 'bp_x_stock', kind: 'cyberware', name: '皮下裝甲・原廠', desc: '附了原廠零件的一片。', brand: 'hz', grade: 1, legal: 'free', price: 900, require: [{ type: 'plate' }], optional: [], slot: 'torso', invasiveness: 'light', sink_cost: 2, stock: { plate: 'pt_x' } },
    ],
    part: [{ id: 'pt_x', type: 'plate', name: '板材', desc: '一片板材。', material: 'mech', brand: 'hz', grade: 1, price: 10, cells: 1, legal: 'free' }],
  } as ContentPack['content'],
}
