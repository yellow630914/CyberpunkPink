<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { lastReport, useEngine, type ActOutcome } from '../stores/engine'
import { useUi } from '../stores/ui'
import { fmt } from '../lib/price'
import { POOL_NAME, failText, moneyKind, rentPoolOf, ratePct, restBeats, restReportOf, type RestBeat } from '../lib/lifeView'

/**
 * 休息與住處（UI.md 3.12 節與第 12 節的住處抬頭）：睡一覺與喘口氣的選項照引擎的 sleepOptions（回復率、價錢、選不了的原因）；
 * 住處的抬頭（哪一間、週租、欠了幾週）、租與退。回復多少生命、距上次要隔多久、押金多少全是引擎的；這裡只送出。家園的地圖在家園頁（回家的入口：站在住處的設施上，「這裡」列出「回家」）。
 */
const props = defineProps<{ entryId: number; stacked?: boolean }>()
const e = useEngine()
const ui = useUi()

const home = computed(() => e.rest.home())
/** 週租實際付哪一種（帳單的 rent 那一項，目前的家）；home.pool 是押金付的那一種 */
const rentKind = computed(() => moneyKind(rentPoolOf(e.bills.preview(), 'rent', home.value?.pool ?? 'cred')))
const options = computed(() => e.rest.options())
const sleepWhy = computed(() => e.rest.sleepBlock())
const breathWhy = computed(() => e.rest.breathBlock())
const breaths = computed(() => e.rest.breaths())
const residences = computed(() => e.rest.residences())
/** 抬頭的副標（0js-B）：人在住處那一塊才寫住處的名字；在別處（露宿、旅舍）寫現在的街區，不再一直寫「四號塔的單位」 */
const placeNow = computed(() => e.world.view().block?.name ?? '')
const atHome = computed(() => { const cur = residences.value.find((r) => r.current); return !!cur && cur.block !== null && cur.block === placeNow.value })
const subTitle = computed(() => (home.value && atHome.value ? home.value.name : `${placeNow.value || '外面'}${home.value ? '（不在住處）' : '（沒有住處）'}`))
const leaveWhy = computed(() => e.rest.leaveBlock())
/** 這一處是不是現在的家（住處抬頭的 id 是引擎 homeOf 給的；清單那一列標「你住這裡」，不給租） */

/** 剛才睡的一覺：引擎時間軸的每一拍（含認床的 rest.load） */
const lastBeats = ref<RestBeat[]>([])
function done(r: ActOutcome, fallback: string) {
  const why = failText(r, fallback)
  if (why) { ui.toast(why, 'warn'); return }
  const rep = restReportOf(r.reports) ?? lastReport(r)
  lastBeats.value = restBeats(rep)
  ui.toast(rep?.outcome.summary ?? '好了。')
  // 睡醒、歇一口氣時跳出事件：這個視窗收掉，回應完直接回到地圖（0ls）
  if (e.event.view()) ui.close(props.entryId)
}
const lengths = computed(() => [...e.rest.lengths()].sort((a, b) => a.hours - b.hours))
/** 睡幾小時（引擎列的選項；沒選就是引擎的預設時數） */
const picked = ref<number | null>(null)
const hours = computed(() => picked.value ?? lengths.value.find((l) => l.default)?.hours ?? lengths.value[0]?.hours ?? 8)
const sleep = async (spot: 'home' | 'facility' | 'wild') => done(await e.rest.sleep(spot, undefined, hours.value), '現在睡不了。')
const breath = async () => done(await e.rest.breath(), '現在喘不了口氣。')
const rent = async (id: string) => done(await e.rest.rent(id), '現在租不了。')
const leave = async () => done(await e.rest.leave(), '現在退不了租。')
/** 家園的地圖：已經在家裡就直接過去；不在就先進門（引擎的 home.enter，被擋下顯示它的原因：不在住處、鎖著、沒畫地圖） */
const homeWhy = computed(() => (e.home.inside() ? null : e.home.enterBlock()))
async function openHome() {
  if (!e.home.inside()) {
    const r = await e.home.enter()
    if (r.status !== 'applied') { ui.toast(r.reason ?? '現在進不去。', 'warn'); return }
  }
  ui.close(props.entryId)
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="休息與住處" :sub="subTitle" size="lg">
    <template #header><Hint title="休息">睡一覺可以選 4、6、8 小時，感載與餘韻都會退，生命回復到上限的幾成（看睡在哪；睡得短回得少，4 小時只回八小時的一半）；上次睡醒要過 {{ e.rest.gapHours() }} 小時才能再睡。喘口氣花 1 小時，感載與餘韻都會退，前幾次還會回一點生命。傷口沒處理過的話，睡一覺最多只回到一半。</Hint></template>
    <section class="panel cut pad" data-home>
      <p class="h">住處</p>
      <template v-if="home">
        <div class="kv"><span>住的地方</span><b>{{ home.name }}</b></div>
        <div class="kv"><span>週租</span><b><MoneyTag :kind="rentKind" :amount="home.rent" /></b></div>
        <div class="kv"><span>已付押金<Hint title="已付押金">租房時實際付掉的押金，退租時會拿回來。開局給的住處、買斷的住處沒有付過押金，所以是 0；下面租房清單上的押金，是「現在新租那一間要付的」，是另一個數字。</Hint></span><b data-home-deposit><MoneyTag :kind="moneyKind(home.pool)" :amount="home.deposit" /></b></div>
        <div class="kv"><span>欠繳</span><b :class="{ 'warn-t': home.arrears > 0 }">{{ home.arrears }} 週<template v-if="home.arrears > 0">（欠到 {{ home.lockWeeks }} 週門鎖會被換掉）</template></b></div>
        <div v-if="home.locked" class="blocking" data-locked>{{ home.name }}的門鎖被換掉了，房租付清才開。</div>
        <div class="go left"><ReasonButton sm :reason="leaveWhy" data-leave @go="leave">退租</ReasonButton><ReasonButton sm :reason="homeWhy" data-open-home @go="openHome">家園的地圖</ReasonButton></div>
        <!-- 灰掉的原因直接寫出來，不只在滑鼠提示（0ll-a；原因是引擎的 enterBlock） -->
        <p v-if="homeWhy" class="t-fine home-why" data-home-why>家園的地圖現在打不開：{{ homeWhy }}</p>
      </template>
      <div v-else class="empty-note">你現在沒有租任何住處。下面挑一處租。</div>
    </section>

    <section v-if="lastBeats.length" class="panel cut pad mt" data-rest-result aria-live="polite">
      <p class="h">剛才</p>
      <p v-for="(b, i) in lastBeats" :key="i" class="beat" :class="{ warn: b.kind === 'load' }" data-rest-beat :data-kind="b.kind">{{ b.text }}</p>
    </section>

    <section class="panel cut pad mt" data-sleep>
      <p class="h">睡一覺</p>
      <div v-if="sleepWhy" class="blocking" data-sleep-why>{{ sleepWhy }}</div>
      <div class="lens" role="group" aria-label="睡幾小時" data-sleep-hours>
        <span class="k">睡幾小時</span>
        <button v-for="l in lengths" :key="l.hours" type="button" class="btn sm" :class="{ pri: hours === l.hours }" :aria-pressed="hours === l.hours" :data-hours="l.hours" @click="picked = l.hours">{{ l.hours }} 小時</button>
        <small class="t-fine" data-sleep-ratio>回復量是睡滿 {{ lengths.find((l) => l.default)?.hours ?? 8 }} 小時的 {{ ratePct(lengths.find((l) => l.hours === hours)?.ratio ?? 1) }}</small>
      </div>
      <div class="opts">
        <div v-for="o in options" :key="o.id" class="opt" :class="{ cur: o.current, 'is-unavailable': !!o.block }" :data-spot="o.id">
          <b>{{ o.name }}</b><span v-if="o.current" class="tag hot">你在這裡</span><span v-if="o.treated" class="tag" data-treated>算傷口處理過</span>
          <div class="kvl"><span>回復</span><b>生命上限的 {{ ratePct(o.rate) }}</b></div>
          <div class="kvl"><span>價錢</span><MoneyTag v-if="o.cost > 0" :kind="moneyKind(o.pay ?? 'cred')" :amount="o.cost" :size="13" /><b v-else>不用錢</b></div>
          <ReasonButton data-sfx="confirm" sm pri :reason="o.block" :data-sleep="o.id" @go="sleep(o.id)">睡一覺</ReasonButton>
        </div>
      </div>
    </section>

    <section class="panel cut pad mt" data-breath>
      <p class="h">喘口氣</p>
      <div class="go left"><ReasonButton data-sfx="confirm" sm pri :reason="breathWhy" data-breath-btn @go="breath">喘口氣（1 小時）</ReasonButton></div>
      <div class="empty-note">兩次睡一覺之間，前 {{ breaths.heals }} 次喘口氣會回生命值（已經用了 {{ breaths.used }} 次）。</div>
    </section>

    <section class="panel cut pad mt" data-rent>
      <p class="h">租房</p>
      <div v-for="r in residences" :key="r.id" class="res" :class="{ 'is-unavailable': !!r.block_reason, cur: r.current }" :data-res="r.id" :data-current="r.current ? '' : undefined">
        <span class="grow"><b>{{ r.name }}</b><span v-if="r.current" class="tag hot" data-res-current>你住這裡</span><small>{{ r.block ?? '' }}・第 {{ r.level }} 級・收{{ r.pools.map((p) => POOL_NAME[p]).join('、') }}</small></span>
        <span class="mono">週租 {{ fmt(r.rent) }}・新租要付押金 {{ fmt(r.deposit) }}</span>
        <span v-if="r.current" class="here-note" data-res-here>你已經住在這裡了。</span>
        <ReasonButton v-else sm :reason="r.block_reason" :data-rent-btn="r.id" @go="rent(r.id)">租</ReasonButton>
      </div>
      <div v-if="!residences.length" class="empty-note">還沒有可以租的地方。</div>
    </section>
  </Dialog>
</template>

<style scoped>
.mt { margin-top: var(--space-4); }
.warn-t { color: var(--warn); }
.beat { margin: 0 0 var(--space-2); overflow-wrap: anywhere; }
.beat.warn { color: var(--warn); font-weight: 700; }
.go.left { justify-content: flex-start; flex-wrap: wrap; margin-top: var(--space-3); }
.home-why { margin: var(--space-2) 0 0; color: var(--ink-3); }
.lens { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; margin-bottom: var(--space-3); }
.opts { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-3); }
.opt { padding: var(--space-3) var(--space-4); background: var(--bg-2); display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.opt.cur { box-shadow: inset 0 0 0 2px var(--a); }
.kvl { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); font-size: var(--fs-sm); }
.kvl span { color: var(--ink-3); }
.res { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-4); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-2); font-size: var(--fs-sm); }
.res small { display: block; color: var(--ink-3); font-size: var(--fs-fine); }
.grow { min-width: 0; }
.res.cur { box-shadow: inset 0 0 0 2px var(--a); }
.res .tag { margin-left: var(--space-2); }
.here-note { color: var(--ink-3); font-size: var(--fs-fine); }
@media (max-width: 560px) { .res { grid-template-columns: minmax(0, 1fr) auto; } .res .mono { grid-column: 1 / -1; order: 3; } }
</style>
