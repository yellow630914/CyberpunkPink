<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { hoursShown } from '../lib/hoursShown'
/**
 * 做不到的按鈕：不設 disabled，點了說出原因（UI.md 第 1 節原則 4）。reason 有值就是不能按。
 * 判定中（M7-live-text-ui-2）：會送出行動的按鈕都灰掉，原因是引擎的 JUDGING_BLOCK（store 的 judgeWhy），比別的原因優先（它是暫時的）。
 * 不送行動的按鈕（生圖、編輯器、AI 工坊這類只動介面或外面的東西）加 free，判定中照常能按。
 */
const props = defineProps<{ reason?: string | null; pri?: boolean; sm?: boolean; free?: boolean }>()
const emit = defineEmits<{ (e: 'go'): void }>()
const ui = useUi()
const eng = useEngine()
const why = computed<string | null>(() => { const w = (props.free ? null : eng.judgeWhy) ?? props.reason ?? null; return w ? hoursShown(w) : null })
function click() {
  if (why.value) ui.toast(why.value, 'warn')
  else emit('go')
}
</script>

<template>
  <button type="button" class="btn" :class="{ pri: pri && !why, sm }" :aria-disabled="why ? 'true' : undefined" :title="why || undefined" @click="click"><slot /></button>
</template>
