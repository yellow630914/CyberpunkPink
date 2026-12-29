<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { sectionText, withSection } from '../../lib/promptEdit'
import { secId, sectionName } from '../../lib/workshopView'

/**
 * 一段任務規則（PROMPTS 2.3、13.4）：沒改過的收成一列；打開只有能改的那一格，要比對才看預設。可以恢復預設。
 * 寫進哪裡是 lib/promptEdit.ts，對不對是引擎的檢查。檢查、比較跳過來時自己打開。
 */
const props = defineProps<{ tkey: string; section: string; def: string | undefined }>()
const ws = useWorkshop()
const mine = computed(() => sectionText(ws.draft, props.tkey, props.section))
const changed = computed(() => mine.value !== undefined)
const id = computed(() => secId(props.tkey, props.section))
const open = ref(changed.value || ws.focus === id.value)
const both = ref(false)
watch(() => ws.focus, (f) => { if (f === id.value) open.value = true })
function input(e: Event): void {
  const v = (e.target as HTMLTextAreaElement).value
  // 寫得和預設一模一樣就等於沒改
  ws.edit((s) => withSection(s, props.tkey, props.section, props.def !== undefined && v === props.def ? null : v))
}
</script>

<template>
  <div :id="id" class="sec" :class="{ chg: changed, shut: !open }" :data-section="section">
    <div class="sech">
      <b :title="section">{{ sectionName(section) }}</b>
      <span v-if="changed" class="tag hot" data-changed>已改</span>
      <span class="grow" />
      <button v-if="changed" type="button" class="btn sm" data-restore @click="ws.edit((s) => withSection(s, tkey, section, null))">恢復預設</button>
      <button v-if="open" type="button" class="btn sm" :aria-pressed="both" data-section-compare @click="both = !both">{{ both ? '收起預設' : '看預設' }}</button>
      <button type="button" class="btn sm" :aria-expanded="open" :aria-label="`${sectionName(section)}：${open ? '收起' : '改'}`" data-section-open @click="open = !open">{{ open ? '收起' : '改' }}</button>
    </div>
    <div v-if="open" :class="{ two: both }">
      <pre v-if="both" class="defp" :class="{ empty: def === undefined }" data-section-default>{{ def ?? '這一段沒有預設的文字。' }}</pre>
      <textarea class="inp" rows="8" :value="mine ?? def ?? ''" :aria-label="sectionName(section)" data-section-text @input="input" />
    </div>
  </div>
</template>
