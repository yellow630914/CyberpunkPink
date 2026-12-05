<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { UsageRow, UsageScope, UsageTotals } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { fmtMs, fmtNum, fmtPct, kindText } from '../../lib/workshopFormat'
import Tabs from '../Tabs.vue'
import Hint from '../Hint.vue'

/**
 * 用量（PROMPTS 2.11）：每一次請求一筆，存在這個瀏覽器、和存檔分開、保留 30 天。三種彙整（每個任務、每個來源與模型、每天）和提示都是引擎的 summarizeUsage；
 * 這裡只切範圍、切彙整、列出來。試跑另外標、次數另計。
 */
const ws = useWorkshop()
onMounted(() => { void ws.loadUsage() })
const SCOPES: Array<{ id: UsageScope; label: string }> = [{ id: 'save', label: '這一局' }, { id: 'week', label: '這週' }, { id: 'all', label: '全部' }]
type By = 'task' | 'source' | 'day'
const by = ref<By>('task')
const BYS = [{ id: 'task', label: '每個任務' }, { id: 'source', label: '每個來源與模型' }, { id: 'day', label: '每天' }]
const sum = computed(() => ws.usageSummary)
const rows = computed<UsageRow[]>(() => (by.value === 'task' ? sum.value.byTask : by.value === 'source' ? sum.value.bySource : [...sum.value.byDay].reverse()))
const failText = (t: UsageTotals): string => Object.entries(t.failuresByKind).map(([k, n]) => `${kindText(k as never)} ${n}`).join('、')
const scope = computed({ get: () => ws.usageScope, set: (v: UsageScope) => ws.setUsageScope(v) })
</script>

<template>
  <div data-usage-pane>
    <h3>用量<Hint title="用量">每一次請求記一筆（自動重試與備用模型各一筆），統計存在這個瀏覽器、不送到任何地方，保留 {{ ws.USAGE_KEEP_DAYS }} 天，更早的自動修掉。「這一局」只看這一局的請求；試跑另外標、次數另計。</Hint></h3>
    <p class="note" data-usage-keep>記在這個瀏覽器，和存檔分開；保留 {{ ws.USAGE_KEEP_DAYS }} 天。</p>
    <p v-if="ws.usageNote" class="note" data-usage-note>{{ ws.usageNote }}</p>
    <div class="usage-bar">
      <Tabs v-model="scope" :tabs="SCOPES" />
      <Tabs v-model="by" :tabs="BYS" />
    </div>

    <p v-if="sum.count === 0" class="empty-note" data-usage-empty>這個範圍裡還沒有請求。AI 開著、做一次行動（或在任務頁試跑）之後這裡會有紀錄。</p>
    <template v-else>
      <div class="kpis" data-usage-total>
        <div class="kpi"><small>請求</small><b>{{ fmtNum(sum.total.requests) }}</b><em v-if="sum.total.trialRequests">另有試跑 {{ sum.total.trialRequests }}</em></div>
        <div class="kpi"><small>輸入／輸出 token</small><b>{{ fmtNum(sum.total.input) }}／{{ fmtNum(sum.total.output) }}</b></div>
        <div class="kpi"><small>快取命中率</small><b>{{ fmtPct(sum.total.cacheHitRate) }}</b><em>讀 {{ fmtNum(sum.total.cacheRead) }}・寫 {{ fmtNum(sum.total.cacheWrite) }}</em></div>
        <div class="kpi"><small>失敗率</small><b>{{ fmtPct(sum.total.failureRate) }}</b><em>{{ failText(sum.total) || '沒有失敗' }}</em></div>
        <div class="kpi"><small>延遲（平均／第 90 百分位）</small><b>{{ fmtMs(sum.total.avgMs) }}／{{ fmtMs(sum.total.p90Ms) }}</b></div>
        <div class="kpi"><small>退路率／夾值率</small><b>{{ fmtPct(sum.total.fallbackRate) }}／{{ fmtPct(sum.total.clampRate) }}</b></div>
      </div>

      <div v-if="sum.hints.length" class="hints" data-usage-hints>
        <p v-for="h in sum.hints" :key="`${h.task}:${h.code}`" class="hint-row" data-usage-hint>{{ h.message }}</p>
      </div>

      <div class="tbl" role="table" :aria-label="`用量：${BYS.find((b) => b.id === by)?.label}`" data-usage-table :data-by="by">
        <div class="tr th" role="row"><span>{{ by === 'day' ? '日期' : by === 'task' ? '任務' : '來源／模型' }}</span><span>請求</span><span>輸入</span><span>輸出</span><span>快取</span><span data-hit-col="game">每局（估計）</span><span data-hit-col="scene">場景（估計）</span><span data-hit-col="request">每次（估計）</span><span>失敗</span><span>延遲</span><span>退路／夾值</span></div>
        <div v-for="r in rows" :key="r.key" class="tr" role="row" :data-row="r.key">
          <span class="k">{{ by === 'task' ? ws.label(r.key).name : r.key }}<small v-if="by === 'task'" class="mono">{{ r.key }}</small></span>
          <span data-label="請求">{{ r.requests }}<small v-if="r.trialRequests">＋試跑 {{ r.trialRequests }}</small></span>
          <span data-label="輸入">{{ fmtNum(r.input) }}</span>
          <span data-label="輸出">{{ fmtNum(r.output) }}</span>
          <span data-label="快取">{{ fmtPct(r.cacheHitRate) }}</span>
          <span data-label="每局（估計）" data-hit="game">{{ fmtPct(r.hitGame) }}</span>
          <span data-label="場景（估計）" data-hit="scene">{{ fmtPct(r.hitScene) }}</span>
          <span data-label="每次（估計）" data-hit="request">{{ fmtPct(r.hitRequest) }}</span>
          <span data-label="失敗">{{ fmtPct(r.failureRate) }}<small v-if="r.failures">{{ failText(r) }}</small></span>
          <span data-label="延遲">{{ fmtMs(r.avgMs) }}<small>p90 {{ fmtMs(r.p90Ms) }}</small></span>
          <span data-label="退路／夾值">{{ fmtPct(r.fallbackRate) }}／{{ fmtPct(r.clampRate) }}</span>
        </div>
      </div>
      <p class="note">每局、場景、每次的命中率是估計：照每一層的字數比例分輸入的 token，前面的層先命中；沒有分層資料的列顯示「—」。</p>
      <p class="note">沒有設價目，所以不估花費。</p>
    </template>
  </div>
</template>

<style scoped>
.usage-bar { display: flex; gap: var(--space-4); flex-wrap: wrap; margin-bottom: var(--space-4); align-items: center; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: var(--space-3); margin-bottom: var(--space-4); }
.kpi { background: var(--bg-2); padding: var(--space-3) var(--space-4); display: grid; gap: var(--space-1); min-width: 0; }
.kpi small { font-size: var(--fs-fine); color: var(--ink-3); font-weight: 800; }
.kpi b { font: 800 var(--fs-card) var(--mono); overflow-wrap: anywhere; }
.kpi em { font-style: normal; font-size: var(--fs-fine); color: var(--ink-3); }
.hints { display: grid; gap: var(--space-2); margin-bottom: var(--space-4); }
.hint-row { margin: 0; padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--ap); font-size: var(--fs-sm); line-height: 1.6; }
.tbl { display: grid; gap: var(--space-1); }
.tr { display: grid; grid-template-columns: minmax(150px, 2fr) repeat(10, minmax(0, 1fr)); gap: var(--space-3); align-items: baseline; padding: var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); min-width: 0; }
.tr > span { min-width: 0; overflow-wrap: anywhere; }
.tr small { display: block; color: var(--ink-3); font-size: var(--fs-tiny); }
.tr.th { background: transparent; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); }
.tr .k { font-weight: 800; }
.mono { font-family: var(--mono); }
@media (max-width: 720px) {
  .tr { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .tr.th { display: none; }
  .tr .k { grid-column: 1 / -1; }
  .tr > span[data-label]::before { content: attr(data-label) "　"; color: var(--ink-3); font-size: var(--fs-tiny); font-weight: 800; }
}
</style>
