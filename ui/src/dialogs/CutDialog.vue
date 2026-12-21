<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import ReasonButton from '../components/ReasonButton.vue'
import RecordsTab from '../components/media/RecordsTab.vue'
import LibraryTab from '../components/media/LibraryTab.vue'
import CutTab from '../components/media/CutTab.vue'
import PublishPane from '../components/media/PublishPane.vue'
import { useCutDraft } from '../lib/useCutDraft'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 素材與剪片（對話框，MEDIA 第 1～5 節、UI.md 6.4 節）：紀錄 → 做成素材 → 素材庫 → 剪（一到三段、一個角度）→ 發布。
 * 三個分頁：紀錄、素材庫、剪片；選了一件素材或片之後右欄是發布。抬頭是錄影的開關。
 * 這個畫面只編排：讀 stores/engine.ts 的 media、呼叫它的動作；品質、三個數字、次數、價錢、風險、能不能做都是引擎的答案。
 * 從主畫面紀錄的一則打開時，帶 record（那一則的 id）與 tab。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; tab?: string; record?: string | null }>()
const e = useEngine()
const ui = useUi()
const tab = ref(props.tab ?? 'records')
const selected = ref<string | null>(null)
/** 剪片的草稿：切到別的分頁再回來還在 */
const draft = useCutDraft()
const v = computed(() => e.media.view())
const rec = computed(() => v.value.rec)
const sub = computed(() => {
  const who = v.value.recorder
  return `錄影${rec.value ? '開著' : '關著'}${who ? `・最高的鏡頭是${who.name}的` : ''}`
})
const tabs = computed(() => [
  { id: 'records', label: '紀錄' },
  { id: 'library', label: '素材庫' },
  { id: 'cut', label: '剪片' },
])
const recBlock = computed(() => e.media.recordingBlock(!rec.value))
async function toggleRec(): Promise<void> {
  const r = await e.media.setRecording(!rec.value)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在開關不了。', 'warn')
}
function onCut(ref: string | null): void {
  tab.value = 'library'
  if (ref) selected.value = ref
}
const showPublish = computed(() => selected.value !== null && tab.value === 'library')
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="素材與剪片" :sub="sub" size="xl">
    <template #header>
      <Tabs v-model="tab" :tabs="tabs" />
      <ReasonButton sm :pri="rec" :reason="recBlock" :aria-pressed="rec" data-rec-toggle @go="toggleRec">錄影 {{ rec ? '開' : '關' }}</ReasonButton>
      <Hint title="錄影">這是錄影的開關。開著時，一件事結束，隊伍裡有鏡頭（錄影義體、攝影臂、無人機）就自動記下一則紀錄，不必操作；沒有鏡頭、或那裡不准錄，紀錄會寫「沒錄到」。一直錄著有代價：被捕時，紀錄會成為證據。要不要關掉它，由你決定。</Hint>
    </template>
    <p v-if="!rec" class="off" data-rec-off>關著的時候發生的事不會留下素材。</p>
    <div class="wrap" :class="{ two: showPublish }">
      <div class="main">
        <RecordsTab v-if="tab === 'records'" :focus="record ?? null" />
        <LibraryTab v-else-if="tab === 'library'" :selected="selected" @select="(r: string) => (selected = r)" />
        <CutTab v-else :draft="draft" @library="onCut" />
      </div>
      <PublishPane v-if="showPublish && selected" :ref-id="selected" @close="selected = null" />
    </div>
  </Dialog>
</template>

<style scoped>
.off { margin: 0 0 var(--space-4); padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 0 0 0 2px var(--warn); color: var(--warn); font-weight: 700; font-size: var(--fs-sm); }
.wrap { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-4); align-items: start; }
.wrap.two { grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr); }
.main { min-width: 0; }
@media (max-width: 900px) { .wrap.two { grid-template-columns: minmax(0, 1fr); } }
</style>
