<script setup lang="ts">
import { computed, ref } from 'vue'
import { COMBAT_ICONS } from '../../data/combatIcons'
import { ringLabel } from '../../lib/ringLabel'
import { isTouch } from '../../lib/breakpoints'

/**
 * 行動圓環（COMBAT_SYSTEM 第 10 節）：中心是技能、內環攻擊、中環補充與切換、外環戰術。
 * 每格是圖示，底下是行動點，左上是數字鍵（1～9）。滑過哪一格只有那一格放大；泡泡跟著游標，寫名稱、花費、說明與做不到的原因。
 * 觸控：點一下就執行，長按看泡泡。做不到的格子變暗（.is-unavailable 的同一套樣式）。
 */
/** 圓環的一格：g 是哪一圈（atk 內環、res 中環、tac 外環）；icon 是 COMBAT_ICONS 的鍵；ram 是要花的 RAM（內海才有）；reason 是做不到的原因（引擎的句子） */
export interface RingItem { k: string; n: string; c: number; g: 'atk' | 'res' | 'tac'; icon: string; d: string; w: string; ram?: string; cost: number; reason: string | null; key: number }
const props = defineProps<{ items: RingItem[]; selected: string | null; off?: boolean; skillOpen?: boolean; ramLabel?: boolean }>()
const emit = defineEmits<{ (e: 'act', k: string): void; (e: 'skill'): void }>()

const CX = 174, CY = 174
const pt = (r: number, a: number) => { const t = ((a - 90) * Math.PI) / 180; return [CX + r * Math.cos(t), CY + r * Math.sin(t)] }
const f = (p: number[]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`
function arc(r0: number, r1: number, a0: number, a1: number) {
  return `M${f(pt(r1, a0))}A${r1} ${r1} 0 0 1 ${f(pt(r1, a1))}L${f(pt(r0, a1))}A${r0} ${r0} 0 0 0 ${f(pt(r0, a0))}Z`
}
const RINGS: Record<string, [number, number, number]> = { tac: [128, 172, -45], res: [84, 126, -60], atk: [42, 82, 0] }
const segs = computed(() => {
  const out: Array<RingItem & { d0: string; ix: number; iy: number; tx: number; ty: number; kx: number; ky: number; sn: string }> = []
  for (const g of ['tac', 'res', 'atk'] as const) {
    const list = props.items.filter(a => a.g === g)
    const [r0, r1, off] = RINGS[g]
    const st = 360 / list.length
    list.forEach((a, i) => {
      const a0 = off + i * st + 1, a1 = off + (i + 1) * st - 1
      const c = pt((r0 + r1) / 2, (a0 + a1) / 2)
      const k = pt(r1 - 9, a0 + 7)
      out.push({ ...a, d0: arc(r0, r1, a0, a1), ix: c[0] - 12.5, iy: c[1] - 21, tx: c[0], ty: c[1] + 21, kx: k[0], ky: k[1] + 4, sn: ringLabel(a.n) })
    })
  }
  return out
})

const box = ref<HTMLElement | null>(null)
const hov = ref<string | null>(null)
const tip = ref<{ x: number; y: number } | null>(null)
const touch = isTouch()
const hovItem = computed(() => props.items.find(a => a.k === hov.value) ?? null)
function move(e: { clientX: number; clientY: number }, k: string) {
  hov.value = k
  const r = box.value!.getBoundingClientRect()
  tip.value = { x: e.clientX - r.left, y: e.clientY - r.top }
}
function focusIn(k: string, e: FocusEvent) {
  hov.value = k
  const r = box.value!.getBoundingClientRect(), b = (e.target as Element).getBoundingClientRect()
  tip.value = { x: b.right - r.left, y: b.top - r.top }
}
function leave() { hov.value = null; tip.value = null }
/** 觸控長按：只看泡泡，不算點擊（lib/pressTip 的 data-press-hold） */
function hold(e: Event, k: string) { move((e as CustomEvent<{ clientX: number; clientY: number }>).detail, k) }
function click(a: RingItem, e: MouseEvent) {
  if (touch && hov.value !== a.k) { move(e, a.k); return }
  if (props.off || a.reason) return
  emit('act', a.k)
  leave() // 按下去就收起提示框：桌機的滑鼠還停在原處，不收會蓋住接下來的戰況（v0.1.7 A-3）；滑鼠再動才重新出現
}
function key(e: KeyboardEvent, a: RingItem) {
  if (e.key !== 'Enter' && e.key !== ' ') return
  // 選目標時的 Enter 已經出手了（useBattle 的 onKey，先收到），焦點還在圓環上：不再選一次同一個行動
  if (e.defaultPrevented) return
  e.preventDefault()
  e.stopPropagation()
  if (!props.off && !a.reason) emit('act', a.k)
}
function skillKey(e: KeyboardEvent) {
  if (e.defaultPrevented) return
  e.preventDefault()
  emit('skill')
}
/** 引擎給的原因是完整的句子（可能好幾條，用換行分開）；結尾沒有標點的補一個句號（內海畫面的原因不帶句號） */
const sentence = (r: string): string => r.split('\n').map((l) => (/[。！？.!?]$/.test(l) ? l : `${l}。`)).join('\n')
const tipStyle = computed(() => {
  if (!tip.value) return {}
  const left = tip.value.x + 18 > 200 ? Math.max(0, tip.value.x - 250) : tip.value.x + 18
  return { left: `${left}px`, top: `${tip.value.y + 18}px` }
})
</script>

<template>
  <div ref="box" class="ringbox" :class="{ off }" @mouseleave="leave">
    <svg class="ring" viewBox="0 0 348 348" role="group" aria-label="行動圓環">
      <circle class="hit" cx="174" cy="174" r="173" />
      <g v-for="a in segs" :key="a.k" :class="[`r-${a.g}`, { hov: hov === a.k, sel: selected === a.k, dis: off || !!a.reason }]" :data-a="a.k" role="button"
        :tabindex="off || a.reason ? -1 : 0" :aria-disabled="off || a.reason ? 'true' : undefined"
        :aria-label="`${a.key}. ${a.n}，${a.cost} 點行動點。${a.d}${a.reason ? `現在做不到：${sentence(a.reason)}` : ''}`" :aria-keyshortcuts="String(a.key)"
        data-press-hold @presshold="hold($event, a.k)" @mousemove="move($event, a.k)" @focus="focusIn(a.k, $event)" @blur="leave" @click="click(a, $event)" @keydown="key($event, a)">
        <path :d="a.d0" />
        <path class="ic" :transform="`translate(${a.ix} ${a.iy}) scale(.0488)`" :d="COMBAT_ICONS[a.icon] ?? COMBAT_ICONS.skill" />
        <text class="nm" :x="a.tx" :y="a.ty - 9.5" data-ring-name>{{ a.sn }}</text>
        <text class="c" :x="a.tx" :y="a.ty">{{ a.cost }}</text>
        <text class="kn" :x="a.kx" :y="a.ky">{{ a.key }}</text>
      </g>
      <g class="r-skl" :class="{ sel: skillOpen, hov: hov === 'skill' }" data-a="skill" role="button" tabindex="0" aria-label="技能清單"
        data-press-hold @presshold="hold($event, 'skill')" @mousemove="move($event, 'skill')" @click="emit('skill')" @keydown.enter="skillKey">
        <circle class="bg" cx="174" cy="174" r="40" />
        <path class="ic" transform="translate(148 148) scale(.1016)" :d="COMBAT_ICONS.skill" />
      </g>
    </svg>
    <div v-if="tip && hov" class="tip" :style="tipStyle" role="tooltip">
      <template v-if="hov === 'skill'"><b>技能</b><p>打開這個角色的技能清單。</p></template>
      <template v-else-if="hovItem">
        <b>{{ hovItem.n }}</b><i>{{ hovItem.cost }} 點</i><i v-if="ramLabel && hovItem.ram" class="rm">RAM {{ hovItem.ram }}</i><kbd>{{ hovItem.key }}</kbd>
        <p>{{ hovItem.d }}</p>
        <p v-if="hovItem.reason && !off" class="no">現在做不到：{{ sentence(hovItem.reason) }}</p>
      </template>
    </div>
  </div>
</template>

<style scoped>
.ringbox { position: relative; width: 300px; height: 300px; flex: none; }
.ring { width: 100%; height: 100%; overflow: visible; display: block; touch-action: manipulation; }
.off .ring { pointer-events: none; opacity: .45; }
.hit { fill: transparent; stroke: none; }
.ring path:not(.ic), .ring circle.bg { fill: var(--bg-2); stroke: var(--bg); stroke-width: 2.5; }
.ring path.ic { fill: var(--ink); stroke: none; pointer-events: none; }
.r-atk path:not(.ic) { fill: color-mix(in srgb, var(--hp) 24%, var(--bg-2)) !important; }
.r-res path:not(.ic) { fill: color-mix(in srgb, var(--ap) 18%, var(--bg-2)) !important; }
.r-tac path:not(.ic) { fill: color-mix(in srgb, var(--b) 32%, var(--bg-2)) !important; }
.r-skl circle.bg { fill: color-mix(in srgb, var(--a) 28%, var(--bg-2)) !important; }
g[data-a] { cursor: pointer; outline: none; transform-box: fill-box; transform-origin: center; transition: transform var(--dur) cubic-bezier(.2, .8, .2, 1); }
g.hov { transform: scale(1.3); }
/* 灰掉的格子也要認得出是哪一格：全站的 aria-disabled 變淡在這裡不疊（疊起來看不清楚），底色變灰、字淡一點 */
g.dis { cursor: not-allowed; opacity: 1; filter: none; }
g.dis text, g.dis .ic { opacity: .7; }
g.dis path:not(.ic) { filter: grayscale(.85); }
g.hov:not(.dis) path:not(.ic), g.hov:not(.dis) circle.bg, g:focus-visible path:not(.ic), g:focus-visible circle.bg { stroke: var(--a); stroke-width: 2.5; }
g.sel path:not(.ic), g.sel circle.bg { stroke: var(--ok) !important; stroke-width: 3.5; }
text { fill: var(--ink); text-anchor: middle; pointer-events: none; font-family: var(--mono); }
text.c { fill: var(--ap); font-size: 11.5px; font-weight: 900; }
[data-skin="net"] text.c { fill: var(--ink-2); } /* 亮色版上黃字看不清楚 */
text.nm { fill: var(--ink-2); font-size: 8.5px; font-weight: 700; font-family: var(--font); }
text.kn { fill: var(--ink-3); font-size: 11px; font-weight: 800; }
.tip { position: absolute; z-index: var(--z-hint); width: 240px; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--a), var(--shadow); padding: var(--space-3) var(--space-4); font-size: var(--fs-xs); color: var(--ink-2); pointer-events: none; }
.tip b { color: var(--ink); font-size: var(--fs-card); }
.tip i { font-style: normal; color: var(--ap); font-weight: 800; margin-left: var(--space-3); }
.tip i.rm { color: var(--ram); }
.tip kbd { float: right; }
.tip p { margin: var(--space-2) 0 0; }
.tip .no { color: var(--hp); font-weight: 800; white-space: pre-line; }
/* 用手指點的畫面不寫數字鍵 */
@media (--bp-touch) { text.kn { display: none; } }
@media (--bp-battle-phone) { .ringbox { width: min(300px, calc(100vw - 48px)); height: min(300px, calc(100vw - 48px)); } }
</style>
