import type { AudioAsset } from '@engine/src'

/**
 * 一槽要試的網址，照順序（docs/art/AUDIO.md 第 4 節）：玩家換過的放最前面，接著素材的每一個 src。
 * 最高準則：玩家換的檔與世界包的聲音原樣用，一個字也不檢查。有網址種類的（synth:、http:、https:、data:、blob:……）原樣；
 * 其他當相對路徑，前面接 base（`../`、開頭的 `/` 也照接）。
 */
export function audioUrls(slot: string, asset: AudioAsset | null, overrides: ReadonlyMap<string, string>, base: string): string[] {
  const own = overrides.get(slot)
  return [...(own ? [own] : []), ...(asset?.src ?? []).map((s) => (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) ? s : base + s))]
}
