<script setup lang="ts">
import ReasonButton from '../ReasonButton.vue'
import type { ActiveView } from '../../lib/opinionView'

/**
 * 決定性的一場沒贏（平手或敗）：三個按鈕，各一句會發生什麼（COMBAT_SYSTEM 8.4 的三選一；dev/adr/0020 V37）。能不能選與原因是引擎的 choice。
 * 收買與被帶走不給三選一。
 */
const props = defineProps<{ v: ActiveView; busy: boolean }>()
const emit = defineEmits<{ (e: 'retry'): void; (e: 'back'): void; (e: 'accept'): void }>()
const why = (r: string | null | undefined): string | null => (props.busy ? '處理中。' : r ?? null)
</script>

<template>
  <section class="card panel cut pad" data-lost>
    <h3>這一場沒有贏下來</h3>
    <p class="t-fine" data-lost-score>{{ v.score.you }} 分對 {{ v.score.foe }} 分。這是決定性的一步：先決定下一步。</p>
    <div class="opts">
      <div class="opt"><ReasonButton :reason="why(v.choice?.retry)" data-lost-retry @go="emit('retry')">重來這一場</ReasonButton><small>回到開戰之前，骰子換一批，再打一次。</small></div>
      <div class="opt"><ReasonButton :reason="why(v.choice?.back)" data-lost-back @go="emit('back')">回到這個階段開始</ReasonButton><small>委託沒有失敗：回到選面之前，可以換一面、換一條路再走。</small></div>
      <div class="opt"><ReasonButton :reason="why(v.choice?.accept)" data-lost-accept @go="emit('accept')">接受結果</ReasonButton><small>這一段算沒贏：委託失敗，回到入口。</small></div>
    </div>
  </section>
</template>

<style scoped>
.card { box-shadow: inset 4px 0 0 var(--hp), inset 0 0 0 2px var(--line); display: grid; gap: var(--space-3); }
h3, p { margin: 0; }
h3 { font-size: var(--fs-card); }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-3); }
.opt { display: grid; gap: var(--space-2); justify-items: start; }
.opt small { color: var(--ink-2); font-size: var(--fs-fine); line-height: 1.5; }
</style>
