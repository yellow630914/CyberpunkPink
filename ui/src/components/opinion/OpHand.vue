<script setup lang="ts">
import { KIND_NAME } from '../../lib/opinionView'
import type { ActiveView } from '../../lib/opinionView'
import { useEngine } from '../../stores/engine'

/**
 * 手牌（UI 6.1）：三種顏色分料、說法、手段；牌面寫效果的數字與花費（引擎的 HandView.text 與 cost）；素材變的牌寫來源；假料有一個只有自己看得到的記號。
 * 能不能出與原因是引擎的（HandView.can、reason）。
 */
const props = defineProps<{ v: ActiveView; live: boolean; selected: number | null }>()
const emit = defineEmits<{ (e: 'play', i: number): void }>()
const eng = useEngine() // 判定中牌都灰掉，原因是引擎的 judgeWhy（M7-live-text-ui-2）
const brought = (id: string): string | null => (id.startsWith('bring:') ? props.v.brought.find((b) => id === `bring:${b.ref}`)?.name ?? '素材庫' : null)
</script>

<template>
  <div class="hand" data-hand>
    <button
      v-for="h in v.hand" :key="h.index + h.id" type="button" class="card" :class="[`k-${h.kind}`, { sel: selected === h.index, 'is-unavailable': !live || !h.can }]"
      :aria-disabled="!live || !h.can || undefined" :data-card="h.index" :data-kind="h.kind" :data-can="h.can ? '1' : '0'" :title="eng.judgeWhy ?? h.reason ?? h.text" @click="emit('play', h.index)"
    >
      <span class="kn"><kbd>{{ h.index + 1 }}</kbd>{{ KIND_NAME[h.kind] }}<span v-if="h.fake" class="fake" data-fake title="假料：只有你看得到這個記號">假</span></span>
      <b>{{ h.name }}</b>
      <span class="co" data-cost>{{ h.cost }}</span>
      <small data-card-text>{{ h.text }}</small>
      <small v-if="brought(h.id)" class="src" data-src>來源：{{ brought(h.id) }}</small>
      <small v-if="!h.can && h.reason" class="why" data-why>{{ h.reason }}</small>
    </button>
    <span v-if="!v.hand.length" class="empty-note">沒有手牌。</span>
  </div>
</template>

<style scoped>
.hand { display: grid; grid-template-columns: repeat(auto-fill, minmax(168px, 1fr)); gap: var(--space-3); }
.card { font: inherit; text-align: left; min-height: 112px; background: var(--bg-2); color: var(--ink); padding: var(--space-3); cursor: pointer; display: flex; flex-direction: column; gap: var(--space-2); position: relative; border: 0; box-shadow: inset 3px 0 0 var(--tc, var(--ink-3)); }
.card.k-fuel { --tc: var(--ap); } .card.k-line { --tc: var(--sink); } .card.k-means { --tc: var(--ep); }
.card.sel { box-shadow: inset 0 0 0 3px var(--ok); }
.card b { font-size: var(--fs-card); padding-right: var(--space-6); }
.card small { color: var(--ink-2); font-size: var(--fs-fine); }
.card .src { color: var(--ink-3); }
.card .why { color: var(--warn); }
.kn { font-size: var(--fs-tiny); color: var(--tc); font-weight: 900; display: flex; gap: var(--space-2); align-items: center; }
.fake { background: var(--warn); color: var(--on-a); padding: 0 var(--space-2); border-radius: 4px; font-size: var(--fs-tiny); }
.co { position: absolute; right: 8px; top: 6px; font: 900 var(--fs-card) var(--mono); color: var(--ep); }
@media (--bp-phone) {
  /* 手機：一條可以橫向捲動的列；卡寬留一截給第三張，看得出還有 */
  .hand { display: flex; overflow-x: auto; gap: var(--space-3); padding-bottom: var(--space-2); }
  .card { flex: 0 0 min(168px, 40%); }
}
</style>
