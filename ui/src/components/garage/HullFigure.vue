<script setup lang="ts">
import { withoutGradeMark } from '../../lib/gearView'
import { brandName } from '../../lib/displayName'
import { computed } from 'vue'
import GradeBadge from '../GradeBadge.vue'
import Hint from '../Hint.vue'
import type { GarageView, OwnMechView } from '@engine/src/features/mech'
import { WHERE_NAME, frameMark, hullBar } from '../../lib/garageView'

/**
 * 全身圖、牌子、級、要的同步與機師的同步夠不夠、耐久條（骨架、板材、技能加值、欠整備費扣掉的各一段）與四段狀態。
 * 數字與句子都是引擎的 garageView／ownView。
 */
const props = defineProps<{ view: GarageView; own: OwnMechView; brand: string | null; owedCut: number }>()
const bar = computed(() => hullBar(props.view.hull))
const mark = computed(() => frameMark(props.view.hull))
const bonus = computed(() => props.view.hull.max - props.view.hull.frame - props.view.hull.plates - props.view.hull.owed_cut)
const syncOk = computed(() => props.view.pilot.sync >= props.view.summary.sync_need)
</script>

<template>
  <section class="panel cut pad stack" data-hull>
    <div class="fig" aria-hidden="true">
      <svg viewBox="0 0 120 140"><path d="M60 8l14 10v16l-14 8l-14-8V18z" /><path d="M36 46h48l8 40H28z" /><path d="M28 50l-16 30l8 6l14-24M92 50l16 30l-8 6l-14-24" /><path d="M40 88l-6 44h14l6-36h12l6 36h14l-6-44z" /></svg>
    </div>
    <p class="name"><GradeBadge :grade="view.grade" /><b class="t-card">{{ withoutGradeMark(view.frame.name, view.grade) }}</b><span v-if="brand" class="tag">{{ brandName(brand) }}</span><span v-if="view.unique" class="tag hot">獨特</span></p>
    <div class="kv"><span>要的同步</span><b data-sync>{{ view.summary.sync_need }} 級・{{ view.pilot.name }} {{ view.pilot.sync }} 級<span :class="syncOk ? 'ok-t' : 'warn-t'">（{{ syncOk ? '夠' : '不夠' }}）</span></b></div>
    <div class="kv"><span>在哪</span><b>{{ WHERE_NAME[view.where] }}<span v-if="view.seized" class="warn-t">・{{ view.seized.text }}</span></b></div>
    <div class="kv"><span>修理係數</span><b>×{{ view.frame.repair_coef }}</b></div>
    <p v-if="view.echo" class="t-fine warn-t" data-echo>核心還有殘響：啟動時要擲一次，重啟核心才能拿掉（備援路線頁）。</p>
    <div class="hp">
      <span class="k">機體耐久</span><b class="big-num" data-hull-now>{{ view.hull.now }}</b><span class="mono">／<span data-hull-max>{{ view.hull.max }}</span></span>
      <span class="tag" :class="{ warn: view.state !== 'intact' }" data-state>{{ view.state_name }}</span>
    </div>
    <div class="dur" role="img" :aria-label="`機體耐久 ${view.hull.now} 比 ${view.hull.max}`">
      <i class="base" :style="{ width: `${bar.base}%` }" /><i class="plate" :style="{ left: `${bar.base}%`, width: `${bar.plate}%` }" /><em :style="{ left: `${mark}%` }" />
    </div>
    <p class="t-fine" data-hull-parts>
      骨架 {{ view.hull.frame }}＋板材 {{ view.hull.plates }}（板材連骨架最多 {{ view.hull.plate_cap }}）<template v-if="bonus !== 0">{{ bonus > 0 ? '＋' : '−' }}技能 {{ Math.abs(bonus) }}</template><template v-if="view.hull.owed_cut !== 0">−欠整備費 {{ Math.abs(view.hull.owed_cut) }}</template>
      <Hint>耐久條四段：{{ view.hull.segments.map((s) => `${s.name} ${s.from === s.to ? s.from : `${s.from}～${s.to}`}`).join('、') }}。欠整備費每欠一週上限 −{{ owedCut }}，補付之後回來。</Hint>
    </p>
    <p v-if="view.upkeep_owed > 0" class="t-fine warn-t" data-owed>欠了 {{ view.upkeep_owed }} 週整備費。</p>
    <p v-if="!own.ready" class="t-fine" data-start-block>現在不能啟動：{{ own.checks.find((c) => !c.ok)?.reason }}</p>
  </section>
</template>

<style scoped>
.fig svg { width: 100%; max-width: 160px; display: block; margin: 0 auto; fill: var(--bg-3); stroke: var(--b); stroke-width: 2; }
.name { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.hp { display: flex; align-items: baseline; gap: var(--space-3); flex-wrap: wrap; }
.dur { height: 14px; background: var(--bg-term); position: relative; }
.dur i { position: absolute; top: 0; bottom: 0; display: block; }
.dur .base { left: 0; background: var(--ok); }
.dur .plate { background: var(--sink); }
.dur em { position: absolute; top: -3px; width: 2px; height: 20px; background: var(--ink); }
</style>
