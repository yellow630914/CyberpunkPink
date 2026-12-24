<script setup lang="ts">
// 主畫面的工具列：只排一行，放不下的收進最後的「更多」選單（照寬度量，視窗變寬變窄跟著重算）。
// 只做排版：按鈕清單與點了做什麼由上層給（MainScreen 的 tools／tool）。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { KEY_OF } from '../lib/keys'
import { useUi } from '../stores/ui'
import { withKey } from '../lib/breakpoints'

export interface ToolItem { id: string; name: string; icon: string; badge?: number; dot?: boolean }

const props = defineProps<{ tools: ToolItem[] }>()
const emit = defineEmits<{ pick: [id: string] }>()

const row = ref<HTMLElement | null>(null)
const measure = ref<HTMLElement | null>(null)
const tail = ref<HTMLElement | null>(null)
const moreBtn = ref<HTMLElement | null>(null)
/** 一行放得下幾個；全部放得下時等於清單長度 */
const fit = ref(props.tools.length)
const open = ref(false)
const menu = ref<HTMLElement | null>(null)
/** 選單的位置（面板有 clip-path，選單掛到 body、用固定定位） */
const pos = ref({ top: 0, left: 0 })
function toggle() {
  if (!open.value && moreBtn.value) {
    const b = moreBtn.value.getBoundingClientRect()
    pos.value = { top: b.bottom + 6, left: Math.max(8, Math.min(b.left, window.innerWidth - 200)) }
  }
  open.value = !open.value
}
/** 選單開著算一層：Esc 與返回鍵關的是它 */
const ui = useUi()
let dropLayer: (() => void) | null = null
watch(open, on => { dropLayer?.(); dropLayer = on ? ui.addLayer({ locked: false, close: () => { open.value = false } }) : null })
onBeforeUnmount(() => dropLayer?.())

const shown = computed(() => props.tools.slice(0, fit.value))
const hidden = computed(() => props.tools.slice(fit.value))
const hiddenBadge = computed(() => hidden.value.reduce((n, t) => n + (t.badge ?? 0), 0))
const hiddenDot = computed(() => hidden.value.some(t => t.dot))

function gapOf(el: HTMLElement): number {
  const g = parseFloat(getComputedStyle(el).columnGap)
  return Number.isFinite(g) ? g : 0
}

function recompute() {
  const r = row.value, m = measure.value
  if (!r || !m) return
  const cs = getComputedStyle(r)
  const avail = r.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const gap = gapOf(r)
  const widths = Array.from(m.children).map(c => (c as HTMLElement).offsetWidth)
  const tailW = tail.value?.offsetWidth ?? 0
  const moreW = moreBtn.value?.offsetWidth ?? 0
  const total = widths.reduce((a, w) => a + w, 0) + gap * widths.length + tailW
  if (total <= avail) { fit.value = widths.length; return }
  let used = tailW + moreW + gap * 2
  let n = 0
  for (const w of widths) {
    if (used + w + gap > avail) break
    used += w + gap
    n++
  }
  fit.value = n
}

let ro: ResizeObserver | null = null
onMounted(() => {
  void nextTick(recompute)
  if (typeof ResizeObserver !== 'undefined' && row.value) {
    ro = new ResizeObserver(() => recompute())
    ro.observe(row.value)
  }
  document.addEventListener('click', onDoc)
})
onBeforeUnmount(() => { ro?.disconnect(); document.removeEventListener('click', onDoc) })
watch(() => props.tools.map(t => `${t.id}:${t.badge ?? ''}:${t.dot ? 1 : 0}`).join('|'), () => void nextTick(recompute))

function onDoc(ev: MouseEvent) {
  if (!open.value) return
  const t = ev.target as Node | null
  if (t && (row.value?.contains(t) || menu.value?.contains(t))) return
  open.value = false
}
function pick(id: string) { open.value = false; emit('pick', id) }
</script>

<template>
  <nav ref="row" class="panel cut tools" aria-label="工具列" data-judge-free>
    <button v-for="t in shown" :key="t.id" type="button" class="tool cut-bg" :title="KEY_OF[t.id] ? withKey(t.name, KEY_OF[t.id]!) : t.name" :aria-keyshortcuts="KEY_OF[t.id]" @click="pick(t.id)">
      <Icon :id="t.icon" :size="18" fit />{{ t.name }}<kbd v-if="KEY_OF[t.id]">{{ KEY_OF[t.id] }}</kbd><span v-if="t.badge" class="badge-n" data-badge>{{ t.badge }}</span><i v-if="t.dot" class="badge-dot" data-badge aria-label="有沒看過的指南或任務進度" />
    </button>
    <div v-show="hidden.length > 0" class="more-wrap">
      <button ref="moreBtn" type="button" class="tool cut-bg more" data-more :aria-expanded="open" aria-haspopup="menu" @click.stop="toggle">
        更多 ▾<span v-if="hiddenBadge" class="badge-n" data-badge>{{ hiddenBadge }}</span><i v-else-if="hiddenDot" class="badge-dot" data-badge aria-label="收起來的工具裡有新的東西" />
      </button>
      <Teleport to="body"><div v-if="open" ref="menu" class="more-menu" role="menu" :style="{ top: `${pos.top}px`, left: `${pos.left}px` }">
        <button v-for="t in hidden" :key="t.id" type="button" role="menuitem" class="mi" @click="pick(t.id)">
          <Icon :id="t.icon" :size="18" fit /><span class="mn">{{ t.name }}</span><kbd v-if="KEY_OF[t.id]">{{ KEY_OF[t.id] }}</kbd><span v-if="t.badge" class="badge-n inline">{{ t.badge }}</span><i v-if="t.dot" class="badge-dot inline" />
        </button>
      </div></Teleport>
    </div>
    <span ref="tail" class="tail"><slot /></span>
    <!-- 量寬度用：每個按鈕原本的寬度（看不見、不佔位） -->
    <div ref="measure" class="measure" aria-hidden="true">
      <span v-for="t in tools" :key="t.id" class="tool cut-bg"><Icon :id="t.icon" :size="18" fit />{{ t.name }}<kbd v-if="KEY_OF[t.id]">{{ KEY_OF[t.id] }}</kbd><span v-if="t.badge" class="badge-n">{{ t.badge }}</span></span>
    </div>
  </nav>
</template>

<style scoped>
.tools { display: flex; gap: var(--space-3); padding: var(--space-4) var(--space-6) var(--space-4) var(--space-4); flex-wrap: nowrap; flex: none; position: relative; align-items: center; }
.tool { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); font-weight: 800; font-size: var(--fs-ui); color: var(--ink-2); position: relative; border: 0; cursor: pointer; white-space: nowrap; flex: none; }
.tool:hover { color: var(--ink); }
.tail { display: flex; align-items: center; flex: none; margin-left: auto; }
.more-wrap { position: relative; flex: none; }
.more-menu { position: fixed; z-index: 60; min-width: 180px; background: var(--bg-2); box-shadow: 0 0 0 2px var(--line), 0 8px 24px #0008; padding: var(--space-2); display: flex; flex-direction: column; }
.mi { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); border: 0; background: transparent; color: var(--ink-2); font: inherit; font-weight: 800; font-size: var(--fs-ui); cursor: pointer; text-align: left; white-space: nowrap; }
.mi:hover { background: var(--bg-3); color: var(--ink); }
.mi .mn { flex: 1; }
.inline { position: static; }
.measure { position: absolute; left: 0; top: 0; visibility: hidden; pointer-events: none; display: flex; gap: var(--space-3); height: 0; overflow: hidden; }
</style>
