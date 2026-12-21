<script setup lang="ts">
import TrackBar from '../TrackBar.vue'
import Hint from '../Hint.vue'
import type { SinkBar } from '../../lib/outsideView'

/**
 * 沉溺條（CYBERSPACE 8.6 節、dev/adr/0021 W69：沉溺「一直顯示在畫面的正中間」）：每個人一條，超過 100 寫「100＋N」（條本身夾在 0～100）。
 * 數字、超出的部分、拔線 DC、溫和、塑形記號與臨時外觀全是引擎給的；這裡只排版。
 */
defineProps<{ bars: SinkBar[] }>()
</script>

<template>
  <section class="strip" data-sink-strip aria-label="沉溺">
    <div class="hd"><b>沉溺</b><Hint title="沉溺">這一區沒有追蹤度，壓力來自每個人自己的沉溺：進層、快感、倒下與拔線失敗都會讓它上升。超過 100 還會再往上，拔線的 DC 也跟著變高。沉得夠深，深海對你比較溫和。</Hint></div>
    <div class="bars">
      <div v-for="s in bars" :key="s.id" class="sk" :data-sink="s.id">
        <div class="mn">
          <b>{{ s.name }}</b>
          <span class="tag" :class="{ warn: s.over }" data-sink-value>{{ s.text }}</span>
          <span v-if="s.dc !== null" class="tag" data-sink-dc>拔線 DC {{ s.dc }}</span>
          <span v-if="s.calm" class="tag ok" data-sink-calm>深海對你很溫和</span>
          <span v-if="s.marks > 0" class="tag" data-sink-marks>塑形 {{ s.marks }} 處</span>
          <span v-if="s.costume" class="tag hot" data-sink-costume>穿著「{{ s.costume }}」</span>
        </div>
        <TrackBar :value="s.ratio" :max="100" color="var(--sink)" :height="12" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.strip { display: grid; gap: var(--space-3); margin: 0 auto var(--space-3); width: min(720px, 100%); padding: var(--space-3) var(--space-4); background: var(--bg-2); border-radius: 12px; box-shadow: inset 0 0 0 1px var(--line-2); }
.hd { display: flex; align-items: center; justify-content: center; gap: var(--space-2); }
.bars { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
.sk { display: grid; gap: var(--space-2); }
.mn { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
</style>
