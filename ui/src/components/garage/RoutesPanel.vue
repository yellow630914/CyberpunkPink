<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import GradeBadge from '../GradeBadge.vue'
import { withoutGradeMark } from '../../lib/gearView'
import { offerWeapons } from '../../lib/garageView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { usePick } from '../../lib/usePick'
import type { RouteId, RouteOffer, RouteOffers } from '@engine/src/features/mech'

/**
 * 通用備援路線（ITEMS 14.6）：墳場修殘骸（這一週的三具）、退役標售（每季第一個週五、要有人擔保）、黑市拍賣（一筆出價與交涉）。
 * 買的時候指定機師（只列主角與有機師路數的隊友裡還沒有機甲的人）；沒有可以當機師的人時整頁灰掉，原因是引擎的句子、只寫一次。清單、日子、價錢、擔保夠不夠都是引擎的 routeOffers。
 */
const e = useEngine()
const ui = useUi()
const r = computed(() => e.garage.routes())
/** 接了機甲的那一位不在名單上了就是沒選，不換成下一位（lib/usePick.ts） */
const { id: pilot, item: chosen } = usePick(() => r.value?.pilots ?? [], (p) => p.id)
const haggle = ref(true)
const ROUTES: Array<{ id: RouteId; name: string; hint: string }> = [
  { id: 'yard', name: '墳場修殘骸', hint: '站在機甲墳場的整備坑才看得到：這一週固定的三具殘骸，買的是沒大修、核心還有殘響的骨架，帶著原本的武器，板材與輔助零件要自己裝。' },
  { id: 'retire', name: '退役標售', hint: '每季第一個週五：大修過、登記在案的骨架，不帶武器，板材與輔助零件也是空的；要有人擔保（信譽與中間人的親密度）。' },
  { id: 'auction', name: '黑市拍賣', hint: '事件提供的一筆出價，一週內有效：可以交涉壓價。沒大修、不帶武器；買下之後，原本的主人勢力會更敵視你。' },
]
const view = (id: RouteId): RouteOffers['yard'] | null => r.value?.[id] ?? null
const hasOffers = computed(() => ROUTES.some((x) => view(x.id)?.offers.length))
const blockOf = (o: RouteOffer): string | null => {
  if (!chosen.value && r.value?.pilots.length) return '先選機師。'
  const base = { route: o.route, key: o.key, pilot: chosen.value?.id, ...(o.route === 'auction' ? { haggle: haggle.value } : {}) }
  return e.garage.buyBlock(base)
}
/** 黑市拍賣喊價（M7-economy-gaps）：一階一階加，對手當場回應；next_bid 是下一次的價，bid 是現況（誰領先、第幾輪）。不付錢，領先之後按「買」 */
function bid(o: RouteOffer) {
  const res = e.garage.bid(o.key)
  if (res.why) ui.toast(res.why, 'warn'); else ui.toast(res.lines[0] ?? res.result ?? '喊價了。')
}
function buy(o: RouteOffer) {
  if (blockOf(o)) return
  const res = e.garage.buy({ route: o.route, key: o.key, pilot: chosen.value?.id, ...(o.route === 'auction' ? { haggle: haggle.value } : {}) })
  if (res.why) ui.toast(res.why, 'warn'); else ui.toast(res.lines[0] ?? '買下了。')
}
</script>

<template>
  <div class="routes stack" data-routes>
    <section class="panel cut pad stack">
      <p class="h">機師<Hint>買的時候指定誰來接這具機甲的核心：你自己，或有機師路數的隊友，已經有機甲的不列。</Hint></p>
      <p v-if="r?.no_pilot" class="blocking" data-no-pilot>{{ r.no_pilot }}</p>
      <div v-else class="segs" role="radiogroup" aria-label="機師">
        <button v-for="p in r?.pilots ?? []" :key="p.id" type="button" role="radio" :aria-checked="pilot === p.id" :class="{ on: pilot === p.id }" :data-pilot="p.id" @click="pilot = p.id">{{ p.name }}</button>
      </div>
      <p v-if="hasOffers" class="t-fine" data-pay-order>付款先扣帳戶；帳戶不夠，整筆改用現金。</p>
    </section>
    <section v-for="rt in ROUTES" :key="rt.id" class="panel cut pad stack" :data-route="rt.id">
      <p class="h">{{ rt.name }}<Hint>{{ rt.hint }}</Hint></p>
      <p v-if="view(rt.id)?.block && view(rt.id)!.block !== r?.no_pilot" class="blocking" :data-route-why="rt.id">{{ view(rt.id)!.block }}</p>
      <template v-if="rt.id === 'auction' && view('auction')?.offers.length"><label class="t-fine"><input v-model="haggle" type="checkbox" data-haggle /> 出價時交涉壓價（沒談成照起標價）</label></template>
      <div v-for="o in view(rt.id)?.offers ?? []" :key="o.key" class="lrow offer" :data-offer="`${rt.id}:${o.key}`">
        <GradeBadge :grade="o.grade" />
        <span class="grow"><b>{{ withoutGradeMark(o.name, o.grade) }}</b><small data-offer-weapons>{{ offerWeapons(o) }}</small><small data-offer-need>要同步 {{ o.grade }} 級<template v-if="chosen">・{{ chosen.name }} {{ chosen.sync }} 級<span v-if="chosen.sync < o.grade" class="warn-t">（不夠）</span></template><template v-if="o.overhaul">・大修約 {{ o.overhaul.toLocaleString('en-US') }}</template><template v-if="o.parts">，另要零件 {{ o.parts.count }} 件（最便宜約 {{ o.parts.price.toLocaleString('en-US') }}）</template></small><small data-offer-keep>每週整備費 {{ o.upkeep.toLocaleString('en-US') }}・背在身上會佔主武器格</small><small v-if="o.block">{{ o.block }}</small></span>
        <MoneyTag :kind="o.pay === 'cash' ? 'cash' : 'acc'" :amount="o.price" :size="12" />
        <template v-if="o.route === 'auction'">
          <span v-if="o.bid" class="tag" :class="{ hot: o.bid.top === 'pc' }" data-bid-state>{{ o.bid.top === 'pc' ? '你領先' : '對手領先' }}・第 {{ o.bid.rounds }} 輪（還剩 {{ o.bid.rounds_left }}）</span>
          <ReasonButton sm :reason="e.garage.bidBlock(o.key)" data-bid @go="bid(o)">喊價<template v-if="o.next_bid != null"> {{ o.next_bid }}</template></ReasonButton>
        </template>
        <ReasonButton sm :pri="!o.block" :reason="blockOf(o)" data-buy @go="buy(o)">買</ReasonButton>
      </div>
      <p v-if="!view(rt.id)?.offers.length && !view(rt.id)?.block" class="empty-note">現在沒有東西在賣。</p>
    </section>
  </div>
</template>

<style scoped>
.offer small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.grow { flex: 1; min-width: 0; }
</style>
