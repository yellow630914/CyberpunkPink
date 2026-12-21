<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useEngine } from '../../stores/engine'
import { comfortRows } from '../../lib/homeView'

/**
 * 三個數字（UI 第 12 節）：舒適度與它到了哪一段（「?」是引擎 comfortView 的拆解與下一段的門檻）、儲物（種，另寫保險箱與裡面的現金）、同住的人（幾位、上限、床位與在這裡睡的人數）。
 * 數字與段名都是引擎的；這裡不算。
 */
const props = defineProps<{ base: string }>()
const e = useEngine()
const comfort = computed(() => e.home.comfort(props.base))
const stash = computed(() => e.home.stash(props.base))
const people = computed(() => e.home.people(props.base))
</script>

<template>
  <section class="panel cut pad stats" data-home-stats>
    <div v-if="comfort" class="stat" data-comfort>
      <span class="k">舒適度</span><b data-comfort-total>{{ comfort.total }}</b><small data-comfort-tier>{{ comfort.tier?.name ?? '還沒到第一段' }}</small>
      <Hint title="舒適度">
        <ul class="parts" data-comfort-parts>
          <li v-for="r in comfortRows(comfort)" :key="r.key">{{ r.label }} <b>{{ r.value }}</b></li>
        </ul>
        <p>床 {{ comfort.beds }} 張、睡這裡的 {{ comfort.sleepers }} 位（含你）。</p>
        <p v-if="comfort.tier">現在：{{ comfort.tier.name }}。{{ comfort.tier.effect_text }}。</p>
        <p v-if="comfort.next" data-comfort-next>下一段：{{ comfort.next.tier.name }}，要 {{ comfort.next.tier.at }}，還差 {{ comfort.next.missing }}（{{ comfort.next.tier.effect_text }}）。</p>
        <p v-else>已經是最高的一段。</p>
      </Hint>
    </div>
    <div v-if="stash" class="stat" data-stash>
      <span class="k">儲物</span><b>{{ stash.kinds }}</b><small>種<template v-if="stash.has_safe">・保險箱 {{ stash.safe }} 種、現金 {{ stash.safe_cash }}</template><template v-if="stash.hidden">・暗格 {{ stash.hidden }}</template></small>
      <Hint title="儲物">容量以「種」計算：不同名稱或狀態各算一種，數量不限。家被闖入時，只有保險箱與暗格裡的東西是安全的。</Hint>
    </div>
    <div v-if="people" class="stat" data-residents>
      <span class="k">同住的人</span><b>{{ people.residents.used }}</b><small>最多 {{ people.residents.cap }} 位・床 {{ people.beds.total }} 張・睡這裡的 {{ people.beds.sleepers }} 位（含你）</small>
      <Hint title="同住的人">住進來的人要有床位。在這裡睡覺的人（你加上住戶）比床位多時，舒適度會被扣分；住不下的人沒有效果。</Hint>
    </div>
  </section>
</template>

<style scoped>
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.stat { display: grid; justify-items: start; gap: var(--space-1); background: var(--bg-2); padding: var(--space-3) var(--space-4); position: relative; min-width: 0; }
.stat b { font: 900 var(--fs-page) var(--mono); }
.stat small { font-size: var(--fs-fine); color: var(--ink-3); }
.stat :deep(.hint-wrap) { position: absolute; right: 6px; top: 6px; }
.parts { margin: 0 0 var(--space-3); padding: 0 0 0 var(--space-5); }
@media (max-width: 560px) { .stats { grid-template-columns: 1fr 1fr 1fr; gap: var(--space-2); } .stat { padding: var(--space-3); } .stat b { font-size: var(--fs-lg); } }
</style>
