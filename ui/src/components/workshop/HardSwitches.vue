<script setup lang="ts">
import { HARD_NAMES, SWITCHABLE_HARD } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { withHard } from '../../lib/promptEdit'
import Hint from '../Hint.vue'

/** 硬規則的開關（PROMPTS 2.5：H1～H4、H6～H17 每一條可以關，關掉只是不送那一句）。H5 不在開關裡，只有一行說明。 */
const ws = useWorkshop()
const on = (h: (typeof SWITCHABLE_HARD)[number]): boolean => ws.draft.hard[h] !== false
</script>

<template>
  <div id="hard-switches" data-hard>
    <div class="locked h5" data-h5><b>全員成年</b><span class="k">引擎固定的規則，沒有開關。</span></div>
    <div class="grid2" style="--col-min: 280px">
      <div v-for="h in SWITCHABLE_HARD" :key="h" class="setrow" :class="{ chg: !on(h) }" :data-hard-id="h">
        <span class="nm"><span class="mono">{{ h }}</span>{{ HARD_NAMES[h] }}<Hint v-if="ws.ctx.defaults.hard[h]" :title="h">{{ ws.ctx.defaults.hard[h] }}</Hint></span>
        <button type="button" class="switch" role="switch" :class="{ on: on(h) }" :aria-checked="on(h)" :aria-label="`${h} ${HARD_NAMES[h]}`" @click="ws.edit((s) => withHard(s, h, !on(h)))" />
        <span class="df">{{ on(h) ? '送出' : '不送' }}</span>
      </div>
    </div>
    <p class="note mt">關掉只是不送那一句；程式的驗證、夾值與輸出格式照舊。</p>
  </div>
</template>
