<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from '../Icon.vue'
import { useEngine } from '../../stores/engine'
import { furnIcon } from '../../lib/homeView'
import DepotPanel from './DepotPanel.vue'

/**
 * 家具（UI 第 12 節）：背包裡帶 furniture 欄位的東西（佔地、舒適；點了進擺設）和搬家帶過來還沒擺的（待擺放：箱子裡的東西照樣在）。
 * 認不認得是家具、佔地、舒適都是引擎的（furnDef、homeView 的 pending）。
 */
const props = defineProps<{ base: string; pending: Array<{ uid: string; item: string; name: string; w: number; h: number }> }>()
const emit = defineEmits<{ (e: 'place', v: { kind: 'new'; item: string; stack?: string; name: string; w: number; h: number } | { kind: 'pending'; uid: string; item: string; name: string; w: number; h: number }): void }>()
const e = useEngine()
const bag = computed(() => e.home.bag())
const depot = computed(() => e.home.depot())
const depotOpen = ref(false)
const sizeOf = (item: string): { w: number; h: number } => { const d = e.home.def(item); return d ? { w: d.w, h: d.h } : { w: 1, h: 1 } }
</script>

<template>
  <div class="fbag" data-furniture-bag>
    <button v-if="!depot.empty" type="button" class="btn sm depot-row" data-depot-open :aria-expanded="depotOpen" @click="depotOpen = !depotOpen">寄放處：家具 {{ depot.counts.furniture }} 件、東西 {{ depot.counts.kinds }} 種</button>
    <DepotPanel v-if="depotOpen && !depot.empty" />
    <div v-if="!bag.length && !pending.length" class="empty-note">背包裡沒有家具。</div>
    <div v-for="p in pending" :key="p.uid" class="fb" data-pending>
      <span class="bxi" aria-hidden="true">箱</span>
      <div><b>{{ p.name }}</b><small>待擺放：搬家時打包的・{{ p.w }} × {{ p.h }}</small></div>
      <button type="button" class="btn sm" data-place-pending @click="emit('place', { kind: 'pending', uid: p.uid, item: p.item, name: p.name, w: p.w, h: p.h })">擺放</button>
    </div>
    <div v-for="(s, i) in bag" :key="s.item + (s.stack ?? '') + i" class="fb" data-bag-item>
      <span class="ico"><Icon :id="furnIcon(s.funcs)" size="26px" fit /></span>
      <div><b>{{ s.name }}<template v-if="s.qty > 1"> ×{{ s.qty }}</template></b><small>{{ s.w }} × {{ s.h }}・舒適 {{ s.comfort }}</small></div>
      <button type="button" class="btn sm" data-place-new @click="emit('place', { kind: 'new', item: s.item, ...(s.stack ? { stack: s.stack } : {}), name: s.name, ...sizeOf(s.item) })">擺放</button>
    </div>
  </div>
</template>

<style scoped>
.fbag { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
.fb { display: grid; grid-template-columns: 44px 1fr auto; gap: var(--space-4); align-items: center; background: var(--bg-2); padding: var(--space-3) var(--space-4); }
.fb small { display: block; font-size: var(--fs-fine); color: var(--ink-3); }
.ico, .bxi { width: 44px; height: 44px; display: grid; place-items: center; background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line-2); font-weight: 900; color: var(--ink-3); }
</style>
