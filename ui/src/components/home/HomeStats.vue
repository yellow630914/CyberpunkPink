<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useEngine } from '../../stores/engine'
import { tierEffect } from '../../lib/homeView'

/**
 * 三個數字（UI 第 12 節）：舒適度與它到了哪一段（「?」是引擎 comfortView 的拆解與下一段的門檻）、儲物（種，另寫保險箱與裡面的現金）、住戶（幾個／上限、床位）。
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
          <li>家具 <b>{{ comfort.furniture }}</b></li>
          <li>套組 <b>{{ comfort.sets }}</b></li>
          <li>臥室 <b>{{ comfort.bedrooms }}</b></li>
          <li>住處自帶 <b>{{ comfort.built }}</b></li>
          <li>住戶與家務 <b>{{ comfort.people }}</b></li>
          <li>擁擠 <b>−{{ comfort.crowding }}</b></li>
          <li>合計 <b>{{ comfort.total }}</b>（床 {{ comfort.beds }}、睡的人 {{ comfort.sleepers }}）</li>
        </ul>
        <p v-if="comfort.tier">現在：{{ comfort.tier.name }}。{{ tierEffect(comfort.tier) }}。</p>
        <p v-if="comfort.next" data-comfort-next>下一段：{{ comfort.next.tier.name }}，要 {{ comfort.next.tier.at }}，還差 {{ comfort.next.missing }}（{{ tierEffect(comfort.next.tier) }}）。</p>
        <p v-else>已經是最高的一段。</p>
      </Hint>
    </div>
    <div v-if="stash" class="stat" data-stash>
      <span class="k">儲物</span><b>{{ stash.kinds }}</b><small>種<template v-if="stash.has_safe">・保險箱 {{ stash.safe }} 種、現金 {{ stash.safe_cash }}</template><template v-if="stash.hidden">・暗格 {{ stash.hidden }}</template></small>
      <Hint title="儲物">容量以「種」算：不同名稱或狀態各算一種，數量不限。家被闖時，只有保險箱與暗格裡的東西安全。</Hint>
    </div>
    <div v-if="people" class="stat" data-residents>
      <span class="k">住戶</span><b>{{ people.residents.used }}／{{ people.residents.cap }}</b><small>床 {{ people.beds.total }}・睡的人 {{ people.beds.sleepers }}</small>
      <Hint title="住戶">住戶要有床。住的人比床位多，舒適度會扣；住不下的人沒有效果。</Hint>
    </div>
  </section>
</template>

<style scoped>
.stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.stat { display: grid; justify-items: start; gap: 2px; background: var(--bg-2); padding: 8px 10px; position: relative; min-width: 0; }
.stat b { font: 900 var(--fs-page) var(--mono); }
.stat small { font-size: var(--fs-fine); color: var(--ink-3); }
.stat :deep(.hint-wrap) { position: absolute; right: 6px; top: 6px; }
.parts { margin: 0 0 6px; padding: 0 0 0 16px; }
@media (max-width: 560px) { .stats { grid-template-columns: 1fr 1fr 1fr; gap: var(--space-2); } .stat { padding: 6px; } .stat b { font-size: var(--fs-lg); } }
</style>
