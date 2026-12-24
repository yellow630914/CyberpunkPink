<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { SLOT_DIRECTIONS, SLOT_DIRECTION_NAME, SLOT_HOURS, SLOT_RESULTS, SLOT_RESULT_NAME, SLOT_TAGS, SLOT_TAG_NAME } from '@engine/src/features/live'
import { LIVE_PLAN_INTENT, planOfPicks } from '@engine/src/features/live'
import type { SlotInput } from '@engine/src/features/live'
import GradeBadge from '../GradeBadge.vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { textCount } from '../../lib/mediaView'
import { signed } from '../../lib/liveView'

/**
 * 時段直播的開播表單（MEDIA 1.3、UI 6.3）：四種的卡（不能開的灰掉並寫引擎的原因）、時長 1～3 小時、選填的描述、標籤與表演方向（兩個選填的下拉，第三波之前由玩家選）、
 * 鏡頭（第一人稱的標示）、預覽（檢定的每一項、難度、四種結果的機率與熱度、上限）。「開播」送引擎的 slotStart。
 * AI 開著而且描述有字時，按「開播」先請引擎判讀（live_plan）：判出來的標籤與方向顯示成兩個下拉（可以改），按「確認開播」才送出；AI 關著（或描述空著）照舊直接是兩個下拉。
 * 描述是玩家打的字：原樣放進引擎（不 trim、不篩選、不設 maxlength；上限與截斷是引擎的，這裡只顯示字數）。檢定與熱度全是引擎 slotPreview 的答案。
 */
const emit = defineEmits<{ (e: 'started'): void }>()
const e = useEngine()
const ui = useUi()

const options = computed(() => e.live.slotOptions())
const kind = ref<string>('')
watch(options, (list) => { if (!list.some((o) => o.id === kind.value)) kind.value = (list.find((o) => o.can) ?? list[0])?.id ?? '' }, { immediate: true })
const hours = ref<number>(1)
const text = ref('')
const tag1 = ref('')
const tag2 = ref('')
const direction = ref('')
const camera = ref<string | undefined>(undefined)
const busy = ref(false)
/** 描述有字、這個判讀開著：開播前先判讀、讓玩家確認（描述原樣交給引擎，這裡只看有沒有字） */
const wantRead = computed(() => text.value !== '' && e.ai.intentOn(LIVE_PLAN_INTENT))
/** 已經判過、等玩家確認：source 是判讀用了 AI 還是退路（AI 沒成） */
const judged = ref<{ source: 'ai' | 'fallback' } | null>(null)
const reading = ref(false)
watch(text, () => { judged.value = null })
watch(wantRead, (on) => { if (!on) judged.value = null })
const lenses = computed(() => e.live.lenses())

const input = computed<SlotInput>(() => {
  const tags = [...new Set([tag1.value, tag2.value].filter((t) => t !== ''))]
  return {
    kind: kind.value, hours: hours.value, ...(text.value.length > 0 ? { text: text.value } : {}),
    plan: { tags, ...(direction.value ? { direction: direction.value } : {}) }, ...(camera.value ? { camera: camera.value } : {}),
  }
})
const pv = computed(() => e.live.slotPreview(input.value))
const why = computed(() => (pv.value.ok ? null : pv.value.blocks.join('')))
const chars = computed(() => textCount(text.value))
const skillName = (id: string): string => e.contentName('skill', id) ?? id
const fpLine = computed(() => {
  const r = e.live.rules().first_person
  return pv.value.kind?.id === 'adult' ? `成人時段直播的第一人稱：總熱度 +${r.adult_heat}（預覽已算進去）。` : `第一人稱直播：收播時換成的訂閱 ×${r.subs_mult}。`
})
watch(() => pv.value.cameras.map((c) => c.id).join(), () => { if (camera.value && !pv.value.cameras.some((c) => c.id === camera.value)) camera.value = undefined })

function pickKind(o: { id: string; can: boolean; why: string | null }): void {
  if (!o.can) { ui.toast(o.why ?? '現在開不了這一種。', 'warn'); return }
  kind.value = o.id
}
async function start(): Promise<void> {
  if (busy.value || reading.value) return
  if (wantRead.value && !judged.value) {
    reading.value = true
    let r: Awaited<ReturnType<typeof e.ai.readIntent>>
    try { r = await e.ai.readIntent(LIVE_PLAN_INTENT, text.value) } finally { reading.value = false }
    const plan = planOfPicks(r?.picks)
    tag1.value = plan.tags[0] ?? ''
    tag2.value = plan.tags[1] ?? ''
    direction.value = plan.direction ?? ''
    judged.value = { source: r?.source ?? 'fallback' }
    return
  }
  busy.value = true
  let r: Awaited<ReturnType<typeof e.live.slotStart>>
  try { r = await e.live.slotStart(input.value) } finally { busy.value = false }
  for (const n of r.notices ?? []) ui.toast(n)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '現在開不了時段直播。', 'warn'); return }
  const clamp = lastReport(r)?.clamps ?? []
  for (const c of clamp) ui.toast(c.notice)
  emit('started')
}
</script>

<template>
  <div class="sf" data-slot-form>
    <p class="h">種類<Hint title="時段直播">不掛在任何活動上，佔 1～3 個小時的自由時段，在你現在的地方開播。要擲一次表演檢定決定熱度；播完後，熱度會換成訂閱與打賞，並留下一則紀錄。沒有素材的限制。直播中不能做別的事，要先收播。</Hint></p>
    <div class="kinds" role="radiogroup" aria-label="直播的種類">
      <button v-for="o in options" :key="o.id" type="button" class="kind" :class="{ on: kind === o.id, 'is-unavailable': !o.can }" role="radio" :aria-checked="kind === o.id" :aria-disabled="!o.can || undefined" :title="o.why || undefined" data-slot-kind :data-kind="o.id" @click="pickKind(o)">
        <b>{{ o.name }}</b>
        <small>{{ o.skills.map(skillName).join('、') }}・難度 {{ o.dc }}</small>
        <small class="mono">起始熱度 {{ o.start_heat }}</small>
        <small v-if="!o.can" class="why" data-kind-why>{{ o.why }}</small>
      </button>
    </div>

    <p class="h">時長</p>
    <div class="hours" role="radiogroup" aria-label="時長">
      <button v-for="h in SLOT_HOURS" :key="h" type="button" class="btn sm" :class="{ pri: hours === h }" role="radio" :aria-checked="hours === h" data-slot-hours :data-hours="h" @click="hours = h">{{ h }} 小時</button>
    </div>

    <p class="h">方式（選填）</p>
    <textarea v-model="text" class="inp" rows="2" aria-label="自訂描述" placeholder="例：在天台彈吉他、順便吐槽樓下的店" data-slot-text />
    <div class="cnt" :class="{ over: chars > pv.text_max }" data-slot-count>{{ chars }}／{{ pv.text_max }} 字<span v-if="chars > pv.text_max">（超過的字系統不收）</span></div>
    <p v-if="judged" class="t-fine" data-slot-judged :data-source="judged.source">{{ judged.source === 'ai' ? '照你的描述判出來的標籤與方向（可以改），確認後才開播。' : '這次沒判出來，先放「不選」，可以自己選，確認後才開播。' }}</p>
    <p v-else-if="wantRead" class="t-fine" data-slot-ai-note>AI 會先判標籤與方向<Hint>AI 開著：按「開播」時會先照描述判出標籤與方向，給你確認。</Hint></p>
    <p v-else class="t-fine" data-slot-ai-note>標籤與方向照你選的<Hint>AI 開著時會照描述挑標籤與方向；現在照你選的。</Hint></p>
    <div v-if="!wantRead || judged" class="plan" data-slot-plan>
      <label>標籤（選填，最多兩個）
        <select v-model="tag1" class="inp" aria-label="標籤一" data-slot-tag1><option value="">不選</option><option v-for="t in SLOT_TAGS" :key="t" :value="t">{{ SLOT_TAG_NAME[t] }}</option></select>
      </label>
      <label v-if="tag1">
        <span class="sr-only">第二個標籤</span>
        <select v-model="tag2" class="inp" aria-label="標籤二" data-slot-tag2><option value="">不選</option><option v-for="t in SLOT_TAGS.filter((x) => x !== tag1)" :key="t" :value="t">{{ SLOT_TAG_NAME[t] }}</option></select>
      </label>
      <label>表演的方向（選填）
        <select v-model="direction" class="inp" aria-label="表演的方向" data-slot-direction><option value="">不選</option><option v-for="d in SLOT_DIRECTIONS" :key="d" :value="d">{{ SLOT_DIRECTION_NAME[d] }}</option></select>
      </label>
    </div>

    <template v-if="lenses.length">
      <p class="h">鏡頭<Hint title="鏡頭">你選的鏡頭的視角，就是這場直播的視角，也是播完留下的紀錄的視角。只用主角自己的錄影義體開播，是第一人稱直播；監視器（含針孔）與別人的義眼不能開直播。</Hint></p>
      <label v-for="l in lenses" :key="l.id" class="lens" :class="{ no: !l.live }" data-lens :data-lens-id="l.id">
        <input type="radio" name="slot-lens" :disabled="!l.live" :checked="camera === l.id || (camera === undefined && pv.camera?.id === l.id)" :aria-label="l.label" @change="camera = l.id">
        <span class="tx"><b>{{ l.label }}</b><small>{{ l.pov_text }}</small></span>
        <GradeBadge :grade="l.grade" small />
        <span v-if="l.first_person" class="tag">第一人稱</span>
        <span v-if="!l.live" class="tag" data-lens-no>不能開直播</span>
      </label>
    </template>
    <div v-if="pv.first_person" class="fp" data-first-person><span class="tag hot">第一人稱直播</span><small>{{ fpLine }}</small></div>

    <section class="pre panel cut pad" aria-label="預覽" data-slot-preview>
      <p class="h">預覽<Hint title="預覽">檢定是 1d20 ＋ 基本功 ＋ 方向 ＋ 設備，對上依訂閱定出的難度。總熱度 ＝ 起始熱度 ＋ 檢定的結果 ＋（時長 − 1），最高 {{ pv.cap }}。機率與熱度由遊戲計算。</Hint></p>
      <template v-if="pv.roll">
        <div class="kv"><span>檢定</span><b class="mono" data-roll-bonus>1d20 {{ signed(pv.roll.bonus) }}（{{ skillName(pv.roll.skill) }}）對難度 {{ pv.roll.dc }}</b></div>
        <ul class="parts"><li v-for="(p, i) in pv.roll.parts" :key="i" data-roll-part><span>{{ p.label }}</span><b class="mono">{{ signed(p.value) }}</b></li></ul>
        <ul class="parts"><li v-for="(p, i) in pv.roll.dc_parts" :key="i" data-dc-part><span>{{ p.label }}</span><b class="mono">{{ p.value }}</b></li></ul>
      </template>
      <template v-if="pv.start">
        <div class="kv"><span>起始熱度</span><b class="mono" data-start>{{ pv.start.value }}</b></div>
        <ul class="parts"><li v-for="(p, i) in pv.start.parts" :key="i"><span>{{ p.label }}</span><b class="mono">{{ p.value }}</b></li></ul>
      </template>
      <table v-if="pv.chance && pv.heat" class="res" data-slot-results>
        <thead><tr><th>結果</th><th>機率</th><th>檢定換的熱度</th><th>總熱度（上限 {{ pv.cap }}）</th><th>打賞</th></tr></thead>
        <tbody>
          <tr v-for="r in SLOT_RESULTS" :key="r" :data-result="r"><td>{{ SLOT_RESULT_NAME[r] }}</td><td class="mono" data-chance>{{ pv.chance![r] }}%</td><td class="mono">+{{ pv.gain[r] }}</td><td class="mono" data-heat>{{ pv.heat![r] }}</td><td class="mono" data-slot-tips>{{ (pv.tips?.[r] ?? 0).toLocaleString('en-US') }}</td></tr>
        </tbody>
      </table>
      <p v-if="pv.scene" class="t-fine" data-slot-scene>單人場景（最多 {{ pv.scene_rounds }} 個回合）・打賞 ×{{ pv.tips_mult ?? 1 }}<Hint>走單人場景：不擲檢定，開播之後按「開始表演」，演一場有觀眾的單人場景；熱度從起始熱度起算，場景裡每個行動都加熱度，場景結束照節奏加減。</Hint></p>
      <p v-if="pv.minutes" class="t-fine" data-slot-minutes>開播花 {{ pv.minutes.start }} 分鐘、收播再花 {{ pv.minutes.end }} 分鐘。</p>
      <p v-if="why" class="warn" data-slot-block>{{ why }}</p>
    </section>

    <div class="go"><ReasonButton pri :reason="why ?? (reading ? '正在判讀你的描述。' : null)" data-slot-start @go="start">{{ judged ? '確認開播' : '開播' }}</ReasonButton></div>
  </div>
</template>

<style scoped>
.sf { display: grid; gap: var(--space-3); align-content: start; min-width: 0; }
.h { margin: 0; display: flex; align-items: center; gap: var(--space-2); font-weight: 800; }
.kinds { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
.kind { display: grid; gap: var(--space-1); text-align: left; padding: var(--space-3) var(--space-4); background: var(--bg-2); color: var(--ink); border: 0; cursor: pointer; font: inherit; box-shadow: inset 0 0 0 2px var(--line); }
.kind.on { box-shadow: inset 0 0 0 3px var(--a); }
.kind small { color: var(--ink-3); font-size: var(--fs-fine); }
.kind .why { color: var(--warn); }
.kind.is-unavailable { opacity: .6; cursor: help; }
.hours { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-sm) var(--font); min-width: 0; max-width: 100%; width: 100%; resize: vertical; }
select.inp { width: auto; }
.cnt { font-size: var(--fs-fine); color: var(--ink-3); text-align: right; }
.cnt.over { color: var(--hp); }
.plan { display: flex; gap: var(--space-4); flex-wrap: wrap; align-items: end; }
.plan label { display: grid; gap: var(--space-2); font-size: var(--fs-xs); color: var(--ink-2); }
.lens { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-2); cursor: pointer; }
.lens.no { opacity: .6; cursor: not-allowed; }
.lens .tx { flex: 1; display: grid; min-width: 0; }
.lens small { color: var(--ink-3); font-size: var(--fs-fine); }
.fp { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.fp small { color: var(--ink-2); }
.pre { display: grid; gap: var(--space-2); }
.parts { list-style: none; margin: 0; padding: 0 0 0 var(--space-4); display: grid; gap: var(--space-1); font-size: var(--fs-xs); color: var(--ink-2); }
.parts li { display: flex; gap: var(--space-3); }
.res { width: 100%; border-collapse: collapse; font-size: var(--fs-xs); }
.res th, .res td { padding: var(--space-2) var(--space-3); text-align: left; border-bottom: 1px solid var(--line); }
.res th { color: var(--ink-3); font-weight: 800; }
.warn { margin: 0; color: var(--warn); font-size: var(--fs-sm); }
.go { display: flex; justify-content: flex-end; }
</style>
