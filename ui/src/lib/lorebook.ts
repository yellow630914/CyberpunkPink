/**
 * 生圖（PROMPTS 第 10 節）的假資料，與「和預設比較」用的逐行差異。
 * 世界書（第 9 節）已接引擎（M7-ui-workshop-b）：條目在世界包的 lore_entry（示意世界包的在 data/demo/lore.ts），條目的編輯在 lib/loreEdit.ts，預算與狀態是引擎的。
 */

// ---- 生圖（PROMPTS 第 10 節） ----
export const IMAGE_DEFAULTS = {
  preprocess: '把立繪的資料或一段正文換成生圖的標籤。所有人物都是成年人。只寫看得到的東西：服裝、義體、姿勢、光線、場景。',
  storyboard: '從一段正文挑一到四個畫面，每個畫面一行：誰、在哪、做什麼、鏡頭。交給 submit_storyboard。',
  styles: [{ id: 'neon', name: '賽博龐克・霓虹・深紫黑', tags: 'cyberpunk, neon lights, rain, purple black palette' }, { id: 'manga', name: '漫畫網點', tags: 'manga screentone, ink lines, high contrast' }],
  style: 'neon',
  tagMap: [{ k: '義眼', v: 'cybernetic eye, glowing iris' }, { k: '義臂', v: 'chrome prosthetic arm' }, { k: '獸耳', v: 'animal ears' }, { k: '女僕服', v: 'maid outfit' }, { k: '霓虹龐克', v: 'neon punk fashion' }],
  negative: 'lowres, bad anatomy, extra fingers',
  negativeAdult: 'lowres, bad anatomy',
}
/** 年齡相關的負面標籤鎖住，玩家只能往後加（H5） */
export const LOCKED_NEGATIVE = 'child, loli, shota, underage, young-looking, petite child body'
export const IMAGE_ROUTES = [
  { what: '一般的紀錄、立繪', route: '一般' },
  { what: 'adult_soft 的紀錄', route: '一般：畫到曖昧為止' },
  { what: 'adult_scene 的紀錄', route: '成人（image_adult）；標籤照場景紀錄的體位與連接' },
  { what: '戰敗事件', route: '前半一般，後半有場景時成人' },
]

// ---- 和預設比較 ----
export type DiffLine = { op: ' ' | '+' | '-'; text: string }
/** 逐行差異（最長共同子序列）：預設是 a，現在是 b */
export function lineDiff(a: string, b: string): DiffLine[] {
  const A = a ? a.split('\n') : [], B = b ? b.split('\n') : []
  const n = A.length, m = B.length
  const L: number[][] = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const out: DiffLine[] = []
  let i = 0, j = 0
  while (i < n && j < m) {
    if (A[i] === B[j]) { out.push({ op: ' ', text: A[i] }); i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) out.push({ op: '-', text: A[i++] })
    else out.push({ op: '+', text: B[j++] })
  }
  while (i < n) out.push({ op: '-', text: A[i++] })
  while (j < m) out.push({ op: '+', text: B[j++] })
  return out
}
