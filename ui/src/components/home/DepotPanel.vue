<script setup lang="ts">
import { computed, ref } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import MoneyTag from '../MoneyTag.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'

/**
 * 寄放處（DOWNTIME 7.13 節、UI 第 12 節）：超載、退租、搬家時放不下的東西先放在這裡，沒有上限、不收費。
 * 每一疊可以取到背包或放進家裡的箱子（不必站在箱子旁邊）；現金存進保險箱。人要在家裡才取得出來。
 * 灰掉的原因（沒有家、不在家裡、放不下）全是引擎的（depotView.why、depotTakeBlock、depotCashBlock）；沒有家時只看不能取。
 * into：指定放進哪一個箱子（從箱子面板打開時是那一個）；沒給就讓玩家選。
 */
const props = defineProps<{ into?: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const e = useEngine()
const ui = useUi()
const view = computed(() => e.home.depot())
const boxes = computed(() => e.home.stash()?.boxes ?? [])
const pick = ref('')
const target = computed(() => props.into ?? (pick.value || boxes.value[0]?.id || ''))
async function run(p: Promise<{ status: string; reason?: string }>): Promise<void> {
  const r = await p
  const why = failText(r, '現在取不出來。')
  if (why) ui.toast(why, 'warn')
}
const takeReq = (s: { item: string; key: string }, to: string) => ({ item: s.item, key: s.key, qty: 1, to })
</script>

<template>
  <section class="panel cut pad depot" data-depot-panel>
    <div class="top"><p class="h">寄放處</p><button v-if="into !== undefined" type="button" class="btn sm" data-depot-close @click="emit('close')">關上</button></div>
    <p v-if="view.empty" class="empty-note" data-depot-empty>寄放處是空的。</p>
    <template v-else>
      <p v-if="view.why" class="t-fine warn-t" data-depot-why>{{ view.why }}</p>
      <div v-if="view.furniture.length" class="grp" data-depot-furniture>
        <p class="k">家具 {{ view.furniture.length }} 件</p>
        <p v-for="f in view.furniture" :key="f.uid" class="it"><span class="nm">{{ f.name }}</span></p>
      </div>
      <div v-if="view.stacks.length" class="grp" data-depot-stacks>
        <p class="k">東西 {{ view.stacks.length }} 種</p>
        <div v-for="s in view.stacks" :key="s.key" class="it" :data-depot-stack="s.key">
          <span class="nm">{{ s.name }} ×{{ s.qty }}</span>
          <ReasonButton sm :reason="e.home.depotTakeBlock(takeReq(s, 'bag'))" data-depot-bag @go="run(e.home.depotTake(takeReq(s, 'bag')))">取到背包</ReasonButton>
          <ReasonButton v-if="target" sm :reason="e.home.depotTakeBlock(takeReq(s, target))" data-depot-box @go="run(e.home.depotTake(takeReq(s, target)))">放進箱子</ReasonButton>
        </div>
        <label v-if="into === undefined && boxes.length > 1" class="pickbox">放進哪個箱子 <select :value="target" class="sel" data-depot-target @change="pick = ($event.target as HTMLSelectElement).value"><option v-for="b in boxes" :key="b.id" :value="b.id">{{ b.name }}</option></select></label>
      </div>
      <div v-if="view.cash > 0" class="grp" data-depot-cash>
        <span class="k">現金 <MoneyTag kind="cash" :amount="view.cash" :size="12" /></span>
        <ReasonButton sm :reason="e.home.depotCashBlock()" data-depot-cash-go @go="run(e.home.depotCash())">存進保險箱</ReasonButton>
      </div>
    </template>
  </section>
</template>

<style scoped>
.depot { display: grid; gap: var(--space-3); }
.top { display: flex; gap: var(--space-3); align-items: center; }
.h { margin: 0; font-weight: 800; }
.grp { display: grid; gap: var(--space-2); }
.k { margin: 0; color: var(--ink-3); font-size: var(--fs-sm); }
.it { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; margin: 0; font-size: var(--fs-sm); }
.nm { flex: 1; min-width: 0; }
.sel { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-sm) var(--font); }
.pickbox { font-size: var(--fs-sm); color: var(--ink-2); }
</style>
