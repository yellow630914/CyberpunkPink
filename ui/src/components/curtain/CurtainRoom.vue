<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { CurtainView } from '@engine/src/features/curtain'
import ReasonButton from '../ReasonButton.vue'
import Dialog from '../Dialog.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 化妝室（層與層之間；往下一幕之後引擎自己發一次休息）：感載歸零、餘韻全消、RAM 回滿是引擎做好的，這裡列引擎寫的句子；
 * 贊助人在場時才有「包場」（引擎的 curtainView.free）。包場做不到的原因是引擎的 block。
 */
const props = defineProps<{ view: CurtainView }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const e = useEngine()
const ui = useUi()
const lines = computed(() => e.curtain.roomLines())
const book = computed(() => props.view.free.find((u) => u.id === 'book') ?? null)
async function doBook() {
  const r = await e.curtain.rest({ book: true })
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
  else { ui.toast(lastReport(r)?.outcome.summary ?? '包場了。'); emit('close') }
}
// SSR（測試）時在原地畫；瀏覽器裡搬到 body：不然手機上右欄那一頁沒開著時整個看不見，Esc 卻認它在最上面
const mounted = ref(false)
onMounted(() => { mounted.value = true })
</script>

<template>
  <Teleport to="body" :disabled="!mounted">
  <Dialog :entry-id="0" title="化妝室" size="sm" no-backdrop-close data-room @close="emit('close')">
    <div class="box">
      <p v-for="(l, i) in lines" :key="i" class="ln" data-room-line>{{ l }}</p>
      <div v-if="book" class="opt" data-book-row>
        <span class="grow"><b>{{ book.name }}</b><small>贊助人在場：花一個探索回合讓對方點一個私人的要求。</small><small v-if="book.block" class="why" data-book-why>{{ book.block }}</small></span>
        <ReasonButton sm pri :reason="book.block" data-book @go="doBook">{{ book.name }}</ReasonButton>
      </div>
    </div>
    <template #footer><button type="button" class="btn sm pri" data-room-close @click="emit('close')">回到舞台</button></template>
  </Dialog>
  </Teleport>
</template>

<style scoped>
.box { display: grid; gap: var(--space-3); }
.ln { margin: 0; color: var(--ink-2); line-height: 1.7; font-size: var(--fs-sm); }
.opt { display: flex; gap: var(--space-3); align-items: flex-start; padding: var(--space-3); background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line-2); }
.opt .grow { flex: 1; min-width: 0; display: grid; gap: var(--space-1); }
.opt small { color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.5; }
.opt .why { color: var(--warn); }
</style>
