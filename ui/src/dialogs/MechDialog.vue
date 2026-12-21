<script setup lang="ts">
import { withoutGradeMark } from '../lib/gearView'
import { computed, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import MechList from '../components/garage/MechList.vue'
import HullFigure from '../components/garage/HullFigure.vue'
import SlotsPanel from '../components/garage/SlotsPanel.vue'
import RepairPanel from '../components/garage/RepairPanel.vue'
import ChangePanel from '../components/garage/ChangePanel.vue'
import RoutesPanel from '../components/garage/RoutesPanel.vue'
import StartSummary from '../components/garage/StartSummary.vue'
import SpiritSub from '../components/garage/SpiritSub.vue'
import { useEngine } from '../stores/engine'
import { gradeName } from '../lib/garageView'

/**
 * 機甲整備（對話框，CRAFTING 15.7 節、UI 9.1 節）：從據點的整備架或修車廠、整備坑打開。只編排：資料全是引擎的（`e.garage`＝features/mech 的
 * ownView、garageView、repairQuote、overhaulQuote、upgradeQuote、reframeQuote、routeOffers 與各個動作）。
 * 三頁：機庫（左欄一具一列；中間全身圖、耐久條、三種槽；右邊啟動時的數值、修理與大修、升級與放哪）、備援路線、出發前。
 * 載具的修理在修車廠（GarageDialog）。帶器靈的崑崙骨架多一列器靈訂閱（引擎的 spirit_sub；欠著或停掉寫「器靈不說話」）。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const tab = ref<'bay' | 'routes' | 'start'>('bay')
const rows = computed(() => e.garage.list())
const sel = ref<string | null>(null)
watch(rows, (list) => { if (!list.some((r) => r.id === sel.value)) sel.value = list[0]?.id ?? null }, { immediate: true })
const view = computed(() => (sel.value ? e.garage.view(sel.value) : null))
const own = computed(() => rows.value.find((r) => r.id === sel.value) ?? null)
const frameBrand = (frameId: string): string | null => e.garage.brandOf(frameId)
const owed = computed(() => e.garage.rules().owedCut)
const tabs = computed(() => [
  { id: 'bay', label: `機庫（${rows.value.length}）` },
  { id: 'routes', label: '備援路線' },
  { id: 'start', label: '出發前' },
])
const sub = computed(() => (view.value ? `${withoutGradeMark(view.value.frame.name, view.value.grade)} ${gradeName(view.value.grade)}・${view.value.pilot.name}` : '機庫'))
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="機甲整備" :sub="sub" size="xl">
    <template #header><Hint title="機甲整備">機體耐久在戰鬥之間不會回復，必須修理；每週的整備費從帳單扣，欠一週，耐久上限就少一截。換一件武器要 2 小時，換板材或輔助零件要 1 小時。地方不同，能做的事也不同：整備架、修車廠、整備坑、原廠。數字由遊戲計算。</Hint></template>
    <Tabs v-model="tab" :tabs="tabs" />
    <div v-if="tab === 'bay'" class="mech" data-bay>
      <aside class="stack"><MechList :rows="rows" :selected="sel" :brand="frameBrand" @select="sel = $event" /></aside>
      <template v-if="view && own">
        <div class="stack">
          <HullFigure :view="view" :own="own" :brand="e.garage.brandOf(view.frame.id)" :owed-cut="owed" />
          <SlotsPanel :view="view" />
        </div>
        <aside class="stack">
          <section class="panel cut pad" data-summary>
            <p class="h">啟動時<Hint>護甲加值、行動點加值、持續回合（依機師的同步算好），以及四個檔位的回灌（機體傷害的百分比回到機師身上）。</Hint></p>
            <div class="kv"><span>護甲</span><b>+{{ view.summary.armor_bonus }}</b></div>
            <div class="kv"><span>行動點</span><b>+{{ view.summary.ap_bonus }}／回合</b></div>
            <div class="kv"><span>持續</span><b data-duration>{{ view.summary.duration }} 回合</b></div>
            <div class="bl"><span v-for="(p, i) in view.summary.backlash_pct" :key="i" class="mono">{{ ['淺', '標準', '深', '全'][i] }} {{ p === null ? '—' : `${p}%` }}</span></div>
          </section>
          <SpiritSub v-if="view.spirit_sub" :sub="view.spirit_sub" />
          <RepairPanel :view="view" />
          <ChangePanel :view="view" />
        </aside>
      </template>
      <p v-else class="empty-note span2" data-bay-empty>選一具機甲，或到備援路線買一具。</p>
    </div>
    <RoutesPanel v-else-if="tab === 'routes'" />
    <StartSummary v-else />
  </Dialog>
</template>

<style scoped>
.mech { display: grid; grid-template-columns: 240px minmax(0, 1fr) 320px; gap: var(--space-4); align-items: start; margin-top: var(--space-4); }
.span2 { grid-column: span 2; }
.bl { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-top: var(--space-2); }
.bl span { font: 800 var(--fs-xs) var(--mono); padding: var(--space-1) var(--space-3); background: var(--bg-2); }
@media (max-width: 1100px) { .mech { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .mech > :first-child { grid-column: 1 / -1; } }
@media (max-width: 720px) { .mech { grid-template-columns: minmax(0, 1fr); } .span2 { grid-column: auto; } }
</style>
