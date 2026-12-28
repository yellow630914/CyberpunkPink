<script setup lang="ts">
import { computed } from 'vue'
import type { Material } from '@engine/src/features/media'
import { FRESH_NAME, SELF_TEXT, TYPE_COLOR, useCells } from '../../lib/mediaView'
import { useEngine } from '../../stores/engine'
import type { MediaType } from '@engine/src/features/media'
import { MEDIA_TYPE_NAME } from '@engine/src/features/media'

/**
 * 一件料（素材或片）的一行：類型色塊、標題、視角與「畫面裡有你」、拍到的勢力與人、真實性、獨家、品質五格、使用次數三格、新鮮度。
 * 次數用完的整列變淡。數字與記號全是引擎給的（mediaView 的列）；這裡只排版。
 */
const props = defineProps<{ item: Omit<Material, 'blame'> & { blame?: string | null; spent: boolean } }>()
const e = useEngine()
const names = computed(() => [...props.item.involves.factions, ...props.item.involves.people].map((id) => e.media.nameOf(id)))
const cells = computed(() => useCells(props.item.uses, e.media.usesMax()))
const house = computed(() => e.media.houseOf(props.item))
const truth = computed(() => (props.item.forged ? '偽造' : null))
const typeName = (t: string): string => MEDIA_TYPE_NAME[t as MediaType] ?? t
</script>

<template>
  <span class="ml" :class="{ spent: item.spent }" :data-material="item.ref" :data-spent="item.spent || undefined">
    <span class="tcs">
      <i v-for="t in item.types" :key="t" class="tc" :style="{ '--c': TYPE_COLOR[t as MediaType] ?? 'var(--ink-3)' }">{{ typeName(t) }}</i>
    </span>
    <span class="grow">
      <b data-title>{{ item.title }}</b>
      <small>
        <span data-pov>{{ item.pov_text }}</span>
        <span v-if="item.self" class="tag hot" data-self>{{ SELF_TEXT }}</span>
        <template v-if="names.length">・拍到：{{ names.join('、') }}</template>
        <span v-if="truth" class="tag warn" data-forged title="只有你自己看得到這個記號">{{ truth }}</span>
        <span v-if="item.exclusive" class="tag" data-exclusive>獨家</span>
        <span v-if="house" class="tag hot" data-house-licensed title="館方的帶子：上架要選地方">館方授權</span>
        <span class="tag" data-fresh :title="'新鮮度'">{{ FRESH_NAME[item.fresh] }}</span>
      </small>
    </span>
    <span class="q" :title="`品質 ${item.quality}`" data-quality :aria-label="`品質 ${item.quality}`"><i v-for="n in 5" :key="n" :class="{ f: n <= item.quality }" /></span>
    <span class="u" :title="`還能用 ${item.uses} 次`" data-uses :aria-label="`使用次數 ${item.uses}`"><i v-for="(on, n) in cells" :key="n" :class="{ f: on }" /></span>
  </span>
</template>

<style scoped>
.ml { display: flex; align-items: center; gap: var(--space-4); min-width: 0; flex: 1; }
.ml.spent { opacity: .45; }
.tcs { display: flex; flex-direction: column; gap: var(--space-1); flex: none; }
.tc { font-style: normal; font-size: var(--fs-xs); font-weight: 800; padding: var(--space-1) var(--space-3); background: var(--c); color: var(--on-chip); text-align: center; white-space: nowrap; }
.grow { flex: 1; min-width: 0; display: grid; }
.grow b { overflow-wrap: anywhere; }
.grow small { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; color: var(--ink-3); font-size: var(--fs-xs); }
.q, .u { display: inline-flex; gap: var(--space-1); flex: none; }
.q i, .u i { width: 8px; height: 12px; background: var(--bg-3); display: block; }
.q i.f { background: var(--ap); }
.u i { width: 12px; height: 12px; border-radius: 50%; }
.u i.f { background: var(--a); }
@media (max-width: 720px) {
  .ml { flex-wrap: wrap; gap: var(--space-3); }
  .q, .u { order: 3; }
}
</style>
