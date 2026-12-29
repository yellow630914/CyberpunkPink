import { nextTick, onBeforeUnmount, onMounted, type Ref } from 'vue'

/**
 * 一個全頁離開再回來，停在原本的地方（v0.1.9 E4）：手機看的是哪一欄、每一欄捲到哪裡。選了什麼、寫到一半的字在各自的 store，不在這裡。
 * 只記在記憶體：重新整理就從頭看起。ready 是內容排好的時候（有的畫面進來才讀瀏覽器裡的東西）；keep 回 false 時不還原（指定要看別頁）。
 */
interface Place { pane: string; tops: Record<string, number> }
const places = new Map<string, Place>()

export function useKeepPlace(name: string, pane: Ref<string>, parts: readonly string[], o: { ready?: Promise<unknown>; keep?: () => boolean } = {}): void {
  const was = o.keep?.() === false ? undefined : places.get(name)
  if (was) pane.value = was.pane
  const at = (part: string): Element | null => (typeof document === 'undefined' ? null : document.querySelector(part))
  onMounted(async () => {
    if (!was) return
    await o.ready
    await nextTick()
    await nextTick()
    for (const [part, top] of Object.entries(was.tops)) at(part)?.scrollTo({ top })
  })
  onBeforeUnmount(() => { places.set(name, { pane: pane.value, tops: Object.fromEntries(parts.map(p => [p, at(p)?.scrollTop ?? 0])) }) })
}
