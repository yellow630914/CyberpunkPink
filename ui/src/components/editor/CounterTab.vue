<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useEditor } from '../../stores/editor'
import { counterRows } from '../../lib/counterView'
import type { RefGroup } from '../../lib/counterView'

/**
 * 「計數器」頁簽（M7-ui-editor-graph；UI 15.2.2 劇情計數器）：整個世界的劇情計數器一覽。每一個：名字與 id、上下限與起始值（宣告了才有）、
 * 誰寫它、誰讀它（點一筆跳到那一筆），沒有地方寫的標提醒。誰能寫、單次多大是引擎的規則（DATA 14.8），這裡只列從資料收來的；
 * 要改範圍到「劇情計數器」那一種改宣告（點名字）。
 */
const ed = useEditor()
const rows = computed(() => counterRows(ed.usageIndex))
const unwrittenCount = computed(() => rows.value.filter(r => r.unwritten).length)
const kindLabel = (k: string): string => ed.tables[k]?.['x-cpp'].label ?? k

function go(g: RefGroup): void { ed.top = 'content'; ed.select(g.kind, g.id) }
function open(id: string): void { ed.top = 'content'; ed.select('counter', id) }
const range = (r: { min?: number; max?: number }): string => (r.min !== undefined && r.max !== undefined ? `${r.min}～${r.max}` : '沒有宣告')
</script>

<template>
  <section class="panel cut pad ct" aria-label="劇情計數器" data-counters>
    <div class="head">
      <b>劇情計數器</b>
      <span class="k" data-counter-total>{{ rows.length }} 個</span>
      <span v-if="unwrittenCount" class="tag warn" data-counter-unwritten-total>{{ unwrittenCount }} 個沒有地方寫</span>
      <Hint>編輯器編的是宣告，不是目前的值。誰推它、誰讀它是從內容的條件與效果收集的（DATA 14.8、UI 15.2.3）；「沒有地方寫」是世界裡沒有任何一筆寫得出它。</Hint>
    </div>
    <div v-if="!rows.length" class="empty-note">世界裡沒有劇情計數器。</div>
    <article v-for="r in rows" :key="r.id" class="card" :class="{ warn: r.unwritten || !r.declared }" data-counter :data-id="r.id">
      <header class="hd">
        <button v-if="r.declared" type="button" class="nm link" data-open-counter @click="open(r.id)">{{ r.name }}</button>
        <b v-else class="nm">{{ r.name }}</b>
        <span class="mono id">{{ r.id }}</span>
        <span class="grow" />
        <span v-if="!r.declared" class="tag warn" data-undeclared>沒有宣告</span>
        <span v-if="r.unwritten" class="tag warn" data-unwritten>沒有地方寫</span>
        <span v-else-if="r.unread" class="tag" data-unread>沒有人讀</span>
      </header>
      <p v-if="r.desc" class="desc">{{ r.desc }}</p>
      <p v-if="r.note" class="desc" data-undeclared-note>{{ r.note }}</p>
      <dl class="nums">
        <div><dt>下限～上限</dt><dd class="mono" data-range>{{ range(r) }}</dd></div>
        <div><dt>起始值</dt><dd class="mono">{{ r.start ?? '—' }}</dd></div>
      </dl>
      <div class="two">
        <div>
          <p class="h">誰寫它（{{ r.writers.length }}）</p>
          <div v-if="!r.writers.length" class="empty-note">沒有地方寫。</div>
          <button v-for="g in r.writers" :key="`${g.kind}/${g.id}`" type="button" class="row" data-writer @click="go(g)"><span class="tag">{{ kindLabel(g.kind) }}</span><span class="grow mono">{{ g.id }}</span><small class="mono">{{ g.paths.join('、') }}</small></button>
        </div>
        <div>
          <p class="h">誰讀它（{{ r.readers.length }}）</p>
          <div v-if="!r.readers.length" class="empty-note">沒有人讀。</div>
          <button v-for="g in r.readers" :key="`${g.kind}/${g.id}`" type="button" class="row" data-reader @click="go(g)"><span class="tag">{{ kindLabel(g.kind) }}</span><span class="grow mono">{{ g.id }}</span><small class="mono">{{ g.paths.join('、') }}</small></button>
        </div>
      </div>
    </article>
  </section>
</template>

<style scoped>
.ct { margin: var(--space-4); display: grid; gap: var(--space-4); align-content: start; min-width: 0; }
.head { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; }
.card { display: grid; gap: var(--space-3); padding: var(--space-4); background: var(--bg-2); min-width: 0; }
.card.warn { box-shadow: inset 3px 0 0 var(--warn); }
.hd { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.nm { font-size: var(--fs-card); }
.link { background: none; border: 0; padding: 0; color: var(--ink); font-weight: 800; font-family: inherit; cursor: pointer; text-decoration: underline; text-decoration-color: var(--a); text-underline-offset: 3px; text-align: left; }
.id { color: var(--ink-3); font-size: var(--fs-fine); }
.grow { flex: 1; min-width: 0; }
.desc { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.nums { display: flex; gap: var(--space-6); margin: 0; flex-wrap: wrap; }
.nums dt { font-size: var(--fs-fine); color: var(--ink-3); }
.nums dd { margin: 0; font-weight: 800; }
.two { display: grid; gap: var(--space-4); grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); }
.two > div { display: grid; gap: var(--space-2); align-content: start; min-width: 0; }
.h { margin: 0; font-weight: 800; font-size: var(--fs-sm); }
.row { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-1); border: 0; color: var(--ink); text-align: left; width: 100%; font-size: var(--fs-sm); cursor: pointer; font-family: inherit; overflow-wrap: anywhere; flex-wrap: wrap; }
.row:hover { background: var(--bg-3); }
.row small { color: var(--ink-3); font-size: var(--fs-fine); }
</style>
