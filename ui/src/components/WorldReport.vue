<script setup lang="ts">
import { computed } from 'vue'
import type { LoadReport } from '@engine/src'
import { STATUS_TEXT, excludedTitle, saveNotes } from '../lib/packView'

/**
 * 載入報告（UI 15.3；DATA 15.5）：每包一列（狀態、套了幾筆）、被剔除的每一筆（種類、id、動作、原因）、整包的問題、警告、讀檔的比對。
 * 只畫引擎的 `loadReport`；原因句原樣顯示，不改寫。開新局的「世界」頁與「世界包與載入報告」對話框共用。
 */
const props = defineProps<{ report: LoadReport; names?: Record<string, string> }>()
const notes = computed(() => saveNotes(props.report.save, id => props.names?.[id] ?? id))
const adult = computed(() => props.report.packs.some(p => p.role === 'player' && p.adult && p.status !== 'rejected'))
const tone = (s: string) => (s === 'ok' ? '' : s === 'partial' ? 'warn' : 'bad')
</script>

<template>
  <div class="wr" data-report>
    <p v-if="notes.length" class="blocking" data-report-save>
      <span v-for="n in notes" :key="n" class="ln">{{ n }}</span>
      <small>只是提醒，不擋；內容照現在載得到的資料讀。</small>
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
        <p v-for="m in p.problems" :key="m" class="why" data-pack-problem>{{ m }}</p>
        <details v-if="p.excluded.length" class="ex" open>
          <summary data-excluded-count>{{ p.excluded.length }} 筆被剔除</summary>
          <ul>
            <li v-for="e in p.excluded" :key="e.kind + e.id + e.op" data-excluded>
              <span class="mono">{{ excludedTitle(e) }}</span>
              <span v-for="m in e.problems" :key="m" class="why">{{ m }}</span>
            </li>
          </ul>
        </details>
        <details v-if="p.dropped?.length" class="ex" open data-dropped>
          <summary data-dropped-count>{{ p.dropped.length }} 筆照常套上，但拿掉了某一欄</summary>
          <ul>
            <li v-for="d in p.dropped" :key="d.kind + d.id + d.field" data-dropped-row>
              <span class="mono">{{ d.kind }}/{{ d.id }}・{{ d.field }}</span>
              <span class="why">{{ d.msg }}</span>
            </li>
          </ul>
        </details>
      </li>
    </ul>
    <template v-if="report.warnings.length">
      <p class="setgrp">警告<span class="k">（不擋載入，多半不是你要的）</span></p>
      <ul class="warns">
        <li v-for="(w, i) in report.warnings" :key="i" data-warning>{{ w.msg }}<span v-if="w.pack" class="k mono"> ・{{ w.pack }}</span></li>
      </ul>
    </template>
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
.warns li { font-size: var(--fs-fine); line-height: 1.6; overflow-wrap: anywhere; }
</style>
