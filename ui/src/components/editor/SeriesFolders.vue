<script setup lang="ts">
import { computed } from 'vue'
import { useEditor } from '../../stores/editor'
import { kindName, kindRank } from '../../lib/seriesView'

/** 「任務」底下的系列資料夾（0cs-3D；SERIES 第 9 節）：照種類分資料夾，每個系列一列（成員數、引用不存在的成員數）；任務線推出來的故事系列也在，點了選到那條任務線。 */
const ed = useEditor()
const folders = computed(() => {
  const by = new Map<string, typeof ed.seriesRows>()
  for (const r of ed.seriesRows) by.set(r.kind, [...(by.get(r.kind) ?? []), r])
  return [...by.entries()].sort((a, b) => kindRank(a[0]) - kindRank(b[0])).map(([kind, rows]) => ({ kind, name: kindName(kind), rows }))
})
const go = (r: { id: string; derived: boolean }): void => ed.select(r.derived ? 'quest' : 'series', r.id)
</script>

<template>
  <aside class="panel cut pad sf" aria-label="系列資料夾" data-series-folders>
    <p class="h">系列資料夾</p>
    <div v-if="!folders.length" class="empty-note">世界裡沒有系列。</div>
    <template v-for="f in folders" :key="f.kind">
      <p class="k gh" data-series-folder :data-kind="f.kind">{{ f.name }}（{{ f.rows.length }}）</p>
      <button v-for="r in f.rows" :key="r.id" type="button" class="lrow" :class="{ on: ed.seriesId === r.id }" data-series-row :data-series="r.id" @click="go(r)">
        <span class="grow"><b class="ellipsis">{{ r.name }}</b><small class="mono ellipsis">{{ r.id }}</small></span>
        <small v-if="r.missing" class="miss" data-series-missing>缺 {{ r.missing }}</small>
        <small class="k">{{ r.members }} 件</small>
      </button>
    </template>
  </aside>
</template>

<style scoped>
.sf { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.gh { padding: var(--space-3) 0 var(--space-1); }
.lrow { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; cursor: pointer; width: 100%; font-family: inherit; min-width: 0; }
.lrow:hover { background: var(--bg-3); }
.lrow.on { box-shadow: inset 3px 0 0 var(--a); background: var(--bg-3); }
.grow { flex: 1; min-width: 0; }
.lrow small { display: block; font-size: var(--fs-tiny); color: var(--ink-3); }
.ellipsis { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.miss { color: var(--danger) !important; }
</style>
