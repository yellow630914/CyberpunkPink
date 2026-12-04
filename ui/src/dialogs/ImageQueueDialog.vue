<script setup lang="ts">
import { computed } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import ImageQueuePanel from '../components/image/ImageQueuePanel.vue'
import { useEngine } from '../stores/engine'
import { unfinished } from '../lib/imageQueueView'

/** 生圖佇列（狀態列的圖示打開；UI 15.4）：面板本體在 components/image/ImageQueuePanel.vue，AI 工坊的生圖分頁也放同一個。 */
defineProps<{ entryId: number; stacked?: boolean }>()
const eng = useEngine()
const sub = computed(() => `${unfinished(eng.images.jobs())} 張進行中`)
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="生圖佇列" :sub="sub" size="lg">
    <template #header><Hint title="生圖佇列">按「生成」的圖在這裡排隊：依序送出，每個服務有自己的並行與速率上限。關掉頁面或讀檔之後沒畫完的會先暫停，由你按「繼續」；佇列與圖都不在存檔裡。</Hint></template>
    <section class="panel cut pad"><ImageQueuePanel /></section>
  </Dialog>
</template>
