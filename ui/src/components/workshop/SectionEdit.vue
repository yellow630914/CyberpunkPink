<script setup lang="ts">
import { computed } from 'vue'
import { useWorkshop } from '../../stores/workshop'
import { sectionText, withSection } from '../../lib/promptEdit'
import { secId } from '../../lib/workshopView'

/** 一段任務規則（PROMPTS 2.3、13.4）：左邊預設、右邊我改的，可以恢復預設。寫進哪裡是 lib/promptEdit.ts，對不對是引擎的檢查。 */
const props = defineProps<{ tkey: string; section: string; def: string | undefined }>()
const ws = useWorkshop()
const NAMES: Record<string, string> = { role: '角色', framework: '框架', execution: '執行', negative: '不要做', direction: '寫法指令', bystanders: '在場的人', scene: '場景', forced: '強制的情況' }
const mine = computed(() => sectionText(ws.draft, props.tkey, props.section))
const changed = computed(() => mine.value !== undefined)
function input(e: Event): void {
  const v = (e.target as HTMLTextAreaElement).value
  // 寫得和預設一模一樣就等於沒改
  ws.edit((s) => withSection(s, props.tkey, props.section, props.def !== undefined && v === props.def ? null : v))
}
</script>

<template>
  <div :id="secId(tkey, section)" class="sec" :class="{ chg: changed }" :data-section="section">
    <div class="sech">
      <b>{{ NAMES[section] ?? section }}</b><small class="mono">{{ section }}</small>
      <span v-if="changed" class="tag hot" data-changed>已改</span>
      <span class="grow" />
      <button type="button" class="btn sm" :class="{ 'is-unavailable': !changed }" :aria-disabled="!changed || undefined" data-restore @click="changed && ws.edit((s) => withSection(s, tkey, section, null))">恢復預設</button>
    </div>
    <div class="two">
      <div><small class="lab">預設</small><pre class="defp" :class="{ empty: def === undefined }">{{ def ?? '預設資料沒有這一段，送出時用程式裡的退路文字。' }}</pre></div>
      <label><small class="lab">我改的</small><textarea class="inp" rows="8" :value="mine ?? def ?? ''" :aria-label="`${NAMES[section] ?? section}（我改的）`" @input="input" /></label>
    </div>
  </div>
</template>
