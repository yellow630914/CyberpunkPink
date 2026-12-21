<script setup lang="ts">
import { bagEntries, withOtherKinds, withoutGradeMark } from '../lib/gearView'
import { wearerNames } from '../lib/wearers'
import { brandName } from '../lib/displayName'
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import GradeBadge from '../components/GradeBadge.vue'
import Tabs from '../components/Tabs.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { cargoText, className, effectText, mechCarryText, ownedState, traitLines } from '../lib/vehicleView'
import type { Grade } from '../data/types'

/**
 * 車店與車庫（對話框，ITEMS 14.3 節、CRAFTING 15.6 節；M7 裁決）：全部走引擎 features/vehicles。只編排：
 * 買、賣、改裝的價、賣回價、修理費、一趟的分鐘數、後車廂「n／上限 種」、掩體耐久、灰掉的原因都是 vehiclesView 與各動作的 xxxBlock 給的，畫面不算、不擲。
 * 兩個分頁：車店（站在車店才有；二手車行只是另一家店）、車庫與機甲（任何地方都能打開：選一台開、看後車廂、放進去與拿出來、修理、改裝）。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; place?: string; tab?: 'shop' | 'mine' }>()
const e = useEngine()
const ui = useUi()
const cur = ref<'shop' | 'mine'>(props.tab ?? 'shop')
const tabs = [{ id: 'shop', label: '車店' }, { id: 'mine', label: '車庫與機甲' }]
const view = computed(() => e.vehicles.view())
const shop = computed(() => view.value.shop)
const owned = computed(() => view.value.owned)
const slots = computed(() => e.vehicles.modSlots())

/** 做一件事：被擋下與成功的句子都是引擎的 */
function say(r: { why: string | null; lines: string[] }) {
  if (r.why) ui.toast(r.why, 'warn')
  else if (r.lines[0]) ui.toast(r.lines[0])
}

// ---- 車店 ----
/** 改裝要裝在哪一台：每個改裝各自選一台（預設現在開的那一台，沒有就第一台） */
const target = ref<Record<string, string>>({})
const targetOf = (modId: string): string => target.value[modId] ?? view.value.active ?? owned.value[0]?.uid ?? ''

// ---- 車庫與機甲 ----
const open = ref<string | null>(null)
const stash = computed(() => (open.value ? e.vehicles.stash(open.value) ?? [] : []))
// 背包的清單和背包畫面同一個來源（bagEntries：構裝、設計圖、零件都顯示名字，不露代號；SKIN 不列）；
// 夥伴穿著、帶著的（整疊或其中幾件）不列：那是他們的東西，不能放進我的後車廂（0ku-1）
const look = withOtherKinds(e.gear.look, e.contentName, e.deck.construct)
const wearers = computed(() => wearerNames({ roster: e.people.roster, dress: e.gear.dress }))
const bag = computed(() => bagEntries(look, e.gear.inventory())
  .map((x) => ({ ...x, qty: x.qty - (x.what !== null ? (wearers.value.get(x.what)?.length ?? 0) : 0) }))
  .filter((x) => x.qty > 0)
  .map((x, i) => ({ ...x, rowKey: `${x.key}#${i}` })))
const stackOf = (s: { data?: Record<string, unknown> }): string | undefined => (typeof s.data?.uid === 'string' ? s.data.uid : undefined)
const putReq = (uid: string, s: { id: string; data?: Record<string, unknown> }, qty: number) => ({ uid, put: { item: s.id, ...(stackOf(s) ? { stack: stackOf(s) } : {}), qty } })
const openOwned = computed(() => owned.value.find((o) => o.uid === open.value) ?? null)
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="車店與車庫" :sub="place ?? '買車、改裝、修理與後車廂'" size="lg">
    <template #header>
      <Hint title="載具">自己的車：城市地圖的「自己開車」不用付錢，時間看車（每台一趟幾分鐘，改裝後會變）。後車廂是一個臨時的倉庫，以「種」計算。在戰鬥裡，車是叫來的掩體（編隊），耐久依車而定；打爛了要先修好，才能開、才叫得來。價錢、賣回價、修理費，以及變灰的原因，都由遊戲計算並顯示。</Hint>
      <button type="button" class="btn sm" @click="ui.open('mech')">機甲整備</button>
    </template>
    <Tabs v-model="cur" :tabs="tabs" />

    <div v-if="cur === 'shop'" data-tab="shop">
      <div v-if="!shop" class="empty-note" data-need-shop>要在車店。</div>
      <template v-else>
        <div class="grid2 cards">
          <article v-for="v in shop.vehicles" :key="v.id" class="panel cut pad veh" :data-vehicle="v.id">
            <div class="vh"><GradeBadge :grade="(v.grade as Grade)" /><b class="t-card">{{ withoutGradeMark(v.name, v.grade) }}</b><span class="tag">{{ brandName(v.brand) }}</span><span class="tag">{{ className(v.class) }}</span></div>
            <p v-for="(t, i) in traitLines(v.traits)" :key="i" class="t-fine">{{ t }}</p>
            <div class="grid2" style="--col-min: 130px">
              <div v-if="v.seats" class="kv"><span>座位</span><b>{{ v.seats }}</b></div>
              <div class="kv"><span>後車廂</span><b>{{ v.cargo }} 種</b></div>
              <div class="kv"><span>掩體耐久</span><b>{{ v.cover_hp }}</b></div>
              <div class="kv"><span>一趟</span><b>{{ v.trip_min }} 分鐘</b></div>
              <div class="kv"><span>機甲</span><b>{{ mechCarryText(v.mech_carry) }}</b></div>
            </div>
            <div class="go">
              <ReasonButton data-sfx="confirm" sm pri :reason="v.why" :data-buy="v.id" @go="say(e.vehicles.buy(v.id))">買 <MoneyTag kind="acc" :amount="v.price" :size="12" /></ReasonButton>
            </div>
          </article>
        </div>

        <template v-if="shop.mods.length">
          <p class="h" style="margin-top: var(--space-5)">改裝<Hint>每台車最多 {{ slots }} 個改裝，不能重複。裝上與拆掉都要在車店；折扣與價錢由遊戲計算。</Hint></p>
          <div class="grid2">
            <div v-for="m in shop.mods" :key="m.id" class="lrow mod" :data-mod="m.id">
              <span class="grow"><b>{{ m.name }}</b><small>{{ effectText(m.effect) }}<template v-if="m.desc">・{{ m.desc }}</template></small></span>
              <span v-if="m.discounted" class="tag hot" data-discount>折扣價</span>
              <MoneyTag kind="acc" :amount="m.price" :size="12" />
              <template v-if="owned.length">
                <label class="sr-only" :for="`mt-${m.id}`">裝在哪一台</label>
                <select :id="`mt-${m.id}`" class="inp" :value="targetOf(m.id)" @change="target[m.id] = ($event.target as HTMLSelectElement).value">
                  <option v-for="o in owned" :key="o.uid" :value="o.uid">{{ o.name }}</option>
                </select>
                <ReasonButton data-sfx="confirm" sm pri :reason="e.vehicles.modBlock({ uid: targetOf(m.id), add: m.id })" :data-mod-add="m.id" @go="say(e.vehicles.mod({ uid: targetOf(m.id), add: m.id }))">裝上</ReasonButton>
              </template>
            </div>
          </div>
        </template>

        <template v-if="owned.length">
          <p class="h" style="margin-top: var(--space-5)">賣車</p>
          <div class="grid2">
            <div v-for="o in owned" :key="o.uid" class="lrow" :data-sell-row="o.uid">
              <span class="grow"><b>{{ o.name }}</b><small v-if="ownedState(o)">{{ ownedState(o) }}</small></span>
              <ReasonButton sm :reason="o.sell.why" :data-sell="o.uid" @go="say(e.vehicles.sell(o.uid))">賣掉 <MoneyTag kind="acc" :amount="o.sell.price" :size="12" /></ReasonButton>
            </div>
          </div>
        </template>
      </template>
    </div>

    <div v-else data-tab="mine">
      <div v-if="!owned.length" class="empty-note" data-no-car>還沒有車。城市地圖的「自己開車」要有車才能用。</div>
      <div class="cards1">
        <article v-for="o in owned" :key="o.uid" class="panel cut pad veh" :data-car="o.uid" :class="{ wrecked: o.wrecked }">
          <div class="vh">
            <GradeBadge v-if="o.grade" :grade="(o.grade as Grade)" /><b class="t-card">{{ withoutGradeMark(o.name, o.grade) }}</b>
            <span v-if="o.class" class="tag">{{ className(o.class) }}</span>
            <span v-if="view.active === o.uid" class="tag hot" data-active>現在開的</span>
            <span v-if="ownedState(o)" class="tag warn" data-state>{{ ownedState(o) }}</span>
          </div>
          <div class="grid2" style="--col-min: 130px">
            <div class="kv"><span>一趟</span><b data-trip>{{ o.trip === null ? '—' : `${o.trip} 分鐘` }}</b></div>
            <div class="kv"><span>後車廂</span><b data-cargo>{{ cargoText(o.cargo) }}</b></div>
            <div class="kv"><span>掩體耐久</span><b data-cover>{{ o.cover === null ? '—' : o.cover }}</b></div>
            <div class="kv"><span>機甲</span><b>{{ mechCarryText(o.mech_carry) }}</b></div>
            <div class="kv"><span>改裝</span><b data-mods-count>{{ o.mods.length }}／{{ slots }}</b></div>
          </div>
          <div v-if="o.mods.length" class="mods">
            <span v-for="m in o.mods" :key="m.id" class="tag" :data-mod-has="m.id">{{ m.name }}<small v-if="m.missing">（資料不見了）</small>
              <ReasonButton sm :reason="e.vehicles.modBlock({ uid: o.uid, remove: m.id })" :data-mod-remove="m.id" @go="say(e.vehicles.mod({ uid: o.uid, remove: m.id }))">拆掉</ReasonButton>
            </span>
          </div>
          <div class="go">
            <ReasonButton v-if="view.active !== o.uid" sm pri :reason="e.vehicles.pickBlock(o.uid)" :data-pick="o.uid" @go="say(e.vehicles.pick(o.uid))">選這台開</ReasonButton>
            <ReasonButton v-if="o.wrecked" sm pri :reason="o.repair.why" :data-repair="o.uid" @go="say(e.vehicles.repair(o.uid))">修理（<MoneyTag kind="acc" :amount="o.repair.price" :size="12" />）</ReasonButton>
            <button type="button" class="btn sm" :data-stash-open="o.uid" :aria-expanded="open === o.uid" @click="open = open === o.uid ? null : o.uid">後車廂</button>
          </div>
        </article>
      </div>

      <section v-if="openOwned" class="panel cut pad stash" data-stash-panel>
        <p class="h">{{ openOwned.name }}的後車廂 <small>{{ cargoText(openOwned.cargo) }}</small></p>
        <p v-if="openOwned.missing" class="t-fine">這台車的資料不見了，只能拿東西出來。</p>
        <div class="cols">
          <div v-if="!openOwned.missing" class="col" data-stash-bag>
            <p class="k">背包</p>
            <div v-for="s in bag" :key="s.rowKey" class="it">
              <span class="nm">{{ s.name }} ×{{ s.qty }}</span>
              <ReasonButton sm :reason="e.vehicles.stashBlock(putReq(openOwned.uid, s.stack, 1))" :data-put="s.stack.id" @go="say(e.vehicles.stashDo(putReq(openOwned.uid, s.stack, 1)))">放 1</ReasonButton>
              <ReasonButton v-if="s.qty > 1" sm :reason="e.vehicles.stashBlock(putReq(openOwned.uid, s.stack, s.qty))" :data-put-all="s.stack.id" @go="say(e.vehicles.stashDo(putReq(openOwned.uid, s.stack, s.qty)))">全放</ReasonButton>
            </div>
            <div v-if="!bag.length" class="empty-note">背包是空的。</div>
          </div>
          <div class="col" data-stash-box>
            <p class="k">後車廂</p>
            <div v-for="s in stash" :key="s.key" class="it">
              <span class="nm">{{ s.name }} ×{{ s.qty }}</span>
              <ReasonButton sm :reason="e.vehicles.stashBlock({ uid: openOwned.uid, take: { key: s.key, qty: 1 } })" :data-take="s.key" @go="say(e.vehicles.stashDo({ uid: openOwned.uid, take: { key: s.key, qty: 1 } }))">拿 1</ReasonButton>
              <ReasonButton v-if="s.qty > 1" sm :reason="e.vehicles.stashBlock({ uid: openOwned.uid, take: { key: s.key, qty: s.qty } })" @go="say(e.vehicles.stashDo({ uid: openOwned.uid, take: { key: s.key, qty: s.qty } }))">全拿</ReasonButton>
            </div>
            <div v-if="!stash.length" class="empty-note">空的。</div>
          </div>
        </div>
      </section>
    </div>
  </Dialog>
</template>

<style scoped>
.veh { display: grid; gap: var(--space-3); align-content: start; }
.veh.wrecked { box-shadow: inset 0 0 0 2px var(--warn); }
.vh { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.veh .go { margin-top: 0; display: flex; gap: var(--space-3); flex-wrap: wrap; }
.cards1 { display: grid; gap: var(--space-3); margin-top: var(--space-3); }
.mods { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.mods .tag { display: inline-flex; align-items: center; gap: var(--space-2); }
.mod { flex-wrap: wrap; }
.mod .inp { max-width: 160px; }
.stash { margin-top: var(--space-4); display: grid; gap: var(--space-3); }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.col { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.it { display: flex; gap: var(--space-2); align-items: center; background: var(--bg-2); padding: var(--space-2) var(--space-3); font-size: var(--fs-sm); flex-wrap: wrap; }
.it .nm { flex: 1; min-width: 80px; }
.k { margin: 0; font-weight: 800; color: var(--ink-2); font-size: var(--fs-sm); }
@media (max-width: 560px) { .cols { grid-template-columns: 1fr; } }
</style>
