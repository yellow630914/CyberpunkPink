// L6 功能 social 的 AI 接縫（M5-ai-media；dev/adr/0020 第十一節；MEDIA 13.1、13.2 節；AI_TASKS 3.22、4.5 節）。兩個文字槽（只換字，不改任何數字）與一個判讀：
//   post_text  social.post 的報告帶代辦（ref 是這一篇的 id）：正文 80 字以內、留言 1～5 句（每句 30 字以內）。留言實際收幾句由引擎照愛心的多寡定
//              （每 50 個愛心一句，最多 5 句；不到 50 個就一句都不收），AI 多給的句子丟掉。來源是成人的內容走成人路由。
//   feed_text  動態牆是純函式、不存狀態，所以這一槽寫進一個小的快取 state.ext.social.feed_text（貼文 id → 字，最多 100 筆）；feedView 有快取就用、沒有用模板。
//              沒有報告可以帶代辦：由介面在打開動態牆時對 feedFillRefs(…) 呼叫 Game.fillTexts('feed_text', refs)。報告帶 adult 的貼文只留固定的一句，不重寫。
//   判讀  post_take 發文的後果（M7-post-social；take.ts）：AI 對每個被提到的人與勢力挑一個數字（清單由規則表算）；AI 關著照素材種類查表。判讀只在介面發文前問，不改任何東西。
// 寫回去用一次 ext 變更整份換 state.ext.social（apply 是純函式：先讀出新的複本再改）。

import type { Change, GameState, Kernel } from '../../core'
import { feedView } from './feed'
import { installTake } from './take'
import { FEED_TEXT_KEEP, EXT, OWNER, REMARK_MAX, readSocial, remarkCount, socialRules, socialValue } from './model'
import type { FeedSource } from './model'
import { nameSaid } from './plain'

export const POST_SLOT = 'post_text'
export const FEED_SLOT = 'feed_text'
export const POST_TEXT_MAX = 80
export const REMARK_LINE_MAX = 30
/** 動態牆的一則貼文字數上限（工單沒寫，暫定 60）。 */
export const FEED_TEXT_MAX = 60

const SOURCE_NAME: Record<FeedSource, string> = { acquaintance: '認識的人', celebrity: '名人', rumor: '城市傳聞', witness: '路人目擊', party: '當事人' }

/** 一段字裡出現了哪些已知的名字（原本的字引用的名字，AI 重寫時也可以用）：這一局的角色、內容裡還沒登場的人（路數線提示要找的人）、動態牆的路人（r56：「黛比·瑞德」被改成「那一位」、「小凜」被改成「朋友」）。名字就是平常說話的字詞的（「大家」）要加引號才算（plainNames.ts）。 */
const namesIn = (k: Kernel, state: GameState, text: string): string[] => [
  ...Object.values(state.actors).map((a) => a.name),
  ...(k.content.hasKind('npc') ? k.content.list('npc').map((n) => String(n.name ?? '')) : []),
  ...socialRules(k).feed.passerby,
].filter((n) => n.length >= 2 && nameSaid(text, n))

const pcName = (state: GameState): string[] => (state.pc && state.actors[state.pc] ? [state.actors[state.pc]!.name] : [])

/** 動態牆現在顯示的貼文裡，還沒有 AI 寫的字、而且不是成人的那幾則（ref）：介面打開動態牆時交給 Game.fillTexts('feed_text', …)。 */
export function feedFillRefs(k: Kernel, state: GameState): string[] {
  const cache = readSocial(state).feed_text ?? {}
  return feedView(k, state).filter((p) => p.adult !== true && cache[p.id] === undefined).map((p) => p.id)
}

export function installAi(k: Kernel): void {
  installTake(k)

  k.texts.define({
    id: POST_SLOT, owner: OWNER, name: '貼文', describe: '替玩家剛發的一篇社群貼文寫正文，和幾句網友的留言（留言只是氣氛：不要引用貼文沒有的資訊）。',
    limits: { text: { max: POST_TEXT_MAX }, comments: { max: REMARK_LINE_MAX, lines: [1, REMARK_MAX] } },
    input(state, ref) {
      const p = readSocial(state).posts.find((x) => x.id === ref)
      if (!p) return null
      return {
        context: { 來源: p.kind === 'clip' ? '一支剪好的片' : '一段素材', 標題: p.title, 原本的貼文: p.text, 留言的句數: remarkCount(p.likes) },
        names: [...new Set([...pcName(state), ...namesIn(k, state, `${p.title}\n${p.text}`)])],
      }
    },
    adult: (state, ref) => readSocial(state).posts.find((x) => x.id === ref)?.adult === true,
    apply(state, ref, out) {
      const s = readSocial(state)
      const i = s.posts.findIndex((x) => x.id === ref)
      if (i < 0) return []
      const p = s.posts[i]!
      const n = remarkCount(p.likes)
      const { remarks: _old, ...rest } = p
      const remarks = (out.comments as string[]).slice(0, n)
      s.posts[i] = { ...rest, text: out.text as string, ...(remarks.length > 0 ? { remarks } : {}) }
      return [{ op: 'ext', key: EXT, value: socialValue(s) } as Change]
    },
  })

  k.texts.define({
    id: FEED_SLOT, owner: OWNER, name: '動態牆', describe: '把動態牆上一則別人發的貼文改寫成社群貼文的口氣（短短一兩句；意思、發的人與事情都不能變）。',
    limits: { text: { max: FEED_TEXT_MAX } },
    input(state, ref) {
      const p = feedView(k, state).find((x) => x.id === ref)
      if (!p || p.adult === true) return null
      const who = p.who ? (state.actors[p.who]?.name ?? (k.content.hasKind('npc') ? k.content.get('npc', p.who)?.name : undefined)) : undefined
      const whoName = typeof who === 'string' && who !== '' ? who : undefined
      return {
        context: { 來源: SOURCE_NAME[p.source], ...(whoName ? { 發的人: whoName } : {}), 原本的貼文: p.text },
        names: [...new Set([...(whoName ? [whoName] : []), ...pcName(state), ...namesIn(k, state, p.text)])],
      }
    },
    apply(state, ref, out) {
      const p = feedView(k, state).find((x) => x.id === ref)
      if (!p || p.adult === true) return []
      const s = readSocial(state)
      const entries = Object.entries(s.feed_text ?? {}).filter(([id]) => id !== ref)
      entries.push([ref, out.text as string])
      s.feed_text = Object.fromEntries(entries.slice(-FEED_TEXT_KEEP))
      return [{ op: 'ext', key: EXT, value: socialValue(s) } as Change]
    },
  })
}
