<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { ORGANS, ORGAN_IDS, formatTime, fromMinutes, genderLabel } from '@engine/src'
import type { OrganId } from '@engine/src'
import Hint from '../Hint.vue'
import QuoteCard from './QuoteCard.vue'
import type { QuoteRow } from './QuoteCard.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { spanText } from '../../lib/bodyView'
import { SURGERY_KIND_NAME, organsKey, organsName, parseOrgans, parsePrivate } from '../../lib/bodyworkView'

/**
 * 「手術」分頁（UI.md 8.5 節；features/bodywork 的 surgeryQuote／surgeryDraft）：現在的器官、選做完之後的器官組合、新裝的器官選大小與類型。
 * 價錢、時間、休養、做完之後的性別（引擎照 CHARACTER 1.3 的表算，只顯示、不給選）與所有擋住的原因（療程中、術後休養、義體、好感、沒選大小與類型）都是引擎的。
 * 整個分頁只在 bodyworkView 的 surgeryOffered 為真時由 ClinicDialog 掛上。
 */
const props = defineProps<{ organs?: string; priv?: string; who?: string }>()
const eng = useEngine()
const ui = useUi()
const view = computed(() => eng.bodywork.view(props.who))
const now = computed<OrganId[]>(() => eng.bodywork.sheet(props.who)?.organs ?? [])
const want = ref<OrganId[]>(parseOrgans(props.organs) ?? [...now.value])
const chosen = reactive<Partial<Record<OrganId, { size?: string; shape?: string }>>>(parsePrivate(props.priv))
const pay = ref<'cred' | 'cash'>('cred')
const toggle = (o: OrganId) => { want.value = ORGAN_IDS.filter((x) => (x === o ? !want.value.includes(x) : want.value.includes(x))) }
/** 新裝的器官（現在沒有、選了）才要選大小與類型 */
const added = computed(() => want.value.filter((o) => !now.value.includes(o)))
const setPart = (o: OrganId, key: 'size' | 'shape', v: string) => { chosen[o] = { ...chosen[o], [key]: v || undefined } }
const plan = computed(() => ({
  organs: want.value,
  private: Object.fromEntries(added.value.flatMap((o) => (chosen[o] ? [[o, { ...chosen[o] }]] : []))),
}))
const quote = computed(() => eng.bodywork.surgeryQuote(plan.value, props.who))
const reason = computed(() => (typeof quote.value === 'string' ? quote.value : eng.bodywork.surgeryBlock(plan.value, pay.value, props.who)))
const rows = computed<QuoteRow[]>(() => {
  const q = quote.value
  if (typeof q === 'string') return []
  return [
    { label: '種類', value: SURGERY_KIND_NAME[q.kind] },
    { label: '價錢', value: '', money: { kind: pay.value === 'cash' ? ('cash' as const) : ('acc' as const), amount: q.price } },
    { label: '手術時間', value: spanText(q.minutes) },
    { label: '術後休養', value: `${eng.bodywork.rule().surgery.recovery_days} 天` },
    { label: '做完之後的性別', value: genderLabel(q.gender), tone: 'ok' as const },
  ]
})
function go() {
  const why = eng.bodywork.surgery(plan.value, pay.value, props.who)
  if (why) ui.toast(why, 'warn')
  else { ui.toast(eng.bodywork.lastSummary() ?? '做完了。'); want.value = [...now.value]; for (const k of Object.keys(chosen)) delete chosen[k as OrganId] }
}
</script>

<template>
  <div class="cl" data-surgery-panel>
    <section class="panel cut pad stack">
      <p class="h">現在的器官<Hint title="生殖器手術">生殖器可以裝、拆、換，但至少要留一種。價錢不打折。手術之後的性別，由遊戲依身體的狀態決定，不能自己選。療程進行中、術後休養中、私密部位還裝著義體時，不能做這個手術。</Hint></p>
      <p class="big" :data-organs-now="organsKey(now)">{{ organsName(now) }}</p>
      <p v-if="view?.recoveryUntil !== null && view?.recoveryUntil !== undefined" class="blocking" data-recovery>術後休養到 {{ formatTime(fromMinutes(view.recoveryUntil)) }}。</p>
      <p class="h">做完之後的器官</p>
      <div class="segs" data-organ-pick>
        <button v-for="o in ORGAN_IDS" :key="o" type="button" :class="{ on: want.includes(o) }" :data-organ="o" @click="toggle(o)">{{ ORGANS[o].name }}</button>
      </div>
      <div v-for="o in added" :key="o" class="priv" :data-private="o">
        <b>新裝的{{ ORGANS[o].name }}</b>
        <label class="fld"><span class="k">{{ ORGANS[o].sizeName }}</span>
          <select class="inp" :aria-label="ORGANS[o].sizeName" :value="chosen[o]?.size ?? ''" @change="setPart(o, 'size', ($event.target as HTMLSelectElement).value)"><option value="">（選一個）</option><option v-for="x in ORGANS[o].size" :key="x" :value="x">{{ x }}</option></select></label>
        <label class="fld"><span class="k">{{ ORGANS[o].shapeName }}</span>
          <select class="inp" :aria-label="ORGANS[o].shapeName" :value="chosen[o]?.shape ?? ''" @change="setPart(o, 'shape', ($event.target as HTMLSelectElement).value)"><option value="">（選一個）</option><option v-for="x in ORGANS[o].shape" :key="x" :value="x">{{ x }}</option></select></label>
      </div>
    </section>
    <section class="stack">
      <div class="segs" data-pay-pick>
        <span class="k">付款</span>
        <button type="button" :class="{ on: pay === 'cred' }" data-pay="cred" @click="pay = 'cred'">帳戶</button>
        <button type="button" :class="{ on: pay === 'cash' }" data-pay="cash" @click="pay = 'cash'">現金</button>
      </div>
      <QuoteCard title="手術的報價（一次付清）" :rows="rows" :reason="reason" action="做手術" data-surgery-quote @go="go" />
    </section>
  </div>
</template>

<style scoped>
.cl { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.big { font-size: var(--fs-section); font-weight: 800; margin: 0; }
.priv { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--a); }
.fld { display: grid; gap: var(--space-1); }
.inp { width: 100%; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-body) var(--font); }
@media (max-width: 960px) { .cl { grid-template-columns: minmax(0, 1fr); } }
</style>
