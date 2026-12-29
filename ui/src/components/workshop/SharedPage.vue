<script setup lang="ts">
import { useWorkshop } from '../../stores/workshop'
import { SHARED_SUBS } from '../../lib/workshopView'
import Tabs from '../Tabs.vue'
import Hint from '../Hint.vue'
import HardSwitches from './HardSwitches.vue'
import StylePanel from './StylePanel.vue'
import BlocksPanel from './BlocksPanel.vue'
import CustomPanel from './CustomPanel.vue'
import RegexPanel from './RegexPanel.vue'
import StPanel from './StPanel.vue'

/** 共用的提示詞（PROMPTS 2.1）：硬規則的開關、文風、共用區塊與內容界線、自訂條目、正則與清理、酒館預設。文風在左欄單獨一列（這裡的分頁不再列一次）。 */
const ws = useWorkshop()
</script>

<template>
  <div data-shared-page>
    <h3 v-if="ws.sub !== 'style'">共用的提示詞<Hint>每個任務都會收到的東西。硬規則與內容界線的文字由預設決定，你只能開關；全員成年固定。</Hint></h3>
    <div v-if="ws.sub !== 'style'" class="mt"><Tabs :model-value="ws.sub" :tabs="SHARED_SUBS.filter(([id]) => id !== 'style').map(([id, label]) => ({ id, label }))" @update:model-value="ws.sub = $event as never" /></div>
    <div :class="{ mt: ws.sub !== 'style' }">
      <HardSwitches v-if="ws.sub === 'hard'" />
      <StylePanel v-else-if="ws.sub === 'style'" />
      <BlocksPanel v-else-if="ws.sub === 'blocks'" />
      <CustomPanel v-else-if="ws.sub === 'custom'" />
      <RegexPanel v-else-if="ws.sub === 'regex'" />
      <StPanel v-else />
    </div>
  </div>
</template>
