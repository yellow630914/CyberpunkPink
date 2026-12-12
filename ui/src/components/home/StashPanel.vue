<script setup lang="ts">
import { computed, ref } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { wearerNames } from '../../lib/wearers'
import DepotPanel from './DepotPanel.vue'
import { bagEntries, withOtherKinds } from '../../lib/gearView'
import ItemInfo from '../ItemInfo.vue'

/**
 * 打開箱子（UI 第 12 節）的小面板：左邊背包、右邊這個箱子；放進去與拿出來各是一個動作，滿了、離得太遠的原因是引擎的（stashView、stashPutBlock、stashTake）。
 * 保險箱多一列現金晶片的存取。容量以「種」算。
 */
defineProps<{ base: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const e = useEngine()
const ui = useUi()
const view = computed(() => e.home.stash())
/** 背包那一欄：名字照背包畫面的（設計圖、零件、構裝都有名字，不露代號；SKIN 收在內海分頁，不能放箱子，不列；0i7） */
const look = withOtherKinds(e.gear.look, e.contentName, e.deck.construct)
const bag = computed(() => bagEntries(look, e.gear.inventory()).map((x) => ({ ...x.stack, label: x.name })))
const pick = ref<string>('')
const box = computed(() => view.value?.boxes.find((b) => b.id === pick.value) ?? view.value?.boxes.find((b) => b.reachable) ?? view.value?.boxes[0] ?? null)
const amount = ref(0)
const depot = computed(() => e.home.depot())
const depotOpen = ref(false)
/** 穿著、戴著、帶著這件的人（引擎的穿著紀錄）：存不進去，先脫下來（原因是引擎 stashPutBlock 的） */
const wearers = computed(() => wearerNames({ roster: e.people.roster, dress: e.gear.dress }))
/** 主角自己穿著、帶著的東西（引擎的 gear.dress，沒給 actor 是主角）：uid 或物品 id */
const selfWorn = computed(() => {
  const d = e.gear.dress()
  return new Set<string>([...(d?.slots ?? []).map((x) => x.item), ...(d?.carry ?? []).map((c) => c.item)].filter((x): x is string => typeof x === 'string' && x !== ''))
})
/** 穿著中的標示：自己穿的寫「穿著中」，夥伴穿的寫「穿著中（名字）」；沒人穿是空陣列 */
const wornBy = (s: { id: string; data?: Record<string, unknown> }): string[] => {
  const ref = typeof s.data?.uid === 'string' ? s.data.uid : s.id
  return [...(selfWorn.value.has(ref) ? ['你'] : []), ...(wearers.value.get(ref) ?? [])]
}
const stackOf = (s: { data?: Record<string, unknown> }): string | undefined => (typeof s.data?.uid === 'string' ? s.data.uid : undefined)
async function run(p: Promise<{ status: string; reason?: string }>) {
  const r = await p
  const why = failText(r, '現在存取不了。')
  if (why) ui.toast(why, 'warn')
}
const putReq = (s: { id: string; qty: number; data?: Record<string, unknown> }, qty: number) => ({ box: box.value!.id, item: s.id, qty, ...(stackOf(s) ? { stack: stackOf(s) } : {}) })
</script>

<template>
  <section class="panel cut pad stash" data-stash-panel>
    <div class="top"><p class="h">箱子</p><button type="button" class="btn sm" data-stash-close @click="emit('close')">關上</button></div>
    <div v-if="!view || !view.boxes.length" class="empty-note">這一處沒有可以放東西的地方。</div>
    <template v-else>
      <div class="tabs">
        <button v-for="b in view.boxes" :key="b.id" type="button" class="bx" :class="{ on: box?.id === b.id, 'is-unavailable': !b.reachable }" :data-box="b.id" @click="pick = b.id">{{ b.name }} <small>{{ b.used }}／{{ b.capacity }} 種</small></button>
      </div>
      <div v-if="box" class="cols">
        <div class="col" data-stash-bag>
          <p class="k">背包</p>
          <div v-for="(s, i) in bag" :key="s.id + (stackOf(s) ?? '') + i" class="it">
            <span class="nm">{{ s.label }} ×{{ s.qty }}<small v-if="wornBy(s).length" class="worn" data-stash-worn>穿著中<template v-if="wornBy(s).some((n) => n !== '你')">（{{ wornBy(s).join('、') }}）</template></small></span>
            <ReasonButton sm :reason="e.home.stashPutBlock({ box: box.id, item: s.id, qty: 1, ...(stackOf(s) ? { stack: stackOf(s) } : {}) })" :data-put="s.id" @go="run(e.home.stashPut(putReq(s, 1)))">放 1</ReasonButton>
            <ReasonButton v-if="s.qty > 1" sm :reason="e.home.stashPutBlock(putReq(s, s.qty))" :data-put-all="s.id" @go="run(e.home.stashPut(putReq(s, s.qty)))">全放</ReasonButton>
            <ItemInfo class="sinfo" :id="s.id" fold data-stash-info />
          </div>
          <div v-if="!bag.length" class="empty-note">背包是空的。</div>
        </div>
        <div class="col" data-stash-box>
          <p class="k">{{ box.name }}<template v-if="!box.reachable">（離得太遠，先走到旁邊）</template></p>
          <div v-for="s in box.stacks" :key="s.key" class="it">
            <span class="nm">{{ s.name }} ×{{ s.qty }}</span>
            <button type="button" class="btn sm" :data-take="s.item" @click="run(e.home.stashTake({ box: box.id, item: s.item, key: s.key, qty: 1 }))">拿 1</button>
            <button v-if="s.qty > 1" type="button" class="btn sm" @click="run(e.home.stashTake({ box: box.id, item: s.item, key: s.key, qty: s.qty }))">全拿</button>
            <ItemInfo class="sinfo" :id="s.item" fold data-stash-info />
          </div>
          <div v-if="!box.stacks.length" class="empty-note">空的。</div>
        </div>
      </div>
      <div v-if="view.has_safe" class="cash" data-stash-cash>
        <span class="k">保險箱的現金晶片 {{ view.safe_cash }}</span>
        <label class="sr-only" for="stash-cash">金額</label>
        <input id="stash-cash" v-model.number="amount" type="number" min="0" class="num" />
        <button type="button" class="btn sm" @click="run(e.home.stashCash({ amount: Math.abs(amount) }))">存入</button>
        <button type="button" class="btn sm" @click="run(e.home.stashCash({ amount: -Math.abs(amount) }))">取出</button>
      </div>
    </template>
    <div v-if="!depot.empty && box" class="depot-line" data-stash-depot>
      <button type="button" class="btn sm" data-depot-open :aria-expanded="depotOpen" @click="depotOpen = !depotOpen">寄放處：家具 {{ depot.counts.furniture }} 件、東西 {{ depot.counts.kinds }} 種</button>
      <DepotPanel v-if="depotOpen" :into="box.id" @close="depotOpen = false" />
    </div>
  </section>
</template>

<style scoped>
.top { display: flex; justify-content: space-between; align-items: center; }
.tabs { display: flex; gap: var(--space-2); flex-wrap: wrap; margin-bottom: var(--space-3); }
.bx { border: 0; padding: var(--space-2) var(--space-4); background: var(--bg-2); color: var(--ink-2); font-weight: 800; font-size: var(--fs-sm); cursor: pointer; }
.bx.on { background: var(--a); color: var(--on-a); }
.bx small { font-size: var(--fs-fine); }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr)); gap: var(--space-3); }
.col { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.it { display: flex; gap: var(--space-2); align-items: center; background: var(--bg-2); padding: var(--space-2) var(--space-3); font-size: var(--fs-sm); flex-wrap: wrap; }
.it .sinfo { flex-basis: 100%; }
.it .nm { flex: 1; min-width: 80px; overflow-wrap: anywhere; }
.worn { display: block; color: var(--warn); font-size: var(--fs-fine); }
.cash { display: flex; gap: var(--space-3); align-items: center; margin-top: var(--space-3); flex-wrap: wrap; }
.num { width: 90px; font: 800 var(--fs-sm) var(--mono); padding: var(--space-2) var(--space-3); background: var(--bg-term); border: 0; box-shadow: inset 0 0 0 2px var(--line-2); color: var(--ink); }
</style>
