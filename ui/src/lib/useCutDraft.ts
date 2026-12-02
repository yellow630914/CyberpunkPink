import { computed, reactive, ref, watch } from 'vue'
import type { AngleOption, CutDetail, CutInput } from '@engine/src/features/media'
import { MULTI_ANGLE, spentLast } from './mediaView'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 剪片的草稿（剪片分頁的狀態與送出）：選的素材、角度、巧思、抹黑的對象、玩家寫的標題與簡介。
 * 全部問引擎：放不放得進去、哪些角度選得了與原因、三個數字與片的次數（cutPreview）、能不能剪；這裡只管「現在選了什麼」與「送出」。
 * 玩家寫的標題與簡介原樣送出（不 trim、不篩選、不用 maxlength 擋）；超過上限由引擎截斷，提醒是引擎回的句子。
 */
/** 抹黑的角度 id（引擎的角度）：選了它才要指定把責任導向哪一個勢力 */
export const BLAME_ANGLE = 'smear'

export function useCutDraft() {
  const e = useEngine()
  const ui = useUi()
  const parts = ref<string[]>([])
  const angle = ref('')
  const pick = ref<'draw' | 'trust' | ''>('')
  const blame = ref('')
  const title = ref('')
  const intro = ref('')
  /** 剛剛剪好的一支片：標題、引擎回的提醒（標題或簡介超過字數被截掉） */
  const last = ref<{ ref: string | null; title: string; notices: string[] } | null>(null)

  const footage = computed(() => spentLast(e.media.view().footage))
  const place = computed(() => e.media.place())
  /** 地點不對（不在住處或可以剪片的設施）：整個分頁上方一句原因；原因是引擎的 */
  const gate = computed(() => (place.value ? null : e.media.preview({ parts: [], angle: '' }).block))
  const options = computed<AngleOption[]>(() => e.media.angles(parts.value))
  const input = computed<CutInput>(() => ({ parts: parts.value, angle: angle.value, ...(pick.value ? { pick: pick.value } : {}), ...(blame.value ? { blame: blame.value } : {}), title: title.value, intro: intro.value }))
  const preview = computed(() => e.media.preview(input.value))
  const detail = computed<CutDetail | null>(() => preview.value.detail)
  /** 沒寫標題與簡介時的模板字（引擎給的）：空著就顯示它 */
  const template = computed(() => e.media.preview({ ...input.value, title: '', intro: '' }).detail)
  const multi = computed(() => (detail.value?.parts.draw ?? []).find((p) => p.label === MULTI_ANGLE) ?? null)
  const reason = computed(() => gate.value ?? (preview.value.ok ? null : preview.value.block))

  /** 這段素材單獨放進來的原因：每一種角度的原因都是同一句（來源本身不能剪）才算 */
  function sourceWhy(ref: string): string | null {
    const list = e.media.angles([ref])
    const first = list[0]?.why ?? null
    return first !== null && list.every((o) => o.why === first) ? first : null
  }
  watch(options, (list) => { if (angle.value && list.find((o) => o.id === angle.value)?.can === false) angle.value = '' })
  /** 放進去或拿出來；放不進去（只剩 1 次、已經三段）回傳引擎的原因，不放 */
  function toggle(ref: string): string | null {
    const i = parts.value.indexOf(ref)
    if (i >= 0) { parts.value.splice(i, 1); return null }
    const why = sourceWhy(ref) ?? (parts.value.length >= 3 ? e.media.angles([...parts.value, ref])[0]?.why ?? null : null)
    if (why) { ui.toast(why, 'warn'); return why }
    parts.value.push(ref)
    return null
  }
  function chooseAngle(id: string): string | null {
    const why = options.value.find((o) => o.id === id)?.why ?? null
    if (why) { ui.toast(why, 'warn'); return why }
    angle.value = id
    return null
  }
  /** 剪：原樣把玩家寫的字送給引擎；成功之後清掉選擇，留下這一支的提醒 */
  async function cut(): Promise<boolean> {
    const r = await e.media.cut(input.value)
    if (r.status !== 'applied') { ui.toast(r.reason ?? '現在剪不了。', 'warn'); return false }
    const clip = e.media.view().clips[0]
    last.value = { ref: clip?.ref ?? null, title: clip?.title ?? '', notices: e.media.lastNotices() }
    parts.value = []; angle.value = ''; pick.value = ''; blame.value = ''; title.value = ''; intro.value = ''
    ui.toast('剪好了。')
    return true
  }
  return reactive({ parts, angle, pick, blame, title, intro, last, footage, place, gate, options, input, preview, detail, template, multi, reason, sourceWhy, toggle, chooseAngle, cut })
}
export type CutDraft = ReturnType<typeof useCutDraft>
