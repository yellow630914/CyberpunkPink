<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { diveHere } from '../lib/diveView'

/**
 * 主畫面的「潛入中」提示條（0hv C6；CYBERSPACE 2.2～2.4 節）：潛入之後說清楚你在網內、身體躺在哪、左邊的街區圖與右邊的出口是現實的所以動不了、去處在哪裡開。
 * 只讀引擎（e.dive.view、e.world.view）；句子在 lib/diveView.ts 的 diveHere。在子網那一頁（人在網內的行程裡）不放這一條，由主畫面決定。
 */
const e = useEngine()
const ui = useUi()
const here = computed(() => {
  const w = e.world.view()
  return diveHere(e.dive.view(), w.block?.id, w.block?.name)
})
</script>

<template>
  <div v-if="here" class="netbanner" :data-at-body="here.atBody ? '1' : undefined" data-net-here role="status">
    <b>{{ here.title }}</b>
    <p>{{ here.text }}</p>
    <button type="button" class="btn sm pri" data-net-here-go @click="ui.openRoot('dive')">去處與登出</button>
  </div>
</template>

<style scoped>
.netbanner { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--a); font-size: var(--fs-fine); line-height: 1.6; color: var(--ink-2); }
.netbanner b { color: var(--ink); font-size: var(--fs-ui); }
.netbanner p { margin: 0; }
.netbanner .btn { justify-self: start; }
</style>
