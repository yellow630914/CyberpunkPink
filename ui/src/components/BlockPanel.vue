<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Hint from './Hint.vue'
import Icon from './Icon.vue'
import ReasonButton from './ReasonButton.vue'
import MoneyTag from './MoneyTag.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { taxiTargetsIn } from '../lib/worldView'
import type { CityDistrictView } from '../lib/worldView'
import { facilityIcon } from '../lib/facilityIcon'

/**
 * 地圖對話框的右欄（0dt 從 CityDialog 拆出來）：你在哪裡、選到的街區（物價、風格、店與設施、車站、怎麼過去）。
 * 怎麼過去只有兩種：浮空計程車（只去車站；能不能叫、車資、公里、原因是引擎的 transitView.taxi）與自己開車（driveQuote、driveBlock）。
 * 地鐵、輕軌、巴士、渡輪要走到街區圖上的車站，按 E 上車（DISTRICTS 1.2.1 節）。這裡沒有規則，只有引擎給的字與數字。
 * extra：區域地圖給的這一塊的出口與要地入口幾處（有才畫）；pick：點出口上的街區，換選那一塊。
 */
const props = defineProps<{
  districts: CityDistrictView[]
  target: { district: string; block: string } | null
  extra?: { exits: Array<{ to: string; toName: string; how: string; district: string | null; closed: string | null }>; sites: number; areas: number; unsure: boolean; visited: boolean } | null
}>()
const emit = defineEmits<{ (e: 'done'): void; (e: 'pick', district: string | null, block: string): void }>()
const e = useEngine()
const ui = useUi()
const router = useRouter()
const w = computed(() => e.world.view())
const tDistrict = computed(() => props.districts.find(d => d.id === props.target?.district) ?? null)
const tBlock = computed(() => tDistrict.value?.blocks.find(b => b.id === props.target?.block) ?? null)
const taxi = computed(() => e.transit.view().taxi)
const stations = computed(() => (props.target ? taxiTargetsIn(e.transit.view(), props.target.block) : []))
const hereDistrict = computed(() => props.districts.find(d => d.id === w.value.district?.id) ?? null)
const view = computed(() => e.vehicles.view())
/** 現在開的那一台（引擎的 vehiclesView.active） */
const active = computed(() => view.value.owned.find((o) => o.uid === view.value.active) ?? null)
/** 這塊街區的店與營業時間（引擎的設施資料；0go-3）；圖示照種類（0du） */
/** 區域地圖說沒去過的街區，不列裡面的店（去過才知道） */
const places = computed(() => (props.target && props.extra?.visited !== false ? e.world.blockPlaces(props.target.block) : []))
const quote = computed(() => (props.target ? e.vehicles.driveQuote(props.target.block) : null))
const driveWhy = computed(() => (props.target ? e.vehicles.driveBlock(props.target.block) : null))

/** 點店名帶路（0js-B）：和任務日誌的「帶我去」同一套（ui.requestGuide → 主畫面的 goToPlace：在這一塊走到那間設施、在別的街區走向出口）；沒有選到街區就不動 */
function guideTo(pl: { marker: string; name: string }) {
  if (!props.target) return
  ui.requestGuide({ quest: '', role: 'report', status: 'active', priority: 'quest', title: pl.name, where: { kind: 'block', id: props.target.block, name: pl.name, facility: pl.marker } } as never)
  if (router && router.currentRoute.value.path !== '/') void router.push('/')
}
async function driveThere() {
  if (!props.target) return
  const r = await e.vehicles.drive(props.target.block)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '開不了車。', 'warn'); return }
  emit('done')
}
async function callTaxi(key: string) {
  const r = await e.transit.taxi(key)
  if (r.status !== 'applied') { ui.toast(r.reason ?? '叫不到車。', 'warn'); return }
  emit('done')
}
</script>

<template>
  <aside class="panel cut pad info">
    <div class="mine"><p class="h">你在這裡</p><button type="button" class="btn sm" data-my-cars @click="ui.open('garage', { tab: 'mine' })">我的車</button></div>
    <div class="kv"><span>位置</span><b>{{ w.district?.name }}・{{ w.block?.name }}</b></div>
    <div v-if="hereDistrict?.security" class="kv"><span>治安</span><b>{{ hereDistrict.security }}</b></div>
    <div class="kv"><span>去過的街區</span><b>{{ w.visited.length }} 塊</b></div>
    <template v-if="target && tDistrict && tBlock">
      <p class="h mt">{{ tDistrict.name }}・{{ tBlock.name }}</p>
      <p v-if="extra?.unsure" class="t-fine" data-unsure>這一塊在圖上的位置不確定（出口沒有對上）。</p>
      <div v-if="tDistrict.price !== null" class="kv"><span>物價</span><b>×{{ tDistrict.price }}</b></div>
      <div v-if="tDistrict.style" class="kv"><span>主場風格</span><b>{{ tDistrict.style }}</b></div>
      <div v-if="extra && extra.exits.length" class="exits" data-region-exits>
        <p class="t-fine">出口</p>
        <div v-for="x in extra.exits" :key="x.to + x.how" class="kv">
          <span>{{ x.how }}</span>
          <b><button type="button" class="lnk" :class="{ shut: !!x.closed }" :title="x.closed ?? undefined" @click="emit('pick', x.district, x.to)">{{ x.toName }}<template v-if="x.closed">（封住）</template></button></b>
        </div>
      </div>
      <div v-if="extra && extra.visited && (extra.sites > 0 || extra.areas > 0)" class="kv" data-region-sites>
        <span>要地入口<Hint>這一塊有通往要地或任務區域的入口。名字要走進去、看過才知道。</Hint></span>
        <b>{{ extra.sites + extra.areas }} 處</b>
      </div>
      <p v-if="extra && !extra.visited" class="t-fine" data-unvisited>你還沒去過這一塊，不知道裡面有什麼店。</p>
      <div v-if="places.length" class="places" data-block-places>
        <p class="t-fine">店與設施</p>
        <div v-for="pl in places" :key="pl.marker" class="kv" data-place>
          <span class="pn"><Icon v-if="facilityIcon(pl.type)" :id="facilityIcon(pl.type)!" :size="18" fit /><button type="button" class="lnk" data-place-go :title="`走過去：${pl.name}`" @click="guideTo(pl)">{{ pl.name }}</button><small class="t-fine">（{{ pl.typeName }}）</small></span>
          <b :class="{ shut: !pl.open }">{{ pl.hours }}<template v-if="!pl.open">・現在休息</template></b>
        </div>
      </div>
      <div class="kv"><span>車站<Hint>大眾運輸要到街區圖上的車站搭：走過去按 E，再選這條線的一站。浮空計程車只載你去搭車上過或下過的車站（只在站上走過不算）；車資只收帳戶。</Hint></span><b>{{ stations.length ? stations.map(s => s.kinds.length ? `${s.name}（${s.kinds.join('、')}）` : s.name).join('、') : '沒有' }}</b></div>
      <p v-if="stations.length" class="t-fine mt-s" data-taxi-pay>浮空計程車的車資只收帳戶，不收現金晶片。你的帳戶 <MoneyTag kind="acc" :amount="e.money.cred" :size="12" />，現金晶片 <MoneyTag kind="cash" :amount="e.money.cash" :size="12" />。</p>
      <div v-for="s in stations" :key="s.key" class="taxi">
        <ReasonButton pri :reason="s.reason" @go="callTaxi(s.key)">叫計程車到{{ s.name }}站<template v-if="s.kinds.length">（{{ s.kinds.join('、') }}）</template><MoneyTag kind="acc" :amount="s.fare" :size="13" /></ReasonButton>
        <p v-if="s.reason" class="why">{{ s.reason }}</p>
        <p class="t-fine">{{ s.km }} 公里・{{ taxi.minutes }} 分鐘・出發與抵達各擲一次事件</p>
      </div>
      <p v-if="!stations.length" class="why">這塊街區沒有車站，浮空計程車只載你去車站。</p>
      <div class="go" data-drive>
        <ReasonButton :reason="driveWhy" data-drive-go @go="driveThere">自己開車<template v-if="quote">・{{ quote.minutes }} 分鐘</template></ReasonButton>
        <p v-if="driveWhy" class="why" data-drive-why>{{ driveWhy }}</p>
        <p v-if="active && quote" class="t-fine" data-drive-car>開{{ active.name }}，不付錢・出發與抵達各擲一次事件</p>
      </div>
    </template>
    <p v-else class="empty-note mt">點地圖上的區（或地圖上面的區按鈕），再點一個街區。</p>
    <p class="t-fine mt" data-walk-note>想走路過去：關掉地圖，在街區圖上走到出口那一格，就是隔壁的街區；城市地圖沒有「走過去」（城是連續的，沒有選單式的旅行）。</p>
  </aside>
</template>

<style scoped>
.mt { margin-top: var(--space-4); }
.mt-s { margin: var(--space-2) 0 0; }
.taxi { margin-top: var(--space-3); }
.why { color: var(--warn); font-size: var(--fs-sm); font-weight: 700; margin: var(--space-2) 0 0; }
.go { margin-top: var(--space-3); }
.places, .exits { margin-top: var(--space-2); }
/* 店名一列、營業時間在下面一列：右欄窄的時候名字欄只剩一兩個字寬，名字被擠成一字一行（0ih） */
.places .kv { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); }
.pn { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); min-width: 0; overflow-wrap: anywhere; }
.shut { color: var(--warn); }
.mine { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
.mine .h { margin: 0; }
.lnk { background: none; border: 0; padding: 0; color: var(--ink); font: inherit; font-weight: 800; cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
.lnk:hover { color: var(--a); }
</style>
