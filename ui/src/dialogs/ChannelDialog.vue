<script setup lang="ts">
import { computed, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import Tabs from '../components/Tabs.vue'
import MoneyTag from '../components/MoneyTag.vue'
import OpenForm from '../components/channel/OpenForm.vue'
import StatusPanel from '../components/channel/StatusPanel.vue'
import BudgetPanel from '../components/channel/BudgetPanel.vue'
import EpisodePanel from '../components/channel/EpisodePanel.vue'
import PreviewPanel from '../components/channel/PreviewPanel.vue'
import SidePanels from '../components/channel/SidePanels.vue'
import { useGame } from '../stores/game'
import { useEngine } from '../stores/engine'
import { useEpisodeDraft } from '../lib/useEpisodeDraft'
import { useBudgetDraft } from '../lib/useBudgetDraft'
import { useGuides } from '../lib/useGuides'
import { money } from '../lib/channelView'

/**
 * 頻道（UI 6.2 節，規則 MEDIA 第 4 節）。三欄：頻道與預算；開一集與預覽；事件、編制、最近的集數、設備。
 * 每一集當場結算：1d20 ＋ 上鏡者的主要基本功 ＋ 設備（最多 +6）＋ 編制 ＋ 料的加成，對 12 − 推薦權重（沒有媒體型技能 +3）。
 * 這個元件只編排：讀引擎（stores/engine.ts 的 channel）、呼叫它的動作；機率、評價、能不能開、灰掉的原因全是引擎的答案。
 * 手機版：頻道與預算收成頂端一條（訂閱、預算兩個數字，點開展開）；開一集佔整頁一步一段往下捲；事件、編制、集數、設備在第二個分頁。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const g = useGame()
const e = useEngine()
useGuides().trigger('g_channel')
const view = computed(() => e.channel.view())
const open = computed(() => (view.value.open ? view.value : null))
const mtab = ref('show')
const leftOpen = ref(false)
const episode = useEpisodeDraft()
const budget = useBudgetDraft()
/** 待處理裡屬於頻道的事件（現有的事件佇列）；沒有就不顯示這一塊 */
const events = computed(() => g.pending.filter((p) => p.kind === '頻道').map((p) => ({ id: p.id, kind: p.kind, title: p.title, body: p.body, ...(p.due ? { due: p.due } : {}) })))
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="頻道" :sub="open ? `「${open.name}」・${open.level} 級・編制 ${open.seats} 格` : '還沒有頻道'" size="xl">
    <template v-if="open" #header><Tabs v-model="mtab" class="mtabs" :tabs="[{ id: 'show', label: '開一集' }, { id: 'more', label: '事件與編制' }]" /></template>
    <OpenForm v-if="!open" />
    <div v-else class="chg" :data-m="mtab" :data-left="leftOpen ? 'open' : 'closed'">
      <button type="button" class="strip" data-strip :aria-expanded="leftOpen" @click="leftOpen = !leftOpen">
        <span><small class="k">訂閱</small> <b class="mono">{{ money(open.subs) }}</b></span>
        <span><small class="k">預算</small> <MoneyTag kind="acc" :amount="open.budget.total.cred" /> <MoneyTag kind="cash" :amount="open.budget.total.cash" /></span>
        <span class="k">{{ leftOpen ? '收起' : '展開' }}</span>
      </button>
      <aside class="stack left">
        <StatusPanel :view="open" />
        <BudgetPanel :view="open" :draft="budget" />
      </aside>
      <section class="stack mid">
        <EpisodePanel :view="open" :draft="episode" />
        <PreviewPanel :view="open" :draft="episode" />
      </section>
      <aside class="stack right">
        <SidePanels :view="open" :events="events" />
      </aside>
    </div>
  </Dialog>
</template>

<style scoped>
.mtabs { display: none; }
.strip { display: none; }
.chg { display: grid; grid-template-columns: 270px minmax(0, 1fr) 290px; gap: 12px; align-items: start; }
@media (max-width: 1200px) { .chg { grid-template-columns: 250px minmax(0, 1fr); } .right { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; align-items: start; } }
@media (max-width: 720px) {
  .mtabs { display: flex; }
  .chg { grid-template-columns: minmax(0, 1fr); }
  .strip { display: flex; gap: var(--space-5); align-items: center; justify-content: space-between; flex-wrap: wrap; padding: var(--space-4); background: var(--bg-2); border: 0; color: var(--ink); cursor: pointer; font: 700 var(--fs-sm) var(--font); box-shadow: inset 0 0 0 2px var(--line); }
  .chg[data-m="show"] .right { display: none; }
  .chg[data-m="more"] .left, .chg[data-m="more"] .mid, .chg[data-m="more"] .strip { display: none; }
  .chg[data-left="closed"] .left { display: none; }
  .right { grid-template-columns: minmax(0, 1fr); }
}
</style>
