<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { ownReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { pctText, weekHoursText } from '../../lib/shopView'

/**
 * 在自己的店工作（UI 3.12 節、DOWNTIME 4.1b）：選 2、4、6、8 小時（引擎的 shopView.hours），顯示這一班可能得到什麼（店面的獎勵與機率）、這一週待了幾小時與折算的班數。
 * 做是引擎的 workShift；能不能做與原因是 shopShiftBlock。家園的店面分頁與打工的對話框共用這一塊。
 */
const props = defineProps<{ base: string }>()
const e = useEngine()
const ui = useUi()
const v = computed(() => e.shop.view(props.base))
/** 一起顧店的夥伴（名冊上的人；引擎的 shopView.partners 給名單、帶不帶得了與原因；夥伴不領薪；這一班親密度會加多少是引擎給的 gain，0 就不顯示） */
const partner = ref('')
const partners = computed(() => v.value?.partners ?? [])
const partnerWhy = computed(() => partners.value.find((p) => p.id === partner.value)?.reason ?? null)
/** 「2、4、6 或 8」：引擎的 shopView.hours 排成字 */
const hoursText = (hs: number[]): string => (hs.length < 2 ? hs.join('') : `${hs.slice(0, -1).join('、')} 或 ${hs[hs.length - 1]}`)

async function shift(hours: number) {
  const r = await e.shop.shift(hours, props.base, partner.value || undefined)
  const why = failText(r, '現在做不了這一班。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(ownReport(r)?.outcome.summary ?? '這一班做完了。')
}
</script>

<template>
  <div v-if="v" class="shift" data-shop-shift>
    <p class="h">在自己的店工作<Hint title="在自己的店工作">一班 {{ hoursText(v.hours) }} 小時，花的是遊戲裡的時間，不領時薪：店的收益是每週的營收。每滿一班（累計），這一週的營收就有加成；經營的檢定照你的基本功擲骰，結果決定這一班帶回東西的機會。</Hint></p>
    <div class="kv"><span>這一週待了</span><b class="mono" data-shift-week>{{ weekHoursText(v) }}</b></div>
    <div v-if="v.rewards.length" class="rw" data-shift-rewards><span class="k">這一班可能得到</span><span v-for="r in v.rewards" :key="r.id" class="tag" :data-reward="r.id">{{ r.name }} {{ pctText(r.chance) }}</span></div>
    <div v-else class="k">這一種店沒有額外的收穫，只加營收。</div>
    <div v-if="partners.length" class="pt" data-shift-partners>
      <label for="shift-with" class="k">一起顧店</label>
      <select id="shift-with" v-model="partner" class="sel" data-shift-with>
        <option value="">自己一個人</option>
        <option v-for="p in partners" :key="p.id" :value="p.id" :data-partner-gain="p.gain">{{ p.name }}<template v-if="p.gain > 0">・親密度 +{{ p.gain }}</template><template v-if="!p.ok">（{{ p.reason }}）</template></option>
      </select>
      <Hint title="帶夥伴顧店">名冊上的夥伴陪你顧這一班：對方忙到下班，不領薪。今天還沒陪過你的夥伴，這一班會增加親密度，增加多少標在名字後面；已經陪過的不再增加。</Hint>
    </div>
    <p v-if="partnerWhy" class="k" data-partner-why>{{ partnerWhy }}</p>
    <div class="opts">
      <ReasonButton v-for="h in v.hours" :key="h" sm pri :reason="e.shop.shiftBlock(h, base, partner || undefined)" :data-shift-hours="h" @go="shift(h)">{{ h }} 小時</ReasonButton>
    </div>
  </div>
</template>

<style scoped>
.shift { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-3); }
.h { margin: 0; display: flex; gap: var(--space-3); align-items: center; font-weight: 800; }
.kv { display: flex; gap: var(--space-3); font-size: var(--fs-sm); }
.kv span { color: var(--ink-3); }
.rw { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; font-size: var(--fs-sm); }
.pt { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; font-size: var(--fs-sm); }
.sel { max-width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 700 var(--fs-sm) var(--font); }
.opts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
