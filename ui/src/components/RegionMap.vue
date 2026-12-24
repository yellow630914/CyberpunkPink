<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { RegionView } from '@engine/src/features/world'
import { leadMarkPos, regionLayout } from '../lib/mapView'
import RegionQuestTip from './RegionQuestTip.vue'
import type { BlockQuests } from '../lib/regionQuests'

/**
 * 區域地圖（0dt；UI.md 3.13 節）：一區裡的街區與橋接區照相對位置排成路網節點圖。
 * 位置、連接、通往別區的出口、去過沒有全是引擎給的（regionView）；這裡只畫：街區是圓點（橋接區小一點），連線是它們之間的出口，
 * 上下層（樓梯、鐵蓋）畫虛線，通往別區的出口畫成伸出去的箭頭與區名（可以點，直接切到那一區）。
 * 圓點裡的圖示是這一塊的車站，或去過才知道的設施裡最多的那一種（和街區圖共用同一套設施圖示）。
 * 你在這一塊是粉色的「你」；沒去過的塊是虛線框；位置不確定的塊畫「？」。
 */
/** eventLabel：這一區有進行中或預告中的大事時，那幾件的名字（引擎只記到區，所以這一區的街區全標上；0js-B） */
const props = defineProps<{ view: RegionView; pickedBlock?: string | null; eventLabel?: string; /** 街區 id → 已知、還沒做的線索名（0jz；只標街區） */ leads?: Record<string, string[]>; /** 街區 id → 這一塊的任務（0lj-E；lib/regionQuests） */ quests?: Record<string, BlockQuests> }>()
const emit = defineEmits<{ (e: 'go', d: string, block: string): void; (e: 'district', id: string): void }>()
const lay = computed(() => regionLayout(props.view))
const base = import.meta.env.BASE_URL
const href = (id: string) => `${base}icons-sprite.svg#${id}`
const ICON = 30
/** 手機上圖比畫面寬時左右滑：圖至少放大到字讀得出來（每個 SVG 單位至少 1 像素），打開時把你站的那一塊捲到中間 */
const MIN_SCALE = 1
const box = ref<HTMLElement | null>(null)
const minWidth = computed(() => `${Math.round(lay.value.width * MIN_SCALE)}px`)
async function centerOnMe() {
  await nextTick()
  const el = box.value
  const me = lay.value.nodes.find(n => n.here) ?? lay.value.nodes.find(n => n.id === props.pickedBlock)
  if (!el || !me || el.scrollWidth <= el.clientWidth) return
  el.scrollLeft = Math.max(0, (me.cx / lay.value.width) * el.scrollWidth - el.clientWidth / 2)
}
/** 任務標籤的說明卡（0lj-E）：滑鼠移上去、鍵盤對焦、手機點標籤時顯示這一塊有哪些任務；位置相對於 .region */
const root = ref<HTMLElement | null>(null)
const tip = ref<{ id: string; left: number; top: number; pinned: boolean } | null>(null)
const tipNode = computed(() => (tip.value ? lay.value.nodes.find(n => n.id === tip.value!.id) ?? null : null))
const tipData = computed(() => (tip.value ? props.quests?.[tip.value.id] ?? null : null))
function showTip(id: string, ev: Event, pin = false) {
  const el = ev.currentTarget as Element | null
  const r = root.value?.getBoundingClientRect()
  if (!el || !r) return
  const b = el.getBoundingClientRect()
  if (tip.value?.pinned && !pin) return
  tip.value = { id, left: Math.min(Math.max(b.left - r.left + b.width / 2, 130), Math.max(130, r.width - 130)), top: b.bottom - r.top + 6, pinned: pin }
}
function hideTip() { if (tip.value && !tip.value.pinned) tip.value = null }
function toggleTip(id: string, ev: Event) {
  if (tip.value?.pinned && tip.value.id === id) { tip.value = null; return }
  tip.value = null
  showTip(id, ev, true)
}
function closeTip() { tip.value = null }
onMounted(() => { centerOnMe(); window.addEventListener('click', closeTip) })
onBeforeUnmount(() => window.removeEventListener('click', closeTip))
watch(() => props.view.district.id, centerOnMe)
</script>

<template>
  <div ref="root" class="region" data-region :data-district-id="view.district.id">
    <!-- 區的切換條：你在哪一區標出來；每一區一顆，手機上也好點 -->
    <div class="dists" role="group" aria-label="區">
      <button v-for="d in view.districts" :key="d.id" type="button" class="dbtn" data-district :data-id="d.id" :class="{ on: d.id === view.district.id, here: d.here }" :aria-pressed="d.id === view.district.id" @click="emit('district', d.id)">{{ d.name }}<template v-if="d.here">（你在這）</template></button>
    </div>
    <div ref="box" class="box" data-region-box>
      <svg class="svg" :style="{ minWidth, '--natural': `${lay.width}px` }" :viewBox="`0 0 ${lay.width} ${lay.height}`" role="group" :aria-label="`${view.district.name}的區域地圖`">
        <g class="edges">
          <line v-for="e in lay.edges" :key="e.a + e.aMarker + e.b + e.bMarker" :x1="e.x1" :y1="e.y1" :x2="e.x2" :y2="e.y2" class="edge" :class="{ vertical: e.vertical, closed: !!e.closed }" data-edge />
        </g>
        <g class="outs">
          <g v-for="o in lay.outs" :key="o.from + o.marker" class="out" data-out role="button" tabindex="0" :aria-label="`${o.fromName}通往${o.toDistrictName}`" @click="emit('district', o.toDistrict)" @keydown.enter="emit('district', o.toDistrict)">
            <line :x1="o.ax" :y1="o.ay" :x2="o.lx" :y2="o.ly" class="outline" :class="{ closed: !!o.closed }" />
            <text :x="o.tx" :y="o.ty" :text-anchor="o.anchor" class="outtext">{{ o.anchor === 'end' ? `${o.label} ←` : `→ ${o.label}` }}</text>
          </g>
        </g>
        <g v-for="n in lay.nodes" :key="n.id" class="node" data-node data-reveal :data-id="n.id" :class="{ here: n.here, sel: n.id === pickedBlock, seen: n.visited, bridge: n.kind === 'bridge', unsure: n.uncertain }" role="button" tabindex="0" :aria-pressed="n.id === pickedBlock" :aria-label="n.name" @click="emit('go', view.district.id, n.id)" @keydown.enter="emit('go', view.district.id, n.id)">
          <circle v-if="n.id === pickedBlock" :cx="n.cx" :cy="n.cy" :r="n.r + 6" class="ring" />
          <title>{{ n.name }}{{ n.uncertain ? '（位置不確定）' : '' }}{{ eventLabel && n.kind !== 'bridge' ? `・${eventLabel}` : '' }}{{ props.leads?.[n.id]?.length ? `・線索：${props.leads[n.id]!.join('、')}` : '' }}</title>
          <circle v-if="eventLabel && n.kind !== 'bridge'" :cx="n.cx" :cy="n.cy" :r="n.r + 3" class="evring" data-event-ring />
          <circle :cx="n.cx" :cy="n.cy" :r="n.r" class="dot" />
          <use v-if="n.icon && !n.here" :href="href(n.icon)" :x="n.cx - ICON / 2" :y="n.cy - ICON / 2" :width="ICON" :height="ICON" class="ic" />
          <text v-if="n.here" :x="n.cx" :y="n.cy + 5" text-anchor="middle" class="me">你</text>
          <text v-else-if="n.uncertain" :x="n.cx" :y="n.cy + 5" text-anchor="middle" class="q">？</text>
          <text :x="n.cx" :y="n.cy + n.r + 14" text-anchor="middle" class="name"><tspan v-for="(line, i) in n.label" :key="i" :x="n.cx" :dy="i === 0 ? 0 : 15">{{ line }}</tspan></text>
          <text v-if="props.leads?.[n.id]?.length" :x="leadMarkPos(n).x" :y="leadMarkPos(n).y" text-anchor="middle" class="lead-mark" data-lead-mark>◆</text>
          <g v-if="props.quests?.[n.id]" class="qmark" :class="{ urgent: props.quests[n.id]!.urgent }" data-quest-mark :data-count="props.quests[n.id]!.count" :data-icon="props.quests[n.id]!.icon" role="button" tabindex="0" :aria-label="`${n.name}有 ${props.quests[n.id]!.count} 件任務`" @mouseenter="showTip(n.id, $event)" @mouseleave="hideTip" @focus="showTip(n.id, $event)" @blur="hideTip" @click.stop="toggleTip(n.id, $event)" @keydown.enter.stop="toggleTip(n.id, $event)">
            <circle :cx="n.cx + n.r * 0.8" :cy="n.cy + n.r * 0.75" r="13" class="qhit" />
            <polygon v-if="props.quests[n.id]!.icon === 'start'" :points="`${n.cx + n.r * 0.8},${n.cy + n.r * 0.75 - 10} ${n.cx + n.r * 0.8 + 10},${n.cy + n.r * 0.75 + 8} ${n.cx + n.r * 0.8 - 10},${n.cy + n.r * 0.75 + 8}`" class="qshape" />
            <circle v-else :cx="n.cx + n.r * 0.8" :cy="n.cy + n.r * 0.75" r="9" class="qshape" />
            <text :x="n.cx + n.r * 0.8" :y="n.cy + n.r * 0.75 + 5" text-anchor="middle" class="qglyph">{{ props.quests[n.id]!.icon === 'start' ? '!' : '?' }}</text>
            <text v-if="props.quests[n.id]!.count > 1" :x="n.cx + n.r * 0.8 + 13" :y="n.cy + n.r * 0.75 + 5" class="qnum" data-quest-count>{{ props.quests[n.id]!.count }}</text>
          </g>
          <text v-if="n.badge" :x="n.cx - n.r + 2" :y="n.cy - n.r + 2" text-anchor="end" class="badge">{{ n.badge }}</text>
        </g>
      </svg>
    </div>
    <RegionQuestTip v-if="tip && tipNode && tipData" :name="tipNode.name" :data="tipData" :left="tip.left" :top="tip.top" :pinned="tip.pinned" />
    <p class="legend t-fine" data-region-legend>
      <span><i class="k solid" />去過</span><span><i class="k dashed" />沒去過</span><span><i class="k bridge" />橋接區</span><span><i class="k vert" />上下層（樓梯、鐵蓋）</span><span v-if="eventLabel" data-event-legend><i class="k ev" />大事：{{ eventLabel }}（影響這一區的街區）</span><span v-if="props.quests && Object.keys(props.quests).length" class="q-lg" data-quest-legend><i class="qk" />任務：三角可開始、圓要回報、紅色期限緊（點一下看）</span><span class="site">◆ 要地入口（去過才數）</span><span v-if="props.leads && Object.keys(props.leads).length" class="lead-lg" data-lead-legend-region>街區上緣的橘色 ◆：有已知的線索<span class="by-key">（滑過去看名字）</span></span><span>箭頭：通往別區，點了切過去</span><span class="swipe">圖比畫面寬時左右滑</span>
    </p>
  </div>
</template>

<style scoped>
.region { min-width: 0; position: relative; }
.qmark { cursor: help; outline: none; }
.qhit { fill: transparent; }
.qshape { fill: var(--ap); stroke: var(--bg-term); stroke-width: 2px; }
.qmark.urgent .qshape { fill: var(--danger); }
.qglyph { fill: var(--on-a); font: 900 12px var(--font); pointer-events: none; }
.qmark.urgent .qglyph { fill: var(--ink); }
.qnum { fill: var(--ink); font: 900 14px var(--font); paint-order: stroke; stroke: var(--bg-term); stroke-width: 3px; }
.qmark:hover .qshape, .qmark:focus-visible .qshape { stroke: var(--ink); }
.q-lg { color: var(--ap); }
.qk { display: inline-block; width: 12px; height: 12px; background: var(--ap); clip-path: polygon(50% 0, 100% 100%, 0 100%); }
.dists { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-3); }
.dbtn { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-2) var(--space-4); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); border: 0; cursor: pointer; min-height: 36px; }
@media (--bp-touch) { .dbtn { min-height: 40px; } }
.dbtn:hover { background: var(--bg-3); }
.dbtn.here { box-shadow: inset 0 0 0 2px var(--a); }
.dbtn.on { background: var(--a); color: var(--on-a); }
.box { background: var(--bg-term); border-radius: 6px; padding: var(--space-3); overflow-x: auto; }
.svg { display: block; width: 100%; height: auto; }
@media (min-width: 701px) { .svg { max-height: 70vh; } }
@media (--bp-phone-low) { .svg { max-height: none; max-width: var(--natural); margin: 0 auto; } } /* 橫放的手機太矮：照原尺寸畫，字才讀得出來 */
.evring { fill: none; stroke: var(--warn); stroke-width: 3; stroke-dasharray: 2 5; }
.k.ev { box-shadow: inset 0 0 0 2px var(--warn); border-radius: 50%; }
.edge { stroke: var(--line-2); stroke-width: 4; stroke-linecap: round; }
.edge.vertical { stroke: var(--ink-3); stroke-width: 3; stroke-dasharray: 3 7; }
.edge.closed, .outline.closed { stroke: var(--warn); stroke-dasharray: 4 5; }
.out { cursor: pointer; }
.outline { stroke: var(--ink-3); stroke-width: 3; stroke-linecap: round; }
.outtext { fill: var(--ink-2); font: 800 13px var(--font); paint-order: stroke; stroke: var(--bg-term); stroke-width: 3px; }
.out:hover .outtext, .out:focus .outtext { fill: var(--a); text-decoration: underline; }
.node { cursor: pointer; outline: none; }
.dot { fill: var(--bg-3); stroke: var(--line-2); stroke-width: 3; stroke-dasharray: 5 4; }
.node.seen .dot { stroke-dasharray: none; stroke: var(--ink-3); }
.node.bridge .dot { fill: var(--bg-2); }
.node.here .dot { fill: var(--a); stroke: var(--a-hi); stroke-dasharray: none; }
.ring { fill: none; stroke: var(--ap); stroke-width: 3; }
.node:focus-visible .dot { stroke: var(--ap); }
.ic { pointer-events: none; }
.name { fill: var(--ink); font: 800 14px var(--font); paint-order: stroke; stroke: var(--bg-term); stroke-width: 3px; }
.node:not(.seen) .name { fill: var(--ink-2); }
.me { fill: var(--on-a); font: 900 15px var(--font); }
.q { fill: var(--ink-3); font: 900 15px var(--font); }
.lead-mark { fill: var(--warn); font: 900 14px var(--font); paint-order: stroke; stroke: var(--bg-term); stroke-width: 3px; }
.badge { fill: var(--map-site); font: 900 12px var(--font); paint-order: stroke; stroke: var(--bg-term); stroke-width: 3px; }
.legend { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-5); margin: var(--space-3) 0 0; color: var(--ink-2); }
.legend span { display: inline-flex; align-items: center; gap: var(--space-2); }
.k { display: inline-block; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--ink-3); }
.k.dashed { border-style: dashed; border-color: var(--line-2); }
.k.bridge { width: 9px; height: 9px; background: var(--bg-2); }
.k.vert { width: 18px; height: 0; border-radius: 0; border-width: 2px 0 0; border-style: dotted; }
.site { color: var(--map-site); }
.lead-lg { color: var(--warn); }
.swipe { display: none; }
@media (max-width: 700px) { .swipe { display: inline-flex; } }
</style>
