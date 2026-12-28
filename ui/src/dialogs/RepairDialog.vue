<script setup lang="ts">
import { computed } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'

/**
 * 修理構裝（內海戰鬥裡重創的構裝要付錢修；CYBERSPACE 6.5 節）：站在帶 repair_construct 的設施上，右欄「這裡」的「修理構裝」打開這一頁。
 * 主角和隊上的隊友一人一段，只列身上有破損的。哪幾件要修、每一件的價錢、現在修得了修不了與原因全是引擎的（features/netcombat 的 repairRows、repairBlock、repairDraft）；這裡只送出。在網內付帳戶，現實付現金（列上的 pay）。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()
const crew = computed(() => e.repair.crew().map((c) => ({
  ...c,
  total: c.rows.reduce((n, r) => n + r.price, 0),
  kind: (c.rows.some((r) => r.pay === 'cred') ? 'acc' : 'cash') as 'acc' | 'cash',
})))
/** 只有主角自己要修時不必寫是誰的 */
const named = computed(() => crew.value.some((c) => !c.me))
const here = computed(() => e.repair.here())
function fix(who: string, id?: string) {
  const why = e.repair.fix(id, who)
  if (why) ui.toast(why, 'warn')
  else ui.toast(e.madeSummary() ?? '修好了。')
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="修理構裝" :sub="here ?? '沒有修理服務'" size="md">
    <template #header><Hint title="修理構裝">內海戰鬥裡，已經破損的構裝再被打中一次就會壞掉，並帶著壞掉的狀態，直到修好：睡一覺、戰鬥裡由改造師除錯，或在這裡付錢修理。</Hint></template>
    <section class="panel cut pad" data-repair>
      <p class="h">壞掉的構裝</p>
      <div v-for="c in crew" :key="c.id" class="who" :data-repair-who="c.id">
        <h4 v-if="named" class="nm">{{ c.name }}</h4>
        <div v-for="r in c.rows" :key="r.id" class="row" :data-repair-row="r.id">
          <b>{{ r.name }}</b>
          <span class="mono"><MoneyTag :kind="c.kind" :amount="r.price" /></span>
          <ReasonButton sm :reason="e.repair.block(r.id, c.id)" :data-repair-one="r.id" @go="fix(c.id, r.id)">修這一件</ReasonButton>
        </div>
        <div v-if="c.rows.length > 1" class="go"><ReasonButton sm pri :reason="e.repair.block(undefined, c.id)" data-repair-all @go="fix(c.id)">全修（<MoneyTag :kind="c.kind" :amount="c.total" />）</ReasonButton></div>
        <div v-else-if="e.repair.block(undefined, c.id)" class="blocking" data-why>{{ e.repair.block(undefined, c.id) }}</div>
      </div>
      <div v-if="!crew.length" class="empty-note" data-none>身上沒有需要修的構裝。</div>
    </section>
  </Dialog>
</template>

<style scoped>
.who + .who { margin-top: var(--space-5); }
.nm { margin: 0; font-size: var(--fs-label); font-weight: var(--fw-label); color: var(--ink-2); }
.row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-3); align-items: center; padding: var(--space-2) 0; border-bottom: 1px dashed var(--line); }
.go { display: flex; justify-content: flex-end; margin-top: var(--space-3); }
</style>
