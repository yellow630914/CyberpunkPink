<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { MARK_LABEL, MARK_ORDER, type MarkKind, type OverviewDistrict } from '../lib/cityOverview'

/**
 * 城市頁的全城圖（0li-B）：底圖是 city-map.svg（1600 × 1000），每一區一個名牌，名牌上掛標記。
 * 標記用形狀加文字分開（◆ 你在這、⌂ 住處、▲ 任務、● 線索），不只靠顏色。
 * 沒有位置的區（地下層在各區底下，內容沒寫 map_x、map_y）畫在地圖下方的虛線欄，不編位置（0fe）。
 * 點一個區：emit district，外面切到那一區的「區域」頁。位置與標記都是外面（lib/cityOverview）從引擎的資料整理好的。
 */
const props = defineProps<{ districts: OverviewDistrict[] }>()
const emit = defineEmits<{ (e: 'district', id: string): void }>()
const base = import.meta.env.BASE_URL
const placed = computed(() => props.districts.filter(d => d.x !== null && d.y !== null))
const unplaced = computed(() => props.districts.filter(d => d.x === null || d.y === null))
const SHAPE: Record<MarkKind, string> = { here: '◆', home: '⌂', quest: '▲', lead: '●' }
const used = computed(() => MARK_ORDER.filter(k => props.districts.some(d => d.marks.some(m => m.kind === k))))
const tip = (d: OverviewDistrict) => [d.name, ...d.marks.map(m => `${m.label}${m.names.length ? '：' + m.names.join('、') : ''}`)].join('\n')
const pos = (d: OverviewDistrict) => ({ left: `${((d.x ?? 0) / 1600) * 100}%`, top: `${((d.y ?? 0) / 1000) * 100}%` })
/** 手機上地圖比畫面寬時左右捲：打開時把你在的那一區捲到中間 */
const box = ref<HTMLElement | null>(null)
onMounted(async () => {
  await nextTick()
  const el = box.value
  const me = placed.value.find(d => d.marks.some(m => m.kind === 'here'))
  if (!el || !me || el.scrollWidth <= el.clientWidth) return
  el.scrollLeft = Math.max(0, ((me.x ?? 0) / 1600) * el.scrollWidth - el.clientWidth / 2)
})
</script>

<template>
  <section class="ov" data-city-overview aria-label="全城圖">
    <div ref="box" class="scroll">
      <div class="map">
        <img :src="base + 'city-map.svg'" alt="緋夜城的全城圖" draggable="false">
        <button v-for="d in placed" :key="d.id" type="button" class="tag" :class="{ here: d.marks.some(m => m.kind === 'here') }" data-ov-district :data-id="d.id" :style="pos(d)" :title="tip(d)" :aria-label="tip(d).replace(/\n/g, '，')" @click="emit('district', d.id)">
          <span class="nm">{{ d.name }}</span>
          <span v-if="d.marks.length" class="ms"><span v-for="m in d.marks" :key="m.kind" class="mk" :class="m.kind" :data-mark="m.kind"><i aria-hidden="true">{{ SHAPE[m.kind] }}</i>{{ m.label }}</span></span>
        </button>
      </div>
    </div>
    <div v-if="unplaced.length" class="side" data-ov-side>
      <button v-for="d in unplaced" :key="d.id" type="button" class="tag flat" data-ov-district :data-id="d.id" :title="tip(d)" :aria-label="tip(d).replace(/\n/g, '，')" @click="emit('district', d.id)">
        <span class="nm">{{ d.name }}<small>（在各區底下）</small></span>
        <span v-if="d.marks.length" class="ms"><span v-for="m in d.marks" :key="m.kind" class="mk" :class="m.kind" :data-mark="m.kind"><i aria-hidden="true">{{ SHAPE[m.kind] }}</i>{{ m.label }}</span></span>
      </button>
    </div>
    <!-- 標記的名字：圖例（有用到的才列）與每個區上的任務、線索是哪幾件，手機上也看得到 -->
    <ul class="list" data-ov-list>
      <li v-for="d in districts.filter(x => x.marks.length)" :key="d.id" data-ov-row :data-id="d.id">
        <b>{{ d.name }}</b>
        <span v-for="m in d.marks" :key="m.kind" class="mk" :class="m.kind"><i aria-hidden="true">{{ SHAPE[m.kind] }}</i>{{ m.label }}<template v-if="m.names.length">：{{ m.names.join('、') }}</template></span>
      </li>
    </ul>
    <p v-if="used.length" class="legend t-fine" data-ov-legend>
      <span v-for="k in used" :key="k" class="mk" :class="k"><i aria-hidden="true">{{ SHAPE[k] }}</i>{{ MARK_LABEL[k] }}</span>
      <span class="hint">點一個區看那一區的街區</span>
    </p>
  </section>
</template>

<style scoped>
.ov { display: grid; gap: var(--space-3); margin-bottom: var(--space-5); min-width: 0; }
.scroll { overflow-x: auto; border-radius: 6px; background: var(--bg-term); }
.map { position: relative; aspect-ratio: 1600 / 1000; width: 100%; min-width: 720px; }
.map img { width: 100%; height: 100%; display: block; user-select: none; }
.tag { display: grid; gap: var(--space-1); padding: var(--space-2) var(--space-3); border: 2px solid var(--line-2); border-radius: 6px; background: color-mix(in srgb, var(--bg-term) 88%, transparent); color: var(--ink); cursor: pointer; font-family: var(--font); text-align: left; }
.map .tag { position: absolute; transform: translate(-50%, -50%); max-width: 190px; }
.tag:hover { border-color: var(--a); }
.tag.here { border-color: var(--a); box-shadow: 0 0 0 3px color-mix(in srgb, var(--a) 40%, transparent); }
.tag.flat { border-style: dashed; justify-self: start; }
.nm { font-size: var(--fs-sm); font-weight: var(--fw-title); }
.nm small { font-size: var(--fs-fine); font-weight: 600; color: var(--ink-3); }
.ms { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.mk { display: inline-flex; align-items: center; gap: var(--space-1); font-size: var(--fs-fine); font-weight: var(--fw-label); padding: 0 var(--space-2); border-radius: 4px; background: var(--bg-2); color: var(--ink); white-space: nowrap; }
.mk i { font-style: normal; }
.mk.here { background: var(--a); color: var(--on-a); }
.mk.home i { color: var(--ap); }
.mk.quest i { color: var(--warn); }
.mk.lead i { color: var(--net); }
.side { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.list li { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-3); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.list .mk { white-space: normal; }
.legend { display: flex; flex-wrap: wrap; gap: var(--space-3); margin: 0; align-items: center; }
.legend .hint { color: var(--ink-3); }
</style>
