<script setup lang="ts">
import type { QuietOpts } from '@engine/src/features/tuning'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { fmt } from '../../lib/price'

/**
 * 靜室的調整鈕（往上、往下各一顆）：價錢、沉溺、擋住的原因全是引擎的 tuning（quietQuote、quietBlock）。
 * 橋分頁的橋參數小卡與調校診所的調校面板共用；要不要出現（在不在靜室）由放它的地方照引擎的 tuning.here 決定。
 */
const props = defineProps<{ param: QuietOpts['param'] }>()
const eng = useEngine()
const ui = useUi()
function quiet(dir: 1 | -1) {
  const why = eng.tuning.quiet(props.param, dir)
  if (why) ui.toast(why, 'warn')
  else ui.toast('調好了。')
}
const label = (dir: 1 | -1): string => {
  const q = eng.tuning.quietQuote(props.param, dir)
  return q ? `${dir > 0 ? '往上' : '往下'} ${Math.abs(q.delta)}・C$${fmt(q.price)}${q.sink ? `・沉溺 +${q.sink}` : ''}` : dir > 0 ? '往上' : '往下'
}
</script>

<template>
  <span class="qr">
    <ReasonButton sm :reason="eng.tuning.quietBlock(param, -1)" :data-quiet-down="param" @go="quiet(-1)">{{ label(-1) }}</ReasonButton>
    <ReasonButton sm :reason="eng.tuning.quietBlock(param, 1)" :data-quiet-up="param" @go="quiet(1)">{{ label(1) }}</ReasonButton>
  </span>
</template>

<style scoped>
.qr { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); }
</style>
