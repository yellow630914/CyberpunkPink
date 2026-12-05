<script setup lang="ts">
import { onMounted, watch } from 'vue'
import type { LogEntry } from '../stores/game'
import type { EngineLogEntry } from '../lib/engineView'
import { useEngine } from '../stores/engine'
import { groupAfter } from '../lib/imageView'
import { liveParagraphs } from '../lib/engineView'
import IllustrateBar from './image/IllustrateBar.vue'
import SceneFigure from './image/SceneFigure.vue'
import MoreTextBar from './MoreTextBar.vue'
import LogLiveText from './LogLiveText.vue'
/**
 * 紀錄（UI.md 3.2 節）：系統行、正文、網內的段落、擲骰行、變化。
 * illustrate（主畫面才開；M7-ui-image-b）：每一則多一顆「插圖」，圖插在分鏡指定的段落之後（段落照引擎的分法）。
 */
const props = defineProps<{ entries: Array<LogEntry | EngineLogEntry>; /** 報告 id → 那一份報告留下的錄影紀錄（引擎的 media；主畫面才給） */ records?: Record<string, Array<{ id: string; got: boolean }>>; illustrate?: boolean }>()
const eng = useEngine()
/** 這則紀錄的圖：段落序號（1 起算）→ 圖的鍵 */
const figuresOf = (e: LogEntry | EngineLogEntry): Map<number, Array<{ key: string; after: number }>> => (props.illustrate ? groupAfter(eng.images.figuresOf(String(e.id)), e.prose.length) : new Map())
// 打開時、新的紀錄進來時、換局讀檔之後：對畫面上的每一則問引擎有沒有插圖（問過的不再問）
const loadScenes = (force = false): void => { if (props.illustrate) void eng.images.loadScenesFor(props.entries.map((e) => String(e.id)), force) }
onMounted(() => loadScenes())
watch(() => props.entries.length, () => loadScenes())
watch(() => eng.state.run, () => loadScenes(true))
/**
 * 插圖與續寫／重寫的工具列：只有「寫了正文」的那一則才畫。喘口氣、輿論戰的每一步、同街區的移動、委託中的喘口氣（任務鏈路由接上之後不寫正文、併進上一樓）
 * 沒有正文（紀錄上只有一句摘要），畫出來按下去沒有東西可以插圖、接著寫，所以整排不畫；寫沒寫正文看引擎那份報告的 narration.text（textOf）。
 */
const canIllustrate = (e: LogEntry | EngineLogEntry): boolean => !!props.illustrate && !('retracted' in e && e.retracted) && 'kind' in e && eng.textOf(String(e.id)) !== null
/**
 * 寫正文在背景（M7-live-text）：那一則有即時正文而且已經有字時，用它換掉摘要（或上一版）顯示，寫作中最後一段帶游標。
 * 字是引擎的（store 的 liveOf；結尾的 <covered> 引擎已經拿掉），段落照換行分；只是顯示，不改寫。
 */
const liveParas = (e: LogEntry | EngineLogEntry): { paras: string[]; writing: boolean } | null => {
  if (!('kind' in e)) return null
  const l = eng.liveOf(String(e.id))
  if (!l || l.text === '') return null
  return { paras: liveParagraphs(l.text), writing: l.status === 'writing' }
}
defineEmits<{ (e: 'record', id: string): void }>()
</script>

<template>
  <div class="log">
    <article v-for="e in entries" :key="e.id" class="entry" :class="{ retracted: 'retracted' in e && e.retracted }">
      <div class="sys">{{ e.time }} · <b>{{ e.place }}</b><span v-if="'retracted' in e && e.retracted" class="tag-retracted">已收回</span></div>
      <div class="prose">
        <div v-if="liveParas(e)" class="live" :class="{ writing: liveParas(e)!.writing }" data-live-prose>
          <p v-for="(p, i) in liveParas(e)!.paras" :key="'l' + i">{{ p }}</p>
        </div>
        <template v-else>
          <template v-for="(p, i) in e.prose" :key="'p' + i">
            <p>{{ p }}</p>
            <SceneFigure v-for="f in figuresOf(e).get(i + 1) ?? []" :key="f.key" :img-key="f.key" :after="f.after" />
          </template>
        </template>
        <p v-for="(q, i) in e.quotes ?? []" :key="'q' + i" class="say">{{ q }}</p>
        <p v-for="(n, i) in e.net ?? []" :key="'n' + i" class="netp">{{ n }}</p>
      </div>
      <div v-if="e.roll" class="check">
        <div class="d">{{ e.roll.die + e.roll.mod }}</div>
        <div class="info">
          <b>{{ e.roll.skill }}</b> 1d20(<b>{{ e.roll.die }}</b>) + {{ e.roll.mod }} = {{ e.roll.die + e.roll.mod }} 對 DC {{ e.roll.dc }}
          <span class="grade" :class="{ fail: e.roll.result.includes('失敗') }">{{ e.roll.result }}</span>
          <span v-if="e.roll.rerolls" class="twist">重擲 ×{{ e.roll.rerolls }}</span>
          <span v-if="e.roll.twist" class="twist">✦ {{ e.roll.twist }}</span>
        </div>
      </div>
      <LogLiveText v-if="'kind' in e && !('retracted' in e && e.retracted)" :report-id="String(e.id)" :thinking="'thinking' in e ? e.thinking : undefined" />
      <div v-if="canIllustrate(e)" class="tools" data-log-tools>
        <IllustrateBar :report-id="String(e.id)" :paragraphs="e.prose.length" />
        <MoreTextBar :report-id="String(e.id)" />
      </div>
      <div v-if="'notices' in e && e.notices.length" class="notices">
        <p v-for="(n, i) in e.notices" :key="i">{{ n }}</p>
      </div>
      <div v-if="records?.[String(e.id)]?.length" class="recs" data-log-records>
        <button v-for="r in records[String(e.id)]" :key="r.id" type="button" class="rec" :class="{ missed: !r.got }" :data-log-record="r.id" @click="$emit('record', r.id)"><i>●</i>{{ r.got ? '錄到' : '沒錄到' }}</button>
      </div>
      <div v-if="e.changes?.length" class="chg">
        <span v-for="c in e.changes" :key="c.text" :class="c.kind">{{ c.text }}</span>
      </div>
    </article>
  </div>
</template>

<style scoped>
.entry { padding: var(--space-5) 0 var(--space-5); border-bottom: 2px solid var(--line); }
.entry.retracted { opacity: .55; }
.tools { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: flex-start; }
.tools > * { min-width: 0; }
.tag-retracted { margin-left: var(--space-3); padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--bg-2); color: var(--ink-3); font-weight: 800; box-shadow: inset 0 0 0 1px var(--line-2); }
.sys { font-family: var(--mono); font-size: var(--fs-sm); color: var(--ink-3); margin-bottom: var(--space-3); }
.sys b { color: var(--accent); }
.prose { line-height: var(--lh-prose); font-size: calc(17px * var(--fs-scale)); max-width: 720px; }
.prose p { margin: 0 0 var(--space-4); }
.say { color: #F58DBA; }
.live.writing p:last-child::after { content: '▍'; margin-left: var(--space-1); color: var(--a); animation: blink 1s steps(1) infinite; }
@keyframes blink { 50% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .live.writing p:last-child::after { animation: none; } }
.netp { border-left: 3px solid var(--net); padding-left: var(--space-4); font-family: var(--mono); font-size: var(--fs-ui); color: var(--ink-2); }
.check { display: flex; align-items: stretch; border-radius: 12px; overflow: hidden; background: var(--bg-2); max-width: 520px; margin: var(--space-4) 0; }
.check .d { background: var(--a); color: #fff; font-weight: 900; font-size: var(--fs-xl); padding: var(--space-3) var(--space-5); display: grid; place-items: center; }
.check .info { padding: var(--space-3) var(--space-4); font-size: var(--fs-sm); }
.grade { display: inline-block; padding: var(--space-1) var(--space-3); border-radius: 6px; background: var(--c); color: var(--bg); font-weight: 800; margin-left: var(--space-2); }
.grade.fail { background: var(--hp); color: #fff; }
.twist { color: var(--a); font-weight: 800; margin-left: var(--space-2); }
.chg { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
.chg span { font-size: var(--fs-sm); font-weight: 800; padding: var(--space-2) var(--space-3); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); }
.chg .plus { color: var(--ram); } .chg .minus { color: var(--hp); }
.recs { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-3); }
.rec { display: inline-flex; align-items: center; gap: var(--space-3); border: 0; cursor: pointer; font: 800 var(--fs-sm) var(--font); padding: var(--space-2) var(--space-4); border-radius: 999px; background: var(--bg-2); color: var(--ink-2); }
.rec i { font-style: normal; color: var(--hp); }
.rec.missed { opacity: .55; } .rec.missed i { color: var(--ink-3); }
.notices { margin-top: var(--space-3); }
.notices p { margin: var(--space-1) 0 0; font-size: var(--fs-fine); font-weight: 700; color: var(--ink-3); }
</style>
