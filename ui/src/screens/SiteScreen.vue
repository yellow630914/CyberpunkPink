<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBar from '../components/StatusBar.vue'
import GridMap, { type CellView, type FogState, type MapToken } from '../components/GridMap.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import Icon from '../components/Icon.vue'
import HereOptions from '../components/HereOptions.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { pressE, type HereOption } from '../lib/here'
import { useMedia } from '../lib/useMedia'
import { hereItems } from '../lib/worldView'
import { SITE_KINDS, alarmText, areaFacts, floorTabs, kindsOn, siteCellOf, siteFogOf, siteHeadOf, siteLog, siteMarkerLayout, withQuest } from '../lib/siteView'
import { activityOf, activityPage } from '../lib/landingPage'
import ArtBackdrop from '../components/ArtBackdrop.vue'
import { bgUrl, siteBg } from '../lib/defaultArt'
import type { Point } from '../data/types'
import type { QuestMarker } from '@engine/src/features/quest'
import type { DialogName } from '../stores/ui'

/**
 * 地點畫面（M6-ui-sites；SITES 1.3、11 節）：要地與任務區域共用的一張多層格子地圖。整頁讀引擎，畫面只編排：
 * 地圖是引擎的 gridView（看過的格子、站的位置、視野），標頭是 siteView／areaView（地點名、層名、第幾層、任務區域的光線與刷新），
 * 右欄「這裡」是格子上引擎列的項目（離開、前往、翻找、短休、任務），陷阱、藏貨、短休、遭遇的結果是引擎的報告。
 * 看得到哪幾格、陷阱的 DC、藏貨的結果、重擺的位置、任務標記的位置都不是這裡算的；這裡沒有任何亂數。
 * 到了就看得到選單、按 E 才做；換層是走上樓梯那一格，引擎換圖。
 */
const e = useEngine()
const ui = useUi()
const router = useRouter()

const site = computed(() => e.sites.site())
const area = computed(() => e.sites.area())
const head = computed(() => siteHeadOf(site.value, area.value))
/** 地點背景（0kl）：要地或任務區域自己的圖，沒有就用所在區的預設（lib/defaultArt） */
const artSrc = computed(() => {
  if (site.value) return bgUrl(siteBg({ kind: 'site', id: site.value.site.id, district: site.value.site.district }))
  if (area.value) return bgUrl(siteBg({ kind: 'area', id: area.value.area.id, district: area.value.area.district }))
  return null
})
const grid = computed(() => (head.value ? e.sites.grid() : null))
const sheet = computed(() => (head.value ? e.sites.sheet() : null))

// ---- 離開或被丟出來：回到街上（主畫面） ----
watch(head, h => { if (!h) void router.replace(activityPage(activityOf(e))) })
onMounted(() => { if (!head.value) void router.replace(activityPage(activityOf(e))) })

// ---- 地圖 ----
const quest = computed(() => (head.value && sheet.value ? siteMarkerLayout(e.sites.markers(), e.world.mapKey()) : { cells: {}, unplaced: [] as QuestMarker[] }))
function fog(x: number, y: number): FogState {
  return grid.value && sheet.value ? siteFogOf(x, y, grid.value, sheet.value.visible) : 'hidden'
}
function cellView(x: number, y: number): CellView {
  const base = grid.value && sheet.value ? siteCellOf(x, y, grid.value, sheet.value.markers) : { kind: 'void' }
  return withQuest(base, quest.value.cells[`${x},${y}`], fog(x, y))
}
const tokens = computed<MapToken[]>(() => (grid.value ? [{ id: 'me', x: grid.value.at[0], y: grid.value.at[1], label: '你', kind: 'me', title: '你' }] : []))

/** 走：一個方向或一個目的地交給引擎（碰到事情它會停）；被擋下把引擎的原因放提示列 */
function go(to: [number, number] | 'north' | 'south' | 'east' | 'west') {
  const r = e.sites.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
}
const onCell = (p: Point) => go([p.x, p.y])
const onStep = (d: Point) => go(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north')

// ---- 這裡 ----
/** 做一項：任務線的項目交給任務（開視窗、看牆報、敲門），其餘是 sites 的（離開、前往、翻找、短休）；擋下顯示引擎的原因 */
async function runUse(id: string) {
  const qu = e.quest.useOf(id)
  if (qu) {
    if (qu.kind === 'board') { ui.openRoot('board'); return }
    const r = qu.kind === 'open' ? await e.quest.open(qu.quest, qu.node) : await e.quest.knock(qu.quest)
    if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
    return
  }
  const r = await e.sites.use(id)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
const opts = computed<HereOption[]>(() => hereItems(grid.value).map(i => ({
  id: i.id, name: i.name, reason: i.reason, run: () => { void runUse(i.id) },
  ...(i.auto ? { auto: true } : {}),
})))
/**
 * 引擎標了 auto 的用途（GridUse.auto；例：翻找、短休）：玩家走上那一格時代按一次。只有「位置變了」才按（開畫面、讀檔回來不按）；
 * block 不是 null 的不按（已經翻過了、現在休息不了）。做的結果是引擎的報告；擋下的原因不吵（它本來就是灰的）。
 */
let lastAt = ''
watch(() => grid.value?.at, at => {
  const key = at ? `${head.value?.floor.index ?? 0}:${at[0]},${at[1]}` : ''
  const moved = lastAt !== '' && key !== '' && key !== lastAt
  lastAt = key
  if (!moved) return
  const auto = hereItems(grid.value).find(i => i.auto && i.reason === null)
  if (auto) void runUse(auto.id)
}, { immediate: true })
function onEnter() {
  const msg = pressE(opts.value)
  if (msg) ui.toast(msg, 'warn')
}
const hereName = computed(() => {
  const id = head.value?.standing
  return id ? sheet.value?.markers.find(m => m.id === id)?.name ?? null : null
})

// ---- 抬頭與側欄 ----
const tabs = computed(() => floorTabs(head.value))
const facts = computed(() => (area.value ? areaFacts(area.value, id => e.contentName('district_state', id) ?? id) : []))
/** 警報的倒數（引擎的 alarmLeft）：響了而增援還沒到才有 */
const alarm = computed(() => alarmText(e.sites.alarmLeft()))
const entries = computed(() => site.value?.entries ?? [])
const legend = computed(() => kindsOn(grid.value))
/** 收成一欄時「這裡」緊接在方向鈕下面，圖例排到側欄最後 */
const narrow = useMedia('--bp-map-narrow')
const log = computed(() => siteLog(e.state.reports))
const questRows = computed<QuestMarker[]>(() => [...Object.values(quest.value.cells).flatMap(g => g.items), ...quest.value.unplaced])
const GRADE = ['', 'I', 'II', 'III', 'IV', 'V']
const TOOLS: Array<{ id: DialogName; name: string }> = [{ id: 'bag', name: '背包' }, { id: 'character', name: '角色' }, { id: 'memo', name: '備忘錄' }, { id: 'skills', name: '技能樹' }]
</script>

<template>
  <div class="screen" :class="{ 'art-on': artSrc }">
    <ArtBackdrop :src="artSrc" />
    <StatusBar :title="head ? `${head.kind === 'area' ? '任務區域' : '要地'}：${head.name}` : '地點'" />
    <div v-if="!head" class="empty panel cut pad" data-empty>
      <p>現在不在任何要地或任務區域裡。</p>
      <button type="button" class="btn pri" @click="router.push('/')">回主畫面</button>
    </div>
    <div v-else class="sub" data-site :data-kind="head.kind">
      <section class="panel cut pad mapp">
        <div class="mh">
          <div class="ttl" data-site-head>
            <b data-site-name>{{ head.name }}</b>
            <span class="tag" data-site-grade>{{ GRADE[head.grade] ?? head.grade }} 級</span>
            <span class="tag hot" data-site-floor>第 {{ head.floor.index }} 層／共 {{ head.floor.count }} 層</span>
            <span class="fn" data-floor-name>{{ head.floor.name }}</span>
          </div>
          <Hint title="地點地圖">點看得到或看過的格子，化身會照最短的路走過去；沒看過的格子在迷霧裡。走上樓梯或電梯那一格會換層。站上有記號的格子時，「這裡」會列出能做的事，不會自動執行<span class="by-key">；黃框的那一個按 E 就會做</span>。遭遇與陷阱是走上去才會發生的，守衛走到旁邊才會開打。</Hint>
        </div>
        <Tabs v-if="tabs.length > 1" class="floors" :model-value="String(head.floor.index)" :tabs="tabs" @blocked="ui.toast('換層要走樓梯或電梯。', 'warn')" />
        <p v-if="alarm" class="tag warn" data-alarm>{{ alarm }}</p>
        <div v-if="facts.length" class="facts" data-area-facts>
          <span v-for="f in facts" :key="f.id" class="tag" :class="f.tone" :data-fact="f.id">{{ f.label }}：{{ f.text }}</span>
        </div>
        <GridMap v-if="grid" :w="grid.size[0]" :h="grid.size[1]" :cell="cellView" :fog="fog" :tokens="tokens" :max-cell="64" :label="`${head.name}・${head.floor.name}的地圖`" @cell="onCell" @step="onStep" @enter="onEnter" />
        <Teleport defer to="[data-legend-slot]" :disabled="!narrow">
        <div class="legend" data-legend>
          <span v-for="k in legend" :key="k"><Icon v-if="SITE_KINDS[k]!.icon" :id="SITE_KINDS[k]!.icon!" :size="14" fit />{{ SITE_KINDS[k]!.name }}<Hint :text="SITE_KINDS[k]!.hint" /></span>
          <span><b class="lk">✓</b>處理過了</span>
          <span v-if="questRows.length"><b class="lk q">!</b>任務</span>
        </div>
        </Teleport>
      </section>
      <aside class="side">
        <section class="panel cut pad" data-here>
          <p class="h">這裡<template v-if="hereName">：{{ hereName }}</template></p>
          <HereOptions v-if="opts.length" :options="opts" />
          <div v-else class="empty-note">沒有什麼可以做的。走到有記號的格子上：入口離開、藏貨翻找、安全點短休。</div>
        </section>
        <section v-if="questRows.length" class="panel cut pad" data-quests>
          <p class="h">任務</p>
          <p v-for="(m, i) in questRows" :key="i" class="ln" :data-quest="m.quest"><span class="tag" :class="{ warn: m.status === 'urgent' }">{{ m.role === 'start' ? '開頭' : '接著' }}</span> {{ m.title }}</p>
        </section>
        <section v-if="entries.length" class="panel cut pad" data-entries>
          <p class="h">這一層的入口</p>
          <p v-for="en in entries" :key="en.id" class="ln" :data-entry="en.id">{{ en.name }}</p>
        </section>
        <section class="panel cut pad" data-log>
          <p class="h">紀錄</p>
          <div v-for="l in log" :key="l.id" class="ln">
            {{ l.summary }}
            <small v-if="l.roll" class="roll mono" data-roll>{{ l.roll }}</small>
          </div>
          <p v-if="!log.length" class="note">還沒有紀錄。</p>
        </section>
        <section class="panel cut pad tools">
          <button v-for="t in TOOLS" :key="t.id" type="button" class="btn sm" @click="ui.openRoot(t.id)">{{ t.name }}</button>
        </section>
        <div data-legend-slot />
      </aside>
    </div>
  </div>
</template>

<style scoped>
.screen { min-height: 100vh; display: flex; flex-direction: column; }
.empty { margin: var(--space-5); display: grid; gap: var(--space-4); justify-items: start; }
.sub { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: var(--space-4); padding: var(--space-4); align-items: start; }
.mapp { min-width: 0; display: grid; gap: var(--space-3); }
.mh { display: flex; align-items: center; gap: var(--space-3); min-width: 0; flex-wrap: wrap; }
.ttl { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; min-width: 0; }
.ttl b { font-size: var(--fs-section); }
.fn { color: var(--ink-2); font-weight: 800; font-size: var(--fs-sm); }
.facts { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.legend { display: flex; gap: var(--space-3); flex-wrap: wrap; font-size: var(--fs-fine); color: var(--ink-2); font-weight: 700; }
.legend span { display: inline-flex; align-items: center; gap: var(--space-2); }
.lk { display: inline-grid; place-items: center; min-width: 16px; height: 16px; border-radius: 4px; background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--line-2); font: 900 var(--fs-micro) var(--mono); color: var(--ink-2); }
.lk.q { background: var(--ap); color: var(--on-a); }
.side { display: grid; gap: var(--space-4); min-width: 0; }
.ln { margin: 0 0 var(--space-3); font-size: var(--fs-fine); line-height: 1.6; color: var(--ink-2); }
.roll { display: block; color: var(--ink-3); }
.note, .empty-note { margin: var(--space-2) 0 0; color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
.tools { display: flex; gap: var(--space-3); flex-wrap: wrap; }
@media (--bp-map-narrow) { .sub { grid-template-columns: minmax(0, 1fr); } }
/* 手機：樓層分頁和抬頭的「第幾層／共幾層」重複，收起來；抬頭擠一點，「這裡」不用捲就看得到 */
@media (--bp-phone) { .sub { padding: var(--space-3); gap: var(--space-3); } .empty { margin: var(--space-3); } .floors { display: none; } .mapp { gap: var(--space-2); } .mh { flex-wrap: nowrap; } .ttl { flex: 1; gap: var(--space-1) var(--space-2); } }
/* 橫放的手機：圖在左、「這裡」在右 */
@media (--bp-phone-low) { .sub { grid-template-columns: minmax(0, 1fr) 280px; } }
</style>
