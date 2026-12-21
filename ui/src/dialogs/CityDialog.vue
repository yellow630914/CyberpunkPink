<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import CityMap from '../components/CityMap.vue'
import RegionMap from '../components/RegionMap.vue'
import DistrictStateTags from '../components/DistrictStateTags.vue'
import CityEventTags from '../components/CityEventTags.vue'
import CityTransit from '../components/CityTransit.vue'
import CityOverview from '../components/CityOverview.vue'
import BlockPanel from '../components/BlockPanel.vue'
import NetPlaces from '../components/NetPlaces.vue'
import Hint from '../components/Hint.vue'
import Tabs from '../components/Tabs.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { cityMapView } from '../lib/worldView'
import { useMapApi } from '../lib/mapApi'
import { exitsOfNode } from '../lib/mapView'
import { diveHere } from '../lib/diveView'
import { overviewDistricts } from '../lib/cityOverview'
import { questsByBlock } from '../lib/regionQuests'
import { tidyTitle } from '../lib/displayName'

/**
 * 區域地圖與城市地圖（UI.md 3.13 節；0dt）：從主畫面開的對話框（工具列「地圖」或 M）。
 * 兩頁：「區域」是你現在所在的那一區裡各塊街區、橋接區的相對位置與連接（RegionMap，位置與連接是引擎的 regionView），
 * 點街區右欄看那一塊（BlockPanel：店與設施、車站、計程車、自己開車）；「城市」是整個交通路網（CityTransit：查路線、線別卡、怎麼去）。
 * 引擎的 regionView 還沒接進 store 的時候，區域頁退回舊的清單（CityMap）。
 * 區與街區怎麼連、你在哪裡是引擎的（cityGraph、worldView）。從這裡直接過去只有浮空計程車（只載你去車站）與自己開車；
 * 地鐵、輕軌、巴士、渡輪要走到街區圖上的車站，按 E 上車（DISTRICTS 1.2.1 節）。
 */
/** block：直接選好一塊街區（ui.open 帶的參數）；tab：直接開哪一頁（region、city） */
const props = defineProps<{ entryId: number; stacked?: boolean; block?: string; tab?: string }>()
const e = useEngine()
const ui = useUi()
const api = useMapApi()
const w = computed(() => e.world.view())
const districts = computed(() => cityMapView(e.world.graph(), (kind, id) => e.world.entry<Record<string, unknown>>(kind, id), e.world.cityStates()))
/** 人在網內的街區（不是身體躺的現實街區）：區域頁畫網內的去處，不畫現實的區（引擎的區域地圖只有現實的區，網內開它會畫成蜂巢；0ik ⑨） */
const inNet = computed(() => { const h = diveHere(e.dive.view(), w.value.block?.id, w.value.block?.name); return !!h && !h.atBody })
const target = ref<{ district: string; block: string } | null>(null)
function pick(d: string, block: string) { target.value = { district: d, block } }
const preset = districts.value.find(d => d.blocks.some(b => b.id === props.block))
if (preset && props.block) pick(preset.id, props.block)
const tab = ref<'region' | 'city'>(props.tab === 'city' ? 'city' : 'region')
/** 區域頁現在看哪一區：沒選過是你所在的那一區（引擎的 regionView 不寫區就是現在站的那一區） */
const regionId = ref<string | undefined>(preset?.id)
const region = computed(() => (api.region ? api.region(regionId.value) : null))
function switchDistrict(id: string) {
  regionId.value = id
  const d = districts.value.find(x => x.id === id)
  // 換區時替右欄選這一區的一塊：你在這一區就選你站的那一塊，不然選這一區的第一塊
  const here = id === w.value.district?.id ? d?.blocks.find(b => b.id === w.value.block?.id) : undefined
  const first = (here ?? d?.blocks[0])?.id
  if (d && first) pick(id, first)
}
if (!preset && region.value) { const h = region.value.here ?? region.value.nodes[0]?.id; if (h) pick(region.value.district.id, h) }
/** 右欄多給的：這一塊的出口（照方向）與要地入口數；從引擎的 regionView 整理，不自己判斷 */
const extra = computed(() => {
  const v = region.value
  const n = v && target.value ? v.nodes.find(x => x.id === target.value!.block) : undefined
  return v && n ? { exits: exitsOfNode(v, n.id), sites: n.sites, areas: n.areas, unsure: n.uncertain, visited: n.visited } : null
})
function pickFromPanel(d: string | null, block: string) {
  if (d && d !== region.value?.district.id) regionId.value = d
  const dd = d ?? region.value?.district.id ?? target.value?.district
  if (dd) pick(dd, block)
}
/** 區域頁那一區的狀態（cityMapView 已帶每一區的 states） */
const regionStates = computed(() => districts.value.find((d) => d.id === region.value?.district.id)?.states ?? [])
/** 這一區有大事（預告中、進行中）時的名字；引擎的大事只記到區，區域地圖把這一區的街區全標上（0js-B） */
const regionEventLabel = computed(() => e.world.cityEvents().filter((c) => c.districtIds.includes(region.value?.district.id ?? '')).map((c) => c.name).join('、'))
/** 已知、還沒做的線索所在的街區（0jz；引擎的 leads.log 與 leads.blockOf）：街區 id → 線索名；沒寫街區的不標 */
const leadsByBlock = computed(() => {
  const out: Record<string, string[]> = {}
  for (const r of e.leads.log().known) { const b = e.leads.blockOf(r.id); if (b) (out[b] ??= []).push(r.hint) }
  return out
})
/**
 * 區域頁的任務標籤（0lj-E）：任務與委託的目標對到街區（lib/regionQuests）；資料是引擎的任務標記、任務日誌、委託，沒位置的不標。
 */
const blockQuests = computed(() => questsByBlock({
  markers: e.quest.markerSet().block,
  hereBlock: w.value.block?.id ?? null,
  groups: e.quest.log(),
  jobs: e.fixer.jobs().filter(j => j.status === 'active'),
  placeBlock: (kind, id) => e.world.entry<{ block?: string }>(kind, id)?.block ?? null,
  homeBlock: (() => { const h = e.rest.home()?.id; return h ? (e.world.entry<{ block?: string }>('residence', h)?.block ?? null) : null })(),
  tidy: tidyTitle,
}))
/**
 * 城市頁的全城圖（0li-B）：你在哪一區、住處、進行中任務與委託的目標、已知線索都是引擎現有的資料（世界、住處內容、任務日誌、委託、線索日誌），
 * lib/cityOverview 只把它們對到區；位置是區內容的 map_x、map_y。
 */
const overview = computed(() => {
  const homeId = e.rest.home()?.id
  const homeDistrict = homeId ? (e.world.entry<{ district?: string }>('residence', homeId)?.district ?? null) : null
  const district = (d: string) => districts.value.find(x => x.id === d)
  return overviewDistricts({
    graph: e.world.graph(),
    position: (d) => ({ x: district(d)?.x ?? null, y: district(d)?.y ?? null }),
    hereDistrict: w.value.district?.id ?? null,
    homeDistrict,
    quests: e.quest.log().flatMap(g => g.quests).filter(q => q.status === 'active'),
    jobs: e.fixer.jobs().filter(j => j.status === 'active'),
    leads: e.leads.log().known,
    placeDistrict: (kind, id) => { const x = e.world.entry<{ district?: string; block?: string }>(kind, id); return x?.district ?? e.world.graph().blocks.find(b => b.id === x?.block)?.district ?? null },
  })
})
/** 點全城圖上的一區：切到那一區的「區域」頁 */
function openDistrict(id: string) { tab.value = 'region'; switchDistrict(id) }
const tabs = [{ id: 'region', label: '區域' }, { id: 'city', label: '城市' }]
const title = computed(() => (tab.value === 'city' ? '城市地圖' : '區域地圖'))
const done = () => ui.close(props.entryId)
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" :title="title" :sub="`你在 ${w.district?.name ?? '?'}・${w.block?.name ?? '?'}`" size="lg">
    <template #header><Hint title="區域地圖與城市地圖">「區域」顯示你所在這一區的街區與橋接區的相對位置：點街區可看那一塊，點箭頭可切到通往的那一區。「城市」上半部是全城圖（你在哪一區、住處、進行中任務與委託的目標、已知線索，點一個區可切到那一區），下半部是整個交通路網：可查路線、每條線的站與車資。從這裡過去有兩種方式：浮空計程車（只收帳戶，不收現金晶片，依距離與目的地的物價計價；只去你搭車上過或下過的車站），或自己的車（不付錢，時間看車）。地鐵、輕軌、巴士、渡輪要走到街區圖上的車站，按 E 上車。快捷鍵 M。</Hint></template>
    <!-- 城市的大事（預告中、進行中；引擎的 cityEventsView） -->
    <CityEventTags class="events" :rows="e.world.cityEvents()" />
    <Tabs v-model="tab" :tabs="tabs" class="tabs" />
    <div v-if="tab === 'region' && inNet" class="cd net" data-tab-region data-net-region>
      <NetPlaces />
    </div>
    <div v-else-if="tab === 'region'" class="cd" data-tab-region>
      <div v-if="region" class="rg">
        <!-- 這一區現在的區域狀態（DOWNTIME 6.3 節；引擎的 cityStateView） -->
        <DistrictStateTags :rows="regionStates" :district="region?.district.id" />
        <RegionMap :view="region" :leads="leadsByBlock" :quests="blockQuests" :event-label="regionEventLabel" :picked-block="target?.block ?? null" @go="pick" @district="switchDistrict" />
      </div>
      <CityMap v-else :districts="districts" :current="w.district?.id ?? null" :current-block="w.block?.id ?? null" :picked-block="target?.block ?? null" :picked-district="target?.district ?? preset?.id ?? null" @go="pick" />
      <BlockPanel :districts="districts" :target="target" :extra="extra" :quests="target ? blockQuests[target.block] ?? null : null" @done="done" @pick="pickFromPanel" />
    </div>
    <div v-else class="cd city" data-tab-city>
      <CityOverview :districts="overview" @district="openDistrict" />
      <CityTransit @done="done" />
    </div>
  </Dialog>
</template>

<style scoped>
.events { margin-bottom: var(--space-3); }
.tabs { margin-bottom: var(--space-4); }
.rg { display: grid; gap: var(--space-2); min-width: 0; }
.cd { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: var(--space-4); align-items: start; }
.cd.city { grid-template-columns: minmax(0, 1fr); }
.cd.net { grid-template-columns: minmax(0, 1fr); }
@media (max-width: 900px) { .cd { grid-template-columns: minmax(0, 1fr); } }
</style>
