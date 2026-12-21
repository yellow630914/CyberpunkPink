<script setup lang="ts">
import { computed } from 'vue'
import type { ChannelView } from '@engine/src/features/channel'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import TrackBar from '../TrackBar.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useBudgetDraft } from '../../lib/useBudgetDraft'
import { TIER_TEXT, money, signed } from '../../lib/channelView'

/**
 * 左下：預算（UI 6.2、MEDIA 4.2）。帳戶與現金兩格；自有資金與每個金主的公帳各一列（撥進來的錢、可支領額度的條、金主的條件）；
 * 補貼；拿出來（先看預覽，確認才送）。錢、額度、代價全是引擎的 channelView 與 withdrawPreview。
 */
const props = defineProps<{ view: Extract<ChannelView, { open: true }>; draft: ReturnType<typeof useBudgetDraft> }>()
const e = useEngine()
const ui = useUi()
const rules = computed(() => e.channel.rules())
const sponsorOf = (id: string) => props.view.sponsors.find((s) => s.faction === id)
const noReport = (id: string): string => {
  const nr = sponsorOf(id)?.no_report
  if (!nr) return ''
  return [nr.faction ? e.channel.nameOf(nr.faction) : '', nr.npc ? e.channel.nameOf(nr.npc) : ''].filter(Boolean).join('、')
}
async function end(faction: string): Promise<void> {
  const r = await e.channel.endSponsor(faction)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在終止不了。', 'warn')
}
</script>

<template>
  <section class="panel cut pad" data-budget>
    <p class="h">預算<Hint>頻道有自己的錢包。開銷先扣公帳，再扣自有資金，所以你自己投入的錢會留到最後，隨時拿得回來。觀眾的打賞不算預算，直接進上鏡那個人的口袋。公帳每次撥款進來，可支領額度就增加撥款的 {{ rules.quota_pct }}%；超過額度拿出來時，每超過 {{ money(rules.overdraw.per) }}，那個勢力對你的好感 {{ signed(rules.overdraw.favor) }}、敵對值 {{ signed(rules.overdraw.hostility) }}。</Hint></p>
    <div class="two" data-budget-total><MoneyTag kind="acc" :amount="view.budget.total.cred" /><MoneyTag kind="cash" :amount="view.budget.total.cash" /></div>
    <p v-if="view.budget.granted_total > 0" class="t-fine" data-granted-total>公帳已撥進來的合計 <MoneyTag kind="acc" :amount="view.budget.granted_total" :size="12" /></p>
    <template v-for="r in view.budget.rows" :key="r.pool">
      <div class="kv" :data-pool="r.pool"><span>{{ r.pool === 'own' ? '自有資金' : `公帳・${r.name}` }}</span><b><MoneyTag kind="acc" :amount="r.cred" /><template v-if="r.pool === 'own'"> <MoneyTag kind="cash" :amount="r.cash" /></template></b></div>
      <template v-if="r.quota !== null">
        <TrackBar label="可支領額度" :value="r.free" :max="Math.max(1, r.cred)" color="var(--ep)" :height="6" :data-quota="r.pool" />
        <TrackBar v-if="r.over > 0" label="超過額度的部分（拿了有代價）" :value="r.over" :max="Math.max(1, r.cred)" color="var(--ep)" striped :height="6" />
        <div v-if="sponsorOf(r.pool)" class="terms" :data-terms="r.pool">
          <span>每 {{ sponsorOf(r.pool)!.every_weeks }} 週撥 {{ money(sponsorOf(r.pool)!.amount) }}（還有 {{ sponsorOf(r.pool)!.weeks_left }} 週）</span>
          <span v-if="sponsorOf(r.pool)!.plug">；每 {{ sponsorOf(r.pool)!.plug!.every }} 集掛一次業配（酬勞 {{ money(sponsorOf(r.pool)!.plug!.pay) }}，離上次 {{ sponsorOf(r.pool)!.plug!.since_last }} 集<b v-if="sponsorOf(r.pool)!.plug!.due" class="warn-t">，該掛了</b>）</span>
          <span v-if="sponsorOf(r.pool)!.tiers_off.length">；不接{{ sponsorOf(r.pool)!.tiers_off.map((t) => TIER_TEXT[t as keyof typeof TIER_TEXT] ?? t).join('、') }}檔</span>
          <span v-if="noReport(r.pool)">；不能報：{{ noReport(r.pool) }}</span>
          <ReasonButton sm :reason="e.channel.endSponsorBlock(r.pool)" :data-end-sponsor="r.pool" @go="end(r.pool)">終止贊助</ReasonButton>
        </div>
      </template>
    </template>
    <p class="h mt">補貼<Hint>把自己的錢投進預算的自有那一格，沒有代價；隨時拿得回來。</Hint></p>
    <div class="row" data-fund>
      <input v-model.number="draft.fundAmount.value" type="number" min="1" class="num" aria-label="補貼的金額" data-fund-amount>
      <span class="segs"><button type="button" :class="{ on: draft.fundPurse.value === 'cred' }" data-fund-purse="cred" @click="draft.fundPurse.value = 'cred'">帳戶</button><button type="button" :class="{ on: draft.fundPurse.value === 'cash' }" data-fund-purse="cash" @click="draft.fundPurse.value = 'cash'">現金</button></span>
      <ReasonButton sm :reason="draft.fundReason.value" data-fund-go @go="draft.fund()">補貼</ReasonButton>
    </div>
    <p class="h mt">拿出來<Hint>自有資金拿出來沒有代價；公帳在額度以內拿出來沒有代價，超過額度的部分有代價。按下去會先顯示代價，確認之後才會送出。</Hint></p>
    <div class="row" data-withdraw>
      <select v-model="draft.pool.value" class="num" aria-label="從哪裡拿" data-withdraw-pool>
        <option v-for="r in view.budget.rows" :key="r.pool" :value="r.pool">{{ r.pool === 'own' ? '自有資金' : `公帳・${r.name}` }}</option>
      </select>
      <input v-model.number="draft.amount.value" type="number" min="1" class="num" aria-label="拿出來的金額" data-withdraw-amount>
      <span v-if="draft.pool.value === 'own'" class="segs"><button type="button" :class="{ on: draft.purse.value === 'cred' }" data-withdraw-purse="cred" @click="draft.purse.value = 'cred'">帳戶</button><button type="button" :class="{ on: draft.purse.value === 'cash' }" data-withdraw-purse="cash" @click="draft.purse.value = 'cash'">現金</button></span>
      <ReasonButton sm :reason="draft.preview.value.ok ? null : draft.preview.value.block" data-withdraw-go @go="draft.begin()">拿出來</ReasonButton>
    </div>
    <div v-if="draft.confirming.value" class="confirm" data-withdraw-confirm>
      <p v-if="draft.confirming.value.faction === null"><b>自有資金</b>：沒有代價。</p>
      <template v-else>
        <p>額度以內 {{ money(draft.confirming.value.free) }}（沒有代價）；超過額度 {{ money(draft.confirming.value.over) }}。額度 {{ money(draft.confirming.value.quota_before) }} → {{ money(draft.confirming.value.quota_after) }}。</p>
        <p v-if="draft.confirming.value.steps > 0" class="warn-t" data-cost>{{ e.channel.nameOf(draft.confirming.value.faction) }}對你的好感 {{ signed(draft.confirming.value.favor) }}、敵對值 {{ signed(draft.confirming.value.hostility) }}。</p>
        <p v-else data-cost>沒有代價。</p>
      </template>
      <div class="go left"><button type="button" class="btn sm pri" data-withdraw-yes @click="draft.confirm()">確認拿出來</button><button type="button" class="btn sm" data-withdraw-no @click="draft.cancel()">取消</button></div>
    </div>
  </section>
</template>

<style scoped>
.two { display: flex; gap: var(--space-5); flex-wrap: wrap; margin-bottom: var(--space-2); }
.terms { font-size: var(--fs-xs); color: var(--ink-3); margin: var(--space-2) 0 var(--space-3); display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-2); align-items: center; }
.row { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.num { width: 96px; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-3); font: 700 var(--fs-sm) var(--mono); }
select.num { width: auto; max-width: 100%; }
.mt { margin-top: var(--space-5); }
.confirm { margin-top: var(--space-4); padding: var(--space-4); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); }
.confirm p { margin: 0 0 var(--space-2); }
</style>
