<script setup lang="ts">
import { computed } from 'vue'
import { useEditor } from '../../stores/editor'
import { kindName } from '../../lib/seriesView'

/** 「任務」底下的系列資料夾（0cs-3D；SERIES 第 9 節）：照種類分資料夾，每個系列一列（成員數、引用不存在的成員數）；任務線推出來的故事系列也在，點了選到那條任務線。 */
const ed = useEditor()
/** 資料自己寫的系列（委託、生活、契約）排前面；任務線推出來的故事、傳奇系列排後面、預設收起來（只改顯示順序） */
const ORDER = ['commission_series', 'life', 'contract', 'legend', 'story']
const rank = (k: string): number => { const i = ORDER.indexOf(k); return i < 0 ? ORDER.length : i }
const folded = (k: string): boolean => k === 'story' || k === 'legend'
const folders = computed(() => {
  const by = new Map<string, typeof ed.seriesRows>()
  for (const r of ed.seriesRows) by.set(r.kind, [...(by.get(r.kind) ?? []), r])
  return [...by.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).map(([kind, rows]) => ({ kind, name: kindName(kind), rows }))
})
const go = (r: { id: string; derived: boolean }): boolean => ed.select(r.derived ? 'quest' : 'series', r.id)
</script>

<template>
  <aside class="panel cut pad sf" aria-label="系列資料夾" data-series-folders>
    <p class="h">系列資料夾</p>
    <div v-if="!folders.length" class="empty-note">世界裡沒有系列。</div>
    <component :is="folded(f.kind) ? 'details' : 'div'" v-for="f in folders" :key="f.kind" class="fold" :open="folded(f.kind) && f.rows.some(x => ed.seriesId === x.id) ? true : undefined">
      <component :is="folded(f.kind) ? 'summary' : 'p'" class="k gh" data-series-folder :data-kind="f.kind">{{ f.name }}（{{ f.rows.length }}）</component>
      <button v-for="r in f.rows" :key="r.id" type="button" class="lrow" :class="{ on: ed.seriesId === r.id }" data-series-row :data-series="r.id" @click="go(r)">
        <span class="grow"><b class="ellipsis">{{ r.name }}</b><small class="mono ellipsis">{{ r.id }}</small></span>
        <small v-if="r.missing" class="miss" data-series-missing>缺 {{ r.missing }}</small>
        <small class="k">{{ r.members }} 件</small>
      </button>
    </component>
  </aside>
</template>

<style scoped>
.sf { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.fold { display: grid; gap: var(--space-2); }
summary.gh { cursor: pointer; }
.gh { padding: var(--space-3) 0 var(--space-1); }
.lrow { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; cursor: pointer; width: 100%; font-family: inherit; min-width: 0; }
.lrow:hover { background: var(--bg-3); }
.lrow.on { box-shadow: inset 3px 0 0 var(--a); background: var(--bg-3); }
.grow { flex: 1; min-width: 0; }
.lrow small { display: block; font-size: var(--fs-tiny); color: var(--ink-3); }
.ellipsis { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.miss { color: var(--danger) !important; }
</style>
