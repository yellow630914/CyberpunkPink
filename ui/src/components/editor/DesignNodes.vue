<script setup lang="ts">
import type { DesignerNode, DesignerOption, DesignerOutline, DesignerCatalog } from '@engine/src'
import DesignSide from './DesignSide.vue'
import { BEAT_KIND_NAME, beatName } from '../../lib/designView'

/** 設計面板的任務點內容（SD-2）：照大綱的順序一點一張，收合時看得到開頭的字，打開就能改。只編排。 */
const props = defineProps<{ outline: DesignerOutline; nodes: readonly DesignerNode[]; catalog: DesignerCatalog }>()
const emit = defineEmits<{ (e: 'change', v: DesignerNode[]): void }>()
const nodeOf = (key: string): DesignerNode | undefined => props.nodes.find(n => n.key === key)
const put = (n: DesignerNode): void => emit('change', props.nodes.map(x => (x.key === n.key ? n : x)))
const putOption = (n: DesignerNode, i: number, o: DesignerOption): void => put({ ...n, options: n.options.map((x, j) => (j === i ? o : x)) })
</script>

<template>
  <div class="list" data-design-nodes>
    <template v-for="(b, i) in outline.beats" :key="b.key">
      <details v-for="n in [nodeOf(b.key)].filter(x => x !== undefined)" :key="n.key" class="card" :data-key="b.key" data-design-node>
        <summary><b>{{ beatName(b, i) }}</b><span class="k">{{ BEAT_KIND_NAME[b.kind] ?? b.kind }}</span><span class="peek">{{ n.text }}</span></summary>
        <DesignSide :side="n" :endings="outline.endings" :catalog="catalog" :text-only="n.options.length > 0" @change="put($event as DesignerNode)" />
        <div v-for="(o, j) in n.options" :key="j" class="opt" data-design-option>
          <label class="f"><span class="k">選項 {{ j + 1 }}</span><input class="inp" :value="o.label" data-f="label" @change="putOption(n, j, { ...o, label: ($event.target as HTMLInputElement).value })" /></label>
          <DesignSide :side="o" :endings="outline.endings" :catalog="catalog" @change="putOption(n, j, $event as DesignerOption)" />
        </div>
      </details>
    </template>
  </div>
</template>

<style scoped>
.list { display: grid; gap: var(--space-2); flex-basis: 100%; min-width: 0; }
.card { background: var(--bg-3); padding: var(--space-3); min-width: 0; }
.card[open] > summary { margin-bottom: var(--space-3); }
summary { cursor: pointer; display: flex; gap: var(--space-3); align-items: baseline; min-width: 0; font-size: var(--fs-sm); }
summary::before { content: '▸'; color: var(--ink-3); }
.card[open] > summary::before { content: '▾'; }
summary b, summary .k { flex: none; }
summary b { max-width: 60%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.peek { flex: 1; min-width: 0; color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.card[open] .peek { visibility: hidden; }
.opt { display: grid; gap: var(--space-2); margin-top: var(--space-3); padding-left: var(--space-3); box-shadow: inset 3px 0 0 var(--line); min-width: 0; }
.f { display: grid; gap: var(--space-1); min-width: 0; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
</style>
