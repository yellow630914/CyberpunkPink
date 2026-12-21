<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RideView } from '@engine/src/features/transit'
import { KIND_NAME, PAY_NAME } from '@engine/src/features/transit'
import GridMap, { type CellView, type FogState, type MapToken } from './GridMap.vue'
import Hint from './Hint.vue'
import ReasonButton from './ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { PERIOD_NAME, rideCellOf, stripClass } from '../lib/worldView'
import { gridTokens } from '../lib/peopleView'
import { rideEntry } from '../lib/rideUses'
import type { RideUse } from '@engine/src/features/transit'
import type { Point } from '../data/types'

/**
 * 搭車中（UI.md 3.14 節）：上車之後，主畫面的地圖區換成這一趟：哪條線往哪個方向、時刻、每站幾分鐘、付款有沒有留紀錄、路線條、
 * 到目的地還有幾站。等車、坐一站、坐到目的地、下車都是引擎的步驟，這裡一個按鈕一個步驟；坐到目的地是一站一站呼叫引擎，路上開了事件就停。
 * 車廂是格子圖（引擎的 gridView，kind 是 ride：月台 platform、車廂 car）：可以用方向鍵走，乘客站在格子上（gridView().people，位置是引擎的）；
 * 乘客與能互動的人列在右欄「附近的人」。動作列照引擎的 rideUses 一列一顆鈕（做不到的灰掉、點了說原因）；換目的地是列出這條線的站，每一站能不能選問引擎（destBlock）。
 */
const props = defineProps<{ ride: RideView }>()
const e = useEngine()
const ui = useUi()
/** 車廂的格子圖：引擎的 gridView，kind 是 ride 才是車上（月台與車廂是同一種地圖的兩張） */
const grid = computed(() => { const g = e.world.grid(); return g?.kind === 'ride' ? g : null })
const cellView = (x: number, y: number): CellView => (grid.value ? rideCellOf(grid.value.cells[y]?.[x] ?? null) : { kind: 'void' })
const fog = (x: number, y: number): FogState => (grid.value?.cells[y]?.[x] ? 'visible' : 'hidden')
const tokens = computed<MapToken[]>(() => (grid.value ? gridTokens(grid.value.people, grid.value.at) : []))
function go(to: 'north' | 'south' | 'east' | 'west' | [number, number]) {
  const r = e.world.walk(to)
  if (!r.ok) ui.toast(r.reason ?? '現在走不了。', 'warn')
}
const onStep = (d: Point) => go(d.x > 0 ? 'east' : d.x < 0 ? 'west' : d.y > 0 ? 'south' : 'north')
const onCell = (p: Point) => go([p.x, p.y])
const onEnter = () => ui.toast('車上這一格沒有可以做的事。')
const platform = computed(() => props.ride.phase === 'platform')
const here = computed(() => props.ride.stops[props.ride.at])
/** 抬頭的一行：在哪、往哪、時刻、每站幾分鐘、付款有沒有留紀錄 */
const subline = computed(() => [
  platform.value ? `在${here.value.name}站的月台等車` : `停在${here.value.name}站`,
  props.ride.toward ? `往${props.ride.toward}` : '環線',
  PERIOD_NAME[props.ride.period] ?? props.ride.period,
  `每站 ${props.ride.minutes_per_stop} 分鐘`,
  `${PAY_NAME[props.ride.pay]}（${props.ride.recorded ? '留紀錄' : '不留紀錄'}）`,
].join('・'))

async function step(f: () => Promise<{ status: string; reason?: string }>) {
  const r = await f()
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
async function toDest() {
  const r = await e.transit.rideToDest()
  if (r.stopped === 'event') ui.toast('路上出了事，先處理它。')
  else if (r.stopped === 'blocked' && r.reason) ui.toast(r.reason, 'warn')
  else if (r.stopped === 'dest') ui.toast('到站了。要下車請按「下車」。')
}
/** 車上現在能做的事（引擎的 rideUses）；不認得的 id 不顯示 */
const uses = computed(() => e.transit.uses().filter(u => rideEntry(u) !== null))
/** 「寫下想做的事」：主動行動（自由行動、打聽）要一句話；選了哪一種就在底下開一個輸入框 */
const doing = ref<RideUse | null>(null)
const doText = ref('')
const picking = ref(false)
const stepOf = { wait: () => e.transit.wait(), advance: () => e.transit.advance(), alight: () => e.transit.alight() }
async function use(u: RideUse) {
  const en = rideEntry(u)
  if (!en) return
  switch (en.type) {
    case 'step': await step(stepOf[en.step]); break
    case 'dest': picking.value = !picking.value; doing.value = null; break
    case 'action': doing.value = doing.value?.id === u.id ? null : u; picking.value = false; break
    case 'window': {
      const r = await e.transit.window({ line: props.ride.line.id, kind: props.ride.line.kind, stop: here.value.id })
      if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
      break
    }
    case 'dialog': ui.open(en.dialog); break
  }
}
async function doAction() {
  if (e.busy) return
  const u = doing.value
  const text = doText.value.trim()
  if (!u?.kind) return
  if (!text) { ui.toast('先寫下想做什麼。', 'warn'); return }
  const r = await e.act({ kind: u.kind, text })
  if (r.status === 'refused') { ui.toast(r.reason ?? '現在做不了這件事。', 'warn'); return }
  doText.value = ''
  doing.value = null
}
function pickDest(id: string | null) {
  const why = e.transit.setDest(id)
  if (why) ui.toast(why, 'warn')
  else picking.value = false
}
const destWhy = computed(() => (props.ride.dest === null ? '上車時沒有選目的地。' : props.ride.toDest === null ? '你已經在目的地了。' : platform.value ? props.ride.actions.wait : props.ride.actions.advance))
</script>

<template>
  <section class="panel cut map pad ride" aria-label="搭車中">
    <span class="tick" />
    <div class="maphd">
      <p class="h">{{ ride.line.name }}<small>{{ KIND_NAME[ride.line.kind] }}</small></p>
      <span class="grow" />
      <Hint title="搭車">大眾運輸不是瞬間傳送：要等車、上車、一站一站停。「坐到目的地」會一站一站坐；路上觸發事件時會停在那一站，到了目的地也會停下來，等你按「下車」。用帳戶付費會留下乘客紀錄，付現金不會。</Hint>
    </div>
    <p class="sub">{{ subline }}</p>
    <GridMap v-if="grid" :w="grid.size[0]" :h="grid.size[1]" :cell="cellView" :fog="fog" :tokens="tokens" :max-cell="44" :label="`${grid.name}的格子圖`" data-ride-map @cell="onCell" @step="onStep" @enter="onEnter" />
    <ol class="strip" aria-label="路線條">
      <li v-for="(s, i) in ride.stops" :key="s.id" :class="stripClass(s)" :aria-current="i === ride.at ? 'true' : undefined">
        <b>{{ s.name }}</b>
        <small v-if="s.dest">目的地</small>
        <small v-else-if="s.state === 'here'">現在</small>
        <small v-if="s.transfers.length">可轉乘</small>
      </li>
    </ol>
    <div class="kv"><span>坐了</span><b>{{ ride.rode }} 站，付了 C${{ ride.paid }}</b></div>
    <div v-if="ride.toDest" class="kv"><span>到{{ ride.dest?.name }}</span><b>還有 {{ ride.toDest.stops }} 站、{{ ride.toDest.minutes }} 分鐘</b></div>
    <div v-else-if="ride.dest" class="kv"><span>目的地</span><b>{{ ride.dest.name }}</b></div>
    <div v-if="ride.toTerminal !== null" class="kv"><span>到終點</span><b>還有 {{ ride.toTerminal }} 站</b></div>
    <div class="acts">
      <ReasonButton v-for="u in uses" :key="u.id" :pri="u.id === 'transit.wait' || u.id === 'transit.advance'" :reason="u.block" :data-ride-use="u.id" :title="u.block ?? u.hint ?? undefined" @go="use(u)">{{ u.name }}</ReasonButton>
      <ReasonButton :reason="destWhy" data-ride-todest @go="toDest">坐到目的地</ReasonButton>
    </div>
    <!-- 換目的地：這條線的每一站；能不能選、不能的原因是引擎的 destBlock，灰掉的點了說原因 -->
    <div v-if="picking" class="pick" data-dest-pick>
      <ol class="strip" aria-label="選目的地">
        <li v-for="s in ride.stops" :key="s.id"><button type="button" class="stop" :class="{ to: s.dest, 'is-unavailable': !!e.transit.destBlock(s.id) }" :title="e.transit.destBlock(s.id) ?? undefined" :data-dest-stop="s.id" @click="e.transit.destBlock(s.id) ? ui.toast(e.transit.destBlock(s.id)!, 'warn') : pickDest(s.id)"><b>{{ s.name }}</b></button></li>
      </ol>
      <ReasonButton sm :reason="e.transit.destBlock(null)" data-dest-clear @go="pickDest(null)">不選目的地</ReasonButton>
    </div>
    <form v-if="doing" class="doing" data-ride-doing @submit.prevent="doAction">
      <label class="sr-only" for="ride-do">{{ doing.name }}</label>
      <input id="ride-do" v-model="doText" :placeholder="`${doing.name}：想做什麼……`" autocomplete="off" :disabled="e.busy">
      <button class="btn pri sm" type="submit" :aria-disabled="e.busy ? 'true' : undefined">{{ doing.name }}</button>
    </form>
  </section>
</template>

<style scoped>
.maphd { display: flex; align-items: center; gap: var(--space-3); margin-bottom: var(--space-3); }
.maphd .h { margin: 0; }
.maphd .h small { margin-left: var(--space-3); color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
.maphd .grow { flex: 1; }
.sub { margin: 0 0 var(--space-4); color: var(--ink-2); font-size: var(--fs-sm); }
.ride :deep(.gm-wrap) { margin-bottom: var(--space-4); }
.strip { list-style: none; margin: 0 0 var(--space-4); padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 92px), 1fr)); gap: var(--space-3); }
.strip li { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--line-2); min-width: 0; }
.strip li b { overflow-wrap: anywhere; }
.strip li small { color: var(--ink-3); font-size: var(--fs-fine); }
.strip li.past { opacity: .45; }
.strip li.here { box-shadow: inset 3px 0 0 var(--a), inset 0 0 0 2px var(--a); }
.strip li.dest { box-shadow: inset 0 0 0 2px var(--ap); }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-4); }
.pick { margin-top: var(--space-4); display: grid; gap: var(--space-3); }
.stop { width: 100%; text-align: left; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); cursor: pointer; box-shadow: inset 3px 0 0 var(--line-2); }
.stop:hover { background: var(--bg-3); }
.stop.to { box-shadow: inset 0 0 0 2px var(--ap); }
.stop.is-unavailable { opacity: .45; cursor: not-allowed; }
.doing { display: flex; gap: var(--space-3); margin-top: var(--space-4); }
.doing input { flex: 1; min-width: 0; }
</style>
