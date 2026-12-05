<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { fmt } from '../../lib/price'

/**
 * 洗錢（TRADE 7；M7-economy-gaps）：現金晶片換成帳上的錢，或反過來。據點的抽成、每週上限、這一週洗了多少、現在洗不洗得了（營業時間、星期、勢力好感、站的位置）
 * 與金額夠不夠都是引擎的（launderRows、launderBlock）；這裡只填方向與金額、送出。
 */
const props = defineProps<{ site: string }>()
const e = useEngine()
const ui = useUi()
const row = computed(() => e.trade.launderRows().find((r) => r.id === props.site) ?? null)
const to = ref<'cred' | 'cash'>('cred')
const amount = ref<number | null>(null)
const opts = computed(() => ({ site: props.site, to: to.value, amount: Math.floor(Number(amount.value ?? 0)) }))
const reason = computed(() => (amount.value === null || amount.value === undefined || Number(amount.value) < 1 ? '先寫要洗多少。' : e.trade.launderBlock(opts.value)))
async function go() {
  const r = await e.trade.launder(opts.value)
  const why = failText(r, '現在洗不了。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(lastReport(r)?.outcome.summary ?? '洗好了。')
  amount.value = null
}
</script>

<template>
  <section v-if="row" class="launder" data-launder>
    <p class="h">洗錢：{{ row.name }}<Hint title="洗錢">現金晶片換成帳上的錢（或反過來），店家抽一成；每週有上限。能不能洗、為什麼不能，是引擎說的。</Hint></p>
    <div class="kv"><span>抽成</span><b data-launder-fee>{{ Math.round(row.fee * 100) }}%</b></div>
    <div class="kv"><span>這一週</span><b class="mono" data-launder-left>已洗 <MoneyTag kind="cash" :amount="row.used" :size="12" />，還能洗 <MoneyTag kind="cash" :amount="row.left" :size="12" />（上限 {{ fmt(row.cap) }}）</b></div>
    <p v-if="row.block" class="blocking" data-launder-block>{{ row.block }}</p>
    <div class="go left">
      <label class="sr-only" for="launder-to">洗成什麼</label>
      <select id="launder-to" v-model="to" class="sel" data-launder-to>
        <option value="cred">現金晶片 → 帳戶</option>
        <option value="cash">帳戶 → 現金晶片</option>
      </select>
      <label class="sr-only" for="launder-amount">金額</label>
      <input id="launder-amount" v-model.number="amount" class="inp" type="number" min="1" step="1" placeholder="金額（抽成之前）" data-launder-amount>
      <ReasonButton sm pri :reason="reason" data-launder-go @go="go">洗</ReasonButton>
    </div>
  </section>
</template>

<style scoped>
.launder { display: grid; gap: var(--space-3); margin-top: var(--space-4); padding: var(--space-4); background: var(--bg-2); }
.kv { display: flex; justify-content: space-between; gap: var(--space-3); font-size: var(--fs-sm); flex-wrap: wrap; }
.kv span { color: var(--ink-3); }
.go.left { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.sel, .inp { max-width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 700 var(--fs-sm) var(--font); }
.inp { width: 12em; }
</style>
