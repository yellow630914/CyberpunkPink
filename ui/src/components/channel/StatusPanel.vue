<script setup lang="ts">
import { computed } from 'vue'
import type { ChannelView } from '@engine/src/features/channel'
import Hint from '../Hint.vue'
import { useEngine } from '../../stores/engine'
import { curvePoints, money, recoCells, signed, subsCurve } from '../../lib/channelView'

/**
 * 左上：頻道名與等級（編制幾格）、訂閱與公信力兩個大數字、最近十集的訂閱曲線、推薦權重的七格、離下一級還差多少（UI 6.2）。
 * 數字都是引擎的 channelView；曲線只是把引擎記的每一集的訂閱增減接起來。
 */
const props = defineProps<{ view: Extract<ChannelView, { open: true }> }>()
const e = useEngine()
const week = computed(() => e.channel.lastWeek())
const cells = computed(() => recoCells(props.view.reco_range))
const curve = computed(() => subsCurve([...props.view.recent].reverse(), props.view.subs))
</script>

<template>
  <section class="panel cut pad" data-status>
    <p class="h">頻道<Hint>等級由訂閱決定：每升一級，編制多一格。推薦權重直接降低開一集的難度，每週往 0 回一格。</Hint></p>
    <div class="two">
      <div><small class="k">訂閱</small><div class="big-num" data-subs>{{ money(view.subs) }}</div></div>
      <div><small class="k">公信力</small><div class="big-num" data-cred>{{ view.credibility }}</div></div>
    </div>
    <svg v-if="curve.length > 1" class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" data-curve :aria-label="`最近 ${curve.length - 1} 集的訂閱，從 ${curve[0]} 到 ${view.subs}`">
      <polyline :points="curvePoints(curve)" fill="none" stroke="var(--a)" stroke-width="2" vector-effect="non-scaling-stroke" />
    </svg>
    <p v-else class="t-fine" data-no-curve>還沒有開過節目，沒有曲線。</p>
    <p class="h">推薦權重 <span data-reco>{{ view.reco > 0 ? '+' : '' }}{{ view.reco }}</span><Hint>權重的範圍是 {{ signed(view.reco_range.min) }}～{{ signed(view.reco_range.max) }}。平台改演算法、限流成人內容或推薦你時，權重會 ±{{ view.reco_range.step }}，持續一週。權重會直接降低開一集的難度。</Hint></p>
    <div class="wt" :style="{ '--n': cells.length }"><i v-for="n in cells" :key="n" :class="{ on: n === view.reco, neg: n < 0, pos: n > 0 }" :data-reco-cell="n" /></div>
    <div class="kv"><span>等級</span><b data-level>{{ view.level }} 級・編制 {{ view.seats }} 格</b></div>
    <div v-if="week" class="week" data-last-week>
      <p class="h">上週</p>
      <div class="kv"><span>訂閱</span><b class="mono" data-week-subs>{{ money(week.subs_before) }} → {{ money(week.subs_after) }}</b></div>
      <div class="kv"><span>開了</span><b data-week-eps>{{ week.episodes }} 集節目、{{ week.lives }} 場直播</b></div>
      <div class="kv"><span>流失與成長</span><b class="mono" data-week-flow>{{ signed(-week.loss) }}／{{ signed(week.growth) }}</b></div>
      <div class="kv"><span>薪水與撥款</span><b class="mono" data-week-money>{{ money(week.wages) }}／{{ money(week.sponsored) }}</b></div>
      <p v-if="week.unpaid > 0" class="t-fine warn-t" data-week-unpaid>有 {{ week.unpaid }} 個位子的薪水付不出來。</p>
    </div>
    <div class="kv"><span>離下一級</span><b data-next>{{ view.next ? `訂閱還差 ${money(view.next.gap)}（到 ${money(view.next.at)}）` : '最高級' }}</b></div>
  </section>
</template>

<style scoped>
.two { display: flex; gap: var(--space-5); align-items: end; flex-wrap: wrap; }
.spark { width: 100%; height: 38px; margin: var(--space-3) 0; background: var(--bg-term); }
.week { display: grid; gap: var(--space-2); margin: var(--space-3) 0; }
.wt { display: grid; grid-template-columns: repeat(var(--n, 7), 1fr); gap: var(--space-2); margin-bottom: var(--space-3); }
.wt i { height: 10px; background: var(--bg-2); border-radius: 2px; }
.wt i.on { background: var(--a); }
</style>
