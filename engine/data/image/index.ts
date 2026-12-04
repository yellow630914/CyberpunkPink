// 生圖提示詞的預設（M7-image-data；格式見 README.md）。介面建 Game 時傳 imageDefaults: IMAGE_DEFAULTS。
// 出處：PROMPTS 10.1、10.3、10.8；DATA 第 16 節；dev/adr/0024「實作補記：M7-image-fix」第二節。
import styles from './styles.json'
import body from './tags/body.json'
import sex from './tags/sex.json'
import priv from './tags/private.json'
import cyber from './tags/cyber.json'
import wear from './tags/wear.json'
import scene from './tags/scene.json'
import negative from './negative.json'
import tweaks from './tweaks.json'
import sizes from './sizes.json'

export const IMAGE_DEFAULTS = {
  style: styles.style,
  styles: styles.styles,
  tags: { facts: { ...body, ...sex, ...priv, ...cyber, ...wear }, pov: scene.pov, place: scene.place, places: scene.places },
  negative,
  tweaks,
  sizes,
}
