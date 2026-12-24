<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine, type ActOutcome } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { POOL_NAME, failText, moneyKind, rentPoolOf } from '../../lib/lifeView'
import { fmt } from '../../lib/price'
import { leftText } from '../../lib/homeView'

/**
 * 住處（UI 第 12 節）：家加最多兩處安全屋，每一處一列：地點、等級、隱蔽、週租與付哪種錢（買斷的寫管理費）、欠繳與鎖；
 * 去那裡（只提示怎麼走）、設成家（搬家）、退租、補繳、買斷與賣回、改裝五種、租新的住處。名字、錢、工期、原因全是引擎的（homeView、listings、…Block）。
 */
const e = useEngine()
const ui = useUi()
const bases = computed(() => e.home.bases())
const listings = computed(() => e.home.listings().filter((l) => !l.taken))
const mods = computed(() => e.home.mods())
const preview = computed(() => e.bills.preview())
/** 週租實際付哪一種（帳單那一項）；b.pool 是押金付的那一種 */
const rentKind = (b: { id: string; home: boolean; pool: 'cred' | 'cash' }) => moneyKind(rentPoolOf(preview.value, b.home ? 'rent' : `rent:${b.id}`, b.pool))
const safes = computed(() => bases.value.filter((b) => !b.home))
/** 花大錢的（買斷、加裝）先問一次：正在問的是哪一列；做了別的事就收起來 */
const asking = ref<string | null>(null)
async function run(p: Promise<ActOutcome>, fallback: string) {
  asking.value = null
  const r = await p
  const why = failText(r, fallback)
  if (why) ui.toast(why, 'warn')
  else ui.toast(lastReport(r)?.outcome.summary ?? '好了。')
}
function goThere(b: { name: string; districtName: string; blockName: string; facility?: string }) {
  ui.toast(`${b.name}在${b.districtName}・${b.blockName}：走到那裡的住處設施上，「這裡」會列出「進${b.name}」。`)
}
</script>

<template>
  <div class="ppl" data-side="place">
    <p class="h">家與安全屋<Hint title="住處">一個人可以有一個家和最多兩處安全屋。家是同居、訪客、居家事件發生的地方；安全屋只能用來睡覺、存東西、躲藏。每一處都要付房租；退租時退還押金。搬家時，家具與箱子裡的東西會跟著搬走，擺不下的放進待擺放。</Hint></p>
    <div v-for="b in bases" :key="b.id" class="res" :class="{ on: b.home }" :data-base="b.id">
      <div class="rh"><b>{{ b.name }}</b><span class="k">{{ b.home ? '家' : '安全屋' }}・{{ b.districtName }}・{{ b.blockName }}・{{ b.level }}→{{ b.max_level }} 級・隱蔽 {{ b.conceal }}</span></div>
      <small class="t-fine">{{ b.owned ? '管理費' : '週租' }} <MoneyTag :kind="rentKind(b)" :amount="b.charge" :size="11" />（{{ b.pay === 'cash' ? '只收現金' : b.pay === 'favor' ? '人情' : b.pay === 'either' ? '帳戶或現金' : '帳戶' }}）<template v-if="b.deposit">・押金 {{ fmt(b.deposit) }}（{{ POOL_NAME[b.pool] }}）</template><template v-if="!b.has_layout">・這一級還沒有畫地圖</template></small>
      <div v-if="b.mods.length" class="chips"><span v-for="m in b.mods" :key="m.id" class="tag">{{ m.name }} ✓</span></div>
      <div v-if="b.construction" class="warn-t" data-construction>施工中：{{ b.construction.label }}，還剩 {{ leftText(b.construction.left_minutes) }}。</div>
      <div v-if="b.arrears > 0" class="warn-t" data-arrears>欠繳 {{ b.arrears }} 週（共 {{ fmt(e.home.arrearsOwed(b.id)) }}），欠到 {{ b.lock_weeks }} 週門鎖會被換掉。</div>
      <div v-if="b.locked" class="blocking" data-locked>{{ b.name }}的門鎖被換掉了，欠的房租付清才開。</div>
      <div class="go left">
        <ReasonButton v-if="b.arrears > 0 || b.locked" sm pri :reason="e.home.payArrearsBlock(b.id)" :data-pay-arrears="b.id" @go="run(e.home.payArrears(b.id), '現在補繳不了。')">補繳</ReasonButton>
        <button v-if="!b.home" type="button" class="btn sm" :data-goto="b.id" @click="goThere(b)">去那裡</button>
        <ReasonButton v-if="!b.home" sm :reason="e.home.setMainBlock(b.id)" :data-set-main="b.id" @go="run(e.home.setMain(b.id), '現在搬不了。')">設成家（自己搬）</ReasonButton>
        <ReasonButton v-if="!b.home" sm :reason="e.home.setMainBlock(b.id, true)" :data-set-main-hire="b.id" @go="run(e.home.setMain(b.id, true), '現在搬不了。')">請人搬<template v-if="b.move_count > 0">（{{ b.move_count }} 件，每件 {{ b.move_each }}，共 {{ b.move_total }}）</template></ReasonButton>
        <template v-if="b.buy_price !== null && !b.owned"><template v-if="asking === `buy:${b.id}`"><span class="warn-t" data-buy-ask>買下來要花 {{ fmt(b.buy_price) }}。確定嗎？</span><button type="button" class="btn sm pri" data-buy-confirm v-reveal-ask @click="run(e.home.buy(b.id), '現在買不了。')">確定</button><button type="button" class="btn sm" @click="asking = null">取消</button></template><ReasonButton v-else sm :reason="e.home.buyBlock(b.id)" :data-buy="b.id" @go="asking = `buy:${b.id}`">買斷 <MoneyTag kind="acc" :amount="b.buy_price" :size="11" /></ReasonButton></template>
        <ReasonButton v-if="b.owned" sm :reason="e.home.sellBlock(b.id)" :data-sell="b.id" @go="run(e.home.sell(b.id), '現在賣不了。')">賣回</ReasonButton>
        <ReasonButton sm :reason="e.home.leaveBlock(b.id)" :data-leave="b.id" @go="run(e.home.leave(b.id), '現在退不了租。')">退租</ReasonButton>
      </div>
      <div v-if="b.home && mods.length" class="mods" data-mods>
        <span class="k">改裝<Hint title="改裝">改裝需要工期，蓋好之前不算數。同一處同時只能有一件在施工。</Hint></span>
        <div v-for="m in mods" :key="m.id" class="mod" :data-mod="m.id">
          <b>{{ m.name }}</b>
          <small><MoneyTag kind="acc" :amount="m.cost" :size="11" />・{{ m.days }} 天</small>
          <span v-if="b.mods.some((x) => x.id === m.id)" class="tag" data-mod-done>已經有了</span>
          <div v-else-if="asking === `mod:${b.id}:${m.id}`" class="ask-row" v-reveal-ask><span class="warn-t" data-mod-ask>要花 {{ fmt(m.cost) }}，工期 {{ m.days }} 天。確定嗎？</span><button type="button" class="btn sm pri" data-mod-confirm @click="run(e.home.addMod(b.id, m.id), '現在改裝不了。')">確定</button><button type="button" class="btn sm" @click="asking = null">取消</button></div>
          <ReasonButton v-else sm :reason="e.home.addModBlock(b.id, m.id)" :data-add-mod="m.id" @go="asking = `mod:${b.id}:${m.id}`">加裝</ReasonButton>
        </div>
      </div>
    </div>
    <p class="h" style="margin-top: var(--space-4)">安全屋 {{ safes.length }}／2</p>
    <div v-if="!safes.length" class="empty-note">沒有安全屋。</div>

    <p class="h" style="margin-top: var(--space-4)">租新的住處</p>
    <div v-for="l in listings" :key="l.id" class="res" :class="{ 'is-unavailable': !!l.reason }" :data-listing="l.id">
      <div class="rh"><b>{{ l.name }}</b><span class="k">{{ l.districtName }}・{{ l.blockName }}<template v-if="l.facility" data-facility>・{{ e.placeName({ district: l.district, block: l.block, facility: l.facility }).split(' · ').pop() }}</template>・{{ l.level }}→{{ l.max_level }} 級・隱蔽 {{ l.conceal }}</span></div>
      <small class="t-fine">週租 {{ fmt(l.rent) }}（收{{ l.pools.map((p) => POOL_NAME[p]).join('、') }}）・押金 {{ fmt(l.deposit) }}<template v-if="l.buy !== null">・買斷 {{ fmt(l.buy) }}</template></small>
      <div class="go left"><ReasonButton sm :reason="l.reason" :data-rent-btn="l.id" @go="run(e.home.rent(l.id), '現在租不了。')">租</ReasonButton></div>
    </div>
    <div v-if="!listings.length" class="empty-note">沒有可以租的地方。</div>
  </div>
</template>

<style scoped>
.ppl { margin-top: var(--space-4); }
.res { padding: var(--space-3) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-3); display: grid; gap: var(--space-2); }
.res.on { box-shadow: inset 3px 0 0 var(--a); }
.res .rh { display: flex; justify-content: space-between; gap: var(--space-3); flex-wrap: wrap; }
.go.left { justify-content: flex-start; flex-wrap: wrap; }
.chips { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.warn-t { color: var(--warn); font-size: var(--fs-sm); }
.mods { display: grid; gap: var(--space-2); margin-top: var(--space-2); }
.mod { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: var(--space-3); align-items: center; padding: var(--space-2) var(--space-3); background: var(--bg-1); font-size: var(--fs-sm); }
/* 就地詢問自己占一整列：一句話加兩顆鈕塞不進三欄，按鈕會疊在一起（r53 B7） */
.ask-row { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: var(--space-3); }
.mod small { color: var(--ink-3); font-size: var(--fs-fine); display: inline-flex; gap: var(--space-2); align-items: center; }
@media (max-width: 560px) { .mod { grid-template-columns: 1fr auto; } .mod small { grid-column: 1 / -1; order: 3; } .ask-row { order: 4; } }
</style>
