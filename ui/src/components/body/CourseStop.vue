<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { ref } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useEscCancel } from '../../lib/useEscCancel'
import { useUi } from '../../stores/ui'

/**
 * 停止療程（UI.md 8.5 節）：先出確認，再停。停療程不必在療養院；不退錢，已經長的留著（引擎的 stopDraft）。
 * 原因與結果都是引擎的；這裡只編排。
 */
const props = defineProps<{ who?: string }>()
const eng = useEngine()
const ui = useUi()
const confirming = ref(false)
useEscCancel(() => confirming.value, () => { confirming.value = false })
function stop() {
  const why = eng.bodywork.stop(props.who)
  confirming.value = false
  if (why) ui.toast(why, 'warn')
  else ui.toast(eng.bodywork.lastSummary() ?? '療程停下來了。')
}
</script>

<template>
  <div class="stop" data-stop>
    <div v-if="confirming" class="confirm" v-reveal-ask data-stop-confirm>
      <p>停下來不退錢，已經長的會留下來。</p>
      <div class="go left"><button type="button" class="btn sm pri" data-stop-yes @click="stop">確定停止</button><button type="button" class="btn sm" data-stop-no @click="confirming = false">先不停</button></div>
    </div>
    <ReasonButton v-else sm :reason="eng.bodywork.stopBlock(props.who)" data-act="stop-course" @go="confirming = true">停止療程</ReasonButton>
  </div>
</template>

<style scoped>
.confirm { padding: var(--space-3) var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); display: grid; gap: var(--space-2); }
.go.left { justify-content: flex-start; }
</style>
