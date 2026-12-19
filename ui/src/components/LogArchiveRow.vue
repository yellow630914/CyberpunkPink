<script setup lang="ts">
import { computed } from 'vue'
import type { ArchiveRow } from '../lib/engineView'
import { groupAfter } from '../lib/imageView'
import { useEngine } from '../stores/engine'
import { useSettings } from '../stores/settings'
import SceneFigure from './image/SceneFigure.vue'
import ThinkSections from './ThinkSections.vue'

/**
 * 封存的一則紀錄（M7-log-ui-2；ES）：存檔時比「完整保留最近幾則」更舊的紀錄整理成只有文字的精簡紀錄，這裡只把那些字畫出來。
 * 畫：時間、地點、簡述、玩家那一句、正文、思考（收起來）、成人與收回與沒過格式檢查的標記；已經畫過的插圖照舊看得到（引擎的 scenesOf）。
 * 不畫：插圖與續寫與重寫的操作（封存的那一則不能再用）、變更列表、隊伍。字原樣，不改寫、不篩選。
 */
const props = defineProps<{ row: ArchiveRow; /** 主畫面才給：有插圖時畫出來 */ illustrate?: boolean }>()
const eng = useEngine()
const settings = useSettings()
/** 摘要與正文兩段式（UI-LOG-1）：有正文時看設定「日誌顯示摘要」；沒有正文的簡述是它唯一的內容，一定畫 */
const showSummary = computed(() => settings.s.logSummary || !props.row.hasText)
const figures = computed(() => (props.illustrate ? groupAfter(eng.images.figuresOf(props.row.id), props.row.prose.length) : new Map<number, Array<{ key: string; after: number; stale: boolean }>>()))
const usageText = computed(() => {
  const u = props.row.usage
  return u ? `用量：輸入 ${u.input}、輸出 ${u.output}、快取讀 ${u.cacheRead}、快取寫 ${u.cacheWrite}` : ''
})
</script>

<template>
  <article class="entry" :class="{ retracted: row.retracted }" :data-log-id="row.id" data-log-archive-row>
    <div class="sys">{{ row.time }} · <b>{{ row.place }}</b><span v-if="row.retracted" class="tag-retracted">已收回</span><span v-if="row.adult" class="tag-text" data-archive-adult>成人</span></div>
    <p v-if="row.input" class="said" data-archive-input>{{ row.input }}</p>
    <p v-if="showSummary" class="sum" data-archive-summary>{{ row.summary }}</p>
    <template v-if="showSummary"><p v-for="(c, i) in row.covered ?? []" :key="'c' + i" class="sum" data-archive-covered-summary>{{ c }}</p></template>
    <div v-if="row.hasText" class="bodybox" data-log-body>
      <div class="prose" data-no-convert>
        <template v-for="(p, i) in row.prose" :key="i">
          <p>{{ p }}</p>
          <SceneFigure v-for="f in figures.get(i + 1) ?? []" :key="f.key" :img-key="f.key" :after="f.after" :stale="f.stale" />
        </template>
      </div>
      <div v-if="row.unchecked.length" class="un" data-judge-free data-archive-unchecked>
        <details class="d">
          <summary class="tag" :title="row.unchecked.join('；')">沒過格式檢查</summary>
          <ul class="why"><li v-for="(r, i) in row.unchecked" :key="i">{{ r }}</li></ul>
        </details>
      </div>
    </div>
    <details v-if="row.thinking" class="think" data-archive-thinking>
      <summary>思考</summary>
      <template v-if="row.thinking.judge">
        <p class="lbl">判定</p>
        <ThinkSections :text="row.thinking.judge" />
      </template>
      <template v-if="row.thinking.text">
        <p class="lbl">寫正文</p>
        <p class="body">{{ row.thinking.text }}</p>
      </template>
      <p v-if="usageText" class="t-fine" data-archive-usage>{{ usageText }}</p>
    </details>
  </article>
</template>

<style scoped>
.entry { padding: var(--space-5) 0 var(--space-5); border-bottom: 2px solid var(--line); }
.entry.retracted { opacity: .55; }
.sys { font-family: var(--mono); font-size: var(--fs-sm); color: var(--ink-3); margin-bottom: var(--space-3); }
.sys b { color: var(--accent); }
.tag-text { margin-left: var(--space-3); font-size: var(--fs-fine); font-weight: 800; color: var(--ink-3); box-shadow: inset 0 0 0 1px var(--line); padding: 0 var(--space-2); }
.tag-retracted { margin-left: var(--space-3); padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--bg-2); color: var(--ink-3); font-weight: 800; box-shadow: inset 0 0 0 1px var(--line-2); }
.said { margin: 0 0 var(--space-3); padding-left: var(--space-4); border-left: 3px solid var(--line-2); color: var(--ink-2); overflow-wrap: anywhere; white-space: pre-line; }
.sum { margin: 0 0 var(--space-3); font-size: var(--fs-sm); font-weight: 700; color: var(--ink-2); line-height: 1.6; white-space: pre-line; overflow-wrap: anywhere; }
.bodybox { background: var(--bg-2); border-left: 4px solid var(--a); border-radius: 0 12px 12px 0; padding: var(--space-4) var(--space-5); max-width: 760px; margin: 0 0 var(--space-3); }
.bodybox > :last-child, .bodybox .prose p:last-child { margin-bottom: 0; }
.prose { line-height: var(--lh-prose); font-size: calc(17px * var(--fs-scale)); max-width: 720px; overflow-wrap: anywhere; }
.prose p { margin: 0 0 var(--space-4); }
.un { margin: 0 0 var(--space-3); }
.tag { font-size: var(--fs-fine); font-weight: 800; color: var(--ap); cursor: pointer; padding: var(--space-1) var(--space-2); box-shadow: inset 0 0 0 1px var(--ap); }
.why { margin: var(--space-2) 0 0; padding-left: var(--space-5); font-size: var(--fs-sm); color: var(--ink-2); overflow-wrap: anywhere; }
.think { max-width: 720px; }
.think summary { cursor: pointer; font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.think .lbl { margin: var(--space-2) 0 0; font-size: var(--fs-fine); font-weight: 800; color: var(--ink-2); }
.think .body { white-space: pre-wrap; margin: var(--space-1) 0 0; font-size: var(--fs-sm); color: var(--ink-3); max-height: 16em; overflow: auto; }
</style>
