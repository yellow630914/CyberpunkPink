import { GUIDE_IMAGES } from '../data/guideImages.generated'

/**
 * 指南頁的圖（0ll-C、v0.1.9 H3）：頁上的 image 是「圖：主畫面全景，用框標出……」這種描述，不是圖檔位址。
 * 只有 image 真的是圖檔位址（資料網址、http(s) 網址、站內路徑，或以圖檔副檔名結尾；玩家的世界包可以這樣寫）時才回它，其餘（描述）是 null。
 */
export function guideImageSrc(image: string | null | undefined): string | null {
  const s = (image ?? '').trim()
  if (s === '' || /\s/.test(s)) return null
  if (/^(data:image\/|https?:\/\/|\/)/i.test(s)) return s
  return /\.(png|jpe?g|gif|webp|svg)$/i.test(s) ? s : null
}

export interface GuidePicture { src: string; alt: string; w?: number; h?: number }

/**
 * 這一頁要畫的圖（page 從 0）：頁上自己寫了圖檔位址就用它；不然看內建的示意圖（public/guide/，清單由 scripts/guide-images.mjs 產生）。
 * 內建的只配「圖：」描述和清單一樣的那一頁：玩家的世界包改寫了這張指南的頁時，不拿原本的圖來配。都沒有是 null：不畫圖，也不畫空框。
 */
export function guidePicture(guideId: string, page: number, image: string | null | undefined, images: typeof GUIDE_IMAGES = GUIDE_IMAGES): GuidePicture | null {
  const own = guideImageSrc(image)
  if (own) return { src: own, alt: '' }
  const key = `${guideId}-${page + 1}`
  const hit = Object.hasOwn(images, key) ? images[key]! : null
  if (!hit || hit.for !== image) return null
  return { src: `${import.meta.env.BASE_URL}guide/${key}.webp`, alt: hit.for.replace(/^圖[：:]\s*/, ''), w: hit.w, h: hit.h }
}
