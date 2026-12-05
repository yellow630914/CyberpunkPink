<script setup lang="ts">
import { computed } from 'vue'
import { rowsByGroup } from '@engine/src'
import type { CompareRow, CompareStatus } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useUi } from '../../stores/ui'
import { diffLines } from '@engine/src'
import { secId, prePostId } from '../../lib/workshopView'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'

/**
 * 和預設比較（PROMPTS 2.7）：引擎的三方比較（舊的預設、新的預設、我的），分組列出；四種狀態；
 * 兩邊都改了的衝突逐列選「我的／新的」，沒處理完的先保留我的；「套用新預設、保留我的」是引擎的 mergeNewDefaults。
 */
const ws = useWorkshop()
const ui = useUi()
const c = computed(() => ws.compare)
const STATUS: Record<CompareStatus, string> = { unchanged: '沒改', player: '我改了', default: '預設更新了', both: '兩邊都改了' }
const groups = computed(() => {
  const g = rowsByGroup(c.value, !ws.showUnchanged)
  if (!ws.cmpTask) return g
  return g.map((x) => ({ ...x, rows: x.rows.filter((r) => r.task === ws.cmpTask) })).filter((x) => x.rows.length > 0)
})
const taskOptions = computed(() => [...new Set(c.value.rows.map((r) => r.task).filter((t): t is string => !!t))])
const shown = computed(() => groups.value.reduce((n, g) => n + g.rows.length, 0))
const nothing = computed(() => !c.value.defaultsChanged && c.value.counts.default === 0 && c.value.counts.conflict === 0)
const nothingWhy = computed(() => (nothing.value ? '預設沒有比你照的那一版新的改動，沒有東西可以套用。' : null))
function diff(a: string | undefined, b: string | undefined) { return diffLines(a ?? '', b ?? '').map((l) => ({ op: l.op === 'add' ? '+' : l.op === 'del' ? '-' : ' ', text: l.text })) }
const picked = (r: CompareRow): 'mine' | 'theirs' | null => (r.conflict ? (ws.resolve[r.key] ?? null) : null)
function apply(): void {
  const r = ws.applyMerge()
  ui.toast(`套用了 ${r.applied} 處新預設；${r.open ? `還有 ${r.open} 處衝突沒選，先保留你的。` : '衝突都處理完了。'}（記得按「存下來」）`)
}
/** 單列恢復預設：引擎的 CompareRow.restore（只拿掉這一列玩家寫的那一格；原物件不動） */
function restore(r: CompareRow): void { ws.edit((s) => r.restore(s)) }
function toEdit(r: CompareRow): void {
  if (r.task) ws.jump({ cat: 'task', key: r.task, focus: r.kind === 'task_pre' ? prePostId(r.task, 'pre') : r.kind === 'task_post' ? prePostId(r.task, 'post') : r.section ? secId(r.task, r.section) : undefined })
  else if (r.group === 'style') ws.jump({ cat: 'shared', sub: 'style', ...(r.section ? { focus: `style-${r.section}` } : {}) })
  else if (r.group === 'shared') ws.jump({ cat: 'shared', sub: 'blocks' })
  else if (r.group === 'custom') ws.jump({ cat: 'shared', sub: 'custom' })
  else if (r.group === 'hard') ws.jump({ cat: 'shared', sub: 'hard', focus: 'hard-switches' })
  else ws.jump({ cat: 'shared', sub: 'regex' })
}
</script>

<template>
  <div data-compare-page>
    <p class="h">和預設比較<Hint title="和預設比較">舊的預設是你的提示詞組照哪一版改的，新的預設是現在這一版。你沒改、預設改了的直接換新；你改了、預設沒變的保留；兩邊都改且不一樣的列成衝突，一則一則給你選。</Hint></p>
    <div class="kv" style="max-width: none" data-versions><span>版本</span><b>你的提示詞組照 {{ c.from ?? '（沒寫或找不到）' }} 改的；現在的預設是 {{ c.to }}</b></div>
    <p v-if="c.baseMissing" class="note" data-base-missing>找不到你照的那一版預設：只能列出「你改了」的，沒有「預設更新了」。</p>
    <div class="chips mt">
      <span class="tag" data-n-unchanged>沒改 {{ c.counts.unchanged }}</span><span class="tag hot" data-n-player>我改了 {{ c.counts.player }}</span>
      <span class="tag" data-n-default>預設更新了 {{ c.counts.default }}</span><span class="tag" :class="{ warn: c.counts.both }" data-n-both>兩邊都改了 {{ c.counts.both }}</span>
      <span class="tag" :class="{ warn: c.counts.open }" data-n-open>沒處理的衝突 {{ c.counts.open }}</span>
    </div>
    <div class="go left">
      <ReasonButton free pri :reason="nothingWhy" data-apply-merge @go="apply">套用新預設、保留我的</ReasonButton>
      <label class="btn sm" for="cmp-task" style="display:inline-flex;gap:var(--space-3);align-items:center">只看<select id="cmp-task" v-model="ws.cmpTask" class="inp sel" style="width:auto"><option value="">全部</option><option v-for="t in taskOptions" :key="t" :value="t">{{ ws.label(t).name }}</option></select></label>
      <button type="button" class="btn sm" :class="{ pri: ws.showUnchanged }" data-show-unchanged @click="ws.showUnchanged = !ws.showUnchanged">{{ ws.showUnchanged ? '只看改過的' : '也顯示沒改的' }}</button>
    </div>

    <p v-if="shown === 0" class="empty-note mt" data-cmp-empty>{{ ws.showUnchanged ? '沒有可以比的項目。' : '和預設一模一樣，沒有改過的地方。' }}</p>
    <template v-for="g in groups" :key="g.group">
      <p class="setgrp" :data-group="g.group">{{ g.label }}（{{ g.rows.length }}）</p>
      <div v-for="r in g.rows" :key="r.key" class="cmp-row" :class="{ conflict: r.conflict }" :data-row="r.key" :data-status="r.status">
        <div class="cmp-head">
          <b>{{ r.label }}</b>
          <span class="tag" :class="{ hot: r.status === 'player', warn: r.status === 'both' }">{{ STATUS[r.status] }}</span>
          <span v-if="r.conflict" class="tag warn" data-conflict>{{ picked(r) === 'mine' ? '保留我的' : picked(r) === 'theirs' ? '換成新的' : '還沒選（先保留我的）' }}</span>
          <span v-if="r.playerOff" class="tag warn">這條硬規則你關掉了</span>
          <span class="grow" />
          <template v-if="r.conflict">
            <button type="button" class="btn sm" :class="{ pri: picked(r) === 'mine' }" :data-pick-mine="r.key" @click="ws.choose(r.key, 'mine')">我的</button>
            <button type="button" class="btn sm" :class="{ pri: picked(r) === 'theirs' }" :data-pick-theirs="r.key" @click="ws.choose(r.key, 'theirs')">新的</button>
            <button type="button" class="btn sm" @click="toEdit(r)">打開自己合併</button>
          </template>
          <button v-if="r.restorable" type="button" class="btn sm" :data-restore-row="r.key" @click="restore(r)">恢復預設</button>
        </div>
        <div class="cmp-three">
          <div><small class="lab">舊的預設{{ c.from ? `（${c.from}）` : '' }}</small><pre class="ptext">{{ r.base ?? '（沒有）' }}</pre></div>
          <div :class="{ on: picked(r) === 'theirs' }"><small class="lab">新的預設（{{ c.to }}）</small>
            <pre class="ptext"><template v-if="r.status === 'default' || r.status === 'both'"><span v-for="(l, i) in diff(r.base, r.theirs)" :key="i" :class="l.op === '+' ? 'ok-t' : l.op === '-' ? 'warn-t' : ''">{{ l.op }} {{ l.text }}
</span></template><template v-else>{{ r.theirs ?? '（沒有）' }}</template></pre></div>
          <div :class="{ on: picked(r) === 'mine' }"><small class="lab">我的</small>
            <pre class="ptext"><template v-if="r.status === 'player' || r.status === 'both'"><span v-for="(l, i) in diff(r.base, r.mine)" :key="i" :class="l.op === '+' ? 'ok-t' : l.op === '-' ? 'warn-t' : ''">{{ l.op }} {{ l.text }}
</span></template><template v-else>{{ r.mine ?? '（沒有）' }}</template></pre></div>
        </div>
      </div>
    </template>
  </div>
</template>
