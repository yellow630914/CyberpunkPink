<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import ShiftBox from './ShiftBox.vue'
import { ownReport, useEngine, type ActOutcome } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { fmt } from '../../lib/price'
import { DEGREES, RESULT_NAME, estimateRows, kindCards, lastShopText, pctText } from '../../lib/shopView'

/**
 * 店面的分頁（UI 第 12 節最後幾條、DOWNTIME 7.11）：三級的住處才有。還沒開店是「開店」的面板（每一種：裝潢費、每週基礎營收、經營看哪一項基本功、附帶；開不了的灰掉並寫原因）；
 * 開了之後是種類與階段、店長（名冊或雇來的、換人）、這一週預估的營收（式子的每一項、四種結果的機率）、附帶、上一週的結果、在自己的店工作、結束營業。
 * 全部是引擎的（shopView、shopKinds、openShop、setManager、workShift、closeShop）；這裡只排版。
 */
const props = defineProps<{ base: string }>()
const e = useEngine()
const ui = useUi()
const v = computed(() => e.shop.view(props.base))
const cards = computed(() => kindCards(e.shop.kinds(props.base), e.shop.kindTable(), (id) => e.contentName('skill', id) ?? id))
const roster = computed(() => e.away.view().rows)
const confirmKind = ref<string | null>(null)
const confirmClose = ref(false)
const picking = ref(false)

async function run(p: Promise<ActOutcome>, fallback: string) {
  const r = await p
  const why = failText(r, fallback)
  if (why) ui.toast(why, 'warn')
  else ui.toast(ownReport(r)?.outcome.summary ?? '好了。')
  return why === null
}
async function open(kind: string) {
  if (await run(e.shop.open({ base: props.base, kind }), '現在開不了店。')) confirmKind.value = null
}
async function close() {
  if (await run(e.shop.close(props.base), '現在結束不了營業。')) confirmClose.value = false
}
async function manager(o: { npc?: string; hire?: boolean; clear?: boolean }) {
  if (await run(e.shop.setManager({ base: props.base, ...o }), '現在換不了店長。')) picking.value = false
}
const managerText = computed(() => {
  const m = v.value?.manager
  if (!m || m.kind === 'none') return '沒有店長'
  return m.kind === 'roster' ? `${m.name ?? m.npc}（名冊上的人）` : `雇來的店長（週薪 ${m.wage ?? 0}）`
})
</script>

<template>
  <div class="shop" data-side="shop">
    <template v-if="!v">
      <p class="h">開店<Hint title="開店">三級的住處，一樓可以裝潢成店面：付一次裝潢費，之後每週有營收進帳單。要有店長，或你自己每週在店裡待滿一班，店才會營業。裝潢費不退。</Hint></p>
      <div v-for="c in cards" :key="c.id" class="kind" :class="{ off: !c.ok }" :data-kind="c.id">
        <div class="kh"><b>{{ c.name }}</b><span v-if="c.awake" class="tag">只開清醒的場子</span></div>
        <div class="kv"><span>裝潢費</span><b><MoneyTag kind="acc" :amount="c.fitting" :size="12" /></b></div>
        <div class="kv"><span>每週基礎營收</span><b class="mono">{{ fmt(c.base) }}</b></div>
        <div class="kv"><span>經營看</span><b>{{ c.skills.join('、') || '—' }}</b></div>
        <small v-if="c.note" class="k">{{ c.note }}</small>
        <div v-if="!c.ok" class="why" data-kind-why>{{ c.why }}</div>
        <div v-if="confirmKind === c.id" class="confirm" v-reveal-ask data-open-confirm>
          <p>在這裡開{{ c.name }}：付裝潢費 {{ fmt(c.fitting) }}，不退。</p>
          <div class="go left"><button type="button" class="btn sm" @click="confirmKind = null">再想想</button><button data-sfx="confirm" type="button" class="btn sm pri" :data-open-yes="c.id" @click="open(c.id)">開店</button></div>
        </div>
        <ReasonButton data-sfx="confirm" v-else sm pri :reason="c.ok ? e.shop.openBlock({ base, kind: c.id }) : c.why" :data-open="c.id" @go="confirmKind = c.id">開店</ReasonButton>
      </div>
    </template>
    <template v-else>
      <div class="kh"><b data-shop-name>{{ v.name }}</b><span class="tag" data-shop-stage>第 {{ v.stage.index + 1 }} 階：{{ v.stage.name }}</span><span v-if="v.awake" class="tag">只開清醒的場子</span><span v-if="v.unlicensed" class="tag warn">沒有執照</span></div>
      <div class="stages" data-shop-stages>
        <div v-for="s in v.stage.stages.filter((x) => !x.hidden)" :key="s.number" class="st" :class="{ now: s.current, off: !s.reached }">
          <b>{{ s.number }}・{{ s.name }}</b>
          <small v-if="s.need && !s.reached">累計 {{ s.need.hours.have }}／{{ s.need.hours.need }} 小時<template v-if="s.need.extra !== null">・{{ s.need.extra ? '另外的條件 ✓' : '另外的條件 ○' }}</template></small>
        </div>
      </div>

      <p class="h">店長<Hint title="店長">名冊上的人擔任店長，就算被派出去了（對方處於忙碌狀態，無法召集）；也可以雇一個人（算在家務的一筆，領週薪）。沒有店長、你這一週也沒待滿一班，店就不營業。</Hint></p>
      <div class="kv"><span>現在</span><b data-manager>{{ managerText }}</b></div>
      <p v-if="v.manager.why" class="why">{{ v.manager.why }}</p>
      <div class="go left">
        <button type="button" class="btn sm" data-manager-toggle @click="picking = !picking">{{ picking ? '收起' : '換人' }}</button>
        <ReasonButton v-if="v.manager.kind !== 'none'" sm :reason="e.shop.managerBlock({ base, clear: true })" data-manager-clear @go="manager({ clear: true })">不要店長了</ReasonButton>
      </div>
      <div v-if="picking" class="pick" data-manager-pick>
        <div v-for="r in roster" :key="r.who" class="pr" :data-manager-npc="r.who"><span>{{ r.name }}</span><ReasonButton sm :reason="e.shop.managerBlock({ base, npc: r.who })" @go="manager({ npc: r.who })">當店長</ReasonButton></div>
        <div v-if="!roster.length" class="empty-note">名冊上沒有人。</div>
        <div class="pr"><span>雇一個</span><ReasonButton sm :reason="e.shop.managerBlock({ base, hire: true })" data-manager-hire @go="manager({ hire: true })">雇店長</ReasonButton></div>
      </div>

      <p class="h">這一週預估<Hint title="營收的式子">基礎營收 × 區倍率 × 經營結果，再加上你這一週待滿幾班的加成，扣掉營運費。預估照「成功」計算；實際結算在每週一，會擲一次經營的檢定。</Hint></p>
      <div class="kv" v-for="f in estimateRows(v)" :key="f.key" :data-est="f.key"><span>{{ f.label }}</span><b class="mono">{{ f.value }}</b></div>
      <div v-if="v.estimate.roll" class="odds" data-shop-odds>
        <span class="k">經營檢定 DC {{ v.estimate.roll.dc }}（加值 {{ v.estimate.roll.bonus >= 0 ? '+' : '' }}{{ v.estimate.roll.bonus }}）</span>
        <span v-for="d in DEGREES" :key="d" class="tag" :data-odds="d">{{ RESULT_NAME[d] }} {{ pctText(v.estimate.roll.chances[d]) }}・{{ fmt(v.estimate.by_degree[d].net) }}</span>
      </div>
      <p v-else class="why" data-shop-closed>這一週不營業：沒有店長，你也還沒待滿一班。</p>
      <div v-if="v.weekly.length" class="rw"><span class="k">每週附帶</span><span v-for="w in v.weekly" :key="w.id" class="tag" :class="{ off: w.skipped }" :data-weekly="w.id">{{ w.text ?? w.id }}<template v-if="w.chance < 1">（{{ pctText(w.chance) }}）</template></span></div>
      <p v-if="v.last" class="last" data-shop-last>上一週：{{ lastShopText(v.last) }}</p>

      <ShiftBox :base="base" />

      <div v-if="confirmClose" class="confirm" v-reveal-ask data-close-confirm>
        <p>結束營業：裝潢費不退，店長都放走。</p>
        <div class="go left"><button type="button" class="btn sm" @click="confirmClose = false">再想想</button><button type="button" class="btn sm pri" data-close-yes @click="close">結束營業</button></div>
      </div>
      <ReasonButton v-else sm :reason="v.can.close" data-close @go="confirmClose = true">結束營業</ReasonButton>
    </template>
  </div>
</template>

<style scoped>
.shop { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
.h { margin: var(--space-3) 0 0; display: flex; gap: var(--space-3); align-items: center; font-weight: 800; }
.kind { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-4); background: var(--bg-2); }
.kind.off { opacity: .75; }
.kh { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.kv { display: flex; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); }
.kv span { color: var(--ink-3); }
.why { font-size: var(--fs-xs); color: var(--warn); font-weight: 700; }
.confirm { display: grid; gap: var(--space-3); padding: var(--space-3); box-shadow: inset 0 0 0 2px var(--warn); font-size: var(--fs-sm); }
.confirm p { margin: 0; }
.go.left { justify-content: flex-start; flex-wrap: wrap; }
.stages { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: var(--space-2); }
.st { padding: var(--space-3) var(--space-3); background: var(--bg-2); display: grid; gap: var(--space-1); font-size: var(--fs-sm); }
.st.now { box-shadow: inset 0 0 0 2px var(--a); }
.st.off { opacity: .8; }
.st small { color: var(--ink-3); font-size: var(--fs-fine); }
.pick { display: grid; gap: var(--space-2); }
.pr { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); }
.odds, .rw { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; font-size: var(--fs-sm); }
.tag.off { opacity: .5; text-decoration: line-through; }
.last { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
</style>
