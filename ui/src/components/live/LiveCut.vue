<script setup lang="ts">
import { computed, ref } from 'vue'
import { vRevealAsk } from '../../lib/revealDetail'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/** 提早收播（活動直播；MEDIA 1.2）：先確認，再送引擎的 cutLive；能不能收、原因是引擎的。直播頂列裡一顆，手機的子網排在地圖上面那一列（不用往下捲）。 */
const e = useEngine()
const ui = useUi()
const on = computed(() => e.live.view().session?.mode === 'activity')
const confirming = ref(false)
const cutWhy = computed(() => e.live.cutBlock())
async function doCut(): Promise<void> {
  const r = await e.live.cut()
  confirming.value = false
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在收不了播。', 'warn')
}
</script>

<template>
  <template v-if="on">
    <ReasonButton v-if="!confirming" sm :reason="cutWhy" data-cut @go="confirming = true">提早收播</ReasonButton>
    <template v-else>
      <span class="t-fine" data-cut-ask>要提早收播嗎？「最多幾次」的目標不算達成。</span>
      <button type="button" class="btn sm" data-cut-no @click="confirming = false">再播一下</button>
      <button type="button" class="btn sm pri" data-cut-yes v-reveal-ask @click="doCut">收播</button>
    </template>
  </template>
</template>
