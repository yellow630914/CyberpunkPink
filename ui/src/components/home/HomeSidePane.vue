<script setup lang="ts">
import HereOptions from '../HereOptions.vue'
import Tabs from '../Tabs.vue'
import HomeHead from './HomeHead.vue'
import HomeStats from './HomeStats.vue'
import RoomsPanel from './RoomsPanel.vue'
import FurniturePanel from './FurniturePanel.vue'
import PeoplePanel from './PeoplePanel.vue'
import BasesPanel from './BasesPanel.vue'
import StashPanel from './StashPanel.vue'
import ShopPanel from './ShopPanel.vue'
import type { useHomeBoard } from '../../lib/useHomeBoard'

/**
 * 家園的側欄（0az；UI.md 12 節）：主畫面右欄「附近的人」下面，取代街區的「地點、出口」。
 * 抬頭（住處名、等級、大小、隱蔽、週租、升級）、這裡（大門與家具旁的入口）、數字（舒適度、儲物、住戶）、分頁（房間、家具、人、店面、住處）。
 * 手機上它在「這裡」分頁，地圖在上、數字與分頁在下。全部名字、錢、原因都是引擎的，這裡只排版。
 */
defineProps<{ b: ReturnType<typeof useHomeBoard> }>()
</script>

<template>
  <div class="homeside" data-home-side>
    <HomeHead v-if="b.cur" :base="b.cur" :size="b.sizeText" @tab="(id) => (b.sideTab = id)" />
    <section v-if="b.mode === 'walk'" class="panel cut pad" data-home-here>
      <p class="h">這裡<template v-if="b.hereName">：{{ b.hereName }}</template></p>
      <HereOptions v-if="b.hereOpts.length" :options="b.hereOpts" />
      <div v-else class="empty-note">走到大門或家具旁邊（床、箱子、工作台、接入艙……），這裡會列出能做的事。</div>
    </section>
    <StashPanel v-if="b.stashOpen && b.baseId" :base="b.baseId" @close="b.stashOpen = false" />
    <HomeStats v-if="b.baseId" :base="b.baseId" />
    <section class="panel cut pad">
      <Tabs v-model="b.sideTab" :tabs="[{ id: 'rooms', label: '房間' }, { id: 'bag', label: '家具' }, { id: 'people', label: '人' }, ...(b.shopSheet ? [{ id: 'shop', label: '店面' }] : []), { id: 'place', label: '住處' }]" />
      <RoomsPanel v-if="b.sideTab === 'rooms' && b.baseId" :base="b.baseId" :order="b.order" :selected="b.selected" @select="(uid) => { b.mode = 'build'; b.selected = uid; b.placing = null }" />
      <FurniturePanel v-else-if="b.sideTab === 'bag' && b.baseId" :base="b.baseId" :pending="b.cur?.pending ?? []" @place="b.startPlace" />
      <PeoplePanel v-else-if="b.sideTab === 'people' && b.baseId" :base="b.baseId" />
      <ShopPanel v-else-if="b.sideTab === 'shop' && b.baseId && b.shopSheet" :base="b.baseId" />
      <BasesPanel v-else-if="b.sideTab === 'place'" />
    </section>
  </div>
</template>

<style scoped>
.homeside { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-4); min-width: 0; }
</style>
