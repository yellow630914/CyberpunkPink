<script setup lang="ts">
import { computed } from 'vue'
import type { LoadReport } from '@engine/src'
import ReasonText from './ReasonText.vue'
import { STATUS_TEXT, entryName, excludedTitle, packNames, saveNotes } from '../lib/packView'

/**
 * 載入報告（UI 15.3；DATA 15.5）：每包一列（狀態、套了幾筆）、被剔除的每一筆（種類、id、動作、原因）、整包的問題、警告、讀檔的比對。
 * 只畫引擎的 `loadReport`；原因句不改寫（0hx：只把資料路徑換成白話、技術細節收進可展開的細節，ReasonText）。開新局的「世界」頁與「世界包與載入報告」對話框共用。
 * packs 給了就用玩家自己包裡的名字標出是哪一筆（只讀 name 欄；沒給就只有 種類/id）。警告分兩區：玩家的包造成的在前，內建世界的另外放。
 */
const props = defineProps<{ report: LoadReport; names?: Record<string, string>; packs?: readonly { id: string; content: Record<string, readonly unknown[]> }[] }>()
const playerIds = computed(() => new Set(props.report.packs.filter(p => p.role === 'player').map(p => p.id)))
const mineWarnings = computed(() => props.report.warnings.filter(w => w.pack !== undefined && playerIds.value.has(w.pack)))
const baseWarnings = computed(() => props.report.warnings.filter(w => !(w.pack !== undefined && playerIds.value.has(w.pack))))
const nameOf = (pack: string, e: { kind: string; id: string }) => entryName(props.packs, pack, e.kind, e.id)
const notes = computed(() => { const nm = { ...packNames(props.report), ...props.names }; return saveNotes(props.report.save, id => nm[id] ?? id) })
const adult = computed(() => props.report.packs.some(p => p.role === 'player' && p.adult && p.status !== 'rejected'))
const tone = (s: string) => (s === 'ok' ? '' : s === 'partial' ? 'warn' : 'bad')
</script>

<template>
  <div class="wr" data-report>
    <p v-if="notes.length" class="blocking" data-report-save>
      <span v-for="n in notes" :key="n" class="ln">{{ n }}</span>
      <small>這只是提醒，存檔照常讀得進來。</small>
    </p>
    <ul class="rows">
      <li v-for="p in report.packs" :key="p.id" class="row" :data-pack="p.id" :data-status="p.status">
        <div class="head">
          <b class="nm">{{ p.name }}</b>
          <span class="k mono">v{{ p.version }}</span>
          <span v-if="p.adult" class="tag" data-adult>成人</span>
          <span class="tag" :class="tone(p.status)" data-status-tag>{{ STATUS_TEXT[p.status] }}</span>
          <span class="k" data-applied>套了 {{ p.applied }} 筆</span>
          <span v-if="p.author" class="k">作者 {{ p.author }}</span>
        </div>
        <p v-for="m in p.problems" :key="m" class="why" data-pack-problem><ReasonText :msg="m" keep-head /></p>
        <details v-if="p.excluded.length" class="ex" open>
          <summary data-excluded-count>{{ p.excluded.length }} 筆被剔除</summary>
          <ul>
            <li v-for="e in p.excluded" :key="e.kind + e.id + e.op" data-excluded>
              <b v-if="nameOf(p.id, e)" class="ename" data-excluded-name>「{{ nameOf(p.id, e) }}」</b>
              <span class="mono">{{ excludedTitle(e) }}</span>
              <ReasonText v-for="m in e.problems" :key="m" :msg="m" class="why" />
            </li>
          </ul>
        </details>
        <details v-if="p.dropped?.length" class="ex" open data-dropped>
          <summary data-dropped-count>{{ p.dropped.length }} 筆照常套上，但拿掉了某一欄</summary>
          <ul>
            <li v-for="d in p.dropped" :key="d.kind + d.id + d.field" data-dropped-row>
              <b v-if="nameOf(p.id, d)" class="ename">「{{ nameOf(p.id, d) }}」</b>
              <span class="mono">{{ d.kind }}/{{ d.id }}・{{ d.field }}</span>
              <span class="why">{{ d.msg }}</span>
            </li>
          </ul>
        </details>
      </li>
    </ul>
    <template v-if="mineWarnings.length">
      <p class="setgrp" data-warnings-mine>你的世界包的警告<span class="k">（不擋載入，內容照常套上）</span></p>
      <ul class="warns">
        <li v-for="(w, i) in mineWarnings" :key="i" data-warning><ReasonText :msg="w.msg" keep-head /><span v-if="w.pack" class="k mono"> ・{{ names?.[w.pack] ?? w.pack }}</span></li>
      </ul>
    </template>
    <!-- 內建世界的提醒是開發用的訊息，玩家看不懂也改不了（0i7）：收起來，要看才展開 -->
    <details v-if="baseWarnings.length" class="ex base" data-warnings-base>
      <summary class="setgrp">{{ mineWarnings.length ? '內建世界的提醒' : '內建世界的資料提醒' }}（{{ baseWarnings.length }} 則）<span class="k">・給世界作者看的，不影響你玩；不用處理</span></summary>
      <ul class="warns">
        <li v-for="(w, i) in baseWarnings" :key="i" data-warning><ReasonText :msg="w.msg" keep-head /><span v-if="w.pack" class="k mono"> ・{{ w.pack }}</span></li>
      </ul>
    </details>
    <p v-if="adult" class="k" data-adult-note>這個世界包含成人內容。這只是提醒，不是限制：內容自己的成人旗標與你的內容篩選照舊，全員成年的底線不變。</p>
    <p class="k" data-rounds>逐筆剔除跑了 {{ report.rounds }} 輪。</p>
  </div>
</template>

<style scoped>
.wr { display: grid; gap: var(--space-3); min-width: 0; }
.rows, .warns, .ex ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-3); }
.row { background: var(--bg-2); padding: var(--space-3) var(--space-4); min-width: 0; }
.head { display: flex; gap: var(--space-3); align-items: baseline; flex-wrap: wrap; }
.nm { overflow-wrap: anywhere; }
.k { font-size: var(--fs-fine); color: var(--ink-3); }
.why { display: block; font-size: var(--fs-fine); color: var(--ink-2); line-height: 1.6; margin: var(--space-2) 0 0; overflow-wrap: anywhere; }
.ex { margin-top: var(--space-2); }
.ex summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 700; }
.ex li { padding: var(--space-2) 0 0 var(--space-3); border-left: 2px solid var(--danger); overflow-wrap: anywhere; }
.tag.warn { color: var(--warn, var(--ink)); }
.tag.bad { color: var(--danger); }
.ln { display: block; }
.ename { margin-right: var(--space-3); overflow-wrap: anywhere; }
.warns li { font-size: var(--fs-fine); line-height: 1.6; overflow-wrap: anywhere; }
</style>
