<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MediaType } from '@engine/src/features/media'
import { MEDIA_TYPE_NAME } from '@engine/src/features/media'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'
import CountField from './CountField.vue'
import MaterialLine from './MaterialLine.vue'
import ForgeForm from './ForgeForm.vue'
import { GROUP_NAME, GROUP_ORDER, MULTI_ANGLE, cardName, spentLast } from '../../lib/mediaView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 剪片（第三個分頁）：三格放素材（放不進去的原因直接顯示）；七個角度的卡分中性、正面、爭議三組，寫傾向與「進輿論戰是哪一種牌」，選不了的灰掉並寫原因；
 * 即時預覽三個數字與片的次數（引擎的 cutPreview，含多機位的加成）；片的標題與簡介（選填）；剪一支片花一個時段。
 * 畫面不算品質、三個數字與次數，也不判斷能不能剪：地點、來源、角度的每一條都是引擎的原因。
 */
const emit = defineEmits<{ (e: 'done', ref: string | null): void }>()
const e = useEngine()
const ui = useUi()
const parts = ref<string[]>([])
const angle = ref('')
const pick = ref<'draw' | 'trust' | ''>('')
const blame = ref('')
const title = ref('')
const intro = ref('')
const lim = e.media.limits
/** 剪出來的片要導向哪一個勢力才算抹黑的角度 id（引擎的角度 id；選了它才出現勢力的選單） */
const BLAME_ANGLE = 'smear'

const view = computed(() => e.media.view())
const footage = computed(() => spentLast(view.value.footage))
const place = computed(() => e.media.place())
/** 地點不對（不在住處或可以剪片的設施）：整個分頁上方一句原因，按鈕灰掉；原因是引擎的 */
const gate = computed(() => (place.value ? null : e.media.preview({ parts: [], angle: '' }).block))
const options = computed(() => e.media.angles(parts.value))
const byGroup = computed(() => GROUP_ORDER.map((g) => ({ group: g, list: options.value.filter((o) => o.group === g) })).filter((x) => x.list.length > 0))
/** 這段素材單獨放進來的原因：每一種角度的原因都是同一句（來源本身不能剪）才算 */
function sourceWhy(ref: string): string | null {
  const list = e.media.angles([ref])
  const first = list[0]?.why ?? null
  return first !== null && list.every((o) => o.why === first) ? first : null
}
const input = computed(() => ({ parts: parts.value, angle: angle.value, ...(pick.value ? { pick: pick.value } : {}), ...(blame.value ? { blame: blame.value } : {}), title: title.value, intro: intro.value }))
const pv = computed(() => e.media.preview(input.value))
/** 沒寫標題與簡介時的模板字（引擎給的）：空著就顯示它 */
const tmpl = computed(() => e.media.preview({ ...input.value, title: '', intro: '' }).detail)
const detail = computed(() => pv.value.detail)
const multi = computed(() => (detail.value?.parts.draw ?? []).find((p) => p.label === MULTI_ANGLE) ?? null)
const factions = computed(() => e.media.factions().filter((f) => !(detail.value?.involves.factions ?? []).includes(f.id)))
const slots = computed(() => [0, 1, 2].map((i) => footage.value.find((f) => f.ref === parts.value[i]) ?? null))
const typeName = (t: string): string => MEDIA_TYPE_NAME[t as MediaType] ?? t

watch(options, (list) => { if (angle.value && list.find((o) => o.id === angle.value)?.can === false) angle.value = '' })
function toggle(ref: string): void {
  const i = parts.value.indexOf(ref)
  if (i >= 0) { parts.value.splice(i, 1); return }
  const why = sourceWhy(ref) ?? (parts.value.length >= 3 ? e.media.angles([...parts.value, ref])[0]?.why ?? null : null)
  if (why) { ui.toast(why, 'warn'); return }
  parts.value.push(ref)
}
function chooseAngle(id: string, why: string | null): void {
  if (why) { ui.toast(why, 'warn'); return }
  angle.value = id
}
const reason = computed(() => gate.value ?? (pv.value.ok ? null : pv.value.block))
async function doCut(): Promise<void> {
  const r = await e.media.cut(input.value)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '現在剪不了。', 'warn'); return }
  ui.toast('剪好了。')
  parts.value = []; angle.value = ''; pick.value = ''; blame.value = ''; title.value = ''; intro.value = ''
  emit('done', e.media.view().clips[0]?.ref ?? null)
}
</script>

<template>
  <div class="stack" data-cut-tab>
    <p v-if="gate" class="gate" data-gate>{{ gate }}</p>
    <div class="ct">
      <section class="panel cut pad stack">
        <p class="h">素材・選一到三段<Hint title="素材">剩 1 次的素材放不進去：剪完就是 0 次，片一出生就用完了。多機位：兩段以上來自同一件事、視角不同，看點多 1。</Hint></p>
        <div class="slots" data-slots>
          <span v-for="(s, i) in slots" :key="i" class="slot" :class="{ filled: !!s }" data-slot :data-slot-ref="s?.ref">
            <template v-if="s"><b>{{ s.title }}</b><small>{{ s.pov_text }}</small></template>
            <template v-else>空格</template>
          </span>
        </div>
        <p v-if="footage.length === 0" class="empty-note" data-no-footage>素材庫是空的。</p>
        <button v-for="f in footage" :key="f.ref" type="button" class="lrow" :class="{ on: parts.includes(f.ref), 'is-unavailable': !!sourceWhy(f.ref) }" :aria-disabled="sourceWhy(f.ref) ? 'true' : undefined" data-pick :data-pick-id="f.ref" @click="toggle(f.ref)">
          <MaterialLine :item="f" />
          <small v-if="sourceWhy(f.ref)" class="why" data-source-why>{{ sourceWhy(f.ref) }}</small>
        </button>
      </section>

      <section class="panel cut pad stack">
        <p class="h">角度<Hint title="角度">每個角度寫它的傾向（中性、正面、爭議）和進輿論戰是哪一種牌；素材的類型對不上的角度灰掉，原因寫出是哪一段。</Hint></p>
        <div v-for="g in byGroup" :key="g.group" class="grp" :data-group="g.group">
          <span class="k">{{ GROUP_NAME[g.group] }}</span>
          <div class="cards">
            <button v-for="a in g.list" :key="a.id" type="button" class="acard" :class="{ on: angle === a.id, 'is-unavailable': !a.can }" :aria-disabled="a.can ? undefined : 'true'" data-angle-card :data-angle-id="a.id" @click="chooseAngle(a.id, a.why)">
              <b>{{ a.name }}</b>
              <small data-tendency>傾向：{{ GROUP_NAME[a.group] }}</small>
              <small data-card-kind>進輿論戰：{{ cardName(a.card) }}</small>
              <small v-if="a.why && parts.length > 0" class="why" data-angle-why>{{ a.why }}</small>
            </button>
          </div>
        </div>
        <label v-if="angle === BLAME_ANGLE" class="fg">
          <span class="k">把責任導向哪一個勢力</span>
          <select v-model="blame" class="inp" data-blame><option value="">選一個</option><option v-for="f in factions" :key="f.id" :value="f.id">{{ f.name }}</option></select>
        </label>
        <div v-if="detail?.pick_can" class="fg" data-pick-row>
          <span class="k">剪輯的巧思：讓哪一項 +1</span>
          <label><input v-model="pick" type="radio" value="draw" data-pick-draw> 看點</label>
          <label><input v-model="pick" type="radio" value="trust" data-pick-trust> 可信</label>
        </div>

        <CountField v-model="title" field="title" label="標題" :limit="lim.title" :placeholder="tmpl?.title ?? '照角度與第一段素材自動取'" />
        <CountField v-model="intro" field="intro" label="簡介" :limit="lim.intro" multiline :placeholder="tmpl?.intro ?? '照第一段素材的說明自動寫'" />

        <div class="nums" data-preview>
          <div><span class="k">看點</span><b class="big" data-draw>{{ detail?.draw ?? '－' }}</b></div>
          <div><span class="k">可信</span><b class="big" data-trust>{{ detail?.trust ?? '－' }}</b></div>
          <div><span class="k">風險</span><b class="big" :class="{ 'warn-t': (detail?.risk ?? 0) >= 5 }" data-risk>{{ detail?.risk ?? '－' }}</b><small v-if="detail">d20 擲出 {{ detail.risk }} 以下出事</small></div>
          <div><span class="k">片的次數</span><b class="big" data-uses>{{ detail?.uses ?? '－' }}</b><small v-if="detail">品質 {{ detail.quality }}</small></div>
        </div>
        <p v-if="multi" class="multi" data-multi><span class="tag hot">多機位</span> 同一件事的不同視角：看點 {{ multi.value > 0 ? '+' : '' }}{{ multi.value }}</p>
        <div v-if="detail" class="parts" data-parts>
          <span v-for="p in detail.parts.draw" :key="'d' + p.label" class="tag" :class="{ hot: p.label === MULTI_ANGLE }">看點 {{ p.label }} {{ p.value > 0 ? '+' : '' }}{{ p.value }}</span>
          <span v-for="p in detail.parts.trust" :key="'t' + p.label" class="tag">可信 {{ p.label }} {{ p.value > 0 ? '+' : '' }}{{ p.value }}</span>
          <span v-for="p in detail.parts.risk" :key="'r' + p.label" class="tag">風險 {{ p.label }} {{ p.value > 0 ? '+' : '' }}{{ p.value }}</span>
        </div>
        <p v-if="detail" class="src" data-sources>
          <span v-for="s in detail.sources" :key="s.ref">「{{ s.title }}」剪完剩 {{ s.uses_after }} 次　</span>
          <template v-if="detail.types.length">（{{ detail.types.map(typeName).join('、') }}類）</template>
        </p>
        <p v-for="(n, i) in detail?.notices ?? []" :key="i" class="notice" data-notice>{{ n }}</p>
        <p v-if="!pv.ok && pv.block && !gate" class="why" data-block>{{ pv.block }}</p>
        <div class="go"><ReasonButton pri :reason="reason" data-cut @go="doCut">剪（花一個時段）</ReasonButton></div>
      </section>
    </div>
    <ForgeForm :gate="gate" />
  </div>
</template>

<style scoped>
.ct { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.h { margin: 0; font-weight: 800; }
.gate { margin: 0; padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--warn); color: var(--warn); font-weight: 700; }
.slots { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.slot { display: grid; align-content: center; min-height: 3.2em; padding: var(--space-3); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); color: var(--ink-3); font-size: var(--fs-xs); text-align: center; }
.slot.filled { color: var(--ink); box-shadow: inset 0 0 0 2px var(--a); }
.slot b { overflow-wrap: anywhere; }
.slot small { color: var(--ink-3); }
.lrow { flex-wrap: wrap; }
.why { color: var(--warn); font-size: var(--fs-xs); }
.grp { display: grid; gap: var(--space-2); }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: var(--space-3); }
.acard { display: grid; gap: var(--space-1); text-align: left; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); font: inherit; cursor: pointer; }
.acard.on { box-shadow: inset 0 0 0 2px var(--a); }
.acard small { color: var(--ink-3); font-size: var(--fs-xs); }
.acard .why { color: var(--warn); }
.fg { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; font-size: var(--fs-sm); }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-sm) var(--font); min-width: 0; max-width: 100%; }
.nums { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--space-3); }
.nums div { display: grid; background: var(--bg-2); padding: var(--space-3); }
.nums small { color: var(--ink-3); font-size: var(--fs-xs); }
.big { font-family: var(--mono); font-size: var(--fs-num); line-height: 1.1; }
.multi { margin: 0; color: var(--ink-2); }
.parts { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.src { margin: 0; color: var(--ink-3); font-size: var(--fs-xs); }
.notice { margin: 0; color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
@media (max-width: 900px) { .ct { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 720px) { .nums { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
