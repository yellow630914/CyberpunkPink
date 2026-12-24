<script setup lang="ts">
import { vRevealAsk } from '../../lib/revealDetail'
import { computed, ref, watch } from 'vue'
import type { BaseView } from '@engine/src/features/home'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { moneyKind, failText, rentPoolOf } from '../../lib/lifeView'
import { leftText } from '../../lib/homeView'
import { fmt } from '../../lib/price'

/**
 * 家園的抬頭（UI 第 12 節）：住處名與所在、等級與上限、地圖大小、隱蔽、週租；施工中顯示還剩幾天；升級先顯示費用與工期。
 * 名字、等級、費用、工期、原因都是引擎的（homeView、upgradeBlock）；這裡只排版。
 */
const props = defineProps<{ base: BaseView; size: string | null }>()
const emit = defineEmits<{ (e: 'tab', id: string): void }>()
const e = useEngine()
const ui = useUi()
/** 週租實際付哪一種（帳單那一項）；押金的 pool 不是它 */
const rentKind = computed(() => moneyKind(rentPoolOf(e.bills.preview(), props.base.home ? 'rent' : `rent:${props.base.id}`, props.base.pool)))
/** 升級花的錢多又退不了：按下去先問一次（同一處的寫法和「請他搬走」一樣） */
const asking = ref(false)
watch(() => [props.base.id, props.base.level, props.base.upgrade?.cost], () => { asking.value = false })
async function upgrade() {
  asking.value = false
  const r = await e.home.upgrade(props.base.id)
  const why = failText(r, '現在升不了級。')
  ui.toast(why ?? (lastReport(r)?.outcome.summary ?? '升級開工了。'), why ? 'warn' : undefined)
}
</script>

<template>
  <section class="panel cut pad" data-home-head>
    <div class="k">{{ base.home ? '家' : '安全屋' }}・{{ base.districtName }}・{{ base.blockName }}</div>
    <h2>{{ base.name }}</h2>
    <div class="chips">
      <span class="tag" data-level>{{ base.level }} 級（上限 {{ base.max_level }}）</span>
      <span v-if="size" class="tag" data-size>{{ size }}</span>
      <span class="tag" data-conceal>隱蔽 {{ base.conceal }}</span>
      <span class="tag" data-rent>{{ base.owned ? '管理費' : '週租' }} <MoneyTag :kind="rentKind" :amount="base.charge" :size="11" /></span>
      <Hint title="等級與地圖大小">升級時地圖往外擴大，原本的房間與家具不動；工期內等級還是舊的。隱蔽越高，闖空門與上門的人越不容易找到你。</Hint>
    </div>
    <p v-if="base.construction" class="note" data-construction>施工中：{{ base.construction.label }}，還剩 {{ leftText(base.construction.left_minutes) }}。</p>
    <div class="go left">
      <template v-if="base.upgrade && asking">
        <span class="ask" data-upgrade-ask>升到 {{ base.upgrade.to }} 級要花 {{ fmt(base.upgrade.cost) }}，工期 {{ base.upgrade.days }} 天。確定嗎？</span>
        <button type="button" class="btn sm pri" data-upgrade-confirm v-reveal-ask @click="upgrade">確定</button>
        <button type="button" class="btn sm" data-upgrade-cancel @click="asking = false">取消</button>
      </template>
      <ReasonButton v-else-if="base.upgrade" sm pri :reason="e.home.upgradeBlock(base.id)" data-upgrade @go="asking = true">
        升級（{{ base.upgrade.to }} 級）・{{ fmt(base.upgrade.cost) }}<span class="days">・{{ base.upgrade.days }} 天</span>
      </ReasonButton>
      <button type="button" class="btn sm" data-to-place @click="emit('tab', 'place')">搬家與住處</button>
    </div>
    <!-- 升級費用從哪個錢包扣：直接寫在按鈕旁邊（按鈕是粉紅底，圖示放進去看不見；手機也沒有滑鼠停上去的提示；0gr-3） -->
    <p v-if="base.upgrade" class="pay t-fine" data-upgrade-pay>升級費 {{ fmt(base.upgrade.cost) }}：先扣帳戶<MoneyTag kind="acc" icon-only :size="16" />，帳戶不夠才扣現金晶片<MoneyTag kind="cash" icon-only :size="16" />。</p>
  </section>
</template>

<style scoped>
h2 { margin: var(--space-1) 0 var(--space-3); font-size: var(--fs-section); }
.chips { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
.go.left { justify-content: flex-start; flex-wrap: wrap; margin-top: var(--space-3); }
.note { margin: var(--space-3) 0 0; font-size: var(--fs-sm); color: var(--warn); }
.ask { font-size: var(--fs-fine); color: var(--warn); align-self: center; }
.days { margin-left: var(--space-1); }
.pay { margin: var(--space-3) 0 0; color: var(--ink-2); display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
</style>
