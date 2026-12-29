<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { useEditor } from '../../stores/editor'
import Overlay from '../Overlay.vue'

/** ⌘K：搜尋全部的種類（名字、id、內文；空白隔開的幾個詞都要對得上），選一筆就跳過去。搜尋是引擎的 searchWorld。頂端的「N 筆有錯」也用這張表列。 */
const ed = useEditor()
const input = ref<HTMLInputElement | null>(null)
const cur = ref(0)
watch(() => ed.searchOpen, async v => { if (v) { cur.value = 0; await nextTick(); input.value?.focus() } })
watch(() => ed.query, () => { cur.value = 0 })
function key(e: KeyboardEvent): void {
  if (e.key === 'ArrowDown') { e.preventDefault(); cur.value = Math.min(ed.hits.length - 1, cur.value + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); cur.value = Math.max(0, cur.value - 1) }
  else if (e.key === 'Enter') { const h = ed.hits[cur.value]; if (h) { e.preventDefault(); ed.jump(h) } }
}
</script>

<template>
  <Overlay v-if="ed.searchOpen" class="scrim" close-on="click" aria-label="搜尋全部內容" @close="ed.closeSearch()">
    <div class="box panel cut">
      <label v-if="!ed.listingErrors" class="sr-only" for="we-q">搜尋全部內容</label>
      <p v-else class="h pad">有錯的</p>
      <input v-if="!ed.listingErrors" id="we-q" ref="input" v-model="ed.query" class="inp" placeholder="名字、代號或內文" autocomplete="off" @keydown="key">
      <div v-if="ed.hitKinds.length > 1" class="kinds" data-hit-kinds>
        <button v-for="k in ed.hitKinds" :key="k.kind" type="button" class="tag kd" :class="{ on: ed.hitKind === k.kind }" :aria-pressed="ed.hitKind === k.kind" @click="ed.hitKind = ed.hitKind === k.kind ? '' : k.kind; cur = 0">{{ k.label }} {{ k.count }}</button>
      </div>
      <div class="res">
        <div v-if="ed.query.trim() && !ed.hits.length" class="empty-note pad">找不到。</div>
        <button v-for="(h, i) in ed.hits" :key="`${h.kind}/${h.id}`" type="button" class="hit" :class="{ on: i === cur }" :title="h.id" data-hit @mouseenter="cur = i" @click="ed.jump(h)">
          <span class="tag">{{ h.kindLabel ?? h.kind }}</span>
          <b class="grow ellipsis">{{ h.title }}</b>
          <small v-if="h.fields[0] && h.fields[0].snippet !== h.title" class="snip ellipsis">{{ h.fields[0].snippet }}</small>
        </button>
        <p v-if="ed.moreHits > 0" class="k more" data-more-hits>還有 {{ ed.moreHits }} 筆</p>
      </div>
    </div>
  </Overlay>
</template>

<style scoped>
.scrim { background: color-mix(in srgb, var(--scrim) 70%, transparent); display: flex; justify-content: center; align-items: flex-start; padding: 12vh var(--space-4) var(--space-4); }
.box { width: min(640px, 100%); max-height: 76vh; display: flex; flex-direction: column; background: var(--bg-1); }
.inp { width: 100%; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-4); font: 600 var(--fs-md) var(--font); }
.kinds { display: flex; gap: var(--space-2); padding: var(--space-3) var(--space-4); overflow-x: auto; flex: none; }
.kd { border: 0; cursor: pointer; flex: none; font-family: inherit; }
.kd.on { background: var(--a); color: var(--on-a); }
.more { margin: 0; padding: var(--space-3) var(--space-4); }
.res { overflow-y: auto; display: grid; }
.hit { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3) var(--space-4); border: 0; background: transparent; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit; min-width: 0; }
.hit.on { background: var(--bg-3); }
.hit small { display: block; font-size: var(--fs-tiny); color: var(--ink-3); }
.grow { flex: 1; min-width: 0; }
.snip { max-width: 40%; }
.ellipsis { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
@media (--bp-phone) { .snip { display: none; } .scrim { padding-top: var(--space-5); } }
</style>
