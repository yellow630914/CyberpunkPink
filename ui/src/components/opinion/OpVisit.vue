<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import type { ActiveView } from '../../lib/opinionView'

/**
 * 找上門（UI 6.1）：兩張卡。等結算時（pending visit）是「對手的人往編輯台去，留守的人擋」加一顆「結算」（沒有選擇）；
 * 結算之後是結果卡：擲了多少、對多少、擋住沒有、後果（引擎報告寫的那幾句）。數字都是引擎的 visit 欄位與報告。
 */
const props = defineProps<{ v: ActiveView; busy: boolean }>()
const emit = defineEmits<{ (e: 'resolve'): void; (e: 'dismiss'): void }>()
const e = useEngine()
const stay = computed(() => e.opinion.stay())
const lines = computed(() => e.opinion.log().filter((l) => l.action === 'opinion.visit').map((l) => l.text).slice(-3))
const waiting = computed(() => props.v.pending === 'visit')
</script>

<template>
  <section class="card panel cut pad" data-visit :data-visit-state="waiting ? 'wait' : 'done'">
    <template v-if="waiting">
      <h3>{{ v.foe.name }}的人找上門了<Hint>擋得住，這一場照常打；擋不住，編輯台被牽制一回合；對手會抓人的話，你會被帶走。</Hint></h3>
      <p data-stay>留守擋人的：<template v-if="stay.length">{{ stay.join('、') }}</template><template v-else>沒有人（沒坐編輯台的隊友才能留守）</template>。</p>
      <ReasonButton pri :reason="busy ? '處理中。' : v.visit_block" data-visit-resolve @go="emit('resolve')">結算</ReasonButton>
    </template>
    <template v-else-if="v.visit">
      <h3 data-visit-title>找上門的結果：{{ v.visit.held ? '擋住了' : '沒擋住' }}</h3>
      <p data-visit-roll>擲 {{ v.visit.roll }}，合計 {{ v.visit.total }}，對 DC {{ v.visit.dc }}。</p>
      <p v-for="(l, i) in lines" :key="i" class="t-fine" data-visit-line>{{ l }}</p>
      <button type="button" class="btn sm" data-visit-close @click="emit('dismiss')">知道了</button>
    </template>
  </section>
</template>

<style scoped>
.card { box-shadow: inset 4px 0 0 var(--warn), inset 0 0 0 2px var(--line); display: grid; gap: var(--space-2); justify-items: start; }
h3 { margin: 0; font-size: var(--fs-card); }
p { margin: 0; }
</style>
