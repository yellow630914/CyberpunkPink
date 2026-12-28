<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import GridMap, { type CellView, type FogState, type MapToken } from '../components/GridMap.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import HereOptions from '../components/HereOptions.vue'
import NearbyPeople from '../components/people/NearbyPeople.vue'
import ReefPanel from '../components/outside/ReefPanel.vue'
import DeepChoice from '../components/outside/DeepChoice.vue'
import OutsideHead from '../components/outside/OutsideHead.vue'
import SinkStrip from '../components/outside/SinkStrip.vue'
import { ownReport, useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { fogOf } from '../lib/netrunView'
import { activityOf, activityPage } from '../lib/landingPage'
import { pressE } from '../lib/here'
import { gridTokens, personCells } from '../lib/peopleView'
import { colonyCell, colonyOptions, deepSinkBars } from '../lib/outsideView'
import ArtBackdrop from '../components/ArtBackdrop.vue'
import { bgUrl, outsideBg } from '../lib/defaultArt'
import type { Point } from '../data/types'

/**
 * 牆外的頁面（M6-ui-outside；CYBERSPACE 8.4～8.6、8.9 節）：不在網內的一趟裡、但在牆外的三件事——過礁（暗礁的通路）、海域走完的三選一、群落與渡口。
 * 整頁讀引擎的 reefView、deepView、colonyView 與核心的格子；做事是 store 的 reef、deep、colony。沒有任何規則：成功率、DC、門開不開、灰掉的原因都是引擎給的。
 * 渡口的流竄 AI 是引擎給的人（gridView().people，by 是 colony）：畫在地圖上、列在右欄「附近的人」，站到旁邊才能搭話（引擎的 uses，走人的格子動作路由表）。
 * 沉溺條一律放在頁面正中。沉船帶與深海的網內地圖是子網頁（SubnetScreen），抬頭用同一份元件。
 */
const e = useEngine()
const ui = useUi()
const router = useRouter()

const where = computed(() => e.outside.where())
// 沒有牆外的事了（上浮、拔線、過礁走完開了子網）就離開：換到現在該在的那一頁（網內的一趟是子網頁，都沒有就回主畫面）
watch(where, (w, old) => { if (!w && old) void router.replace(activityPage(activityOf(e))) })
// 一打開就已經沒有牆外的事（內海戰鬥打輸，接受戰敗或被贖回之後回到這一頁）：換到現在該在的那一頁，不停在空的一頁
onMounted(() => { if (!where.value) void router.replace(activityPage(activityOf(e))) })

const deep = computed(() => e.deep.view())
const bars = computed(() => deepSinkBars(deep.value))
const reef = computed(() => e.reef.view())

// ---- 群落 ----
const colony = computed(() => (where.value === 'colony' ? e.colony.view() : null))
const grid = computed(() => (colony.value ? e.net.grid() : null))
const sheet = computed(() => (colony.value ? e.net.sheet() : null))
/** 渡口的流竄 AI（引擎的 gridView().people，by 是 colony）：站的格子畫成人，原本的標記圖示不重複畫 */
const pAt = computed(() => new Set(personCells(grid.value?.people ?? []).map(c => `${c.x},${c.y}`)))
function cellView(x: number, y: number): CellView {
  const base: CellView = grid.value && sheet.value && colony.value ? colonyCell(x, y, grid.value, colony.value) : { kind: 'void' }
  if (pAt.value.has(`${x},${y}`) && base.icon) { const { icon: _icon, ...rest } = base; return rest }
  return base
}
function fog(x: number, y: number): FogState {
  return grid.value && sheet.value ? fogOf(x, y, grid.value, sheet.value.visible) : 'hidden'
}
const tokens = computed<MapToken[]>(() => (grid.value ? gridTokens(grid.value.people, grid.value.at).map(t => (t.id === 'me' ? { ...t, title: '你的化身' } : t)) : []))
function go(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  const r = e.net.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
}
const onCell = (p: Point) => go([p.x, p.y])
const onStep = (d: Point) => go(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north')

async function doUse(id: string) {
  // 任務線的項目（敲居民的門、任務點）交給任務，和街區、要地的畫面一樣；群落的 use 不認得它們
  const qu = e.quest.useOf(id)
  if (qu) {
    if (qu.kind === 'board') { ui.openRoot('board'); return }
    const q = qu.kind === 'open' ? await e.quest.open(qu.quest, qu.node) : await e.quest.knock(qu.quest)
    if (q.status !== 'applied') ui.toast(q.reason ?? '現在做不了。', 'warn')
    else if (qu.kind === 'knock' && q.reports[0]?.outcome.summary) ui.toast(q.reports[0].outcome.summary)
    return
  }
  const r = id.startsWith('evergleam.') ? await e.evergleam.use(id) : await e.colony.use(id)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
  else if (ownReport(r)?.outcome.summary) ui.toast(ownReport(r)!.outcome.summary)
}
const opts = computed(() => colonyOptions(grid.value, doUse))
/** 居民的門：走到門邊（同一張圖用引擎的最短路；不同張圖引擎會說走不到） */
function goResident(r: { at: [number, number]; sheet: string }) {
  if (grid.value && grid.value.sheet !== r.sheet) { ui.toast('那扇門在別張圖上，先走到那一張。', 'warn'); return }
  go(r.at)
}
/** 站在這扇門前時，引擎列的灰掉的「敲門」的原因（不在門前不顯示） */
function knockWhy(r: { at: [number, number]; sheet: string }): string | null {
  const g = grid.value
  if (!g || g.sheet !== r.sheet || g.at[0] !== r.at[0] || g.at[1] !== r.at[1]) return null
  return g.here.uses.find(u => u.id.startsWith('quest.knock') && u.block)?.block ?? null
}
function onEnter() {
  const msg = pressE(opts.value)
  if (msg) ui.toast(msg, 'warn')
}
/** 地點背景（0kl）：群落與渡口照那一處（colony.site），過礁是暗礁、海域是深海（lib/defaultArt） */
const artSrc = computed(() => (where.value ? bgUrl(outsideBg(where.value, colony.value?.site)) : null))
const title = computed(() => (where.value === 'reef' ? (reef.value.passage?.back ? '暗礁的回程' : '暗礁的通路') : where.value === 'deep' ? `深海・${deep.value.sea?.name ?? ''}` : colony.value ? `${colony.value.wall ? '渡口' : colony.value.deep ? '更深處' : '群落'}：${colony.value.name}` : '牆外'))
</script>

<template>
  <div class="screen" :class="{ 'art-on': artSrc }">
    <ArtBackdrop :src="artSrc" />
    <StatusBar back :title="title" />
    <div v-if="!where" class="empty panel cut pad" data-empty>
      <p>現在不在牆外的任何一件事裡。</p>
      <button type="button" class="btn pri" @click="router.push('/')">回主畫面</button>
    </div>

    <div v-else-if="where === 'reef'" class="one" data-outside="reef">
      <p class="note" data-chart-line>{{ reef.passage?.back ? '走回程：把撈到的東西帶回暗礁。' : '照著水道圖過礁：三段水道。' }}</p>
      <ReefPanel />
    </div>

    <div v-else-if="where === 'deep'" class="one" data-outside="deep">
      <SinkStrip :bars="bars" data-sink-panel />
      <OutsideHead :wreck="null" :deep="deep" />
      <DeepChoice />
    </div>

    <div v-else-if="colony" class="sub" data-outside="colony" :data-wall="colony.wall ? '1' : undefined">
      <section class="panel cut pad mapp">
        <SinkStrip :bars="bars" data-sink-panel />
        <div class="mh">
          <b data-colony-name>{{ colony.name }}</b>
          <span v-if="colony.axisName" class="tag" data-colony-axis>{{ colony.axisName }}</span>
          <!-- 標籤看這一處是哪一種（0il ④）：渡口（牆邊）、無燈海（更深的地方）；以前沒有軸的都寫「牆邊的渡口」 -->
          <span v-else-if="colony.wall" class="tag hot" data-colony-wall>牆邊的渡口</span>
          <span v-else-if="colony.deep" class="tag hot" data-colony-deep>更深的地方</span>
          <Hint title="群落">群落是手畫的地圖，流竄 AI 住在這裡，不戰鬥。點看得到或看過的格子會走過去；站在上面時，會列出能做的事，按了才會做。</Hint>
        </div>
        <GridMap v-if="grid" :w="grid.size[0]" :h="grid.size[1]" :cell="cellView" :fog="fog" :tokens="tokens" :max-cell="64" :label="`${grid.name}的地圖`" @cell="onCell" @step="onStep" @enter="onEnter" />
      </section>
      <aside class="side">
        <section class="panel cut pad" data-here>
          <p class="h">這裡</p>
          <HereOptions v-if="opts.length" :options="opts" />
          <div v-else class="note">站在路上。走到入口、園門、居民的門或渡口的標記上，才有事可做。</div>
        </section>
        <NearbyPeople />
        <section v-if="colony.ferry" class="panel cut pad" data-ferry>
          <p class="h">渡口</p>
          <p v-for="a in colony.ferry.ais" :key="a.rogue" class="ln" data-ferry-ai>{{ a.name }}：流竄 AI，在這裡歇腳。</p>
          <p v-if="colony.ferry.rest" class="ln" data-ferry-rest>長休的地方：{{ colony.ferry.rest.slept ? '這一次睡過了。' : '可以睡一覺。' }}<span v-if="colony.ferry.rest.block" class="why">{{ colony.ferry.rest.block }}</span></p>
          <p v-if="colony.ferry.stall" class="ln" data-ferry-stall>攤子<span v-if="colony.ferry.stall.block" class="why">{{ colony.ferry.stall.block }}</span></p>
          <p v-if="colony.ferry.dive.block" class="ln" data-ferry-dive><span class="why">潛入深海：{{ colony.ferry.dive.block }}</span></p>
          <p v-if="colony.ferry.unplug.block" class="ln" data-ferry-unplug><span class="why">拔線：{{ colony.ferry.unplug.block }}</span></p>
          <p class="note">走到入口那一格，才能潛入深海或拔線。</p>
        </section>
        <section v-if="colony.doors.length" class="panel cut pad" data-doors>
          <p class="h">園門</p>
          <div v-for="d in colony.doors" :key="d.cell" class="door" :data-door="d.zone">
            <span class="tag" :class="d.open ? 'ok' : 'warn'">{{ d.open ? '開' : '關' }}</span><b>{{ d.zoneName }}</b>
            <span v-if="d.note" class="why" data-door-note>{{ d.note }}</span>
          </div>
        </section>
        <section v-if="colony.residents.length" class="panel cut pad" data-residents>
          <p class="h">居民的門</p>
          <div v-for="r in colony.residents" :key="r.cell" class="res" data-resident>
            <button type="button" class="btn" data-resident-go @click="goResident(r)">{{ r.name }}的門</button>
            <span v-if="knockWhy(r)" class="why" data-resident-why>{{ knockWhy(r) }}</span>
          </div>
          <p class="note">點名字走到門邊；站在門前才能敲門，敲不開的原因寫在這裡。</p>
        </section>
        <section v-if="!colony.wall" class="panel cut pad" data-colony-leave>
          <ReasonButton :reason="colony.leave.block" data-leave @go="doUse('colony.leave')">回到海流</ReasonButton>
          <p class="note">走到入口那一格才能回去；回來還是那個三選一。</p>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.screen { min-height: 100vh; display: flex; flex-direction: column; }
.empty { margin: var(--space-5); display: grid; gap: var(--space-4); justify-items: start; }
.one { flex: 1; display: grid; gap: var(--space-4); padding: var(--space-4); align-content: start; max-width: 960px; width: 100%; margin: 0 auto; }
.sub { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--space-4); padding: var(--space-4); align-items: start; }
.mapp { min-width: 0; }
.mh { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); flex-wrap: wrap; }
.side { display: grid; gap: var(--space-4); min-width: 0; }
.note { margin: var(--space-2) 0 0; color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
.h { margin: 0 0 var(--space-3); font-weight: 900; }
.ln { margin: 0 0 var(--space-2); font-size: var(--fs-sm); color: var(--ink-2); line-height: 1.6; }
.why { display: block; color: var(--warn); font-size: var(--fs-fine); font-weight: 700; }
.res { display: grid; gap: var(--space-1); justify-items: start; margin-bottom: var(--space-2); }
.door { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; margin-bottom: var(--space-2); }
@media (--bp-map-narrow) { .sub { grid-template-columns: minmax(0, 1fr); } }
@media (--bp-phone) { .sub, .one { padding: var(--space-3); gap: var(--space-3); } .empty { margin: var(--space-3); } }
/* 橫放的手機：圖在左、「這裡」在右 */
@media (--bp-phone-low) { .sub { grid-template-columns: minmax(0, 1fr) 280px; } }
</style>
