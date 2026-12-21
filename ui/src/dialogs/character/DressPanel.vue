<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../../components/Hint.vue'
import { useEngine } from '../../stores/engine'
import { slotName } from '../../lib/gearView'

/**
 * 穿著的要求（UI.md 8.2 節、EVENTS 2.4.2）：誰要你穿著這一身、到什麼時候、疊在下面的鎖、收起來的衣服（原本穿的、什麼時候回來）。
 * 全部是引擎的 dressView（鎖的原因句、期限的說法、收納都是它給的）；這裡只排版。對象是夥伴時（actor）同樣的版面、唯讀。
 */
const props = defineProps<{ actor?: string; readonly?: boolean }>()
const eng = useEngine()
const view = computed(() => eng.gear.dress(props.actor))
const locks = computed(() => view.value?.locks ?? [])
const stash = computed(() => (view.value?.stash ?? []).map((s) => ({ ...s, back: locks.value.find((l) => l.id === s.lock)?.until ?? null })))
const slotsOf = (l: { slots: string[] }) => l.slots.map(slotName).join('、')
/** 疊著的鎖：同一格被不止一道鎖管著的格 */
const stacked = computed(() => (view.value?.slots ?? []).filter((s) => s.under.length > 0))
</script>

<template>
  <section v-if="locks.length || stash.length || !readonly" class="dress" data-dress :data-actor="actor ?? 'pc'">
    <p class="h">被要求的穿著<Hint title="被要求的穿著">事件、任務、打工與契約可以要求你穿上指定的一身衣服。被鎖住的格子不能換、脫或染色；原本穿的衣服會收進「收起來的衣服」，期限到了再換回來。每個被鎖住的格子旁邊都寫著原因。</Hint></p>
    <div v-if="!locks.length" class="empty-note" data-dress-empty>現在沒有人要求你穿什麼。</div>
    <div v-for="l in locks" :key="l.id" class="lockrow" data-dress-lock :data-lock="l.id">
      <b>{{ l.by_name }}</b><small>{{ slotsOf(l) }}・{{ l.until }}</small>
      <p>{{ l.reason }}</p>
    </div>
    <template v-if="stacked.length">
      <p class="h2">疊著的鎖</p>
      <div v-for="s in stacked" :key="s.slot" class="kv" data-dress-stacked>
        <span>{{ slotName(s.slot) }}：現在是{{ s.by_name }}的</span>
        <b>{{ s.under.map((u) => `${u.by_name}${u.name ? `（${u.name}）` : ''}`).join('、') }}</b>
      </div>
    </template>
    <template v-if="stash.length">
      <p class="h2">收起來的衣服</p>
      <div v-for="s in stash" :key="s.slot + s.item" class="kv" data-dress-stash><span>{{ slotName(s.slot) }}・{{ s.name }}</span><b>{{ s.back ? `${s.back}，換回來` : '等鎖解開換回來' }}</b></div>
    </template>
  </section>
</template>

<style scoped>
.dress { padding: var(--space-3) var(--space-4); background: var(--bg-2); }
.lockrow { padding: var(--space-3) 0; border-top: 1px solid var(--line); font-size: var(--fs-sm); }
.lockrow small { margin-left: var(--space-3); color: var(--ink-3); font-size: var(--fs-fine); }
.lockrow p { margin: var(--space-1) 0 0; color: var(--ink-2); }
.h2 { margin: var(--space-3) 0 var(--space-2); font-size: var(--fs-sm); color: var(--ink-3); font-weight: 800; }
</style>
