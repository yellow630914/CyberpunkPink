<script setup lang="ts">
import { computed } from 'vue'
import Dialog from '../components/Dialog.vue'
import SplitView from '../components/SplitView.vue'
import Hint from '../components/Hint.vue'
import MoneyTag from '../components/MoneyTag.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { fmt } from '../lib/price'
import { weeklyRows } from '../lib/channelView'
import { POOL_NAME, billPayHint, billKindLabel, billKindOf, billRows, failText, moneyKind, settledRows, slopeCells, timeText, type BillRow, type Pool } from '../lib/lifeView'

/**
 * 每週帳單（UI.md 3.10 節、DOWNTIME 第 5 節）：下一次要付的每一項、帳戶與現金夠不夠、會停在哪一項、下坡路現在在哪一格。
 * 全部是引擎的 billPreview（和真的結算用同一個算法）；每一項可以改成用現金付、或這一項不付了，送引擎的 bill.set。
 * 引擎出了 bill.settle（跨過週一）時 App.vue 把這個視窗打開，並顯示那一份報告的每一項。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; settled?: boolean }>()
const e = useEngine()
const ui = useUi()

const p = computed(() => e.bills.preview())
const rows = computed(() => billRows(p.value))
const slope = computed(() => slopeCells(p.value))
const lock = computed(() => e.bills.lock())
const last = computed(() => e.bills.lastSettle())
const lastRows = computed(() => settledRows(last.value))
/** 那一份結算是第幾週（引擎寫在報告開頭；在副本裡先記著、出來才結的也對） */
const lastWeekNo = computed(() => { const m = /^第 \d+ 週/.exec(last.value?.outcome.summary ?? ''); return m ? `（${m[0]}）` : '' })
const POOLS: Pool[] = ['cred', 'cash']
/** 洗錢據點的現況（引擎的 launderRows：抽成、上限、在哪、營業時間、現在洗不洗得了與原因）；沒有任何一間店設成據點、也不是自己的店面的不列（玩家去不了） */
const launders = computed(() => e.trade.launderRows().filter((r) => r.places.length > 0 || r.ownShop).sort((a, b) => Number(b.places.length > 0) - Number(a.places.length > 0)))
const launderOpen = computed(() => launders.value.find((r) => r.block === null) ?? null)
/** 「去洗錢」灰掉的原因：全是引擎給的（每一個據點的原因，一條一行） */
const launderReason = computed(() => (launderOpen.value ? null : `現在洗不了。${launders.value.map((r) => r.block).filter((x): x is string => !!x).join('')}`))
function goLaunder() {
  const shop = launderOpen.value?.here
  if (shop) ui.open('shop', { shopId: shop })
  else ui.toast('你還不在洗錢的地方：下面列出了在哪裡。', 'warn')
}
/** 頻道這一週（引擎的 channelView 與最近一份 channel.weekly）：沒有頻道不顯示 */
const ch = computed(() => { const v = e.channel.view(); return v.open ? v : null })
const chWeekly = computed(() => e.channel.lastWeekly())
/** 開了幾集、幾場：剛結算完打開的是結算的那一週（這一週的計數結算後歸零；引擎的 lastWeek），平常是這一週到現在 */
const chCount = computed(() => (props.settled ? e.channel.lastWeek() : null) ?? ch.value?.week ?? { episodes: 0, lives: 0 })
/** 流失、成長、薪水都是結算那一週的結果：報告寫的「這一週」指的是那一週，擺在現在這一週底下會看成還沒結算的 */
const chRows = computed(() => weeklyRows(chWeekly.value).map((r) => ({ ...r, text: r.text.replace('這一週', '那一週') })))

async function set(row: BillRow, patch: { cash?: boolean; stopped?: boolean }) {
  const r = await e.bills.set(row.id, patch)
  const why = failText(r, '現在改不了。')
  if (why) ui.toast(why, 'warn')
}
/** 這一列是哪一筆債的利息（引擎的 debtRows）；不是債就沒有 */
const debtOf = (r: BillRow) => e.bills.debts().find((d) => d.line === r.id)
async function repay(id: string) {
  const why = failText(await e.bills.repay(id), '現在還不了。')
  if (why) ui.toast(why, 'warn')
}
const stateText = (r: BillRow): string => ({ paid: '付得起', short: `${POOL_NAME[r.pool]}不夠`, after: '停在前面', skipped: '你停掉了', grace: '寬限中' })[r.state]
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="每週帳單" :sub="`下一次結算：${timeText(p.at)}（第 ${p.week} 週）`" size="xl">
    <template #header>
      <span v-if="p.mult !== 1" class="tag" :class="{ warn: p.mult > 1 }">倍率 ×{{ p.mult }}</span>
      <span v-if="p.deferred" class="tag warn">有一週先記著</span>
      <Hint title="每週帳單">每週一 06:00 結算：收入先入帳，再依順序扣款；哪一種錢不夠，就停在那一項，那一種錢後面的項目都算沒付。人在委託副本裡跨過週一時，先記著，出來之後再結算。</Hint>
    </template>
    <div v-if="lock" class="blocking" data-lock>{{ lock }}</div>
    <div v-if="p.mult === 0" class="blocking">帳單倍率是 ×0：這一週不結算，收入照樣入帳。</div>
    <div v-else-if="p.stopsAt" class="blocking" data-stops>會停在「{{ rows.dues.find((r) => r.id === p.stopsAt)?.name ?? p.stopsAt }}」：之後的項目這一週都付不成。</div>
    <div v-for="h in p.hints" :key="h" class="blocking hintline" data-hint>{{ h }}</div>
    <section v-if="lastRows.length" class="panel cut pad last" data-last>
      <p class="h">{{ settled ? '剛結算的一週' : '上一次結算' }}{{ lastWeekNo }}<Hint>記錄每一項付了多少，以及沒付成的欠了多少。</Hint></p>
      <div v-for="r in lastRows" :key="r.id" class="bill sm" :class="{ short: r.unpaid > 0, skipped: r.skipped, inc: r.kind === 'income' }" :data-settled="r.id">
        <span class="grow"><b>{{ r.name }}</b><span v-if="billKindLabel(r.id, r.name)" class="tag" :data-bill-kind="billKindOf(r.id)">{{ billKindLabel(r.id, r.name) }}</span></span>
        <span class="mono">{{ r.skipped ? '停掉' : r.kind === 'income' ? `+${fmt(r.paid)}` : `付 ${fmt(r.paid)}` }}</span>
        <b v-if="r.unpaid > 0" class="warn-t">欠 {{ fmt(r.unpaid) }}</b>
      </div>
    </section>
    <SplitView class="bl" bare-side>
        <p class="h">支出・照結算的順序</p>
        <div v-if="!rows.dues.length" class="empty-note">第 {{ p.week }} 週沒有要付的項目。</div>
        <div v-for="(r, i) in rows.dues" :key="r.id" class="bill" :class="r.state" :data-bill="r.id" :data-state="r.state">
          <span class="ord mono" :title="`帳單的優先順序 ${r.order}`">{{ i + 1 }}</span>
          <span class="grow"><b>{{ r.name }}</b><span v-if="billKindLabel(r.id, r.name)" class="tag" :data-bill-kind="billKindOf(r.id)">{{ billKindLabel(r.id, r.name) }}</span><Hint v-if="r.detail" :title="r.name" data-bill-detail>{{ r.detail }}</Hint><span v-if="e.garage.owedOf(r.id)" class="tag warn" :data-owed="r.id">欠了 {{ e.garage.owedOf(r.id) }} 週</span><span v-if="debtOf(r)" class="debt"><span class="tag warn" :data-principal="r.id">本金 {{ fmt(debtOf(r)!.principal) }}</span><ReasonButton sm :reason="debtOf(r)!.block" :data-repay="r.id" @go="repay(debtOf(r)!.id)">還清</ReasonButton></span></span>
          <span class="from">
            <button type="button" class="tagbtn" :class="{ 'is-unavailable': !r.cashOk }" :aria-pressed="r.pool === 'cash'" :title="billPayHint(r)" :data-cash="r.id" @click="r.cashOk ? set(r, { cash: r.pool !== 'cash' }) : ui.toast(`${billPayHint(r)}。`, 'warn')">
              <MoneyTag :kind="moneyKind(r.pool)" icon-only :size="14" />{{ POOL_NAME[r.pool] }}
            </button>
          </span>
          <span class="amt mono">{{ r.state === 'skipped' || r.state === 'grace' ? '不付' : fmt(r.amount) }}</span>
          <span class="st"><template v-if="r.state === 'paid'">✓</template><b v-else-if="r.state === 'short'" class="warn-t">{{ stateText(r) }}（欠 {{ fmt(r.unpaid) }}）</b><span v-else class="warn-t">{{ stateText(r) }}</span></span>
          <ReasonButton sm :reason="lock" class="skip" :data-stop="r.id" @go="set(r, { stopped: r.state !== 'skipped' })">{{ r.state === 'skipped' ? '要付' : '這一項不付了' }}</ReasonButton>
        </div>
        <p class="h mt">收入・先入帳</p>
        <div v-if="!rows.incomes.length" class="empty-note">第 {{ p.week }} 週沒有收入。</div>
        <div v-for="r in rows.incomes" :key="r.id" class="bill inc" :data-income="r.id"><span class="ord mono">＋</span><span class="grow"><b>{{ r.name }}</b><Hint v-if="r.detail" :title="r.name" data-bill-detail>{{ r.detail }}</Hint></span><MoneyTag :kind="moneyKind(r.pool)" :amount="r.amount" /></div>
      <template #detail>
        <section class="panel cut pad" data-totals>
          <p class="h">合計</p>
          <template v-for="pool in POOLS" :key="pool">
            <div class="kv"><span>{{ POOL_NAME[pool] }}現有</span><b><MoneyTag :kind="moneyKind(pool)" :amount="p.money[pool].have" /></b></div>
            <div v-if="p.money[pool].income > 0" class="kv"><span>這一週收入</span><b><MoneyTag :kind="moneyKind(pool)" :amount="p.money[pool].income" /></b></div>
            <div class="kv"><span>{{ POOL_NAME[pool] }}要付</span><b><MoneyTag :kind="moneyKind(pool)" :amount="p.money[pool].due" /></b></div>
            <div class="kv"><span>差多少</span><b :class="{ 'warn-t': p.money[pool].short > 0 }">{{ p.money[pool].short > 0 ? fmt(p.money[pool].short) : '不差' }}</b></div>
          </template>
          <div class="kv"><span>欠繳</span><b>{{ p.overdue }} 週</b></div>
        </section>
        <section v-if="ch" class="panel cut pad" data-channel-week>
          <p class="h">{{ settled ? '頻道剛結算的一週' : '頻道這一週' }}<Hint>頻道的預算不是你身上的錢，不走帳單：贊助撥款、編制的薪水、訂閱的流失與自然成長，每週一由頻道自己結算。</Hint></p>
          <div class="kv"><span>「{{ ch.name }}」{{ settled ? '那一週' : '這一週' }}</span><b data-channel-counts>開了 {{ chCount.episodes }} 集節目、{{ chCount.lives }} 場直播</b></div>
          <div class="kv"><span>訂閱與公信力</span><b data-channel-now>{{ fmt(ch.subs) }}・{{ ch.credibility }}</b></div>
          <p v-if="!chRows.length" class="empty-note" data-channel-none>還沒有結算過。</p>
          <!-- 結算前，下面這幾列還是上一次結算的結果（這一週的流失要到週一才擲） -->
          <p v-if="!settled && chRows.length" class="h mt" data-channel-last>上一次結算</p>
          <div v-for="(r, i) in chRows" :key="i" class="kv" :data-channel-row="r.tag"><span>{{ r.label }}</span><b>{{ r.text }}</b></div>
        </section>
        <section class="panel cut pad">
          <p class="h">下坡路<Hint>欠繳一週：訂閱件全部鎖住。欠兩週：討債人上門。欠三週：債權賣給債主。欠四週起：要求簽契約。付清之後，就回到欠繳一週之前的狀態。</Hint></p>
          <div class="down">
            <div v-for="c in slope" :key="c.id" class="step" :class="{ now: c.now, next: c.next }" :data-slope="c.n"><span class="mono">{{ c.n }}</span>{{ c.text }}<b v-if="c.now" class="tag warn">現在</b><b v-else-if="c.next" class="tag">付不清會到這裡</b></div>
          </div>
          <div class="empty-note">{{ p.slopeIfShort ? `照現在的錢，這週付不清會走到第 ${p.slopeIfShort} 步。` : '照現在的錢，這週付得清。' }}</div>
        </section>
        <section class="panel cut pad">
          <p class="h">補上差額<Hint title="現金晶片與帳戶">把現金晶片換成帳戶（或反過來），要到洗錢的地方，抽成一成到兩成，每個地方每週有上限。你的錢開局都是現金晶片；房租這類收現金的項目可以直接用現金付，只收帳戶的項目要先洗錢才能付。</Hint></p>
          <div class="go left"><ReasonButton sm :reason="launderReason" data-launder-go @go="goLaunder">去洗錢</ReasonButton><button type="button" class="btn sm" @click="ui.open('bag')">賣東西</button></div>
          <div v-for="r in launders" :key="r.id" class="lsite" :data-launder-site="r.id">
            <b>{{ r.name }}</b><span class="mono"> 抽成 {{ Math.round(r.fee * 100) }}%・每週上限 {{ fmt(r.cap) }}<template v-if="r.hours">・{{ r.hours[0] }}:00～{{ r.hours[1] }}:00</template></span>
            <small v-if="r.places.length">在：{{ r.places.join('、') }}</small>
            <small :class="{ 'warn-t': !!r.block }">{{ r.block ?? '現在可以洗。' }}</small>
          </div>
          <div class="empty-note">賣東西照收購價，到商店去賣。</div>
        </section>
      </template>
    </SplitView>
  </Dialog>
</template>

<style scoped>
.bl { margin-top: var(--space-4); }
.last { margin-top: var(--space-4); }
.bill { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto 70px minmax(64px, auto) auto; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); background: var(--bg-2); margin-bottom: var(--space-2); font-size: var(--fs-sm); }
.fm { margin: 0; padding: 0 0 0 var(--space-5); }
.bill.inc { grid-template-columns: 22px minmax(0, 1fr) auto; }
.bill.sm { grid-template-columns: minmax(0, 1fr) auto auto; }
.bill.short { box-shadow: inset 3px 0 0 var(--danger); }
.bill.after { opacity: .65; filter: grayscale(.6); }
.bill.skipped, .bill.grace { opacity: .55; }
.ord { color: var(--ink-3); font-size: var(--fs-fine); }
.amt { text-align: right; font-weight: 800; }
.st { font-size: var(--fs-sm); text-align: center; }
.warn-t { color: var(--warn); }
.grow { min-width: 0; }
/* 債的本金與「還清」同一行，欄寬不夠時整組換到名字下面 */
.debt { display: inline-flex; align-items: center; gap: var(--space-2); }
.tagbtn { display: inline-flex; align-items: center; gap: var(--space-2); background: var(--bg-term); border: 0; padding: var(--space-2) var(--space-3); color: var(--ink-2); font-size: var(--fs-fine); font-weight: 800; cursor: pointer; }
.go.left { justify-content: flex-start; flex-wrap: wrap; }
.hintline { margin-top: var(--space-3); }
.lsite { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); margin-top: var(--space-3); font-size: var(--fs-sm); }
.lsite small { color: var(--ink-3); }
.mt { margin-top: var(--space-5); }
.down { display: grid; gap: var(--space-2); margin-bottom: var(--space-3); }
.step { padding: var(--space-3) var(--space-4); background: var(--bg-2); font-size: var(--fs-sm); display: grid; grid-template-columns: 1.2em minmax(0, 1fr); gap: var(--space-1) var(--space-3); align-items: baseline; }
.step .tag { grid-column: 2; justify-self: start; }
.step.now { box-shadow: inset 0 0 0 2px var(--danger); }
.step.next { box-shadow: inset 0 0 0 2px var(--warn); }
.step .mono { color: var(--ink-3); }
@media (max-width: 720px) {
  .bill { grid-template-columns: 22px minmax(0, 1fr) auto; }
  .bill .from { grid-column: 2 / 3; justify-self: start; }
  .bill .st { grid-column: 2 / -1; text-align: left; }
  .bill .skip { grid-column: 2 / 3; justify-self: start; }
}
</style>
