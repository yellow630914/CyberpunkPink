<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useEditor } from '../../stores/editor'
import type { KindGroup } from '../../stores/editor'
import { textHas } from '../../i18n/script'
import { readShownAll, writeShownAll } from '../../lib/shownAll'

/**
 * 清單最上面那一顆「現在看哪一種」（v0.1.9 E2b；取代原本兩排頁簽）：按下去換成種類的選單，常用的分類列出來，其餘收在「進階」。
 * 收著的時候，進階裡這個世界包寫過的、有錯的、正在看的照樣列在外面；打字可以找全部的種類。展開過就記在這個瀏覽器。
 */
const open = defineModel<boolean>({ default: false })
const ed = useEditor()
const advanced = ref(readShownAll('editorKinds'))
function flip(): void { advanced.value = !advanced.value; writeShownAll('editorKinds', advanced.value) }
const q = ref('')
const find = ref<HTMLInputElement | null>(null)
const only = (list: KindGroup[], ok: (k: KindGroup['kinds'][number]) => boolean): KindGroup[] => list.map((g) => ({ ...g, kinds: g.kinds.filter(ok) })).filter((g) => g.kinds.length > 0)
const hit = (k: { kind: string; label: string }): boolean => { const t = q.value.trim().toLowerCase(); return t === '' || textHas(k.label.toLowerCase(), t) || k.kind.includes(t) }
const common = computed(() => only(ed.kindRows.common, hit))
const more = computed(() => (q.value.trim() || advanced.value ? only(ed.kindRows.more, hit) : only(ed.kindRows.more, (k) => k.own > 0 || k.errors > 0 || k.kind === ed.kind)))
function toggle(): void { open.value = !open.value; q.value = ''; if (open.value && window.matchMedia?.('(hover: hover)').matches) void nextTick(() => find.value?.focus()) }
/** 有未存的先問：玩家按「留著」就留在原本那一種 */
function go(kind: string): void { ed.setKind(kind); open.value = false }
</script>

<template>
  <div class="kp">
    <button type="button" class="now" :aria-expanded="open" title="換一種內容" data-kind-now @click="toggle"><b class="t">{{ ed.kindLabel(ed.kind) }}</b><span aria-hidden="true">{{ open ? '▴' : '▾' }}</span></button>
    <div v-if="open" class="panel cut pad pk" data-kind-menu @keydown.esc.stop="open = false">
      <input ref="find" v-model="q" class="inp" type="search" placeholder="找種類" aria-label="找種類" autocomplete="off" data-kind-query>
      <template v-for="(part, pi) in [common, more]" :key="pi">
        <button v-if="pi === 1 && !q.trim()" type="button" class="adv" :aria-expanded="advanced" data-kind-more @click="flip">進階<span aria-hidden="true">{{ advanced ? ' ▾' : ' ▸' }}</span></button>
        <div v-for="g in part" :key="g.label" class="g">
          <span class="k">{{ g.label }}</span>
          <div class="ks">
            <button v-for="k in g.kinds" :key="k.kind" type="button" class="tag ch" :class="{ hot: k.kind === ed.kind }" :title="k.kind" :data-kind="k.kind" @click="go(k.kind)">{{ k.label }}<small v-if="k.own" title="這個世界包寫了幾筆">{{ k.own }}</small><i v-if="k.errors" class="rdot" role="img" aria-label="有錯" /></button>
          </div>
        </div>
      </template>
      <p v-if="!common.length && !more.length" class="empty-note">沒有符合的種類。</p>
    </div>
  </div>
</template>

<style scoped>
.kp { display: grid; gap: var(--space-3); min-width: 0; }
.now { display: flex; gap: var(--space-3); align-items: center; width: 100%; min-width: 0; padding: var(--space-3) var(--space-4); border: 0; background: var(--bg-3); color: var(--ink); cursor: pointer; font: 800 var(--fs-ui) var(--font); text-align: left; box-shadow: inset 3px 0 0 var(--a); }
.t { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pk { display: grid; gap: var(--space-4); }
.g { display: grid; gap: var(--space-1); }
.ks { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.ch { border: 0; cursor: pointer; font-family: inherit; color: var(--ink); white-space: normal; text-align: left; }
.ch:hover { background: var(--bg-3); }
.ch.hot, .ch.hot small { color: var(--on-a); }
.ch.hot:hover { background: var(--a); }
.ch small { color: var(--ink-3); }
.rdot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); flex: none; }
.adv { justify-self: start; border: 0; background: none; padding: var(--space-2) 0; color: var(--ink-2); font: 800 var(--fs-sm) var(--font); cursor: pointer; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-2) var(--space-3); font: 600 var(--fs-ui) var(--font); }
</style>
