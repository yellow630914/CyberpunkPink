// 局部重繪的遮罩約定（暫定，dev/work/M7-ui-image-b.md）：白色是要重畫的地方，黑色是保留的（ComfyUI、NovelAI 的慣例）。
// OpenAI 圖片的編輯要的是「透明的地方重畫」：由它的服務層在送出前轉換（白 → 全透明、黑 → 不透明）。
// 只轉遮罩的像素，不看圖、不看提示詞。

/** 把 RGBA 像素就地轉成 OpenAI 的遮罩：越白越透明（alpha = 255 − 亮度），顏色全部變黑。 */
export function whiteToAlpha(rgba: Uint8ClampedArray | Uint8Array): void {
  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const luma = Math.round(0.299 * rgba[i]! + 0.587 * rgba[i + 1]! + 0.114 * rgba[i + 2]!)
    const a = rgba[i + 3]! === 0 ? 0 : 255 - luma
    rgba[i] = rgba[i + 1] = rgba[i + 2] = 0
    rgba[i + 3] = a
  }
}

export type MaskConverter = (bytes: Uint8Array, mime: string) => Promise<{ bytes: Uint8Array; mime: string }>

/** 瀏覽器版：用 createImageBitmap 解碼、畫布讀像素、轉完編成 PNG。沒有畫布的環境丟錯。 */
export const canvasMaskConverter: MaskConverter = async (bytes, mime) => {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas === 'undefined') throw new Error('這個環境不能轉換遮罩（沒有畫布）。')
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }))
  const canvas = new OffscreenCanvas(bmp.width, bmp.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('這個環境不能轉換遮罩（畫布不能用）。')
  ctx.drawImage(bmp, 0, 0)
  const img = ctx.getImageData(0, 0, bmp.width, bmp.height)
  whiteToAlpha(img.data)
  ctx.putImageData(img, 0, 0)
  const out = await canvas.convertToBlob({ type: 'image/png' })
  return { bytes: new Uint8Array(await out.arrayBuffer()), mime: 'image/png' }
}
