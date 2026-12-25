<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'

/**
 * 彈幕層（MEDIA 1.2 節）：字從右往左飄過，不擋點擊。
 * 內海戰鬥與現實戰鬥、直播共用：畫面呼叫 push(字)；分道避免疊字，同時最多 12 條。
 * band：只在一條窄帶（兩道）裡飛、半透明——不蓋卡片頂端的防火牆與數字、狀態列的按鈕與帳單（使用者 2026-12-17 特效檢查）。
 * 戰鬥的窄帶在戰場底下（戰場面板預留了那一條），直播的窄帶貼在視窗底邊。
 */
interface Fly { id: number; text: string; lane: number; dur: number; kind?: 'gift' | 'hot' }
const props = defineProps<{ band?: boolean }>()
const LANES = props.band ? 2 : 8
const items = ref<Fly[]>([])
const laneFree = Array(LANES).fill(0)
let seq = 1
const timers = new Set<ReturnType<typeof setTimeout>>()

/** 同一道上一句走出一段距離才發下一句：道忙著就排隊（延後出發），不是壓上去；所有字同速，後面的追不上前面的 */
const DUR = 7
let queued = 0
function push(text: string, kind?: Fly['kind']) {
  if (items.value.length + queued >= 12) return
  const now = Date.now()
  // 已經空出來的道先用，沒有就排到最早空出來的那一道
  let lane = laneFree.findIndex(t => t <= now)
  if (lane < 0) lane = laneFree.indexOf(Math.min(...laneFree))
  const start = Math.max(now, laneFree[lane])
  laneFree[lane] = start + 1600 + text.length * 120
  const go = () => {
    const f: Fly = { id: seq++, text, lane, dur: DUR, kind }
    items.value.push(f)
    const t = setTimeout(() => { items.value = items.value.filter(x => x.id !== f.id); timers.delete(t) }, (DUR + 0.5) * 1000)
    timers.add(t)
  }
  if (start <= now) { go(); return }
  queued++
  const w = setTimeout(() => { timers.delete(w); queued--; go() }, start - now)
  timers.add(w)
}
/** 收掉畫面上的與排著隊的（收播時用） */
function clear(): void { timers.forEach(clearTimeout); timers.clear(); queued = 0; items.value = []; laneFree.fill(0) }
onBeforeUnmount(() => timers.forEach(clearTimeout))
defineExpose({ push, clear })
</script>

<template>
  <div class="dm" :class="{ band }" aria-hidden="true" data-danmaku :data-band="band ? '1' : undefined">
    <span v-for="f in items" :key="f.id" :class="f.kind" :style="{ top: band ? `calc(${f.lane} * var(--dm-lane) + 2px)` : `calc(${(f.lane / LANES) * 100}% + 6px)`, animationDuration: `${f.dur}s` }">{{ f.text }}</span>
  </div>
</template>

<style scoped>
.dm { position: absolute; inset: 0; pointer-events: none; overflow: hidden; z-index: 3; }
.dm span { position: absolute; left: 100%; white-space: nowrap; font: 900 var(--fs-md) var(--font); color: var(--ink); opacity: .92; text-shadow: 0 0 2px var(--bg-1), 0 0 4px var(--bg-1), 0 0 8px var(--bg-1); animation: fx-fly linear forwards; will-change: transform; }
.dm span.gift { color: var(--g5, var(--a)); }
.dm span.hot { color: var(--a); font-size: var(--fs-lg); }
/* 窄帶：兩道，高度由字級決定；整條半透明 */
.dm.band { --dm-lane: calc(var(--fs-lg) + 8px); inset: auto 0 0 0; height: calc(var(--dm-lane) * 2 + 4px); opacity: .55; }
.dm.band span, .dm.band span.hot { font-size: var(--fs-md); }
@media (max-width: 760px) { .dm span { font-size: var(--fs-xs); } .dm span.hot { font-size: var(--fs-md); } }
</style>
