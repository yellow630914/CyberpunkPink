<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { CHOICE_HINT, deepHead } from '../../lib/outsideView'

/**
 * 海域最後的三選一（CYBERSPACE 8.6 節）：上浮、跟著海流往下、去群落（有群落才列）、回渡口（有渡口才列）、往更深處（無燈海；主角沉溺夠深才列，0ct）。
 * 列哪幾個、灰不灰與原因都是引擎的 deepView.options；做的是 store 的 deep.use。這裡沒有規則。
 */
const e = useEngine()
const ui = useUi()
const view = computed(() => e.deep.view())
const head = computed(() => deepHead(view.value, (id) => view.value.party.find(p => p.id === id)?.name ?? id))

async function choose(use: string) {
  const r = await e.deep.use(use)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
</script>

<template>
  <section v-if="view.active && view.pending" class="panel cut pad choice" data-deep-choice>
    <div class="trh"><b>海流在這裡分岔</b><span class="tag" data-choice-sea>{{ head.sea }}</span><span class="tag">{{ head.depth }}</span>
      <Hint title="海域的最後">這個海域走完了。你可以上浮，把東西帶出去；跟著海流往更深的地方去；如果有群落的軸，可以走去群落（回來後還是這個三選一）；也可以回渡口。</Hint></div>
    <div v-for="o in view.options" :key="o.id" class="row" :data-option="o.id">
      <ReasonButton pri :reason="o.block" :data-choice="o.id" @go="choose(o.use)">{{ o.name }}</ReasonButton>
      <span class="note">{{ CHOICE_HINT[o.id] }}</span>
      <span v-if="o.block" class="why" data-choice-why>{{ o.block }}</span>
    </div>
  </section>
</template>

<style scoped>
.choice { display: grid; gap: var(--space-3); }
.trh { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.row { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.note { color: var(--ink-3); font-size: var(--fs-fine); }
.why { color: var(--warn); font-size: var(--fs-fine); font-weight: 700; flex-basis: 100%; }
</style>
