<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import type { RegionView } from '@engine/src/features/world'
import { leadMarkPos, regionLayout } from '../lib/mapView'

/**
 * 區域地圖（0dt；UI.md 3.13 節）：一區裡的街區與橋接區照相對位置排成路網節點圖。
 * 位置、連接、通往別區的出口、去過沒有全是引擎給的（regionView）；這裡只畫：街區是圓點（橋接區小一點），連線是它們之間的出口，
 * 上下層（樓梯、鐵蓋）畫虛線，通往別區的出口畫成伸出去的箭頭與區名（可以點，直接切到那一區）。
 * 圓點裡的圖示是這一塊的車站，或去過才知道的設施裡最多的那一種（和街區圖共用同一套設施圖示）。
 * 你在這一塊是粉色的「你」；沒去過的塊是虛線框；位置不確定的塊畫「？」。
 */
/** eventLabel：這一區有進行中或預告中的大事時，那幾件的名字（引擎只記到區，所以這一區的街區全標上；0js-B） */
const props = defineProps<{ view: RegionView; pickedBlock?: string | null; eventLabel?: string; /** 街區 id → 已知、還沒做的線索名（0jz；只標街區） */ leads?: Record<string, string[]> }>()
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
onMounted(centerOnMe)
watch(() => props.view.district.id, centerOnMe)
</script>

<template>
  <div class="region" data-region :data-district-id="view.district.id">
    <!-- 區的切換條：你在哪一區標出來；每一區一顆，手機上也好點 -->
    <div class="dists" role="group" aria-label="區">
      <button v-for="d in view.districts" :key="d.id" type="button" class="dbtn" data-district :data-id="d.id" :class="{ on: d.id === view.district.id, here: d.here }" :aria-pressed="d.id === view.district.id" @click="emit('district', d.id)">{{ d.name }}<template v-if="d.here">（你在這）</template></button>
    </div>
    <div ref="box" class="box" data-region-box>
      <svg class="svg" :style="{ minWidth }" :viewBox="`0 0 ${lay.width} ${lay.height}`" role="group" :aria-label="`${view.district.name}的區域地圖`">
        <g class="edges">
          <line v-for="e in lay.edges" :key="e.a + e.aMarker + e.b + e.bMarker" :x1="e.x1" :y1="e.y1" :x2="e.x2" :y2="e.y2" class="edge" :class="{ vertical: e.vertical, closed: !!e.closed }" data-edge />
        </g>
        <g class="outs">
          <g v-for="o in lay.outs" :key="o.from + o.marker" class="out" data-out role="button" tabindex="0" :aria-label="`${o.fromName}通往${o.toDistrictName}`" @click="emit('district', o.toDistrict)" @keydown.enter="emit('district', o.toDistrict)">
            <line :x1="o.ax" :y1="o.ay" :x2="o.lx" :y2="o.ly" class="outline" :class="{ closed: !!o.closed }" />
            <text :x="o.tx" :y="o.ty" :text-anchor="o.anchor" class="outtext">{{ o.anchor === 'end' ? `${o.label} ←` : `→ ${o.label}` }}</text>
          </g>
        </g>
        <g v-for="n in lay.nodes" :key="n.id" class="node" data-node :data-id="n.id" :class="{ here: n.here, sel: n.id === pickedBlock, seen: n.visited, bridge: n.kind === 'bridge', unsure: n.uncertain }" role="button" tabindex="0" :aria-pressed="n.id === pickedBlock" :aria-label="n.name" @click="emit('go', view.district.id, n.id)" @keydown.enter="emit('go', view.district.id, n.id)">
          <circle v-if="n.id === pickedBlock" :cx="n.cx" :cy="n.cy" :r="n.r + 6" class="ring" />
          <title>{{ n.name }}{{ n.uncertain ? '（位置不確定）' : '' }}{{ eventLabel && n.kind !== 'bridge' ? `・${eventLabel}` : '' }}{{ props.leads?.[n.id]?.length ? `・線索：${props.leads[n.id]!.join('、')}` : '' }}</title>
          <circle v-if="eventLabel && n.kind !== 'bridge'" :cx="n.cx" :cy="n.cy" :r="n.r + 3" class="evring" data-event-ring />
          <circle :cx="n.cx" :cy="n.cy" :r="n.r" class="dot" />
          <use v-if="n.icon && !n.here" :href="href(n.icon)" :x="n.cx - ICON / 2" :y="n.cy - ICON / 2" :width="ICON" :height="ICON" class="ic" />
          <text v-if="n.here" :x="n.cx" :y="n.cy + 5" text-anchor="middle" class="me">你</text>
          <text v-else-if="n.uncertain" :x="n.cx" :y="n.cy + 5" text-anchor="middle" class="q">？</text>
          <text :x="n.cx" :y="n.cy + n.r + 14" text-anchor="middle" class="name"><tspan v-for="(line, i) in n.label" :key="i" :x="n.cx" :dy="i === 0 ? 0 : 15">{{ line }}</tspan></text>
          <text v-if="props.leads?.[n.id]?.length" :x="leadMarkPos(n).x" :y="leadMarkPos(n).y" text-anchor="middle" class="lead-mark" data-lead-mark>◆</text>
          <text v-if="n.badge" :x="n.cx - n.r + 2" :y="n.cy - n.r + 2" text-anchor="end" class="badge">{{ n.badge }}</text>
        </g>
      </svg>
    </div>
    <p class="legend t-fine" data-region-legend>
      <span><i class="k solid" />去過</span><span><i class="k dashed" />沒去過</span><span><i class="k bridge" />橋接區</span><span><i class="k vert" />上下層（樓梯、鐵蓋）</span><span v-if="eventLabel" data-event-legend><i class="k ev" />大事：{{ eventLabel }}（影響這一區的街區）</span><span class="site">◆ 要地入口（去過才數）</span><span v-if="props.leads && Object.keys(props.leads).length" class="lead-lg" data-lead-legend-region>街區上緣的橘色 ◆：有已知的線索（滑過去看名字）</span><span>箭頭：通往別區，點了切過去</span><span class="swipe">圖比畫面寬時左右滑</span>
    </p>
  </div>
</template>

<style scoped>
.region { min-width: 0; }
.dists { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-bottom: var(--space-3); }
.dbtn { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-2) var(--space-4); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); border: 0; cursor: pointer; min-height: 36px; }
.dbtn:hover { background: var(--bg-3); }
.dbtn.here { box-shadow: inset 0 0 0 2px var(--a); }
.dbtn.on { background: var(--a); color: var(--on-a); }
.box { background: var(--bg-term); border-radius: 6px; padding: var(--space-3); overflow-x: auto; }
.svg { display: block; width: 100%; height: auto; }
@media (min-width: 701px) { .svg { max-height: 70vh; } }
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
