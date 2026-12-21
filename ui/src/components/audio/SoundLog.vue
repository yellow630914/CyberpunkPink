<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import Hint from '../Hint.vue'
import { useAudio } from '../../stores/audio'
import { clockText } from '../../audio/view'

/**
 * 聲音紀錄（除錯用）：最近 50 個提示、對到的槽與原因（引擎給的 why），以及現在在放什麼。只讀 stores/audio。
 */
const a = useAudio()
const manifest = computed(() => a.manifest())
const labelOf = (slot: string): string => manifest.value.slots.find((s) => s.id === slot)?.label ?? ''
const rows = computed(() => [...a.log].reverse())
const now = ref(a.playing())
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => { timer = setInterval(() => { now.value = a.playing() }, 500) })
onBeforeUnmount(() => { if (timer !== null) clearInterval(timer) })
</script>

<template>
  <div data-snd-log>
    <p class="snd-grp">現在在放<Hint>遊戲依現在的地點與狀況，替音樂與環境音挑選槽；音效數是還沒放完的音效。沒有聲音的槽（沒有素材、也沒換過）不會出聲。</Hint></p>
    <div class="snd-row" data-snd-playing>
      <span class="snd-nm">音樂</span><span class="snd-val" data-snd-playing-bgm>{{ now.bgm ?? '無' }}</span><span />
      <span class="snd-nm">環境音</span><span class="snd-val" data-snd-playing-amb>{{ now.amb ?? '無' }}</span><span />
      <span class="snd-nm">音效</span><span class="snd-val" data-snd-playing-voices>{{ now.voices }}</span><span />
    </div>
    <p class="snd-grp">最近的提示<Hint>記錄最近 50 個音效提示：對到哪一槽、為什麼。靜音、切到背景或第一次點擊之前，提示照樣記在這裡，只是不出聲。讀檔與回退不放音效，也不記錄。</Hint></p>
    <div v-if="rows.length === 0" class="snd-note" data-snd-log-none>還沒有提示。去玩一下再回來看。</div>
    <div v-for="(r, i) in rows" :key="i" class="snd-logrow" data-snd-log-row>
      <span class="snd-sub">{{ clockText(r.at) }}</span>
      <span class="snd-val">{{ r.slot }}</span>
      <span class="snd-sub">{{ labelOf(r.slot) }}</span>
      <span class="snd-why">{{ r.why }}</span>
    </div>
    <div class="snd-go"><button type="button" class="btn sm" data-snd-log-clear @click="a.clearLog()">清除紀錄</button></div>
  </div>
</template>

<style scoped>
.snd-logrow { display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(0, 2fr) minmax(0, 1fr); gap: var(--space-3) var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-1); font-size: var(--fs-sm); align-items: baseline; }
.snd-why { color: var(--ink-2); overflow-wrap: anywhere; }
@media (max-width: 720px) { .snd-logrow { grid-template-columns: auto minmax(0, 1fr); } }
</style>
