<script setup lang="ts">
import { computed } from 'vue'
import type { ShopView } from '@engine/src/features/trade'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'

/**
 * 黑市的進出與長期折扣（TRADE 3、5；M7-economy-gaps）：進不進得去、街頭信譽的階、怎麼進的（信譽或中間人帶）、進不去的原因、請中間人帶路（用掉一個小人情，當天有效）；
 * 長期折扣已談成幾成、談一次（引擎擲）。全部是 shopView 的 black、long 與引擎的 escortBlock、longBlock；這裡只畫與呼叫。
 */
const props = defineProps<{ shopId: string; view: ShopView; /** 對話框已經在上面寫出來的擋住原因；一樣的句子不重複 */ lock?: string | null }>()
const e = useEngine()
const ui = useUi()
const black = computed(() => props.view.black)
const via = computed(() => (black.value?.via === 'pass' ? '中間人帶你進來的（今天有效）' : black.value?.via === 'rep' ? '憑你的街頭信譽' : ''))
async function run(p: ReturnType<typeof e.trade.escort>, fallback: string) {
  const r = await p
  const why = failText(r, fallback)
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(lastReport(r)?.outcome.summary ?? '好了。')
}
</script>

<template>
  <div v-if="black || view.long.pct > 0 || view.keeper" class="blk" data-black>
    <template v-if="black">
      <div class="row" data-black-access>
        <span class="tag" :class="{ warn: !black.ok }">黑市：{{ black.ok ? '進得去' : '進不去' }}・街頭信譽 {{ black.tier }} 階</span>
        <span v-if="via" class="t-fine" data-black-via>{{ via }}</span>
        <Hint title="黑市">街頭信譽夠高才能進來（或請中間人帶你進去一次，當天有效）；信譽越高，看得到的貨越多。</Hint>
      </div>
      <p v-if="black.reason && black.reason !== lock" class="blocking" data-black-reason>{{ black.reason }}</p>
      <div v-if="!black.ok" class="row">
        <ReasonButton sm :reason="e.trade.escortBlock(shopId)" data-escort @go="run(e.trade.escort(shopId), '現在帶不進去。')">請中間人帶路（用掉一個小人情）</ReasonButton>
      </div>
    </template>
    <div v-if="view.keeper" class="row" data-long>
      <span class="tag" data-long-pct>長期折扣 {{ Math.round(view.long.pct * 100) }}%</span>
      <ReasonButton sm :reason="view.long.block" data-long-go @go="run(e.trade.negotiateLong(shopId), '現在談不成。')">談長期折扣</ReasonButton>
      <Hint title="長期折扣">跟店主談一次（魅力加交涉）：成功之後，這間店每樣東西會長期再折幾成，取最大的一次；每天只能談一次。</Hint>
    </div>
  </div>
</template>

<style scoped>
.blk { display: grid; gap: var(--space-3); margin-bottom: var(--space-3); }
.row { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
</style>
