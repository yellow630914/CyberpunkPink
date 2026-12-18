// 測試基礎建設：繁簡不分的比對鍵（core/util/script.ts 的 TextFold；dev/adr/0129）。
// 引擎不帶字典，正式的比對鍵由 ui 注入（逐字轉成簡體，ui/src/i18n/script.ts 的 textKey）。引擎的測試用這裡的小表：
// 只換表裡的字（繁 → 簡），其餘原樣，長度不變；夠測「原文對不上、換成比對鍵才對得上」與「兩個名字撞在一起」。

import type { TextFold } from '../core/util/script'

/** 一串「繁簡繁簡……」兩兩一組的字建一把比對鍵（只換表裡的字）。 */
export function tableFold(pairs: string): TextFold {
  const chars = [...pairs]
  if (chars.length % 2 !== 0) throw new Error(`tableFold：字要兩兩一組（繁、簡），拿到 ${chars.length} 個字`)
  const map = new Map<string, string>()
  for (let i = 0; i < chars.length; i += 2) map.set(chars[i]!, chars[i + 1]!)
  return (text) => [...text].map((c) => map.get(c) ?? c).join('')
}

/**
 * 測試用的比對鍵：常見的一小組字（測試世界裡的名字用得到的）。乾、幹 都換成 干，後 換成 后：測「比對鍵撞在一起時不猜」用。
 * 需要別的字時在測試裡另外用 tableFold 建。
 */
export const TEST_TEXT_FOLD: TextFold = tableFold(
  '鳴鸣藥药販贩賣卖機机後后乾干幹干麵面發发髮发裡里東东車车門门們们為为號号買买錢钱開开關关說说話话這这個个對对過过還还'
  + '療疗傷伤體体藍蓝綠绿紅红黃黄銀银鐵铁鏈链點点燈灯場场區区島岛館馆樓楼廳厅聽听見见覺觉腦脑電电網网線线頭头臉脸絲丝襪袜'
  + '狀状態态餓饿睏困勞劳興兴奮奋緊紧張张輕轻鬆松壓压濕湿熱热',
)
