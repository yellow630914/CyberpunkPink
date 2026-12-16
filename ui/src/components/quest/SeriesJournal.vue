<script setup lang="ts">
import { computed } from 'vue'
import { tidyTitle } from '../../lib/displayName'
import { useEngine } from '../../stores/engine'
import { MEMBER_STATUS_NAME, MEMBER_TYPE_NAME, SERIES_EXTRA_KINDS, kindName, kindRank } from '../../lib/seriesView'

/**
 * 備忘錄「任務」頁的系列分組（0cs-3D；SERIES 第 8 節）：任務日誌之外，再照種類列委託系列、生活系列、契約系列；
 * 每個系列一張卡：名字、一句簡介、分段與成員（類型、名字、狀態）。故事系列就是上面任務日誌的一條線一組，這裡不重複。
 * 哪些系列看得到、成員什麼狀態、哪些成員還不列，全是引擎的 seriesLog；這裡只排版。
 */
const eng = useEngine()
const kinds = computed(() => {
  const log = eng.series.log()
  return Object.keys(log)
    .filter(k => SERIES_EXTRA_KINDS.includes(k) && (log[k]?.length ?? 0) > 0)
    .sort((a, b) => kindRank(a) - kindRank(b))
    .map(k => ({ kind: k, name: kindName(k), rows: log[k]! }))
})
</script>

<template>
  <section v-if="kinds.length" class="series" data-series-journal>
    <template v-for="g in kinds" :key="g.kind">
      <p class="h gh" data-series-kind :data-kind="g.kind">{{ g.name }}</p>
      <article v-for="s in g.rows" :key="s.id" class="scard" :class="{ done: s.done }" data-series :data-series-id="s.id">
        <header>
          <b data-series-name>{{ tidyTitle(s.name) }}</b>
          <span v-if="eng.series.boundName(s.id)" class="tag" data-series-bound>對象：{{ eng.series.boundName(s.id) }}</span>
          <span v-if="s.done" class="tag" data-series-done>已結束</span>
        </header>
        <p v-if="s.summary" class="sum" data-series-summary>{{ s.summary }}</p>
        <div v-for="(sec, i) in s.sections" :key="i" class="sec" data-series-section>
          <p class="st"><b>{{ sec.title }}</b><small v-if="sec.line">{{ sec.line }}</small></p>
          <ul class="mem">
            <li v-for="m in sec.members" :key="m.type + m.id" data-series-member :data-member="m.id" :data-status="m.status">
              <span class="ty">{{ MEMBER_TYPE_NAME[m.type] ?? m.type }}</span>
              <span class="nm">{{ tidyTitle(m.name) }}</span>
              <span class="tag" :class="m.status">{{ MEMBER_STATUS_NAME[m.status] ?? m.status }}</span>
            </li>
          </ul>
        </div>
      </article>
    </template>
  </section>
</template>

<style scoped>
.series { display: grid; gap: var(--space-3); align-content: start; margin-top: var(--space-4); }
.gh { margin: var(--space-4) 0 0; }
.scard { padding: var(--space-4); background: var(--bg-2); border-radius: 10px; display: grid; gap: var(--space-3); }
.scard.done { opacity: .8; }
.scard header { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.scard header b { font-size: var(--fs-md); }
.sum { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.st { margin: 0; display: flex; align-items: baseline; gap: var(--space-3); flex-wrap: wrap; color: var(--ink-3); font: 900 var(--fs-fine) var(--mono); letter-spacing: 1px; }
.st small { font-weight: 700; letter-spacing: 0; }
.mem { list-style: none; margin: var(--space-2) 0 0; padding: 0; display: grid; gap: var(--space-2); }
.mem li { display: flex; align-items: baseline; gap: var(--space-3); flex-wrap: wrap; font-size: var(--fs-ui); }
.nm { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.ty { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-term); color: var(--ink-3); flex: none; }
.tag { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); flex: none; }
.tag.active, .tag.waiting { color: var(--a); }
.tag.done { color: var(--ok); }
.tag.failed, .tag.gone { color: var(--warn); }
</style>
