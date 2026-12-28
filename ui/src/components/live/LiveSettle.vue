<script setup lang="ts">
import { computed } from 'vue'
import type { LiveSettleCard } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { signed } from '../../lib/liveView'

/**
 * 收播的結算卡（MEDIA 1.2、V25）：熱度、達成幾條目標、訂閱、打賞、「留下了一則紀錄」連到素材對話框。
 * 數字是引擎收播時記的那一筆（liveView().log 的最後一筆；提早收播的那一拍 live.end 帶的是同一組數字），這裡只顯示、不算。
 * floating 時是浮在畫面右下的一張卡（宿主結束時收播，畫面可能已經換頁）；放在時段直播的對話框裡時是一般的卡。
 */
const props = defineProps<{ card: LiveSettleCard; floating?: boolean }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const ui = useUi()
const entry = computed(() => props.card.entry)
/** 目標的清單：引擎收播時記的那一筆有（Settled.goals，讀檔之後也有）；舊存檔沒有就退回直播進行中抄下的字 */
const goalList = computed(() => entry.value.goals ?? props.card.memo.goals.map((g) => ({ text: g.text, done: g.met })))
const total = computed(() => goalList.value.length)
function toRecords(): void { emit('close'); ui.openRoot('cut', { tab: 'records' }) }
</script>

<template>
  <section class="st panel cut pad" :class="{ floating }" aria-label="直播結算" data-live-settle :data-live-id="entry.id">
    <h3>收播了<small data-settle-name>{{ card.memo.name }}</small></h3>
    <div class="kv"><span>熱度</span><b class="mono" data-settle-heat>{{ entry.heat }}</b></div>
    <div v-if="card.memo.mode === 'activity'" class="kv"><span>直播目標</span><b class="mono" data-settle-goals>達成 {{ entry.goals_done }}／{{ total }} 條</b></div>
    <ul v-if="card.memo.mode === 'activity' && goalList.length" class="goals" data-settle-goal-list><li v-for="(g, i) in goalList" :key="i" :class="{ done: g.done }" data-settle-goal :data-done="g.done"><span aria-hidden="true">{{ g.done ? '✓' : '○' }}</span> {{ g.text }}</li></ul>
    <div class="kv"><span>訂閱</span><b class="mono" data-settle-subs>{{ signed(entry.subs) }}</b></div>
    <div class="kv"><span>打賞</span><b class="mono" data-settle-tips>{{ entry.tips.toLocaleString('en-US') }}</b></div>
    <p v-if="card.memo.firstPerson" class="t-fine" data-settle-fp>這一場是第一人稱直播。</p>
    <p v-if="entry.record" class="rec" data-settle-record>留下了一則紀錄<span v-if="entry.lost">（輸了或撤退的畫面）</span>。<button type="button" class="lnk" data-settle-open @click="toRecords">到素材與剪片看看</button></p>
    <div class="go"><button type="button" class="btn sm pri" data-settle-close @click="emit('close')">知道了</button></div>
  </section>
</template>

<style scoped>
.st { display: grid; gap: var(--space-2); background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--a); }
.st.floating { position: fixed; right: var(--space-5); bottom: var(--space-5); z-index: var(--z-dialog); width: min(340px, calc(100vw - 32px)); }
h3 { margin: 0; display: flex; align-items: baseline; gap: var(--space-3); flex-wrap: wrap; }
h3 small { color: var(--ink-3); font-size: var(--fs-xs); font-weight: 700; }
.goals { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-1); font-size: var(--fs-sm); color: var(--ink-2); }
.goals .done { color: var(--ink); }
.rec { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.lnk { background: none; border: 0; color: var(--a); font: 800 var(--fs-sm) var(--font); cursor: pointer; text-decoration: underline; padding: 0 var(--space-2); }
.go { display: flex; justify-content: flex-end; }
/* 比畫面高時卡片自己捲，「知道了」留在底下（手機橫放） */
.floating .go { position: sticky; bottom: 0; }
/* 手機：浮在底部分頁列上面，不蓋住它（不在主畫面底下，取不到 --mtabs-h 時用同一個高度） */
@media (--bp-phone) { .st.floating { left: 12px; right: 12px; bottom: calc(12px + var(--mtabs-h, 64px) + var(--qbadge-h, 0px)); width: auto; max-height: calc(100dvh - 24px - var(--mtabs-h, 64px) - var(--qbadge-h, 0px)); overflow: auto; } }
</style>
