<script setup lang="ts">
import Dialog from '../Dialog.vue'
import TrackBar from '../TrackBar.vue'
import { SETTLE_HOW, type EvergleamSettleData } from '../../lib/outsideView'

/**
 * 永晝園的散場結算頁（CYBERSPACE 8.9；evergleam.end、evergleam.close 的報告）：怎麼結束的、走到第幾層與最深到第幾層、
 * 每個人的沉溺「從 → 到」（兩段 TrackBar）、帶走的、丟掉的。全部讀報告 data（引擎收尾時算好的），畫面不自己算；按「好」關掉。
 * 不在對話框的堆疊裡（散場時畫面會換頁、關掉所有對話框）：由 DialogHost 照 store 的 evergleam.settled() 掛上。
 */
defineProps<{ data: EvergleamSettleData }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const rowText = (r: { name: string; qty: number }): string => `${r.name}${r.qty > 1 ? ` ×${r.qty}` : ''}`
</script>

<template>
  <Dialog :entry-id="-1" title="散場" :sub="SETTLE_HOW[data.how]" size="md" @close="emit('close')">
    <div class="settle" data-evergleam-settle :data-how="data.how">
      <p class="how" data-settle-how>{{ SETTLE_HOW[data.how] }}</p>
      <div class="kv"><span>走到</span><b class="mono" data-settle-layer>第 {{ data.layer }} 層</b></div>
      <div class="kv"><span>最深到過</span><b class="mono" data-settle-max>第 {{ data.max_layer }} 層</b></div>

      <section v-if="data.sink.length" class="blk" data-settle-sink>
        <p class="h">沉溺</p>
        <div v-for="s in data.sink" :key="s.id" class="sk" :data-sink-row="s.id">
          <div class="mn"><b>{{ s.name }}</b><span class="tag mono" data-sink-change>{{ s.from }} → {{ s.to }}</span></div>
          <TrackBar :value="s.from" :max="100" color="var(--sink)" :height="10" :label="`進園時`" />
          <TrackBar :value="s.to" :max="100" color="var(--sink)" :height="10" :label="`散場時`" />
        </div>
      </section>

      <section class="blk" data-settle-got>
        <p class="h">帶走的</p>
        <p v-if="!data.got.length" class="empty-note">沒有帶走什麼。</p>
        <ul v-else class="rows"><li v-for="r in data.got" :key="r.item" :data-got="r.item">{{ rowText(r) }}</li></ul>
      </section>

      <section v-if="data.lost.length" class="blk" data-settle-lost>
        <p class="h">丟掉的</p>
        <ul class="rows lost"><li v-for="r in data.lost" :key="r.item" :data-lost="r.item">{{ rowText(r) }}</li></ul>
      </section>
    </div>
    <template #footer><button type="button" class="btn pri" data-settle-ok @click="emit('close')">好</button></template>
  </Dialog>
</template>

<style scoped>
.settle { display: grid; gap: var(--space-3); }
.how { margin: 0; font-weight: 800; font-size: var(--fs-md); }
.blk { display: grid; gap: var(--space-2); }
.sk { display: grid; gap: var(--space-2); background: var(--bg-2); padding: var(--space-3); }
.mn { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.rows { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-1); }
.rows li { background: var(--bg-2); padding: var(--space-2) var(--space-3); font-size: var(--fs-sm); }
.rows.lost li { color: var(--warn); }
</style>
