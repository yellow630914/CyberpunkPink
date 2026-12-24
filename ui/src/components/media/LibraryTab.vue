<script setup lang="ts">
import { computed } from 'vue'
import ClipRow from './ClipRow.vue'
import MaterialLine from './MaterialLine.vue'
import Hint from '../Hint.vue'
import { spentLast } from '../../lib/mediaView'
import { useEngine } from '../../stores/engine'

/**
 * 素材庫（第二個分頁）：素材一區、片一區。次數用完的排在最後、整列變淡；選一件之後右欄是發布。
 * 數字（品質、次數、看點、可信、風險）、真實性與新鮮度都是引擎的 mediaView 給的。
 */
const props = defineProps<{ selected: string | null }>()
const emit = defineEmits<{ (e: 'select', ref: string): void }>()
const e = useEngine()
const v = computed(() => e.media.view())
const footage = computed(() => spentLast(v.value.footage))
const clips = computed(() => spentLast(v.value.clips))
void props
</script>

<template>
  <div class="stack" data-library-tab>
    <p class="h">素材<Hint title="素材">每段素材有三次使用機會：剪片、上架、進輿論戰、開節目各用掉一次，用完的只能留著當紀念。品質在做成素材的那一刻就定了，之後不會隨時間改變。「獨家」表示別人沒拍到的素材。</Hint></p>
    <p v-if="footage.length === 0" class="empty-note" data-no-footage>素材庫是空的：到「紀錄」把錄到的畫面做成素材。</p>
    <button v-for="f in footage" :key="f.ref" type="button" class="lrow" :class="{ on: selected === f.ref }" data-footage :data-footage-id="f.ref" data-reveal :data-spent="f.spent || undefined" @click="emit('select', f.ref)">
      <MaterialLine :item="f" />
    </button>
    <p class="h">片</p>
    <p v-if="clips.length === 0" class="empty-note" data-no-clip>還沒有剪好的片。</p>
    <ClipRow v-for="c in clips" :key="c.ref" :clip="c" :selected="selected === c.ref" @select="emit('select', c.ref)" />
  </div>
</template>

<style scoped>
.h { margin: 0; font-weight: 800; }
</style>
