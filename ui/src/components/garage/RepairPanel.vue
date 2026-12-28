<script setup lang="ts">
import { brandName } from '../../lib/displayName'
import { computed, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import type { GarageView } from '@engine/src/features/mech'
import { SERVICE_LABEL, chanceText, gradeName, minutesText, partPriceText, partRows, partSource } from '../../lib/garageView'

/**
 * 修理與大修、緊急處理：兩欄估價（自己修：錢、板材、時間、DC 與成功率；送修：錢、板材、時間），可以只修一部分。
 * 不在能修的地方、機甲損毀、錢不夠、板材不夠……都是引擎的 block，整頁寫一句原因，按鈕灰掉。數字全是引擎的 repairQuote、overhaulQuote。
 */
const props = defineProps<{ view: GarageView }>()
const e = useEngine()
const ui = useUi()

const missing = computed(() => Math.max(0, props.view.hull.max - props.view.hull.now))
const pts = ref(missing.value)
watch(() => [props.view.id, missing.value], () => { pts.value = missing.value })
const quote = computed(() => e.garage.repairQuote(props.view.id, pts.value))
const oh = computed(() => e.garage.overhaulQuote(props.view.id))
const patchWhy = computed(() => e.garage.patchBlock(props.view.id))
/** 整頁的原因：兩欄都做不到而且原因一樣（不在地方、損毀、機甲不在……）時寫一句 */
const pageWhy = computed(() => {
  const q = quote.value
  if (!q) return null
  return q.self.block && q.self.block === q.shop.block ? q.self.block : null
})
const step = (n: number) => { pts.value = Math.max(0, Math.min(missing.value, pts.value + n)) }
function say(r: { why: string | null; lines: string[] }) { if (r.why) ui.toast(r.why, 'warn'); else ui.toast(r.lines[0] ?? '做完了。') }
const repair = (how: 'self' | 'shop') => say(e.garage.repair(props.view.id, pts.value, how))
const overhaul = (how: 'self' | 'shop') => say(e.garage.overhaul(props.view.id, how))
</script>

<template>
  <section class="panel cut pad" data-repair-panel>
    <p class="h">修理的估價<Hint>地方不同，價錢與時間也不同：自己的整備架便宜，但要擲檢定；修車廠與整備坑按原價收費，不用擲檢定；原廠只收登記在案的。每 20 點耐久（不滿 20 也算）要一件板材。</Hint></p>
    <p v-if="pageWhy" class="blocking" data-repair-why>{{ pageWhy }}</p>
    <div class="stepper"><button type="button" aria-label="少修 5 點" @click="step(-5)">−</button><b data-repair-points>{{ pts }}</b><button type="button" aria-label="多修 5 點" @click="step(5)">＋</button><span class="t-fine">／缺 {{ missing }} 點</span></div>
    <div v-if="quote" class="grid2" style="--col-min: 140px; margin-top: var(--space-3)">
      <div class="q" data-quote="self">
        <b>自己修<small>（{{ SERVICE_LABEL[quote.self.service] }}）</small></b>
        <small>材料 <MoneyTag kind="acc" :amount="quote.self.money" :size="12" />・板材 {{ quote.self.plates }}・{{ minutesText(quote.self.minutes) }}</small>
        <small>{{ chanceText(quote.self.check) }}</small>
        <ReasonButton sm :reason="quote.self.block" data-repair-self @go="repair('self')">自己修</ReasonButton>
      </div>
      <div class="q" data-quote="shop">
        <b>送修<small>（{{ SERVICE_LABEL[quote.shop.service] }}）</small></b>
        <small><MoneyTag kind="acc" :amount="quote.shop.money" :size="12" />・板材 {{ quote.shop.plates }}・{{ minutesText(quote.shop.minutes) }}</small>
        <small>不用擲</small>
        <ReasonButton sm pri :reason="quote.shop.block" data-repair-shop @go="repair('shop')">送修</ReasonButton>
      </div>
    </div>
    <p v-if="quote && !pageWhy && (quote.self.block || quote.shop.block)" class="t-fine" data-repair-notes>
      <span v-if="quote.self.block">自己修：{{ quote.self.block }}</span><br v-if="quote.self.block && quote.shop.block" /><span v-if="quote.shop.block">送修：{{ quote.shop.block }}</span>
    </p>

    <p class="h" style="margin-top: var(--space-4)">緊急處理<Hint>不在戰鬥中就可以修，副本裡兩個階段之間也行：要一件板材、一小時，並通過機械檢定，成功時回復一點耐久。每次休息只能修一次，損毀的機甲修不了。</Hint></p>
    <ReasonButton sm :reason="patchWhy" data-patch @go="say(e.garage.patch(view.id))">緊急處理</ReasonButton>
    <p v-if="patchWhy" class="t-fine">{{ patchWhy }}</p>
  </section>

  <section v-if="oh" class="panel cut pad" data-overhaul>
    <p class="h">大修<Hint>損毀的機甲與剛買來的骨架，要大修一次才能啟動。費用是修滿的修理費 × 2（自己修減半），加上壞掉的武器；零件需要致動器、電源、機械神經元各一件，一件機甲殘件可抵兩件。修車廠需要 3 天，自己修需要 7 天。</Hint></p>
    <div class="kv"><span>狀態</span><b>{{ view.state === 'wrecked' ? '損毀：要大修' : view.overhauled ? '不用大修' : '還沒大修：要大修才能啟動' }}</b></div>
    <div class="grid2" style="--col-min: 140px; margin-top: var(--space-3)">
      <div class="q" data-oh="self">
        <b>自己修<small>（{{ SERVICE_LABEL[oh.self.service] }}）</small></b>
        <small><MoneyTag kind="acc" :amount="oh.self.money" :size="12" />・{{ minutesText(oh.self.minutes) }}</small>
        <small>{{ chanceText(oh.self.check) }}<template v-if="oh.self.scraps"> ・殘件 {{ oh.self.scraps }}</template></small>
        <ReasonButton sm :reason="oh.self.block" @go="overhaul('self')">自己大修</ReasonButton>
      </div>
      <div class="q" data-oh="shop">
        <b>送修<small>（{{ SERVICE_LABEL[oh.shop.service] }}）</small></b>
        <small><MoneyTag kind="acc" :amount="oh.shop.money" :size="12" />・{{ minutesText(oh.shop.minutes) }}</small>
        <small>不用擲<template v-if="oh.shop.scraps"> ・殘件 {{ oh.shop.scraps }}</template></small>
        <ReasonButton sm pri :reason="oh.shop.block" data-overhaul-go @go="overhaul('shop')">送修大修</ReasonButton>
      </div>
    </div>
    <p class="h" style="margin-top: var(--space-4)">要換的零件<Hint>需要致動器、電源、機械神經元各一件，加上修滿要用的板材（每 20 點一件）。背包裡有的先用，沒有的用機甲殘件（一件抵兩件）；缺的要先買或做。清單與費用是遊戲估算的價格（兩欄的零件相同，只有費用與時間不同）。每件旁的價格只是參考價，不計入總價；缺的那件，寫的是內容裡最便宜的一件。</Hint></p>
    <ul class="parts" data-overhaul-parts>
      <li v-for="r in partRows(oh.shop.parts)" :key="r.key" :class="{ miss: !r.by }" data-part-row>
        <span class="grow">{{ r.label }}<small>（{{ gradeName(r.grade) }} 級以上<template v-if="r.brand">・限{{ brandName(r.brand) }}</template>）</small></span>
        <b class="mono">×{{ r.qty }}</b><small>{{ partSource(r) }}</small><small v-if="partPriceText(r)" class="price" data-part-price>{{ partPriceText(r) }}</small>
      </li>
    </ul>
    <p v-if="oh.buy_at.length" class="t-fine" data-overhaul-buy>缺的零件在這些地方有賣：{{ oh.buy_at.join('、') }}。</p>
    <div class="kv" data-oh-cost><span>修理費（修 {{ oh.shop.points }} 點）</span><b><MoneyTag kind="acc" :amount="oh.shop.repair" :size="12" /></b></div>
    <div v-if="oh.shop.weapons" class="kv"><span>壞掉的武器</span><b><MoneyTag kind="acc" :amount="oh.shop.weapons" :size="12" /></b></div>
    <div class="kv"><span>合計（送修）</span><b><MoneyTag kind="acc" :amount="oh.shop.money" :size="12" /></b></div>
    <p v-if="oh.self.block && oh.self.block === oh.shop.block" class="t-fine" data-overhaul-why>{{ oh.shop.block }}</p>
  </section>
</template>

<style scoped>
.q { display: grid; gap: var(--space-1); background: var(--bg-2); padding: var(--space-3); justify-items: start; }
.q small { color: var(--ink-3); font-size: var(--fs-fine); }
.parts { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-1); }
.parts li { display: flex; align-items: baseline; gap: var(--space-3); background: var(--bg-2); padding: var(--space-2) var(--space-3); flex-wrap: wrap; }
.parts li.miss { color: var(--danger, var(--ink-3)); }
.parts small { color: var(--ink-3); font-size: var(--fs-fine); }
.q b small { margin-left: var(--space-2); }
</style>
