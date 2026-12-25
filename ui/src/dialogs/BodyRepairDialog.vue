<script setup lang="ts">
import { withoutGradeMark } from '../lib/gearView'
import { computed } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { hoursOf } from '../lib/commissionView'

/**
 * 修構裝體（內海戰鬥裡被打爛的構裝體；ITEMS 11.6「打爛與修復」、「在哪裡修」）：站在構裝店或某件的原廠時，格子上的「送修」「自己修」「原廠修」打開這一頁。
 * 三種修法一件一列：價錢、DC、花多少時間、原廠價（站在它的原廠才有）都是引擎的 bodyRepairRows；灰掉的原因逐字是 bodyRepairBlock
 * （不是構裝店時送修與自己修灰掉、不是原廠時原廠修灰掉、錢不夠、戰鬥中與網內的行程中不能修）。這裡只送出。
 */
defineProps<{ entryId: number; stacked?: boolean; pick?: string }>()
const e = useEngine()
const ui = useUi()
const rows = computed(() => e.repair.bodyRows())
function fix(how: 'shop' | 'self' | 'factory', id: string) {
  const why = e.repair.body(how, id)
  if (why) ui.toast(why, 'warn')
  else ui.toast(e.state.reports.at(-1)?.outcome.summary ?? '做完了。')
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="修構裝體" sub="打爛的構裝體" size="md">
    <template #header><Hint title="修構裝體">構裝體在內海戰鬥裡被打爛之後，登出了還留在甲板裡，付修復費之前啟動不了。送修與自己修要在構裝店，過一夜；自己修要擲介面檢定，沒成功錢照扣；原廠修只有在它自己的原廠，當場修好、會登記。</Hint></template>
    <section class="panel cut pad" data-body-repair>
      <p class="h">打爛的構裝體</p>
      <div v-for="r in rows" :key="r.id" class="item" :class="{ pick: pick === r.id }" :data-body-row="r.id">
        <div class="hd"><b>{{ withoutGradeMark(r.name, r.grade) }}</b><small class="tag">{{ r.grade }} 級</small></div>
        <div class="opts">
          <div class="opt" data-how="shop">
            <ReasonButton sm :reason="e.repair.bodyBlock('shop', r.id)" :data-body-shop="r.id" @go="fix('shop', r.id)">送修</ReasonButton>
            <span class="mono"><MoneyTag :kind="r.pay === 'cred' ? 'acc' : 'cash'" :amount="r.shop" /></span>
            <small>過一夜（{{ hoursOf(r.minutes) }}），一定修好</small>
          </div>
          <div class="opt" data-how="self">
            <ReasonButton sm :reason="e.repair.bodyBlock('self', r.id)" :data-body-self="r.id" @go="fix('self', r.id)">自己修</ReasonButton>
            <span class="mono"><MoneyTag :kind="r.pay === 'cred' ? 'acc' : 'cash'" :amount="r.self" /></span>
            <small>介面檢定 DC {{ r.dc }}，失敗錢照扣</small>
          </div>
          <div v-if="r.factory !== null" class="opt" data-how="factory">
            <ReasonButton sm pri :reason="e.repair.bodyBlock('factory', r.id)" :data-body-factory="r.id" @go="fix('factory', r.id)">原廠修</ReasonButton>
            <span class="mono"><MoneyTag :kind="r.pay === 'cred' ? 'acc' : 'cash'" :amount="r.factory" /></span>
            <small>當場修好，會登記</small>
          </div>
        </div>
      </div>
      <div v-if="!rows.length" class="empty-note" data-none>身上沒有打爛的構裝體。</div>
    </section>
  </Dialog>
</template>

<style scoped>
.item { display: grid; gap: var(--space-3); padding: var(--space-3) 0; border-bottom: 1px dashed var(--line); }
.item.pick { box-shadow: inset 3px 0 0 var(--a); padding-left: var(--space-3); }
.hd { display: flex; gap: var(--space-3); align-items: baseline; }
.opts { display: grid; gap: var(--space-2); }
.opt { display: grid; grid-template-columns: auto auto minmax(0, 1fr); gap: var(--space-3); align-items: center; }
.opt small { color: var(--ink-3); font-size: var(--fs-fine); min-width: 0; }
@media (max-width: 480px) { .opt { grid-template-columns: auto 1fr; } .opt small { grid-column: 1 / -1; } }
</style>
