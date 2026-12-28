<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { WorldRef } from '@engine/src'
import { useEditor } from '../../stores/editor'
import { edgePath, layoutUsage } from '../../lib/usageGraph'
import type { GraphNode } from '../../lib/usageGraph'

/**
 * 「用在哪」的圖（M7-ui-editor-graph；UI 15.2.3）：這一筆在中間；左邊是進來的（它讀的旗標與計數器、誰引用我、誰排它），右邊是出去的（它寫的旗標與計數器、它引用的）。
 * 用 SVG 自己畫。資料全是引擎 usageOf 的結果，排版在 lib/usageGraph.ts；這裡只管點擊：
 * 點一筆內容的節點跳到那一筆；點旗標或計數器的節點，下面列出世界裡同一個名字的所有寫它與讀它的筆（再點一筆跳過去）。
 */
const ed = useEditor()
const box = ref<HTMLElement | null>(null)
const width = ref(340)
let ro: ResizeObserver | null = null
onMounted(() => {
  const measure = (): void => { const w = box.value?.clientWidth ?? 0; if (w > 0) width.value = w }
  measure()
  if (typeof ResizeObserver !== 'undefined' && box.value) { ro = new ResizeObserver(measure); ro.observe(box.value) }
})
onBeforeUnmount(() => ro?.disconnect())

const kindLabel = (k: string): string => ed.tables[k]?.['x-cpp'].label ?? k
const layout = computed(() => (ed.usage ? layoutUsage(ed.usage, { width: width.value, kindLabel }) : null))
const byId = computed(() => new Map((layout.value?.nodes ?? []).map(n => [n.id, n])))
const paths = computed(() => (layout.value?.edges ?? []).map(e => ({ id: e.id, warn: e.warn, d: edgePath(byId.value.get(e.from)!, byId.value.get(e.to)!) })))

const picked = ref<{ type: 'flag' | 'counter'; name: string } | null>(null)
watch(() => ed.selKey, () => { picked.value = null })
const pickedLinks = computed(() => {
  const u = ed.usage, p = picked.value
  if (!u || !p) return null
  const pools = p.type === 'flag' ? [...u.reads.flags, ...u.writes.flags] : [...u.reads.counters, ...u.writes.counters]
  const hit = pools.filter(l => l.name === p.name)
  const uniq = (xs: WorldRef[]): WorldRef[] => { const s = new Set<string>(); return xs.filter(r => { const k = `${r.kind}/${r.id}`; if (s.has(k)) return false; s.add(k); return true }) }
  return {
    writers: uniq(hit.flatMap(l => l.writers)),
    readers: uniq(hit.flatMap(l => l.readers)),
    selfReads: u.reads[p.type === 'flag' ? 'flags' : 'counters'].some(l => l.name === p.name),
    selfWrites: u.writes[p.type === 'flag' ? 'flags' : 'counters'].some(l => l.name === p.name),
  }
})

function press(n: GraphNode): void {
  if (n.type === 'entry' && n.kind) ed.select(n.kind, n.ref)
  else if (n.type === 'flag' || n.type === 'counter') picked.value = picked.value && picked.value.name === n.ref && picked.value.type === n.type ? null : { type: n.type, name: n.ref }
}
const clickable = (n: GraphNode): boolean => n.type === 'entry' || n.type === 'flag' || n.type === 'counter'
const isOn = (n: GraphNode): boolean => !!picked.value && picked.value.type === n.type && picked.value.name === n.ref
</script>

<template>
  <div v-if="!ed.usage || !layout" class="empty-note">選一筆內容。</div>
  <div v-else ref="box" class="ug" data-usage-graph>
    <div class="legend k"><span class="sw flag" />旗標<span class="sw counter" />計數器<span class="sw entry" />內容<span class="sw warn" />提醒或缺的</div>
    <svg :viewBox="`0 0 ${layout.width} ${layout.height}`" :width="layout.width" :height="layout.height" role="group" aria-label="這一筆的用在哪：左邊是進來的，右邊是出去的">
      <defs><marker id="ug-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L8,4 L0,8 z" class="ar" /></marker></defs>
      <text v-if="layout.nodes.length > 1" :x="8" :y="8" class="col" dominant-baseline="hanging">進來</text>
      <text v-if="layout.nodes.length > 1" :x="layout.width - 8" :y="8" class="col" text-anchor="end" dominant-baseline="hanging">出去</text>
      <path v-for="p in paths" :key="p.id" :d="p.d" class="edge" :class="{ warn: p.warn }" marker-end="url(#ug-arrow)" />
      <g v-for="n in layout.nodes" :key="n.id" class="node" :class="[n.type, { on: isOn(n), warn: n.unwritten || n.type === 'missing', click: clickable(n) }]" :transform="`translate(${n.x},${n.y})`"
         :data-node="n.type" :data-ref="n.ref" :role="clickable(n) ? 'button' : 'img'" :tabindex="clickable(n) ? 0 : undefined" :aria-label="n.title" @click="press(n)" @keydown.enter.prevent="press(n)" @keydown.space.prevent="press(n)">
        <title>{{ n.title }}{{ n.unwritten ? '（沒有地方寫）' : '' }}</title>
        <rect :width="n.w" :height="n.h" class="bx" />
        <rect :width="4" :height="n.h" class="bar" />
        <text :x="11" :y="15" class="tg">{{ n.tag }}</text>
        <text :x="11" :y="n.h - 10" class="lb" :class="{ mono: n.type !== 'more' }">{{ n.label }}</text>
      </g>
    </svg>
    <p v-if="layout.nodes.length === 1" class="empty-note">這一筆沒有讀寫旗標或計數器，也沒有引用別的內容、沒有人引用它。</p>

    <div v-if="picked && pickedLinks" class="same" data-same>
      <p class="h idh">{{ picked.type === 'flag' ? '旗標' : '計數器' }} <span class="mono">{{ picked.name }}</span> 在世界裡的讀寫</p>
      <small class="k">這一筆自己：{{ pickedLinks.selfReads ? '讀' : '' }}{{ pickedLinks.selfReads && pickedLinks.selfWrites ? '、' : '' }}{{ pickedLinks.selfWrites ? '寫' : '' }}</small>
      <template v-for="[title, list] in ([['寫它的', pickedLinks.writers], ['讀它的', pickedLinks.readers]] as const)" :key="title">
        <p class="h2">{{ title }}</p>
        <div v-if="!list.length" class="empty-note" :data-none="title">{{ title === '寫它的' ? '沒有別的內容寫它。' : '沒有別的內容讀它。' }}</div>
        <button v-for="r in list" :key="`${r.kind}/${r.id}`" type="button" class="row" data-same-row @click="ed.select(r.kind, r.id)"><span class="tag">{{ kindLabel(r.kind) }}</span><span class="grow mono">{{ r.id }}</span></button>
      </template>
    </div>
    <p v-else-if="layout.nodes.length > 1" class="k hintline">點內容的方塊跳到那一筆；點旗標或計數器，列出世界裡同一個名字的所有讀與寫。</p>
  </div>
</template>

<style scoped>
.ug { display: grid; gap: var(--space-3); min-width: 0; }
svg { display: block; max-width: 100%; height: auto; background: var(--bg-1); }
.legend { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.sw { width: 10px; height: 10px; display: inline-block; }
.sw.flag { background: var(--b); } .sw.counter { background: var(--ok); } .sw.entry { background: var(--a); } .sw.warn { background: var(--warn); }
.col { fill: var(--ink-3); font-size: 10px; font-weight: 800; letter-spacing: .08em; }
.edge { fill: none; stroke: var(--line-2); stroke-width: 1.5; }
.edge.warn { stroke: var(--warn); stroke-dasharray: 4 3; }
.ar { fill: var(--line-2); }
.node .bx { fill: var(--bg-2); stroke: var(--line); stroke-width: 1; }
.node .bar { fill: var(--a); }
.node.flag .bar { fill: var(--b); } .node.counter .bar { fill: var(--ok); } .node.more .bar { fill: var(--line-2); }
.node.self .bx { fill: var(--bg-3); stroke: var(--a); stroke-width: 2; }
.node.warn .bx { stroke: var(--warn); }
.node.missing .bx { stroke: var(--danger); stroke-dasharray: 4 3; }
.node.missing .bar { fill: var(--danger); }
.node.click { cursor: pointer; }
.node.click:hover .bx, .node.click:focus-visible .bx, .node.on .bx { stroke: var(--a); stroke-width: 2; }
.node:focus { outline: none; }
.tg { fill: var(--ink-3); font-size: 10px; font-weight: 700; }
.lb { fill: var(--ink); font-size: 11px; font-weight: 800; }
.lb.mono { font-family: var(--mono); font-weight: 600; }
.same { display: grid; gap: var(--space-2); }
.h, .h2 { margin: 0; font-weight: 800; font-size: var(--fs-sm); }
/* 旗標名很長又斷不了行：不用 .h 的橫排（同 SeriesPanel） */
.idh { display: block; overflow-wrap: anywhere; }
.h2 { font-size: var(--fs-fine); color: var(--ink-2); margin-top: var(--space-2); }
.row { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; width: 100%; font-size: var(--fs-sm); cursor: pointer; font-family: inherit; overflow-wrap: anywhere; }
.grow { flex: 1; min-width: 0; }
.hintline { margin: 0; }
</style>
