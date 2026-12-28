<script setup lang="ts">
import { computed } from 'vue'
import { SERIES_PERSON_KEY } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import { useEditor } from '../../stores/editor'
import { useSeriesDesign, type SeriesAnswer } from '../../stores/seriesDesign'
import { useUi } from '../../stores/ui'
import { ITEM_STATUS_NAME, PACK_KIND_NAME, PACK_STATE_NAME, itemName } from '../../lib/designView'

/** 系列設計第五步（SD-7；UI 15.2.4）：會放哪幾筆、有沒有錯、改過的與拿掉的先問。只編排：組合、檢查是引擎的，寫進世界包是 editor store 的。 */
const ed = useEditor()
const s = useSeriesDesign()
const ui = useUi()
const items = computed(() => s.design!.plan!.items)
/** 一件一列（線索跟著它的事件）；取消勾選的、還沒寫的也列著 */
const rows = computed(() => items.value.map((x) => {
  const entries = s.packRows.filter(r => r.key === x.key)
  return { key: x.key, title: itemName(items.value, x.key), kind: x.kind, status: s.statusOf(x.key), pending: s.pending.includes(x.key), off: s.row!.off.includes(x.key), entries, issues: s.issuesOf(x.key) }
}))
/** 系列本身與新的人物：跟著整組放，不能單獨取消 */
const top = computed(() => s.packRows.filter(r => r.key === null || r.key === SERIES_PERSON_KEY))
const topIssues = computed(() => [...s.issuesOf(null), ...s.issuesOf(SERIES_PERSON_KEY)])
const fixable = computed(() => rows.value.some(r => r.issues.some(p => p.problem.level === 'error')))
const shownRow = (kind: string, id: string): boolean => ed.pack.content?.[kind]?.some(e => e.id === id) ?? false
const ASK: Array<[SeriesAnswer, string, string]> = [['take', '蓋掉', '拿掉'], ['keep', '留著我改的', '留著']]
function place(): void {
  const n = s.packRows.length
  if (s.place()) ui.toast(s.errorCount ? `放進世界包了。有 ${s.errorCount} 個錯，有錯的不會在遊戲裡出現。` : `放進世界包了，這個系列共 ${n} 筆。`, s.errorCount ? 'warn' : 'info')
}
</script>

<template>
  <div class="pl" data-series-place>
    <div v-for="r in top" :key="r.id" class="ent" data-series-entry>
      <span class="tag hot">{{ PACK_KIND_NAME[r.kind] }}</span><b class="grow">{{ r.title }}</b><small class="k" :data-state="r.state">{{ PACK_STATE_NAME[r.state] }}</small>
      <button v-if="shownRow(r.kind, r.id)" type="button" class="btn sm" data-series-see @click="ed.select(r.kind, r.id)">打開</button>
      <span v-if="r.state === 'edited'" class="ask" data-series-edited><button v-for="[a, name] in ASK" :key="a" type="button" class="btn sm" :class="{ pri: s.answerOf(r.kind, r.id) === a }" :aria-pressed="s.answerOf(r.kind, r.id) === a" @click="s.answer(r.kind, r.id, a)">{{ name }}</button></span>
    </div>
    <div v-for="(p, i) in topIssues" :key="i" class="iss" :class="p.problem.level" data-series-issue>{{ p.shown }}</div>

    <div v-for="x in rows" :key="x.key" class="item" :class="{ off: x.off }" :data-key="x.key">
      <label class="pick"><input type="checkbox" :checked="!x.off && !x.pending" :disabled="x.pending" :aria-label="`放「${x.title}」`" data-series-take @change="s.toggle(x.key)" /></label>
      <div class="col">
        <div v-if="!x.entries.length" class="ent"><span class="tag">{{ PACK_KIND_NAME[x.kind] }}</span><b class="grow">{{ x.title }}</b><small class="k">{{ x.off ? '不放' : ITEM_STATUS_NAME[x.status] }}</small></div>
        <div v-for="r in x.entries" :key="r.id" class="ent" data-series-entry>
          <span class="tag">{{ PACK_KIND_NAME[r.kind] }}</span><b class="grow">{{ r.title }}</b><small class="k" :data-state="r.state">{{ PACK_STATE_NAME[r.state] }}</small>
          <button v-if="shownRow(r.kind, r.id)" type="button" class="btn sm" data-series-see @click="ed.select(r.kind, r.id)">打開</button>
          <span v-if="r.state === 'edited'" class="ask" data-series-edited><button v-for="[a, name] in ASK" :key="a" type="button" class="btn sm" :class="{ pri: s.answerOf(r.kind, r.id) === a }" :aria-pressed="s.answerOf(r.kind, r.id) === a" @click="s.answer(r.kind, r.id, a)">{{ name }}</button></span>
        </div>
        <div v-for="(p, i) in x.issues" :key="i" class="iss" :class="p.problem.level" data-series-issue>{{ p.shown }}</div>
      </div>
    </div>

    <template v-if="s.gone.length">
      <p class="h">上次放過、這次沒有的</p>
      <div v-for="r in s.gone" :key="r.kind + r.id" class="ent box" data-series-gone>
        <span class="tag">{{ PACK_KIND_NAME[r.kind] }}</span><b class="grow">{{ r.title }}</b>
        <span class="ask"><button v-for="[a, , name] in ASK" :key="a" type="button" class="btn sm" :class="{ pri: s.answerOf(r.kind, r.id) === a }" :aria-pressed="s.answerOf(r.kind, r.id) === a" @click="s.answer(r.kind, r.id, a)">{{ name }}</button></span>
      </div>
    </template>

    <div class="acts">
      <ReasonButton free sm pri :reason="s.placeReason" data-series-put @go="place">放進世界包「{{ ed.pack.name }}」</ReasonButton>
      <ReasonButton v-if="fixable" free sm :reason="s.writeReason" data-series-fix @go="s.fix()">請 AI 再修一次</ReasonButton>
    </div>
  </div>
</template>

<style scoped>
.pl { display: grid; gap: var(--space-2); min-width: 0; }
.item { display: flex; gap: var(--space-3); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.item.off .ent { opacity: .6; }
.pick { flex: none; display: grid; align-items: start; padding-top: var(--space-2); }
.col { flex: 1; display: grid; gap: var(--space-3); min-width: 0; }
.pl > .ent { padding: var(--space-3); background: var(--bg-2); }
.ent { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-3); align-items: center; min-width: 0; font-size: var(--fs-sm); }
.ent b { overflow-wrap: anywhere; }
.grow { flex: 1; min-width: 6rem; }
.k[data-state='new'] { color: var(--ok); }
.k[data-state='update'] { color: var(--a); }
.k[data-state='edited'] { color: var(--warn); }
.ask { display: flex; gap: var(--space-2); }
.iss { font-size: var(--fs-sm); color: var(--danger); overflow-wrap: anywhere; }
.iss.warning { color: var(--ink-2); }
.h { margin: var(--space-3) 0 0; }
.acts { display: flex; flex-wrap: wrap; gap: var(--space-3); margin-top: var(--space-2); }
</style>
