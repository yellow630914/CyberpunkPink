<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { BODY_FIELDS, BODY_FIELD_LABELS, BODY_PARTS } from '@engine/src'
import type { BodyField } from '@engine/src'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import QuoteCard from './QuoteCard.vue'
import type { QuoteRow } from './QuoteCard.vue'
import CourseProgress from './CourseProgress.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { fmt } from '../../lib/price'
import { SHAPE_UNSET, spanText } from '../../lib/bodyView'
import { parseCells } from '../../lib/bodyworkView'

/**
 * 「身體療程」分頁（UI.md 8.5 節；features/bodywork）：沒有療程時選格（十四格、每格一個目標值）、看報價、開始；進行中改成進度。
 * 價錢、級數、折扣、天數與原因句都是引擎的報價（courseQuote／courseDraft），這裡只編排；勾幾格、值對不對、錢夠不夠由引擎說。
 */
const props = defineProps<{ cells?: string; who?: string }>()
const eng = useEngine()
const ui = useUi()
const view = computed(() => eng.bodywork.view(props.who))
const pick = reactive<Partial<Record<BodyField, string>>>(parseCells(props.cells))
const pay = ref<'cred' | 'cash'>('cred')
const picked = computed(() => (Object.entries(pick) as Array<[BodyField, string]>).filter(([, v]) => v).map(([field, to]) => ({ field, to })))
const quote = computed(() => eng.bodywork.quote(picked.value, props.who))
const reason = computed(() => (typeof quote.value === 'string' ? quote.value : eng.bodywork.courseBlock(picked.value, pay.value, props.who)))
const rows = computed<QuoteRow[]>(() => {
  const q = quote.value
  if (typeof q === 'string') return []
  return [
    ...q.cells.map((c) => ({ label: BODY_FIELD_LABELS[c.field], value: `${c.steps} 級・${fmt(c.price)}` })),
    ...(q.source === 'garage' ? [{ label: '特色', value: `便宜、快、可能變異（${q.mutationPct}%）`, tone: 'warn' as const }] : []),
    ...(q.mult < 1 ? [{ label: '折扣', value: `×${q.mult}`, tone: 'ok' as const }] : []),
    { label: '總價', value: '', money: { kind: pay.value === 'cash' ? ('cash' as const) : ('acc' as const), amount: q.price } },
    { label: '長完要', value: `${q.days} 天（每 ${q.daysPerStep} 天一級）` },
    { label: '開始那天要待', value: spanText(q.minutes) },
  ]
})
function start() {
  const why = eng.bodywork.course(picked.value, pay.value, props.who)
  if (why) ui.toast(why, 'warn')
  else { ui.toast(eng.bodywork.lastSummary() ?? '療程開始了。'); for (const k of Object.keys(pick)) delete pick[k as BodyField] }
}
const garage = computed(() => view.value?.here?.source === 'garage')
const receptor = computed(() => (view.value?.receptorNeeded ? eng.bodywork.rule().receptor : null))
function checkReceptor() {
  const why = eng.bodywork.receptor(pay.value, props.who)
  if (why) ui.toast(why, 'warn')
  else ui.toast(eng.bodywork.lastSummary() ?? '受體檢驗做完了。')
}
const setPick = (f: BodyField, v: string) => { if (v) pick[f] = v; else delete pick[f] }
</script>

<template>
  <div class="course" data-course-panel>
    <section v-if="receptor" class="panel cut pad stack" data-receptor>
      <p class="h">先驗受體<Hint title="受體檢驗">男性主角第一次做療程之前，要先驗受體。結果一律是有反應。驗過之後，這一列就不再出現。</Hint></p>
      <div class="kv"><span>費用</span><b><MoneyTag :kind="pay === 'cash' ? 'cash' : 'acc'" :amount="receptor.price" :size="13" /></b></div>
      <div class="kv"><span>時間</span><b>{{ spanText(receptor.minutes) }}</b></div>
      <div class="go left"><ReasonButton sm pri :reason="eng.bodywork.receptorBlock(pay, props.who)" data-act="receptor" @go="checkReceptor">驗受體</ReasonButton></div>
    </section>

    <CourseProgress v-if="view?.course" :who="who" />
    <div v-else class="cl">
      <section class="panel cut pad stack" data-fields>
        <p class="h">選要改的格子<Hint title="身體的十四格">七個部位，每個部位各兩格。有級數的格子會朝目標一級一級長，每長一級要一段時間；臉的陽剛↔女性化與形狀類，各有自己的價錢。一次最多選幾格、哪些值選得了，以報價顯示的為準。</Hint></p>
        <div v-for="g in BODY_PARTS" :key="g.part" class="grp">
          <div class="k">{{ g.part }}</div>
          <label v-for="f in g.fields" :key="f" class="row" :class="{ on: !!pick[f] }" :data-field="f" :data-current="eng.bodywork.current(f, props.who) ?? ''">
            <span class="nm">{{ BODY_FIELD_LABELS[f] }}</span>
            <span class="cur tag">{{ eng.bodywork.current(f, props.who) ?? SHAPE_UNSET }}</span>
            <select class="inp" :aria-label="`${BODY_FIELD_LABELS[f]}的目標`" :value="pick[f] ?? ''" @change="setPick(f, ($event.target as HTMLSelectElement).value)">
              <option value="">（不改）</option>
              <option v-for="o in BODY_FIELDS[f]" :key="o" :value="o" :disabled="o === eng.bodywork.current(f, props.who)">{{ o }}</option>
            </select>
          </label>
        </div>
      </section>
      <section class="stack">
        <div class="segs" data-pay-pick>
          <span class="k">付款<Hint title="付款方式">付款方式在帳戶與現金之間二選一，一次付清，沒有分期；中途停止不退錢。</Hint></span>
          <button type="button" :class="{ on: pay === 'cred' }" data-pay="cred" @click="pay = 'cred'">帳戶</button>
          <button type="button" :class="{ on: pay === 'cash' }" data-pay="cash" @click="pay = 'cash'">現金</button>
        </div>
        <QuoteCard :title="garage ? '車庫的療程（一次付清）' : '療程的報價（一次付清）'" :rows="rows" :reason="reason" action="開始療程" data-course-quote @go="start" />
      </section>
    </div>
  </div>
</template>

<style scoped>
.course { display: grid; gap: var(--space-4); }
.cl { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.grp { display: grid; gap: var(--space-2); margin-bottom: var(--space-3); }
.row { display: grid; grid-template-columns: minmax(0, 9em) auto minmax(0, 1fr); gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-2); }
.row.on { box-shadow: inset 3px 0 0 var(--a); }
.nm { font-weight: 700; font-size: var(--fs-sm); }
.inp { width: 100%; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-body) var(--font); }
.go.left { justify-content: flex-start; }
@media (max-width: 960px) { .cl { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 480px) { .row { grid-template-columns: minmax(0, 1fr) auto; } .row .inp { grid-column: 1 / -1; } }
</style>
