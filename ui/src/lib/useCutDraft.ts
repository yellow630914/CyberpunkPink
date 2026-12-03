import { computed, reactive, ref, watch } from 'vue'
import type { AngleOption, CutDetail, CutInput } from '@engine/src/features/media'
import { MEDIA_ANGLE_INTENT } from '@engine/src/features/media'
import { MULTI_ANGLE, spentLast } from './mediaView'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 剪片的草稿（剪片分頁的狀態與送出）：選的素材、角度、巧思、抹黑的對象、玩家寫的標題與簡介。
 * 全部問引擎：放不放得進去、哪些角度選得了與原因、三個數字與片的次數（cutPreview）、能不能剪；這裡只管「現在選了什麼」與「送出」。
 * 選填的「你想怎麼講這個故事」（story）：AI 開著時判出角度、把那張角度卡標成選中（玩家可以改；判出來的角度一定在引擎給的清單裡）；AI 關著這一欄不出現。
 * 玩家寫的標題與簡介原樣送出（不 trim、不篩選、不用 maxlength 擋）；超過上限由引擎截斷，提醒是引擎回的句子。
 */
export function useCutDraft() {
  const e = useEngine()
  const ui = useUi()
  const parts = ref<string[]>([])
  const angle = ref('')
  const pick = ref<'draw' | 'trust' | ''>('')
  const blame = ref('')
  const title = ref('')
  const intro = ref('')
  /** 你想怎麼講這個故事（選填，原樣交給判讀） */
  const story = ref('')
  /** 角度是 AI 照 story 判出來的（玩家改選就清掉）；judging 是正在判 */
  const judged = ref(false)
  const judging = ref(false)
  /** 剛剛剪好的一支片：標題、引擎回的提醒（標題或簡介超過字數被截掉） */
  const last = ref<{ ref: string | null; title: string; notices: string[] } | null>(null)

  const footage = computed(() => spentLast(e.media.view().footage))
  const place = computed(() => e.media.place())
  /** 地點不對（不在住處或可以剪片的設施）：整個分頁上方一句原因；原因是引擎的 */
  const gate = computed(() => (place.value ? null : e.media.preview({ parts: [], angle: '' }).block))
  const options = computed<AngleOption[]>(() => e.media.angles(parts.value))
  /** 選的角度要不要指定對象（引擎的 AngleOption.needs_target：faction＝把責任導向哪一個勢力）；沒選或不用指定是 null */
  const needsTarget = computed(() => options.value.find((o) => o.id === angle.value)?.needs_target ?? null)
  /** 這一欄現在會不會用到 AI（判讀開著）；關著時畫面不顯示這一欄 */
  const storyOn = computed(() => e.ai.intentOn(MEDIA_ANGLE_INTENT))
  const input = computed<CutInput>(() => ({ parts: parts.value, angle: angle.value, ...(pick.value ? { pick: pick.value } : {}), ...(blame.value ? { blame: blame.value } : {}), title: title.value, intro: intro.value }))
  const preview = computed(() => e.media.preview(input.value))
  const detail = computed<CutDetail | null>(() => preview.value.detail)
  /** 風險到這個數字以上標成警告（規則表 risk.forged；引擎的 cutPreview.risk_warn） */
  const riskWarn = computed(() => preview.value.risk_warn)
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
  watch([story, parts], () => { judged.value = false }, { deep: true })
  /** 照 story 判角度：選了素材、寫了字、判讀開著才問；結果只有在引擎給的清單裡才會標成選中，沒判出來（退路）就不動玩家已經選的 */
  async function judge(): Promise<void> {
    if (judging.value || !storyOn.value || story.value === '' || parts.value.length === 0) return
    judging.value = true
    const r = await e.ai.readIntent(MEDIA_ANGLE_INTENT, story.value, { parts: [...parts.value] })
    judging.value = false
    const id = r?.source === 'ai' ? r.picks.angle?.[0] : undefined
    if (id && options.value.find((o) => o.id === id)?.can) { angle.value = id; judged.value = true }
  }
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
    judged.value = false
    return null
  }
  /** 剪：原樣把玩家寫的字送給引擎；成功之後清掉選擇，留下這一支的提醒 */
  async function cut(): Promise<boolean> {
    // 寫了故事、還沒選角度：先判一次
    if (angle.value === '' && story.value !== '') await judge()
    const r = await e.media.cut(input.value)
    if (r.status !== 'applied') { ui.toast(r.reason ?? '現在剪不了。', 'warn'); return false }
    const clip = e.media.view().clips[0]
    last.value = { ref: clip?.ref ?? null, title: clip?.title ?? '', notices: e.media.lastNotices() }
    parts.value = []; angle.value = ''; pick.value = ''; blame.value = ''; title.value = ''; intro.value = ''; story.value = ''; judged.value = false
    ui.toast('剪好了。')
    return true
  }
  return reactive({ parts, angle, pick, blame, title, intro, story, storyOn, judged, judging, judge, last, footage, place, gate, options, needsTarget, input, preview, detail, riskWarn, template, multi, reason, sourceWhy, toggle, chooseAngle, cut })
}
export type CutDraft = ReturnType<typeof useCutDraft>
