<script setup lang="ts">
import { computed } from 'vue'
import { hintShown } from '../../lib/hoursShown'
import { useRouter } from 'vue-router'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 備忘錄「線索」頁（0cs-2D；SERIES 第 5 節、第 8 節）：已知（還沒做）、做完、過期三段。
 * 哪些線索已知、做完、過期、離過期還有幾天、從哪裡得知都是引擎的 leadLog；這裡只排版。
 */
const eng = useEngine()
const ui = useUi()
const router = useRouter()
const log = computed(() => eng.leads.log())
/** 得知的管道（引擎記的 from）的顯示字；沒列到的原樣顯示 */
const FROM_NAME: Record<string, string> = { board: '牆報', fixer: '中間人', ask: '打聽', informant: '線人', bridge: '讀橋', rumor: '傳聞', shop: '店面', away: '外出' }
const districtName = (id: string | null): string => (id ? (eng.contentName('district', id) ?? id) : '')
const blockName = (id: string): string => (eng.contentName('block', id) ?? '')
/** 「帶我去」：和任務日誌同一套（ui.requestGuide → 主畫面的 goToPlace）；街區是內容資料寫的，沒寫就沒有這顆 */
function guide(r: { id: string; hint: string }, block: string): void {
  ui.requestGuide({ quest: '', node: '', role: 'report', status: 'active', priority: 'quest', title: r.hint, where: { kind: 'block', id: block, name: blockName(block) } } as never)
  if (router.currentRoute.value.path !== '/') void router.push('/')
}
const sections = computed(() => [
  { id: 'known', title: '已知', rows: log.value.known, empty: '還沒有得知的線索。牆報、中間人、打聽、線人都能得知。' },
  { id: 'done', title: '做完', rows: log.value.done, empty: '' },
  { id: 'gone', title: '過期', rows: log.value.gone, empty: '' },
])
const total = computed(() => log.value.known.length + log.value.done.length + log.value.gone.length)
</script>

<template>
  <section class="leads" data-lead-journal>
    <template v-for="sec in sections" :key="sec.id">
      <template v-if="sec.rows.length || sec.id === 'known'">
        <p class="h" data-lead-section :data-section="sec.id">{{ sec.title }}<span class="n">{{ sec.rows.length }}</span></p>
        <p v-if="!sec.rows.length && total === 0" class="empty-note" data-lead-empty>{{ sec.empty }}</p>
        <article v-for="r in sec.rows" :key="r.id" class="lead" :class="sec.id" data-lead :data-lead-id="r.id" :data-state="sec.id">
          <p class="hint" data-lead-hint>{{ hintShown(r.hint) }}</p>
          <p class="meta">
            <span v-if="districtName(r.district)" class="tag">{{ districtName(r.district) }}</span>
            <span v-if="eng.leads.blockOf(r.id)" class="tag" data-lead-block>{{ blockName(eng.leads.blockOf(r.id)!) }}</span>
            <span v-if="r.from" class="tag">{{ FROM_NAME[r.from] ?? r.from }}</span>
            <span v-if="r.series" class="tag">系列</span>
            <span v-if="r.days_left !== null" class="tag left" :class="{ soon: r.days_left <= 1 }" data-lead-left>{{ r.days_left <= 0 ? '今天過期' : `剩 ${r.days_left} 天` }}</span>
          </p>
          <p v-if="sec.id === 'known' && eng.leads.blockOf(r.id)"><button type="button" class="btn sm" data-lead-guide @click="guide(r, eng.leads.blockOf(r.id)!)">帶我去</button></p>
          <p v-else-if="sec.id === 'known'" class="where" data-lead-where>地圖上有一格 ◆ 是這條線索；到那個區走走看。</p>
        </article>
      </template>
    </template>
  </section>
</template>

<style scoped>
.leads { display: grid; gap: var(--space-3); align-content: start; }
.h .n { margin-left: var(--space-3); color: var(--ink-3); font-weight: 800; }
.lead { padding: var(--space-4); background: var(--bg-2); border-radius: 10px; display: grid; gap: var(--space-2); }
.lead.done, .lead.gone { opacity: .75; }
.lead.gone .hint { text-decoration: line-through; }
.hint { margin: 0; font-size: var(--fs-ui); line-height: 1.6; overflow-wrap: anywhere; }
.meta { margin: 0; display: flex; gap: var(--space-2); flex-wrap: wrap; }
.tag { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-term); color: var(--ink-3); }
.where { margin: 0; font-size: var(--fs-fine); color: var(--ink-3); }
.tag.left.soon { color: var(--warn); }
</style>
