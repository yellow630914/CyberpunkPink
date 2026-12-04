/**
 * 示意世界包的世界書（lore_entry；PROMPTS 第 9 節、DATA 第 15 節）：舊的假資料（lib/lorebook.ts 的 LORE_DEFAULTS）搬進世界包，工坊的世界書頁讀世界裡的 lore_entry。
 * 格式是酒館的世界書（uid、comment、key、content、order），本遊戲的欄位在 extensions.cpp。正式的條目由世界包帶，這份只是示意。
 */
const cpp = (o: Record<string, unknown>): { cpp: Record<string, unknown> } => ({ cpp: { topics: [], tasks: [], ...o } })

export function loreContent(): Record<string, unknown[]> {
  return {
    lore_entry: [
      { id: 'lore_ave42_mid', uid: 2001, comment: '四十二番街・中城段', name: '四十二番街・中城段', key: ['四十二番街', '中城段', '過載'], order: 10,
        content: '中城段是四十二番街的心臟。霓虹招牌一層疊一層，夜店「過載」的低頻從地板傳上來，人行道上擠滿下班的上班族、找客人的人偶與收保護費的人。這裡的人說話快、算錢更快。',
        extensions: cpp({ mode: 'district', districts: ['ave42'] }) },
      { id: 'lore_hive', uid: 2002, comment: '蜂巢', name: '蜂巢', key: ['蜂巢', '四號塔', '天井市場'], order: 11,
        content: '蜂巢是一片擠在一起的高樓，走廊連著走廊，天井裡掛滿晾衣繩。樓長收房租，互助會管水電，市警不進來。這裡的人窮，但認得彼此。',
        extensions: cpp({ mode: 'district', districts: ['hive'] }) },
      { id: 'lore_monroe', uid: 2003, comment: '夢露（公開）', name: '夢露（公開）', key: ['夢露'], order: 30,
        content: '夢露是四十二番街的中間人，在一間酒吧的後場接案。她說話慢，記性很好，從不在電話裡談價錢。',
        extensions: cpp({ mode: 'keyword' }) },
      { id: 'lore_monroe_secret', uid: 2004, comment: '夢露（揭露後）', name: '夢露（揭露後）', key: ['夢露'], order: 31,
        content: '夢露年輕時替緋櫻的稽核部做過事，她手上有幾份當年的帳。這件事只有少數人知道。',
        extensions: cpp({ mode: 'keyword', gate: { flags: ['monroe_truth'] } }) },
      { id: 'lore_lace', uid: 2005, comment: '蕾絲', name: '蕾絲', key: ['蕾絲', '粉蕾絲', '白蕾絲'], order: 20,
        content: '蕾絲是企業子網的守衛程式，外觀是穿著蕾絲制服的人形。白的拉警報，粉的把入侵者灌到過載、釘在線上，黑的很少見。',
        extensions: cpp({ mode: 'layer', layer: 'net' }) },
      { id: 'lore_city', uid: 2006, comment: '緋夜城的氛圍', name: '緋夜城的氛圍', key: [], order: 1, constant: true,
        content: '緋夜城永遠是夜晚的顏色：雨、霓虹、蜂巢的晾衣繩、冠冕區的玻璃。橋把每個人接上內海，感官是貨幣，帳單是敵人。',
        extensions: cpp({ mode: 'constant' }) },
      { id: 'lore_adult_base', uid: 2007, comment: '成人的敘事傾向', name: '成人的敘事傾向', key: [], order: 2, constant: true,
        content: '在這座城裡，感載就是快感的物理：橋把觸覺放大、把情緒寫進身體。所有角色都是成年人。',
        extensions: cpp({ mode: 'constant', adult: true }) },
    ],
  }
}
