<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import DistrictStateTags from '../components/DistrictStateTags.vue'
import ShopBlack from '../components/shop/ShopBlack.vue'
import SplitView from '../components/SplitView.vue'
import ShopLaunder from '../components/shop/ShopLaunder.vue'
import ItemSlot from '../components/ItemSlot.vue'
import ItemInfo from '../components/ItemInfo.vue'
import GradeBadge from '../components/GradeBadge.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import type { Quote } from '@engine/src/features/trade'
import { ownReport, useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { fmt, routesLine } from '../lib/price'
import { partTypeName } from '@engine/src'
import { gradeOfId, legalName, withOtherKinds, withoutGradeMark } from '../lib/gearView'
import { nameWithAlias } from '../lib/toyView'
import { itemName } from '../lib/afterBattleView'
import { DEGREE_NAME, POOL_NAME, addRow, failText, moneyKind, removeRow, rowKey, rowProblems, sellAmountInCart, sellQuoteInCart, shopSlotOf, stepLine, toCart, type CartRow, type Pool } from '../lib/lifeView'

/**
 * 商店（UI.md 3.8 節、TRADE 第 3 節）：抬頭、買／賣兩個分頁、右邊是購物車（買賣一起結）、價格拆解、付款方式、殺價。
 * 價錢、拆解的每一步、選不了的原因、合計、能不能結帳、殺價的結果全是引擎的（stores/engine.ts 的 trade）；這裡只放進車、換付款方式、送出。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; shopId: string }>()
const e = useEngine()
const ui = useUi()
const look = withOtherKinds(e.gear.look, e.contentName, e.deck.program)

const view = computed(() => e.trade.view(props.shopId))
const lock = computed(() => e.trade.lock())
/** 優惠的折數：便宜 off%（0～20）就是打（100−off）÷10 折，例：15 → 8.5 折（0gg：以前寫成「打 85 折」）；off 是 0 的優惠不寫折數 */
const dealFold = (off: number): string => String((100 - off) / 10)
/** 引擎給的折扣（小數）的顯示：整數百分比 */
const discountPct = computed(() => Math.round((view.value?.discount.total ?? 0) * 100))
const tab = ref('buy')
const rows = ref<CartRow[]>([])
const focus = ref<{ mode: 'buy' | 'sell'; item: string; uid?: string; deal?: boolean } | null>(null)
const method = ref('haggle')

/** 付款：預設用收的那一種（先現金再帳戶）；兩種都不收的店（被趕出來）先停在現金 */
const pay = ref<Pool>('cash')
watch(view, (v) => { if (v && v.pay[pay.value] !== null && v.pay[pay.value === 'cash' ? 'cred' : 'cash'] === null) pay.value = pay.value === 'cash' ? 'cred' : 'cash' }, { immediate: true })

/** 月台市付人情：用掉幾個小人情、幾個中人情（面額與夠不夠是引擎的；M7-economy-gaps） */
const favorOn = ref(false)
const favSmall = ref(0)
const favMid = ref(0)
const cartPay = computed(() => (favorOn.value && view.value?.platform ? 'favor' as const : pay.value))
const cartOfRows = (list: CartRow[]): ReturnType<typeof toCart> => toCart(list, cartPay.value, { small: favSmall.value, mid: favMid.value })
/**
 * 車裡每一行各問一次引擎（單獨一行的結帳計畫）：這一行現在買不了（例：登記類不收現金晶片、要用帳戶），原因是引擎的第一條 problem（0lm-a）。
 * 只擋那一行：其餘的行照常算價、照常結帳；店關了、被鎖、付人情（人情面額要整車一起算）時不分行，照整車算。
 */
const rowWhys = computed(() => {
  const v = view.value
  if (!v || lock.value || v.closed || cartPay.value === 'favor') return new Map<string, string>()
  return rowProblems(rows.value, (r) => e.trade.plan(props.shopId, cartOfRows([r])).problems[0])
})
const okRows = computed(() => rows.value.filter((r) => !rowWhys.value.has(rowKey(r))))
const plan = computed(() => (view.value && okRows.value.length ? e.trade.plan(props.shopId, cartOfRows(okRows.value)) : null))
/** 進店背景填一次今天的優惠（AI 的；不等它，填好之後 view.deals 自己出現） */
watch(() => props.shopId, (id) => { void e.trade.fillDeals(id) }, { immediate: true })
const launderSite = computed(() => e.trade.launderSite(props.shopId))
/** 洗錢攤沒貨可買、也沒有玩家能賣給它的東西時，只剩洗錢（上面不放一間空商店；0gr-6）。貨、優惠、能賣的東西是引擎的 shopView 說了算 */
const launderOnly = computed(() => !!launderSite.value && !!view.value && view.value.shelf.length === 0 && view.value.deals.length === 0 && view.value.sell.length === 0)
/** 只收不賣的店（當舖）：店種沒有賣的類別、貨架與優惠也是空的；一進店就停在「賣」（fix-long T2-26） */
const buysOnly = computed(() => {
  const v = view.value
  if (!v || v.shelf.length || v.deals.length) return false
  const t = e.creation.entryOf('shop_type', v.shop.type) as { catalog?: string[]; buys?: string[] } | null
  return !t?.catalog?.length && !!t?.buys?.length
})
watch(() => props.shopId, () => { if (buysOnly.value) tab.value = 'sell' }, { immediate: true })
/** 東西的名字：貨架、收購、今天的優惠（槍是藍圖，內容的 item 查不到）都先看，最後才查內容（item、part、blueprint）；絕不露 id（0go-4） */
const nameOf = (id: string): string => view.value?.shelf.find((r) => r.item === id)?.name ?? view.value?.sell.find((r) => r.item === id)?.name ?? view.value?.deals.find((d) => d.item === id)?.name ?? itemName(e.contentName, id)
/** 等級：照內容上寫的（物品、零件、設計圖、構裝；背包那邊用同一個來源 gradeOfId），貨架那一列有就用貨架的（0ir：賣分頁的構裝不再一律 I） */
const gradeOf = (id: string): number => gradeOfId(look, id) ?? view.value?.shelf.find((r) => r.item === id)?.grade ?? 1
/** 貨架上那一列的分類：成人道具寫「成人道具」（引擎的貿易分類把它們歸在日用，玩家看不出是什麼；0ik ⑥） */
const catName = (r: { item: string; tradeCategoryName: string }): string => (look.item(r.item)?.category === 'toy' ? '成人道具' : look.item(r.item)?.category === 'blueprint' ? '設計圖授權' : partName(r.item) ?? r.tradeCategoryName)
/** 單顆零件寫是哪一類（零件・槍管），不寫貿易分類「機械義體與零件」 */
const partName = (id: string): string | undefined => { const p = look.part(id); return p && !look.item(id) ? `零件・${partTypeName(p.type)}` : undefined }
const lineOf = (r: CartRow) => (r.mode === 'buy' ? plan.value?.buy : plan.value?.sell)?.find((l) => l.item === r.item && (l.uid ?? '') === (r.uid ?? '') && (l.deal === true) === (r.deal === true) && (l.styles ?? []).join(',') === (r.styles ?? []).join(','))

/**
 * 賣分頁每一列現在賣得到多少：車裡已經有同一個貿易類別的賣，後面的每一件收購遞減（每件 −3%，引擎的 planCheckout 照車裡的順序算），
 * 所以寫的是「再放進車會拿到的」價錢，不是空車時的價；車裡沒有賣的東西就是引擎給的那一列（0ir：賣分頁 80、實收 78）。
 */
const sellAmountOf = (r: { item: string; uid?: string; price: number }): number => sellAmountInCart(okRows.value, r, r.price, (cart) => e.trade.plan(props.shopId, cart))

/**
 * 賣分頁每一列的收購價拆解與「收購 ×」標籤：和 sellAmountOf 同一列（引擎的 planCheckout 照車裡的順序算），車裡有同類別的賣時多一步「收購遞減」，
 * 所以拆解的合計 ＝ 車上寫的價、標籤的倍率 ＝ 拆解那一步（0iu-C：以前拆解與標籤寫的是空車時的數字，車上 +78、拆解 ＝80，標籤也不更新）。
 */
const sellQuoteOf = (r: { item: string; uid?: string; quote: Quote }): Quote => sellQuoteInCart(okRows.value, r, r.quote, (cart) => e.trade.plan(props.shopId, cart))
const sellDecayOf = (r: { item: string; uid?: string; quote: Quote }): number => sellQuoteOf(r).steps.find((x) => x.id === 'decay')?.mult ?? 1

const focusQuote = computed(() => {
  const f = focus.value
  if (!f || !view.value) return null
  if (f.mode === 'buy' && f.deal) {
    // 優惠的價是引擎的 dealPrice（一般買價 ×（100 − off）÷ 100）：拆解接在一般買價的步驟後面，最後一步寫優惠的折扣與優惠價（0lm-a）
    const d = view.value.deals.find((x) => x.item === f.item)
    if (d) {
      const base = view.value.shelf.find((r) => r.item === f.item)?.quote.steps ?? []
      const step = { id: 'discount', name: `今天的優惠（便宜 ${d.off}%）`, mult: (100 - d.off) / 100, value: d.price } as Quote['steps'][number]
      return { name: d.name, quote: { ...(view.value.shelf.find((r) => r.item === f.item)?.quote ?? { item: f.item, side: 'buy' as const, discount: view.value.discount }), price: d.price, steps: [...base, step] } as Quote, mode: f.mode }
    }
  }
  if (f.mode === 'buy') {
    const row = view.value.shelf.find((r) => r.item === f.item)
    return row ? { name: row.name, quote: row.quote, mode: f.mode } : null
  }
  const row = view.value.sell.find((r) => r.item === f.item && (r.uid ?? '') === (f.uid ?? ''))
  return row ? { name: row.name, quote: sellQuoteOf(row), mode: f.mode } : null
})
const routes = computed(() => (focus.value ? e.trade.routes(focus.value.item) : null))
const routesText = computed(() => (routes.value ? routesLine(routes.value, districtName) : null))
const districtName = (id: string): string => e.world.entry<{ name?: string }>('district', id)?.name ?? id

const slotOf = (item: string, name: string, tags?: readonly string[], grade?: number) => shopSlotOf(look, item, name, tags, grade)
/** 要選風格的東西（引擎的 style_pick）：先開選風格的面板，選好才放進車；不用選的直接放 */
const cartEl = ref<{ toTop(): void } | null>(null)
const picking = ref<{ item: string; deal: boolean; count: number; from?: readonly string[] } | null>(null)
const picked = ref<string[]>([])
const pickChoices = computed(() => (picking.value ? e.trade.styleChoices(picking.value) : []))
function ask(item: string, deal: boolean, pick: { count: number; from?: readonly string[] } | undefined): boolean {
  if (!pick) return false
  picking.value = { item, deal, count: pick.count, ...(pick.from ? { from: pick.from } : {}) }
  picked.value = []
  focus.value = { mode: 'buy', item, ...(deal ? { deal: true } : {}) }
  return true
}
function togglePick(id: string) {
  const p = picking.value
  if (!p) return
  if (p.count === 1) { picked.value = [id]; return }
  if (picked.value.includes(id)) picked.value = picked.value.filter((x) => x !== id)
  else if (picked.value.length < p.count) picked.value = [...picked.value, id]
}
function confirmPick() {
  const p = picking.value
  if (!p || picked.value.length !== p.count || (!p.deal && moreWhy('buy', p.item))) return
  rows.value = addRow(rows.value, 'buy', p.item, 1, undefined, p.deal, picked.value)
  picking.value = null
}
const styleText = (st?: readonly string[]): string => (st ?? []).map((x) => look.styleName?.(x) ?? x).join('、')
function addBuy(item: string) {
  if (ask(item, false, view.value?.shelf.find((r) => r.item === item)?.style_pick)) return
  rows.value = addRow(rows.value, 'buy', item); focus.value = { mode: 'buy', item }
}
/** 這一件今天的優惠已經在車裡（0ll-a）：同一件放兩次車裡會變成 ×2、合計算不出來，按鈕改成「已放進車」並灰掉 */
const dealInCart = (item: string): boolean => rows.value.some((r) => r.mode === 'buy' && r.deal === true && r.item === item)
/** 買今天的優惠：購物車的列寫 deal（只能一個；價錢與能不能買是引擎的） */
function addDeal(item: string) {
  if (dealInCart(item)) return
  if (ask(item, true, view.value?.deals.find((d) => d.item === item)?.style_pick)) return
  rows.value = addRow(rows.value, 'buy', item, 1, undefined, true); focus.value = { mode: 'buy', item, deal: true }
}
function addSell(item: string, uid?: string) { rows.value = addRow(rows.value, 'sell', item, 1, uid); focus.value = { mode: 'sell', item, ...(uid !== undefined ? { uid } : {}) } }
/** 車裡已經有這一樣時，再放一個行不行：連車裡的一起問引擎（架上剩幾個、背包裡能賣幾個），原因是引擎的；車裡還沒有的看那一列自己的 block */
function moreWhy(mode: 'buy' | 'sell', item: string, uid?: string): string | null {
  const n = rows.value.filter((r) => r.mode === mode && !r.deal && r.item === item && r.uid === uid).reduce((sum, r) => sum + r.qty, 0)
  return n > 0 ? e.trade.countBlock(props.shopId, mode, item, n + 1, uid) : null
}
function remove(r: CartRow) {
  rows.value = removeRow(rows.value, rowKey(r))
  // 拿掉的正是右邊在看的那一樣：詳情換成車裡剩下的最後一樣，車空了就收起來（0ll-a）
  const f = focus.value
  if (f && f.mode === r.mode && f.item === r.item && (f.uid ?? '') === (r.uid ?? '')) {
    const last = rows.value[rows.value.length - 1]
    focus.value = last ? { mode: last.mode, item: last.item, ...(last.uid !== undefined ? { uid: last.uid } : {}), ...(last.deal ? { deal: true } : {}) } : null
  }
}
/** 車裡的買的那一列引擎沒給價（這一項現在結不了帳，例如登記類不收現金晶片）：退回貨架上寫的價，不顯示「—」；原因在車下面的提示（0ll-a） */
const shelfFallback = (r: CartRow): number | null => {
  if (r.mode !== 'buy') return null
  if (r.deal) { const d = view.value?.deals.find((x) => x.item === r.item); return d ? d.price * r.qty : null }
  const row = view.value?.shelf.find((x) => x.item === r.item)
  if (!row) return null
  return (pay.value === 'cash' && !favorOn.value && row.price_cash !== undefined ? row.price_cash : row.price) * r.qty
}
function payClick(p: Pool) {
  const why = view.value?.pay[p]
  if (why) ui.toast(why, 'warn')
  else pay.value = p
}

const checkoutReason = computed(() => lock.value ?? view.value?.closed ?? (!rows.value.length ? '車是空的。' : !okRows.value.length ? [...rowWhys.value.values()][0] ?? null : plan.value?.problems[0] ?? null))
async function checkout() {
  // 送出去的行在結帳前記下來：結完之後狀態變了（優惠賣掉了），再問 rowWhys 會把剛買到的那一行當成「不結」留在車裡（r48）
  const sent = new Set(okRows.value.map(rowKey))
  // 車裡還有這一次不結的：商店不自動關，剩下的留著給玩家改（4403）
  ui.hold(props.entryId, rows.value.some((x) => !sent.has(rowKey(x))))
  const r = await e.trade.checkout(props.shopId, cartOfRows(okRows.value))
  const why = failText(r, '結不了帳。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(ownReport(r)?.outcome.summary ?? '結帳完成。')
  // 結掉的行離開車子；這一次不結的行（標了原因的）留在車裡
  const left = rows.value.filter((x) => !sent.has(rowKey(x)))
  rows.value = left
  const f = focus.value
  if (!f || !left.some((x) => x.mode === f.mode && x.item === f.item)) focus.value = null
  // 按結帳時購物車那一欄已經捲到下面：結完只把這一欄自己捲回頂端，視窗不動（r48）
  void nextTick(() => { cartEl.value?.toTop() })
}

async function reserve() {
  const r = await e.trade.reserve(props.shopId)
  const why = failText(r, '現在約不了。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(ownReport(r)?.outcome.summary ?? '預約做完了。')
}
const opt = computed(() => view.value?.bargain.options.find((o) => o.method === method.value) ?? null)
const bargainReason = computed(() => lock.value ?? view.value?.bargain.block ?? opt.value?.block ?? null)
async function bargain() {
  const r = await e.trade.bargain(props.shopId, method.value as never)
  const why = failText(r, '現在殺不了價。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(ownReport(r)?.outcome.summary ?? '殺價做完了。')
}
const favorLabel = computed(() => { const v = view.value?.platform; return v ? `小人情 ${v.have_small}・中人情 ${v.have_mid}` : '' })
const METHOD_TEXT = (m: string): string => view.value?.bargain.options.find((o) => o.method === m)?.name ?? m
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" :title="view?.shop.name ?? '商店'" :sub="view ? `${view.shop.typeName}・${view.shop.districtName}` : ''" size="xl">
    <template v-if="view" #header>
      <span v-if="view.keeper" class="tag">店主：{{ view.keeper.name }}・親密度 {{ view.keeper.affinity }}</span>
      <span v-if="view.backer" class="tag" :class="{ warn: view.backer.hostility > 0 }">後台：{{ view.backer.name }}・好感 {{ view.backer.favor }}・敵對 {{ view.backer.hostility }}</span>
      <span v-if="view.pay.cred === null" class="tag"><MoneyTag kind="acc" icon-only :size="12" />收</span>
      <span v-if="view.pay.cash === null" class="tag"><MoneyTag kind="cash" icon-only :size="12" />收</span>
      <span v-if="view.scan_registered" class="tag warn">登記類掃橋</span>
      <Hint title="這間店">每天一張清單，買完了就等明天。價錢是一步一步算出來的，選中一件就能看到每一步。用帳戶買違禁品，後台勢力的敵對值會增加。登記類的東西一定要用帳戶買（買的時候會掃描你的橋）。</Hint>
    </template>
    <div v-if="!view" class="empty-note">這間店還沒有開放。</div>
    <SplitView v-else-if="launderOnly" no-detail data-launder-only><ShopLaunder :site="launderSite!" /></SplitView>
    <SplitView v-else ref="cartEl">
        <ShopBlack :shop-id="shopId" :view="view" :lock="lock" />
        <div v-if="lock" class="blocking" data-lock>{{ lock }}</div>
        <div v-else-if="view.closed" class="blocking" data-closed>{{ view.closed }}</div>
        <!-- 店內的機制（0ij）：訂做、預約、保固、換櫥窗、老攤；寫的是引擎的 shopView.perks.notes -->
        <div v-if="view.perks?.notes?.length" class="meta" data-perks>
          <span v-for="n in view.perks.notes" :key="n" class="tag">{{ n }}</span>
        </div>
        <!-- 預約（0ij；引擎的 reserveDraft）：買要先預約的店。能不能約、DC、為什麼不能都是引擎的 perks.reserve；貨架的「放進車」跟著 buy_block 變 -->
        <div v-if="view.perks?.reserve" class="meta" data-reserve>
          <ReasonButton sm :reason="lock ?? view.closed ?? view.perks.reserve.ask_block" data-reserve-btn @go="reserve">預約（魅力＋交涉 DC {{ view.perks.reserve.dc }}）</ReasonButton>
          <span v-if="view.perks.reserve.state === 'ok'" class="tag" data-reserve-state="ok">這一週約上了</span>
          <span v-else-if="view.perks.reserve.state === 'failed'" class="tag warn" data-reserve-state="failed">這一週沒約上</span>
          <small v-if="view.perks.reserve.ask_block" class="warn-t" data-reserve-why>{{ view.perks.reserve.ask_block }}</small>
        </div>
        <div v-if="discountPct > 0 || view.markup !== 1 || view.market.length || view.districtStates.length" class="meta">
          <span v-if="discountPct > 0" class="tag">折扣 {{ discountPct }}%<Hint>由後台勢力的好感與店主的親密度折抵，折抵有上限。</Hint></span>
          <span v-if="view.markup !== 1" class="tag warn">敵對值加價 ×{{ view.markup }}</span>
          <span v-for="m in view.market" :key="m.category" class="tag" :class="{ warn: m.mult > 1 }">{{ m.name }}行情 ×{{ m.mult.toFixed(2) }}</span>
          <!-- 店所在那一區的區域狀態（DOWNTIME 6.3 節；引擎的 shopView.districtStates） -->
          <DistrictStateTags :rows="view.districtStates" />
        </div>
        <Tabs v-model="tab" :tabs="[{ id: 'buy', label: '買' }, { id: 'sell', label: '賣' }]" />
        <div v-if="tab === 'buy' && view.deals.length" class="deals" data-deals>
          <p class="h">今天的優惠<Hint title="今天的優惠">店主今天挑出來的幾樣，一個人只能買一個；價錢、剩幾份與買不了的原因，都會顯示在每一件上。</Hint></p>
          <div v-for="d in view.deals" :key="d.item" class="gd deal" :class="{ 'is-unavailable': !!(d.block ?? lock) }" :style="{ '--gc': `var(--g${gradeOf(d.item)})` }" :data-deal="d.item">
            <ItemSlot :item="slotOf(d.item, d.name, undefined, gradeOf(d.item))" size="sm" data-reveal="[data-shop-info-h]" @select="focus = { mode: 'buy', item: d.item, deal: true }" />
            <div class="gi"><b>{{ d.title || d.name }}</b><small>{{ d.name }}<template v-if="d.line">・{{ d.line }}</template></small><small v-if="d.block" class="warn-t" data-deal-block>{{ d.block }}</small></div>
            <div class="pr"><span v-if="d.off > 0" class="tag hot off" data-deal-off>{{ dealFold(d.off) }} 折</span><MoneyTag :kind="moneyKind(pay)" :amount="d.price" :size="13" tabindex="0" :title="`原價 ${fmt(d.normal)}`" :aria-label="`優惠價 ${fmt(d.price)}，原價 ${fmt(d.normal)}`" data-deal-normal /><small>剩 {{ d.left }}</small></div>
            <ReasonButton sm :reason="dealInCart(d.item) ? '這一件已經在車裡了。' : d.block ?? lock" :data-add-deal="d.item" :data-reveal="d.style_pick ? '[data-style-pick]' : undefined" @go="addDeal(d.item)">{{ dealInCart(d.item) ? '已放進車' : '放進車' }}</ReasonButton>
          </div>
        </div>
        <div v-if="tab === 'buy'" class="goods" data-shelf>
          <div v-if="!view.shelf.length" class="empty-note">{{ buysOnly ? '這間店只收東西，不賣。' : '今天沒有上架的東西。' }}</div>
          <div v-for="r in view.shelf" :key="r.item" class="gd" :class="{ 'is-unavailable': !!(r.block ?? lock), sel: focus?.mode === 'buy' && focus.item === r.item }" :style="{ '--gc': `var(--g${r.grade})` }" :data-item="r.item">
            <ItemSlot :item="slotOf(r.item, r.name, r.tags, r.grade)" size="sm" data-reveal="[data-shop-info-h]" @select="focus = { mode: 'buy', item: r.item }" />
            <div class="gi">
              <b>{{ nameWithAlias(withoutGradeMark(r.name, r.grade), look.item(r.item)) }}</b>
              <small><GradeBadge :grade="(r.grade as 1 | 2 | 3 | 4 | 5)" small />・{{ catName(r) }}<template v-if="r.legal !== 'free'">・<span class="warn-t">{{ legalName(r.legal) }}</span></template><template v-if="r.limited">・<span class="warn-t" data-limited>限定款</span></template><template v-if="r.fee_weekly">・每週授權費 <MoneyTag kind="acc" :amount="r.fee_weekly" :size="11" data-fee-weekly /></template></small>
            </div>
            <div class="pr"><MoneyTag :kind="moneyKind(pay)" :amount="r.price_cash !== undefined && !favorOn ? r.price_cash : r.price" :size="13" /><small>剩 {{ r.left }}<template v-if="r.price_cash !== undefined">・{{ favorOn ? '人情面額' : '現金價' }}</template></small></div>
            <ReasonButton sm :reason="r.block ?? lock ?? moreWhy('buy', r.item)" :data-add="r.item" :data-reveal="r.style_pick ? '[data-style-pick]' : undefined" @go="addBuy(r.item)">放進車</ReasonButton>
          </div>
        </div>
        <div v-else class="goods" data-sell>
          <div v-if="!view.sell.length" class="empty-note">背包裡沒有這間店收的東西。</div>
          <div v-for="r in view.sell" :key="`${r.item}:${r.uid ?? ''}`" class="gd" :class="{ 'is-unavailable': !!(r.block ?? lock) }" :style="{ '--gc': `var(--g${gradeOf(r.item)})` }" :data-sell-item="r.item">
            <ItemSlot :item="slotOf(r.item, r.name, undefined, gradeOf(r.item))" :qty="r.qty" size="sm" data-reveal="[data-shop-info-h]" @select="focus = { mode: 'sell', item: r.item, ...(r.uid !== undefined ? { uid: r.uid } : {}) }" />
            <div class="gi"><b>{{ nameWithAlias(withoutGradeMark(r.name, gradeOf(r.item)), look.item(r.item)) }}</b><small>{{ catName(r) }}<template v-if="r.cargo">・貨物</template><template v-if="sellDecayOf(r) < 1">・收購 ×{{ sellDecayOf(r).toFixed(2) }}</template></small></div>
            <div class="pr"><MoneyTag :kind="moneyKind(pay)" :amount="sellAmountOf(r)" :size="13" data-sell-price /><small>×{{ r.qty }}</small></div>
            <ReasonButton sm :reason="r.block ?? lock ?? moreWhy('sell', r.item, r.uid)" :data-add-sell="r.item" @go="addSell(r.item, r.uid)">放進車</ReasonButton>
          </div>
        </div>
      <template #detail>
        <p class="h">購物車</p>
        <div v-if="!rows.length" class="empty-note">還沒有東西。</div>
        <div v-if="picking" class="pick" data-style-pick>
          <p class="h">選風格<Hint>先選 {{ picking.count }} 個，再放進車；可選的風格由這個清單提供。</Hint></p>
          <div class="opts" :role="picking.count === 1 ? 'radiogroup' : 'group'">
            <button v-for="c in pickChoices" :key="c.id" type="button" class="opt" :class="{ on: picked.includes(c.id) }" :role="picking.count === 1 ? 'radio' : 'checkbox'" :aria-checked="picked.includes(c.id)" :data-style-opt="c.id" @click="togglePick(c.id)">{{ c.name }}</button>
          </div>
          <div class="go left">
            <small class="k" data-pick-count>{{ picked.length }} / {{ picking.count }}</small>
            <ReasonButton sm :reason="picked.length === picking.count ? (picking.deal ? null : moreWhy('buy', picking.item)) : `要選 ${picking.count} 個風格。`" data-style-confirm @go="confirmPick">放進車</ReasonButton>
            <button type="button" class="btn sm" data-style-cancel @click="picking = null">取消</button>
          </div>
        </div>
        <div v-for="r in rows" :key="rowKey(r)" class="ln" data-cart-line>
          <span class="lm">{{ r.mode === 'buy' ? (r.deal ? '優惠' : '買') : '賣' }}</span>
          <button type="button" class="lnm" :style="{ color: `var(--g${gradeOf(r.item)})` }" @click="focus = { mode: r.mode, item: r.item, ...(r.uid !== undefined ? { uid: r.uid } : {}), ...(r.deal ? { deal: true } : {}) }">{{ nameOf(r.item) }}<template v-if="r.styles?.length">（{{ styleText(r.styles) }}）</template><template v-if="r.qty > 1"> ×{{ r.qty }}</template></button>
          <b class="mono" :class="{ plus: r.mode === 'sell', 'no-line': !lineOf(r) }" :data-line-fallback="!lineOf(r) && shelfFallback(r) !== null ? '' : undefined">{{ lineOf(r) ? `${r.mode === 'sell' ? '+' : ''}${fmt(lineOf(r)!.total)}` : shelfFallback(r) !== null ? fmt(shelfFallback(r)!) : '—' }}</b>
          <button type="button" class="rm" :aria-label="`拿掉${nameOf(r.item)}`" @click="remove(r)">✕</button>
          <small v-if="rowWhys.get(rowKey(r))" class="row-why warn-t" data-row-why>這一行不結：{{ rowWhys.get(rowKey(r)) }}</small>
        </div>
        <template v-if="focus">
          <p class="h mt" data-shop-info-h>{{ nameOf(focus.item) }}・性能與功用</p>
          <ItemInfo :id="focus.item" :crafted="focus.uid !== undefined" no-price data-shop-info />
        </template>
        <template v-if="focusQuote">
          <p class="h mt">{{ focusQuote.name }}・{{ focusQuote.mode === 'buy' ? '價格' : '收購價' }}拆解<Hint>每一步的算法：名字、乘多少、▲ 變貴 ▼ 變便宜，以及到這一步為止的數字。</Hint></p>
          <div class="brk" data-breakdown>
            <div v-for="s in focusQuote.quote.steps" :key="s.id" :class="s.mult > 1 ? 'u' : s.mult < 1 ? 'd' : ''">{{ stepLine(s) }}</div>
            <div>＝ {{ fmt(focusQuote.quote.price) }}</div>
          </div>
          <div v-if="routesText" class="k note" data-routes>{{ routesText }}<Hint>{{ routes!.best!.margin < 0 ? '搬過去賣是虧的。' : routes!.best!.margin === 0 ? '買進與賣出一樣高，沒有價差。' : '搬過去賣有賺。' }}不含店家倍率、折扣與收購遞減。</Hint></div>
        </template>
        <div class="bg">
          <p class="h mt">殺價<Hint>整車一起處理，每間店每天一次。DC、成功率，以及每一種殺法能不能用，由遊戲計算。</Hint></p>
          <div v-if="view.bargain.today" class="k note" data-bargain-today>今天殺過了：{{ METHOD_TEXT(view.bargain.today.method) }}・{{ DEGREE_NAME[view.bargain.today.degree] }}・×{{ view.bargain.today.mult }}</div>
          <div class="go left">
            <select v-model="method" class="waysel" aria-label="怎麼殺">
              <option v-for="o in view.bargain.options" :key="o.method" :value="o.method">{{ o.name }}<template v-if="o.chance !== undefined">（DC {{ o.dc }}・{{ Math.round(o.chance * 100) }}%）</template></option>
            </select>
            <ReasonButton sm :reason="view.bargain.dc === null ? '這間店不能殺價。' : bargainReason" data-bargain @go="bargain">殺價</ReasonButton>
          </div>
        </div>
        <ShopLaunder v-if="launderSite" :site="launderSite" />
      </template>
      <template #foot>
        <div class="foot-row">
        <div class="payseg" role="radiogroup" aria-label="付款">
          <button v-for="p in (['cash', 'cred'] as const)" :key="p" type="button" role="radio" :aria-checked="pay === p" :class="{ on: pay === p, 'is-unavailable': !!view.pay[p] }" :title="view.pay[p] ?? undefined" :data-pay="p" @click="payClick(p)">
            {{ POOL_NAME[p] }}<small><MoneyTag :kind="moneyKind(p)" :amount="e.money[p]" :size="11" /></small>
            <small v-if="view.pay[p]" class="why">{{ view.pay[p] }}</small>
          </button>
        </div>
        <div v-if="view.platform" class="favor" data-platform>
          <label class="chk"><input v-model="favorOn" type="checkbox" data-favor-on> 付人情（{{ favorLabel }}）<Hint title="月台市付人情">面額加起來不少於這一車的價，不找零。付現金晶片價錢另算。{{ view.platform.block ?? '' }}</Hint></label>
          <div v-if="favorOn" class="fv">
            <label>小人情 <input v-model.number="favSmall" type="number" min="0" :max="view.platform.have_small" class="inp n" data-favor-small></label>
            <label>中人情 <input v-model.number="favMid" type="number" min="0" :max="view.platform.have_mid" class="inp n" data-favor-mid></label>
          </div>
          <p v-if="plan?.favor" class="t-fine" data-favor-sum>用掉小 {{ plan.favor.small }}、中 {{ plan.favor.mid }}，面額 {{ plan.favor.value }}</p>
        </div>
        <!-- 又買又賣才列兩邊的小計；只有一邊時和合計是同一個數字 -->
        <div v-if="plan?.buy.length && plan.sell.length" class="sum">
          <div class="kv"><span>買</span><b class="mono">{{ fmt(plan.buyTotal) }}</b></div>
          <div class="kv"><span>賣</span><b class="mono plus">+{{ fmt(plan.sellTotal) }}</b></div>
        </div>
        <div v-for="p in plan?.problems ?? []" :key="p" class="blocking" data-problem>{{ p }}</div>
        <div class="total"><span>{{ plan && plan.net < 0 ? '收進' : '合計' }}</span><MoneyTag :kind="moneyKind(pay)" :amount="Math.abs(plan?.net ?? 0)" :size="16" /><ReasonButton data-sfx="confirm" pri :reason="checkoutReason" data-checkout @go="checkout">結帳</ReasonButton></div>
        </div>
      </template>
    </SplitView>
  </Dialog>
</template>

<style scoped>
.pick { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 0 0 0 1px var(--a); margin-bottom: var(--space-3); }
.opts { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.opt { padding: var(--space-2) var(--space-3); background: var(--bg-term); color: var(--ink-3); border: 0; cursor: pointer; font: 700 var(--fs-sm) var(--font); }
.opt.on { background: var(--a); color: var(--on-a); }
.deals { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
.gd.deal { box-shadow: inset 0 0 0 1px var(--a); }
.favor { display: grid; gap: var(--space-2); margin-top: var(--space-3); font-size: var(--fs-sm); }
.fv { display: flex; gap: var(--space-4); flex-wrap: wrap; }
.inp.n { width: 5em; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-1) var(--space-2); font: 700 var(--fs-sm) var(--font); }
.meta { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-bottom: var(--space-3); }
.waysel { max-width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 700 var(--fs-sm) var(--font); }
.goods { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, max(360px, calc(50% - 6px))), 1fr)); gap: var(--space-3); margin-top: var(--space-4); }
.gd { display: grid; grid-template-columns: 44px minmax(0, 1fr) auto auto; gap: var(--space-4); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); border-left: 3px solid var(--gc); }
.gd.sel { box-shadow: inset 0 0 0 1px var(--a); }
.gi { min-width: 0; }
.gi b { font-size: var(--fs-ui); color: var(--gc); margin-right: var(--space-3); }
.gi small { display: flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; font-size: var(--fs-fine); color: var(--ink-3); margin-top: var(--space-1); }
.pr { text-align: right; display: grid; justify-items: end; }
.deal .pr { grid-template-columns: auto auto; align-items: center; column-gap: var(--space-3); }
.deal .pr small { grid-column: 1 / -1; }
.deal .pr .off { padding: var(--space-1) var(--space-3); }
.pr small { font-size: var(--fs-tiny); color: var(--ink-3); }
.warn-t { color: var(--warn); }
.ln { display: grid; grid-template-columns: auto 1fr auto auto; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); padding: var(--space-3) 0; border-bottom: 1px dashed var(--line); }
.row-why { grid-column: 1 / -1; font-size: var(--fs-fine); line-height: 1.5; }
.lm { font-size: var(--fs-fine); font-weight: 900; color: var(--ink-3); }
.lnm { background: none; border: 0; padding: 0; cursor: pointer; text-align: left; font-weight: 800; min-width: 0; }
.plus { color: var(--ram); }
.no-line { color: var(--ink-3); }
.rm { background: none; border: 0; color: var(--ink-3); cursor: pointer; }
.mt { margin-top: var(--space-4); }
.brk { padding: var(--space-4); background: var(--bg-term); font: 700 var(--fs-fine) var(--mono); line-height: 1.9; color: var(--ink-2); overflow-wrap: anywhere; }
.brk .u { color: var(--warn); } .brk .d { color: var(--ram); }
.go.left { justify-content: flex-start; align-items: center; flex-wrap: wrap; }
.payseg { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-2); margin-top: var(--space-4); }
.payseg button { padding: var(--space-3); text-align: center; background: var(--bg-2); font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); border: 0; cursor: pointer; display: grid; justify-items: center; gap: var(--space-1); min-width: 0; }
.payseg button.on { background: var(--a); color: var(--on-a); }
.payseg button.on :deep(.money) { color: var(--on-a); }
.payseg .why { font-weight: 600; font-size: var(--fs-tiny); line-height: 1.3; white-space: normal; }
.sum { margin-top: var(--space-3); }
.total { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-3) var(--space-3) var(--space-4); background: var(--bg-term); margin-top: var(--space-3); font-weight: 900; }
.total > :last-child { margin-left: auto; }
.note { display: flex; align-items: center; gap: var(--space-2); margin-top: var(--space-3); letter-spacing: 0; flex-wrap: wrap; }
.foot-row > :first-child { margin-top: 0; }
/* 手機橫放：付款與合計排成一列，欄底才不會蓋掉半個畫面 */
@media (--bp-phone-low) {
  .foot-row { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
  .foot-row > * { flex: 1 1 100%; margin-top: 0; }
  .foot-row > .payseg, .foot-row > .total { flex: 1 1 0; }
  .payseg button { padding: var(--space-1) var(--space-2); }
}
@media (max-width: 480px) { .gd { grid-template-columns: 40px minmax(0, 1fr) auto; } .gd .btn { grid-column: 2 / -1; justify-self: end; } }
</style>
