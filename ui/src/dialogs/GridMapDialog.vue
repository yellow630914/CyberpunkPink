<script setup lang="ts">
import GridMap from '../components/GridMap.vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import { useBlockGrid } from '../lib/useBlockGrid'
import { useUi } from '../stores/ui'
import type { Point } from '../data/types'

/**
 * 完整地圖（使用者 2026-12-04）：主畫面左上的街區圖是固定視窗、跟著主角捲動；這裡畫整張（同一份格子、迷霧、棋子，lib/useBlockGrid），
 * 格子大小跟著對話框縮放。點格子走過去（和主畫面的點格子同一個走路：交給引擎，走成了就關掉對話框回到主畫面）。Esc 關閉（全域）；快捷鍵 Shift+M。
 * 這張圖不登記成「可以走的地圖」：對話框開著時方向鍵不走，主畫面那張的登記也不被蓋掉。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const ui = useUi()
const { w, grid, cellView, fog, tokens, me, walk } = useBlockGrid()
function onCell(p: Point, id: number) { if (walk([p.x, p.y])) ui.close(id) }
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="完整地圖" :sub="`${w.district?.name ?? ''}・${w.block?.name ?? ''}`" size="lg">
    <template #header><Hint title="完整地圖">整張街區圖。點格子走過去（走成了就回到主畫面）；沒看過的地方蓋著霧。快捷鍵 Shift+M。</Hint></template>
    <div class="gmd">
      <GridMap v-if="grid" :w="grid.size[0]" :h="grid.size[1]" :cell="cellView" :fog="fog" :tokens="tokens" :center="me" :max-cell="64" fit-height="100dvh - 190px" :keys="false" :pad="false" :label="`${w.block?.name ?? ''}的完整街區圖`" data-full-grid @cell="onCell($event, entryId)" />
      <div v-else class="empty-note">現在不在街區上。</div>
    </div>
  </Dialog>
</template>

<style scoped>
.gmd { display: grid; place-items: center; }
</style>
