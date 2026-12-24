<script setup lang="ts">
import { computed } from 'vue'
import Hint from './Hint.vue'
import MoveHint from './MoveHint.vue'
import Icon from './Icon.vue'
import ReasonButton from './ReasonButton.vue'
import MoneyTag from './MoneyTag.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { taxiTargetsIn } from '../lib/worldView'
import type { CityDistrictView } from '../lib/worldView'
import { facilityIcon } from '../lib/facilityIcon'
import type { BlockQuests } from '../lib/regionQuests'

/**
 * 地圖對話框的右欄（0dt 從 CityDialog 拆出來）：你在哪裡、選到的街區（物價、風格、店與設施、車站、怎麼過去）。
 * 怎麼過去只有兩種：浮空計程車（只去車站；能不能叫、車資、公里、原因是引擎的 transitView.taxi）與自己開車（driveQuote、driveBlock）。
 * 地鐵、輕軌、巴士、渡輪要走到街區圖上的車站，按 E 上車（DISTRICTS 1.2.1 節）。這裡沒有規則，只有引擎給的字與數字。
 * extra：區域地圖給的這一塊的出口與要地入口幾處（有才畫）；pick：點出口上的街區，換選那一塊。
 */
const props = defineProps<{
  districts: CityDistrictView[]
  target: { district: string; block: string } | null
  /** 選到的街區的任務（0lj-E；區域地圖的任務標籤同一份，手機沒有 hover 時在這裡看） */
  quests?: BlockQuests | null
  extra?: { exits: Array<{ to: string; toName: string; how: string; district: string | null; closed: string | null }>; sites: number; areas: number; unsure: boolean; visited: boolean } | null
}>()
const emit = defineEmits<{ (e: 'done'): void; (e: 'pick', district: string | null, block: string): void }>()
const e = useEngine()
const ui = useUi()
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
/** 右欄最多列幾件任務、店先列幾間（其餘收在 details；0lj-E） */
const QUEST_MAX = 5
const PLACES_HEAD = 4
const placesHead = computed(() => places.value.slice(0, PLACES_HEAD))
const placesRest = computed(() => places.value.slice(PLACES_HEAD))
const quote = computed(() => (props.target ? e.vehicles.driveQuote(props.target.block) : null))
const driveWhy = computed(() => (props.target ? e.vehicles.driveBlock(props.target.block) : null))

/** 指路（玩家回饋③；lib/wayView）：把這一塊或上面的一間店設成目的地，主畫面標出該走的出口；不走路 */
const dest = computed(() => e.world.destination())
const wayHere = computed(() => !!props.target && dest.value?.block === props.target.block && dest.value.marker === undefined)
function setWay(name: string, marker?: string) {
  if (!props.target) return
  if (dest.value?.block === props.target.block && dest.value.marker === marker) { e.world.setDestination(null); return }
  e.world.setDestination({ block: props.target.block, name, ...(marker !== undefined ? { marker } : {}) })
  emit('done')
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
    <div class="mine"><p class="h">所在</p><button type="button" class="btn sm" data-my-cars @click="ui.open('garage', { tab: 'mine' })">車庫與機甲</button></div>
    <div class="kv"><span>位置</span><b>{{ w.district?.name }}・{{ w.block?.name }}</b></div>
    <div v-if="hereDistrict?.security" class="kv"><span>治安</span><b>{{ hereDistrict.security }}</b></div>
    <div class="kv"><span>去過的街區</span><b>{{ w.visited.length }} 塊</b></div>
    <template v-if="target && tDistrict && tBlock">
      <p class="h mt">{{ tDistrict.name }}・{{ tBlock.name }}</p>
      <button v-if="target.block !== w.block?.id" type="button" class="btn sm" data-way-set :aria-pressed="wayHere" @click="setWay(tBlock.name)">{{ wayHere ? '取消指路' : '指路到這裡' }}</button>
      <p v-if="extra?.unsure" class="t-fine" data-unsure>這一塊在圖上的位置不確定（出口沒有對上）。</p>
      <div v-if="tDistrict.price !== null" class="kv"><span>物價</span><b>×{{ tDistrict.price }}</b></div>
      <div v-if="tDistrict.style" class="kv"><span>主場風格</span><b>{{ tDistrict.style }}</b></div>
      <div v-if="extra && extra.visited && (extra.sites > 0 || extra.areas > 0)" class="kv" data-region-sites>
        <span>要地入口<Hint>這一塊有通往要地或任務區域的入口。要走進去、看過之後，才知道它的名字。</Hint></span>
        <b>{{ extra.sites + extra.areas }} 處</b>
      </div>
      <p v-if="extra && !extra.visited" class="t-fine" data-unvisited>你還沒去過這一塊，不知道裡面有什麼店。</p>
      <div v-if="quests" class="bquests" data-block-quests>
        <p class="t-fine">這一塊的任務</p>
        <ul>
          <li v-for="it in quests.items.slice(0, QUEST_MAX)" :key="it.key" :class="{ urgent: it.urgent }" data-block-quest>
            <span class="qi" :class="['q-' + it.role, { urgent: it.urgent }]" aria-hidden="true">{{ it.role === 'start' ? '!' : '?' }}</span>
            <span class="qt">{{ it.text }}<small v-if="it.waiting">還缺：{{ it.waiting }}</small></span>
          </li>
        </ul>
        <p v-if="quests.count > QUEST_MAX" class="t-fine">還有 {{ quests.count - QUEST_MAX }} 件</p>
      </div>
      <div v-if="places.length" class="places" data-block-places>
        <p class="t-fine">店與設施（{{ places.length }} 間）</p>
        <ul class="plist">
          <li v-for="pl in placesHead" :key="pl.marker" data-place>
            <Icon v-if="facilityIcon(pl.type)" :id="facilityIcon(pl.type)!" :size="16" fit />
            <span v-else class="noic" />
            <span class="pn"><button type="button" class="lnk" data-way-place :title="dest?.block === target.block && dest.marker === pl.marker ? '取消指路' : '指路到這裡'" :aria-pressed="dest?.block === target.block && dest.marker === pl.marker" @click="setWay(pl.name, pl.marker)">{{ pl.name }}</button><small class="t-fine">{{ pl.typeName }}</small></span>
            <b class="hrs" :class="{ shut: !!pl.reason, long: pl.hours.length > 8 }" :title="pl.reason ?? undefined">{{ pl.hours }}<template v-if="pl.reason">・休息</template></b><small v-if="pl.reason" class="shutwhy" data-place-why>{{ pl.reason }}</small>
          </li>
        </ul>
        <details v-if="placesRest.length" class="prest" data-places-more>
          <summary>還有 {{ placesRest.length }} 間（全部 {{ places.length }} 間）</summary>
          <ul class="plist">
            <li v-for="pl in placesRest" :key="pl.marker" data-place>
              <Icon v-if="facilityIcon(pl.type)" :id="facilityIcon(pl.type)!" :size="16" fit />
              <span v-else class="noic" />
              <span class="pn"><button type="button" class="lnk" data-way-place :title="dest?.block === target.block && dest.marker === pl.marker ? '取消指路' : '指路到這裡'" :aria-pressed="dest?.block === target.block && dest.marker === pl.marker" @click="setWay(pl.name, pl.marker)">{{ pl.name }}</button><small class="t-fine">{{ pl.typeName }}</small></span>
              <b class="hrs" :class="{ shut: !!pl.reason, long: pl.hours.length > 8 }" :title="pl.reason ?? undefined">{{ pl.hours }}<template v-if="pl.reason">・休息</template></b><small v-if="pl.reason" class="shutwhy" data-place-why>{{ pl.reason }}</small>
            </li>
          </ul>
        </details>
      </div>
      <div v-if="extra && extra.exits.length" class="exits" data-region-exits>
        <p class="t-fine">出口</p>
        <div v-for="x in extra.exits" :key="x.to + x.how" class="kv">
          <span>{{ x.how }}</span>
          <b><button type="button" class="lnk" :class="{ shut: !!x.closed }" :title="x.closed ?? undefined" @click="emit('pick', x.district, x.to)">{{ x.toName }}<template v-if="x.closed">（封住）</template></button></b>
        </div>
      </div>
      <div class="kv"><span>車站<MoveHint /></span><b>{{ stations.length ? stations.map(s => s.kinds.length ? `${s.name}（${s.kinds.join('、')}）` : s.name).join('、') : '沒有' }}</b></div>
      <p v-if="stations.some(s => !s.here)" class="t-fine mt-s" data-taxi-pay>你的帳戶 <MoneyTag kind="acc" :amount="e.money.cred" :size="12" />，現金晶片 <MoneyTag kind="cash" :amount="e.money.cash" :size="12" />。</p>
      <div v-for="s in stations" :key="s.key" class="taxi">
        <!-- 0ll-C：人就站在這一站時不報價、不放叫車的按鈕，只說原因（引擎的 here 與 reason） -->
        <p v-if="s.here" class="why" data-taxi-here>{{ s.reason ?? `你已經在${s.name}站了。` }}</p>
        <template v-else>
        <ReasonButton pri :reason="s.reason" @go="callTaxi(s.key)">叫計程車到{{ s.name }}站<template v-if="s.kinds.length">（{{ s.kinds.join('、') }}）</template><MoneyTag kind="acc" :amount="s.fare" :size="13" /></ReasonButton>
        <p v-if="s.reason" class="why">{{ s.reason }}</p>
        <p class="t-fine">{{ s.km }} 公里・{{ taxi.minutes }} 分鐘・出發與抵達各擲一次事件</p>
        </template>
      </div>
      <p v-if="!stations.length" class="why">這塊街區沒有車站，浮空計程車只載你去車站。</p>
      <div class="go" data-drive>
        <ReasonButton :reason="driveWhy" data-drive-go @go="driveThere">自己開車<template v-if="quote">・{{ quote.minutes }} 分鐘</template></ReasonButton>
        <p v-if="driveWhy" class="why" data-drive-why>{{ driveWhy }}</p>
        <p v-if="active && quote" class="t-fine" data-drive-car>開{{ active.name }}，不付錢・出發與抵達各擲一次事件</p>
      </div>
    </template>
    <p v-else class="empty-note mt">點地圖上的區（或地圖上面的區按鈕），再點一個街區。</p>
  </aside>
</template>

<style scoped>
.mt { margin-top: var(--space-4); }
.mt-s { margin: var(--space-2) 0 0; }
.taxi { margin-top: var(--space-3); }
.why { color: var(--warn); font-size: var(--fs-sm); font-weight: 700; margin: var(--space-2) 0 0; }
.go { margin-top: var(--space-3); }
.places, .exits { margin-top: var(--space-2); }
/* 緊湊列表（0lj-E）：一行一間，圖標、名字與種類、營業時間（靠右）；名字太長才換行 */
.plist { list-style: none; margin: var(--space-1) 0 0; padding: 0; display: grid; }
.plist li { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; align-items: center; gap: var(--space-2); padding: var(--space-1) 0; border-bottom: 1px solid var(--line); }
.noic { width: 16px; height: 16px; }
.pn { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0 var(--space-2); min-width: 0; overflow-wrap: anywhere; }
.hrs { font-size: var(--fs-fine); font-weight: 700; text-align: right; max-width: 9em; }
.plist li:has(.hrs.long) { grid-template-columns: 16px minmax(0, 1fr); }
.hrs.long { grid-column: 2; text-align: left; max-width: none; color: var(--ink-2); }
.hrs.long.shut { color: var(--warn); }
/* 原因平常是滑鼠停留的說明；用手指點的畫面直接寫出來 */
.shutwhy { display: none; grid-column: 2 / -1; color: var(--warn); font-size: var(--fs-fine); }
@media (--bp-touch) { .shutwhy { display: block; } }
.prest { margin-top: var(--space-2); }
.prest summary { cursor: pointer; color: var(--ink-2); font: 800 var(--fs-fine) var(--font); }
.bquests { margin-top: var(--space-2); }
.bquests ul { list-style: none; margin: var(--space-1) 0 0; padding: 0; display: grid; gap: var(--space-2); }
.bquests li { display: flex; gap: var(--space-3); align-items: flex-start; font: 700 var(--fs-fine) var(--font); }
.qi { flex: none; width: 18px; height: 18px; display: grid; place-items: center; background: var(--ap); color: var(--on-a); font: 900 var(--fs-fine) var(--font); }
.qi.q-start { clip-path: polygon(50% 0, 100% 100%, 0 100%); padding-top: var(--space-2); }
.qi.q-report { border-radius: 50%; background: var(--ram); }
.qi.urgent { background: var(--danger); color: var(--ink); }
.qt { display: grid; min-width: 0; overflow-wrap: anywhere; }
.qt small { color: var(--ink-3); font-weight: 700; }
.shut { color: var(--warn); }
/* 出口的名字是按鈕：0jw 拿掉帶路時連 .lnk 的樣式一起刪了，剩瀏覽器預設的白底（0jz） */
.lnk { background: none; border: 0; padding: 0; color: var(--ink); font: inherit; font-weight: 800; cursor: pointer; text-decoration: underline dotted; text-underline-offset: 3px; }
.lnk:hover { color: var(--a); }
.lnk[aria-pressed="true"] { color: var(--a); }
.pn .lnk { text-align: left; }
.lnk.shut { color: var(--warn); }
.mine { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
.mine .h { margin: 0; }
</style>
