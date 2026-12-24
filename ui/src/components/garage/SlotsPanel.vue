<script setup lang="ts">
import { withoutGradeMark } from '../../lib/gearView'
import { computed, nextTick, ref } from 'vue'
import Hint from '../Hint.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { isTouch } from '../../lib/breakpoints'
import { reducedMotion } from '../../lib/motion'
import type { GarageView, RefitSlot } from '@engine/src/features/mech'
import { SLOT_NAME, gradeName, previewRows } from '../../lib/garageView'

/**
 * 三種槽（武器掛點、板槽、輔助槽）：每格裝了什麼；點格子開選擇（背包裡放得進去的，放不進去的灰掉並寫引擎的原因），
 * 滑鼠移到一件上看預覽、點了就換；用手指點的第一下只看預覽，再點同一件才換（引擎的 garageView 套在一份複本上：耐久、持續、回灌、輔助效果）；拆下來的回背包。
 */
const props = defineProps<{ view: GarageView }>()
const e = useEngine()
const ui = useUi()
const SLOTS: RefitSlot[] = ['weapons', 'plates', 'aux']
const sel = ref<{ slot: RefitSlot; index: number } | null>(null)
const hover = ref<string | null | undefined>(undefined)
const touch = isTouch()

type GarageSlot = GarageView['slots']['weapons'][number]
const slotList = (s: RefitSlot): GarageSlot[] => props.view.slots[s]
const choices = computed(() => (sel.value ? e.garage.refitChoices(props.view.id, sel.value.slot, sel.value.index) : []))
/** 輔助槽的候選每一件的效果一句（引擎的 garageView 套在換上去之後的複本上，spirit_chip 也在內）；換不上去或不是輔助槽沒有 */
const effects = computed<Record<string, string>>(() => {
  if (!sel.value || sel.value.slot !== 'aux') return {}
  const { slot, index } = sel.value
  const out: Record<string, string> = {}
  for (const c of choices.value) {
    const text = e.garage.refitPreview(props.view.id, slot, index, c.item)?.slots.aux[index]?.effect
    if (text) out[c.item] = text
  }
  return out
})
const current = computed(() => (sel.value ? slotList(sel.value.slot)[sel.value.index] : null))
const preview = computed(() => (sel.value && hover.value !== undefined ? e.garage.refitPreview(props.view.id, sel.value.slot, sel.value.index, hover.value) : null))
const rows = computed(() => (preview.value ? previewRows(props.view, preview.value) : []))
function pick(slot: RefitSlot, index: number) { sel.value = sel.value?.slot === slot && sel.value.index === index ? null : { slot, index }; hover.value = undefined; if (sel.value && isTouch()) void bring(() => swap.value) }
const swap = ref<HTMLElement | null>(null)
const pv = ref<HTMLElement | null>(null)
/** 用手指點：把候選清單帶進畫面；點過的那一件要露在底下的預覽上面，才點得到第二下（r53 C 段） */
async function bring(what: () => HTMLElement | null | undefined, block: ScrollLogicalPosition = 'start') {
  await nextTick()
  const el = what()
  if (typeof el?.scrollIntoView !== 'function') return
  el.style.scrollMarginBottom = `${pv.value?.offsetHeight ?? 0}px`
  el.scrollIntoView({ block, behavior: reducedMotion() ? 'auto' : 'smooth' })
}
/** 滑鼠移過去、鍵盤對焦；用手指點時瀏覽器會在點擊之前補這兩個事件，不能當成看過預覽 */
function look(item: string | null) { if (!isTouch()) hover.value = item }
function tap(item: string | null, why: string | null, ev?: Event) {
  const first = isTouch() && hover.value !== item
  const row = ev?.currentTarget as HTMLElement | undefined
  if (first) { hover.value = item; void bring(() => row, 'nearest') }
  if (why) ui.toast(why, 'warn')
  else if (!first) apply(item)
}
function apply(item: string | null) {
  if (!sel.value) return
  const r = e.garage.refit(props.view.id, sel.value.slot, sel.value.index, item)
  if (r.why) { ui.toast(r.why, 'warn'); return }
  ui.toast(r.lines[0] ?? '換好了。')
  sel.value = null; hover.value = undefined
}
const removeWhy = computed(() => (sel.value ? e.garage.refitBlock(props.view.id, sel.value.slot, sel.value.index, null) : null))
</script>

<template>
  <section class="panel cut pad stack" data-slots>
    <template v-for="s in SLOTS" :key="s">
      <p class="h">{{ SLOT_NAME[s] }}<Hint v-if="s === 'plates'">板材可以增加耐久，連同骨架本身，總耐久不能超過同級精英生命的一個比例；更換之前會先預覽結果。</Hint><Hint v-else-if="s === 'aux'">輔助槽的零件效果：同一種只算一件。</Hint></p>
      <div class="slots">
        <button v-for="sl in slotList(s)" :key="sl.index" type="button" class="ms" :class="{ on: sel?.slot === s && sel.index === sl.index, empty: !sl.item, broken: sl.broken }" :data-slot="`${s}:${sl.index}`" @click="pick(s, sl.index)">
          <small>{{ SLOT_NAME[s] }} {{ sl.index + 1 }}{{ sl.broken ? '・壞了' : '' }}</small>{{ sl.name ?? '空' }}<small v-if="sl.effect">{{ sl.effect }}</small>
        </button>
      </div>
    </template>
    <div v-if="sel" ref="swap" class="swap" data-swap>
      <p class="h">換成<span class="t-fine">（{{ SLOT_NAME[sel.slot] }} {{ sel.index + 1 }}{{ current?.name ? `：現在是${current.name}` : '：空的' }}）</span></p>
      <div class="row-list">
        <button v-if="current?.item" type="button" class="lrow" :class="{ off: !!removeWhy, on: touch && hover === null }" data-swap-empty :title="removeWhy ?? undefined" @mouseenter="look(null)" @focus="look(null)" @click="tap(null, removeWhy, $event)">拆下（空著）</button>
        <p v-if="!choices.length" class="empty-note">背包裡沒有放得進這一格的東西。</p>
        <button v-for="c in choices" :key="c.item" type="button" class="lrow" :class="{ off: !!c.block, on: touch && hover === c.item }" :data-swap-item="c.item" :title="c.block ?? undefined" @mouseenter="look(c.item)" @focus="look(c.item)" @click="tap(c.item, c.block, $event)">
          <span class="grow"><b>{{ withoutGradeMark(c.name, c.grade ?? undefined) }}</b><small v-if="c.grade">{{ gradeName(c.grade) }} 級</small><small v-if="effects[c.item]" data-swap-effect>{{ effects[c.item] }}</small></span><span class="mono">×{{ c.qty }}</span><small v-if="c.block" class="warn-t why">{{ c.block }}</small>
        </button>
      </div>
      <div ref="pv" class="pv" :class="{ stick: hover !== undefined }" data-preview>
        <p v-if="hover === undefined" class="t-fine">還沒選要預覽的那一件。</p>
        <p v-else-if="!preview" class="t-fine">這一件現在換不上去，沒有預覽。</p>
        <template v-else>
          <p v-if="!rows.length" class="t-fine">數字沒有變。</p>
          <div v-for="r in rows" :key="r.label" class="kv"><span>{{ r.label }}</span><b>{{ r.from }} → {{ r.to }}</b></div>
        </template>
      </div>
    </div>
  </section>
</template>

<style scoped>
.slots { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.ms { display: grid; text-align: left; min-width: 130px; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); font: 800 var(--fs-sm) var(--font); cursor: pointer; box-shadow: inset 0 0 0 2px var(--g3); }
.ms.empty { box-shadow: none; outline: 2px dashed var(--line-2); outline-offset: -4px; color: var(--ink-3); }
.ms.broken { box-shadow: inset 0 0 0 2px var(--danger); }
.ms.on { box-shadow: inset 0 0 0 3px var(--a); }
.ms small { color: var(--ink-3); font-size: var(--fs-tiny); font-weight: 600; }
.lrow.off { opacity: 0.55; }
.lrow small { color: var(--ink-3); font-size: var(--fs-fine); }
.lrow .why { flex-basis: 100%; }
.lrow { flex-wrap: wrap; }
.grow { flex: 1; min-width: 0; }
.grow small { margin-left: var(--space-3); }
.row-list { display: grid; gap: var(--space-2); }
.pv { margin-top: var(--space-3); }
/* 用手指點要看著預覽再點一次：清單比畫面長時預覽黏在底下；還沒選就不黏，免得蓋住清單 */
@media (--bp-touch) { .pv.stick { position: sticky; bottom: 0; padding: var(--space-3) 0; background: var(--bg-1); } }
</style>
