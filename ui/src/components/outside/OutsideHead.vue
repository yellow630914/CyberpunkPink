<script setup lang="ts">
import { computed } from 'vue'
import type { DeepView } from '@engine/src/features/deep'
import type { WreckView } from '@engine/src/features/wreck'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { deepHead, hasCostume, wreckHead } from '../../lib/outsideView'

/**
 * 牆外的網內抬頭（M6-ui-outside）：沉船帶（第幾層、錨點用過沒有、大件的清單、船心的接縫）與深海（深度、海域的名字、海況、地形、繫線與臨時外觀）。
 * 全讀引擎的 wreckView、deepView；做的事只有「換回」（deep.change_back），能不能換是引擎的原因。沒有任何規則。
 */
const props = defineProps<{ wreck: WreckView | null; deep: DeepView | null }>()
const e = useEngine()
const ui = useUi()
const w = computed(() => (props.wreck ? wreckHead(props.wreck) : null))
const nameOf = (id: string): string => props.deep?.party.find(p => p.id === id)?.name ?? id
const d = computed(() => (props.deep?.active ? deepHead(props.deep, nameOf) : null))
const back = computed(() => (props.deep && hasCostume(props.deep) ? e.deep.changeBackBlock() : null))
async function changeBack() {
  const r = await e.deep.changeBack()
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
</script>

<template>
  <div v-if="w && wreck" class="oh" data-wreck-head>
    <b class="tag hot" data-wreck-ship>{{ w.ship }}</b>
    <span class="tag" data-wreck-layer>{{ w.layer }}</span>
    <span class="tag" data-wreck-anchors>{{ w.anchors }}</span>
    <span v-if="w.big.length" class="tag warn" data-wreck-big>大件：{{ w.big.join('、') }}</span>
    <span v-else class="tag">身上沒有大件</span>
    <span v-if="w.seam.here" class="tag ok" data-wreck-seam>站在船心的接縫上</span>
    <Hint title="沉船帶">沉船帶有四層，每層有錨點（走過去就記下來，倒下後會在最近的錨點醒來）。船心有一道接縫通往牆，全隊的沉溺都到 {{ w.seam.need }} 才過得去；要回頭，就走錨點或入口的回程，身上的大件會讓水道更難走。</Hint>
    <p v-if="wreck.seam.lacking.length" class="note" data-wreck-lacking>接縫要全隊沉溺 {{ w.seam.need }}：{{ wreck.seam.lacking.map(l => `${l.name}（${l.sink}）`).join('、') }}還不夠。</p>
  </div>
  <div v-if="d && deep" class="oh" data-deep-head>
    <b class="tag hot" data-deep-sea>{{ d.sea }}</b>
    <span class="tag" data-deep-state>海況：{{ d.state }}</span>
    <span class="tag" data-deep-depth>{{ d.depth }}</span>
    <span v-if="d.layer" class="tag" data-deep-layer>{{ d.layer }}</span>
    <span v-if="d.grade" class="tag">{{ d.grade }}</span>
    <span v-if="d.boss" class="tag warn" data-deep-boss>{{ d.boss }}</span>
    <span v-for="t in d.terrain" :key="t" class="tag" data-deep-terrain>{{ t }}</span>
    <Hint title="深海">一個海域分兩層：外圍與中心。浮點可以上浮；走到中心、最後過了閘門，就是海流的分岔。這個海域的地形（{{ d.terrain.join('、') || '沒有' }}）會在每層開始或結束時產生影響。</Hint>
    <p v-for="n in d.notes" :key="n" class="note" data-deep-note>{{ n }}</p>
    <ReasonButton v-if="deep.party.some(p => p.costume)" sm :reason="back" data-change-back @go="changeBack">換回自己的衣服</ReasonButton>
  </div>
</template>

<style scoped>
.oh { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; margin-bottom: var(--space-3); }
.note { flex-basis: 100%; margin: 0; color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
</style>
