<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useEditor } from '../../stores/editor'

/** ⌘K：搜尋全部的種類（名字、id、內文），選一筆就跳過去。搜尋是引擎的 searchWorld。 */
const ed = useEditor()
const input = ref<HTMLInputElement | null>(null)
const cur = ref(0)
watch(() => ed.searchOpen, async v => { if (v) { cur.value = 0; await nextTick(); input.value?.focus() } })
watch(() => ed.query, () => { cur.value = 0 })
function key(e: KeyboardEvent): void {
  if (e.key === 'Escape') { e.preventDefault(); ed.closeSearch() }
  else if (e.key === 'ArrowDown') { e.preventDefault(); cur.value = Math.min(ed.hits.length - 1, cur.value + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); cur.value = Math.max(0, cur.value - 1) }
  else if (e.key === 'Enter') { const h = ed.hits[cur.value]; if (h) { e.preventDefault(); ed.jump(h) } }
}
</script>

<template>
  <div v-if="ed.searchOpen" class="scrim" role="dialog" aria-label="搜尋全部內容" @click.self="ed.closeSearch()">
    <div class="box panel cut">
      <label class="sr-only" for="we-q">搜尋全部內容</label>
      <input id="we-q" ref="input" v-model="ed.query" class="inp" placeholder="輸入名字、id 或內文（Esc 關閉）" autocomplete="off" @keydown="key">
      <div class="res">
        <div v-if="ed.query.trim() && !ed.hits.length" class="empty-note pad">找不到。</div>
        <div v-else-if="!ed.query.trim()" class="empty-note pad">跨所有種類找；空白隔開的幾個詞要全部對得上。</div>
        <button v-for="(h, i) in ed.hits" :key="`${h.kind}/${h.id}`" type="button" class="hit" :class="{ on: i === cur }" data-hit @mouseenter="cur = i" @click="ed.jump(h)">
          <span class="tag">{{ h.kindLabel ?? h.kind }}</span>
          <span class="grow"><b class="ellipsis">{{ h.title }}</b><small class="mono ellipsis">{{ h.id }}</small></span>
          <small v-if="h.fields[0]" class="snip ellipsis">{{ h.fields[0].path }}：{{ h.fields[0].snippet }}</small>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.scrim { position: fixed; inset: 0; z-index: var(--z-dialog); background: color-mix(in srgb, var(--scrim) 70%, transparent); display: flex; justify-content: center; align-items: flex-start; padding: 12vh var(--space-4) var(--space-4); }
.box { width: min(640px, 100%); max-height: 76vh; display: flex; flex-direction: column; background: var(--bg-1); }
.inp { width: 100%; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-4); font: 600 var(--fs-md) var(--font); }
.res { overflow-y: auto; display: grid; }
.hit { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); border: 0; background: transparent; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit; min-width: 0; }
.hit.on { background: var(--bg-3); }
.hit small { display: block; font-size: var(--fs-tiny); color: var(--ink-3); }
.grow { flex: 1; min-width: 0; }
.snip { max-width: 40%; }
.ellipsis { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (max-width: 720px) { .snip { display: none; } .scrim { padding-top: var(--space-5); } }
</style>
