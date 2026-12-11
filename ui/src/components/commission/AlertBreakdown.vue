<script setup lang="ts">
import type { AlertPartsView } from '@engine/src/features/commission'

/**
 * 警戒明細（UI 7.4.2、SITES 12.5 節「警戒從哪來」）：起始的每一個來源、這一段走路時的每一筆，一行一筆。
 * 資料是引擎的 commissionView().alert.parts（store 的 commission.alertParts）；這裡只列，不加總、不判斷。
 */
const props = defineProps<{ parts: AlertPartsView | null }>()
const sign = (n: number): string => (n >= 0 ? `+${n}` : `${n}`)
/** 最下面一行的合計：只是把畫面上的每一筆加起來，和抬頭的警戒數字對帳（引擎的 alert_log 加總本來就等於警戒的變化，不變式 3029） */
const sum = (rows: ReadonlyArray<{ n: number }>): number => rows.reduce((t, r) => t + r.n, 0)
const total = (): number => (props.parts ? sum(props.parts.start) + sum(props.parts.stage) : 0)
</script>

<template>
  <div v-if="parts" class="ab" data-alert-breakdown>
    <p class="h">起始（進來時的警戒）</p>
    <p v-if="!parts.start.length" class="empty-note">沒有起始的警戒。</p>
    <p v-for="(p, i) in parts.start" :key="`s${i}`" class="row" data-alert-start :data-why="p.why"><b class="n">{{ sign(p.n) }}</b><span>{{ p.text }}</span></p>
    <p class="h">這一段</p>
    <p v-if="!parts.stage.length" class="empty-note" data-alert-stage-empty>這一段還沒有加警戒。</p>
    <p v-for="(p, i) in parts.stage" :key="`g${i}`" class="row" data-alert-stage :data-why="p.why"><b class="n" :class="{ minus: p.n < 0 }">{{ sign(p.n) }}</b><span>{{ p.text }}</span></p>
    <p class="row sum" data-alert-total :data-total="total()"><b class="n">{{ total() }}</b><span>合計（和上面警戒條的數字一樣）</span></p>
  </div>
</template>

<style scoped>
.ab { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--warn); }
.h { margin: var(--space-2) 0 var(--space-1); font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.h:first-child { margin-top: 0; }
.row { display: flex; gap: var(--space-3); margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.n { min-width: 3ch; color: var(--warn); font-family: var(--mono); }
.sum { margin-top: var(--space-2); padding-top: var(--space-2); border-top: 1px dashed var(--line); font-weight: 800; color: var(--ink); }
.n.minus { color: var(--ok); }
</style>
