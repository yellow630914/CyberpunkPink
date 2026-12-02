<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { pctText, weekHoursText } from '../../lib/shopView'

/**
 * 在自己的店工作（UI 3.12 節、DOWNTIME 4.1b）：選 2、4、6、8 小時（引擎的 shopView.hours），顯示這一班可能得到什麼（店面的獎勵與機率）、這一週待了幾小時與折算的班數。
 * 做是引擎的 workShift；能不能做與原因是 shopShiftBlock。家園的店面分頁與打工的對話框共用這一塊。
 */
const props = defineProps<{ base: string }>()
const e = useEngine()
const ui = useUi()
const v = computed(() => e.shop.view(props.base))

async function shift(hours: number) {
  const r = await e.shop.shift(hours, props.base)
  const why = failText(r, '現在做不了這一班。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(e.state.reports.at(-1)?.outcome.summary ?? '這一班做完了。')
}
</script>

<template>
  <div v-if="v" class="shift" data-shop-shift>
    <p class="h">在自己的店工作<Hint title="在自己的店工作">一班 2、4、6 或 8 小時，花的是遊戲裡的時間，不領時薪：店的收益是每週的營收。每滿一班（累計）這一週的營收加成；經營的檢定照你的基本功擲，結果決定那一班帶回東西的機會。</Hint></p>
    <div class="kv"><span>這一週待了</span><b class="mono" data-shift-week>{{ weekHoursText(v) }}</b></div>
    <div v-if="v.rewards.length" class="rw" data-shift-rewards><span class="k">這一班可能得到</span><span v-for="r in v.rewards" :key="r.id" class="tag" :data-reward="r.id">{{ r.name }} {{ pctText(r.chance) }}</span></div>
    <div v-else class="k">這一種店沒有額外的收穫，只加營收。</div>
    <div class="opts">
      <ReasonButton v-for="h in v.hours" :key="h" sm pri :reason="e.shop.shiftBlock(h, base)" :data-shift-hours="h" @go="shift(h)">{{ h }} 小時</ReasonButton>
    </div>
  </div>
</template>

<style scoped>
.shift { display: grid; gap: 6px; }
.h { margin: 0; display: flex; gap: 6px; align-items: center; font-weight: 800; }
.kv { display: flex; justify-content: space-between; gap: 8px; font-size: var(--fs-sm); }
.kv span { color: var(--ink-3); }
.rw { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; font-size: var(--fs-sm); }
.opts { display: flex; gap: 6px; flex-wrap: wrap; }
</style>
