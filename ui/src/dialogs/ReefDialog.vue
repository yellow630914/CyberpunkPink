<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { lastReport, useEngine, type ActOutcome } from '../stores/engine'
import { useUi } from '../stores/ui'
import { chartLine } from '../lib/outsideView'
import { failText } from '../lib/lifeView'

/**
 * 暗礁（CYBERSPACE 8.4 節；M6-ui-outside）：買水道圖（地點、價錢、幾天失效）、站在水道口開始過礁。
 * 價錢、有沒有圖、能不能買與能不能開始的原因都是引擎的 reefView；這裡只編排。過礁的一段一段在牆外的頁面（/outside）。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()
const router = useRouter()
const view = computed(() => e.reef.view())

function report(r: ActOutcome, fallback: string): boolean {
  const why = failText(r, fallback)
  if (why) { ui.toast(why, 'warn'); return false }
  return true
}
async function buy() {
  const r = await e.reef.buy()
  if (report(r, '現在買不了水道圖。')) ui.toast(lastReport(r)?.outcome.summary ?? '買了一張水道圖。')
}
function start() {
  const why = e.reef.start()
  if (why) { ui.toast(why, 'warn'); return }
  ui.close()
  void router.push('/outside')
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="暗礁" sub="水道圖與過礁" size="md">
    <template #header><Hint title="暗礁">去牆外的路要從暗礁走：在賣水道圖的攤位買一張水道圖（幾天內有效），站到水道口，過三段水道，盡頭是一條沉船。每一段要擲介面、潛行或意志，失敗時水道裡會出事。</Hint></template>
    <section class="panel cut pad" data-chart>
      <p class="h">水道圖</p>
      <p class="line" data-chart-line>{{ chartLine(view.chart) }}</p>
      <template v-if="view.buy">
        <div class="kv"><span>攤位</span><b data-buy-name>{{ view.buy.name }}</b></div>
        <div class="kv"><span>價錢</span><b><MoneyTag kind="cash" :amount="view.buy.price" /></b></div>
        <div v-if="view.buy.block" class="blocking" data-buy-why>{{ view.buy.block }}</div>
        <div class="go left"><ReasonButton pri :reason="view.buy.block" data-buy @go="buy">買水道圖</ReasonButton></div>
      </template>
      <p v-else class="note" data-no-shop>這裡不賣水道圖：要站在賣水道圖的攤位上。</p>
    </section>
    <section class="panel cut pad mt" data-reef-start>
      <p class="h">過礁</p>
      <p class="note">{{ view.start.here ? '你站在暗礁的水道口。' : '要站在暗礁的水道口才能開始。' }}</p>
      <div v-if="view.start.block" class="blocking" data-start-why>{{ view.start.block }}</div>
      <div class="go left"><ReasonButton data-sfx="confirm" pri :reason="view.start.block" data-start @go="start">開始過礁</ReasonButton></div>
    </section>
  </Dialog>
</template>

<style scoped>
.mt { margin-top: var(--space-4); }
.line { margin: 0 0 var(--space-3); color: var(--ink-2); }
.note { margin: 0 0 var(--space-3); color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
.go.left { justify-content: flex-start; }
</style>
