<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import type { WorldPack } from '@engine/src'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import WorldReport from '../components/WorldReport.vue'
import { useEngine } from '../stores/engine'
import { useEditor } from '../stores/editor'
import { droppedTotal, excludedTotal } from '../lib/packView'

/**
 * 世界包與載入報告（UI 15.3 開局之後；DATA 15.5）：這一局疊了哪些包、開局或讀檔時被剔除的內容、存檔用過的包現在對不對得上。
 * 全是引擎的載入報告；失效的任務線（引擎讀檔時搬進「失效」的）在備忘錄的任務日誌裡看。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ed = useEditor()
const names = computed(() => Object.fromEntries(ed.stored.map(r => [r.id, r.name])))
// 存在這個瀏覽器裡的包（只拿來查被剔除那一筆的名字；讀不到就只寫 種類/id）
const stored = shallowRef<WorldPack[]>([])
onMounted(() => {
  void ed.refreshList().catch(() => undefined)
  void ed.storedPacks().then(l => { stored.value = l }).catch(() => undefined)
})
const orphans = computed(() => e.quest.orphans().length)
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="世界包與載入報告" :sub="`${excludedTotal(e.report)} 筆被剔除・${droppedTotal(e.report)} 筆拿掉某一欄・${e.report.warnings.length} 條警告`" size="lg">
    <template #header><Hint title="載入報告">世界包存在這個瀏覽器裡，不進存檔；存檔只記用過哪些包與版本。被剔除的內容照系統給的原因顯示，那一筆會回到前面的版本（內建有就是內建的）。</Hint></template>
    <section class="panel cut pad">
      <WorldReport :report="e.report" :names="names" :packs="stored" />
      <p v-if="orphans" class="k" data-orphans>另外有 {{ orphans }} 項任務進度因為內容不見了被搬進「失效」，在備忘錄的任務日誌裡看。</p>
    </section>
  </Dialog>
</template>
