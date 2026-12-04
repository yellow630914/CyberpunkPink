<script setup lang="ts">
import { computed } from 'vue'
import { taskIdOf } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useEngine } from '../../stores/engine'
import { taskChanged, withPrePost, withoutTask } from '../../lib/promptEdit'
import { chainName, usedIn } from '../../lib/chainView'
import { prePostId } from '../../lib/workshopView'
import Hint from '../Hint.vue'
import SectionEdit from './SectionEdit.vue'
import HardSwitches from './HardSwitches.vue'
import TrialPanel from './TrialPanel.vue'

/** 一個任務的頁（PROMPTS 2.3）：任務規則的各段、硬規則的開關、前段與後段自訂；來自引擎的段落清單與預設，改的內容存進提示詞組草稿。 */
const props = defineProps<{ tkey: string }>()
const ws = useWorkshop()
const eng = useEngine()
const label = computed(() => ws.label(props.tkey))
const info = computed(() => ws.ctx.tasks.get(taskIdOf(props.tkey)))
const defOf = (section: string): string | undefined => ws.ctx.defaults.tasks[props.tkey]?.sections[section] ?? ws.ctx.defaults.tasks[taskIdOf(props.tkey)]?.sections[section]
const defFix = (f: 'pre' | 'post'): string => ws.ctx.defaults.tasks[props.tkey]?.[f] ?? ws.ctx.defaults.tasks[taskIdOf(props.tkey)]?.[f] ?? ''
const changed = computed(() => taskChanged(ws.draft, props.tkey))
const used = computed(() => usedIn(eng.prompts.chains(), taskIdOf(props.tkey)))
const fixVal = (f: 'pre' | 'post'): string => ws.draft.tasks[props.tkey]?.[f] ?? defFix(f)
const fixChanged = (f: 'pre' | 'post'): boolean => ws.draft.tasks[props.tkey]?.[f] !== undefined
function fixInput(f: 'pre' | 'post', e: Event): void {
  const v = (e.target as HTMLTextAreaElement).value
  ws.edit((s) => withPrePost(s, props.tkey, f, v === defFix(f) ? null : v))
}
function toChain(id: string): void { ws.cat = 'chains'; ws.chainId = id }
</script>

<template>
  <div data-task-page :data-key="tkey">
    <div class="pagehead">
      <h3>{{ label.name }} <small class="mono">{{ tkey }}</small></h3>
      <span v-if="changed" class="tag hot" data-task-changed>已改</span>
      <span class="grow" />
      <button type="button" class="btn sm" data-compare-task @click="ws.cmpTask = tkey; ws.top = 'compare'">和預設比較</button>
      <button type="button" class="btn sm" data-check @click="ws.side = 'check'">檢查</button>
      <button type="button" class="btn sm" :class="{ 'is-unavailable': !changed }" :aria-disabled="!changed || undefined" data-reset-task @click="changed && ws.edit((s) => withoutTask(s, tkey))">這個任務全部恢復預設</button>
    </div>
    <div v-if="used.length" class="kv"><span>用在哪</span><b class="chips" data-used>
      <button v-for="u in used" :key="u.chain" type="button" class="tag chainbtn" @click="toChain(u.chain)">{{ chainName(u.chain) }}・{{ u.steps.join('、') }}</button></b></div>

    <p class="setgrp">任務規則<Hint title="任務規則">段落照送出的順序排；左邊是預設，右邊是你的版本，改到和預設一樣就算沒改。硬規則與文風在規則裡有固定的位置，不在這些段落中。</Hint></p>
    <p v-if="!info || info.sections.length === 0" class="empty-note">這個任務沒有可以改的規則段落。</p>
    <SectionEdit v-for="s in info?.sections ?? []" :key="s" :tkey="tkey" :section="s" :def="defOf(s)" />

    <p class="setgrp">硬規則<Hint title="硬規則">每一條可以關（關掉只是不送那一句）。全員成年（H5）是引擎固定的規則，沒有開關。</Hint></p>
    <HardSwitches />

    <p class="setgrp">前段與後段自訂</p>
    <div v-for="f in (['pre', 'post'] as const)" :id="prePostId(tkey, f)" :key="f" class="sec" :class="{ chg: fixChanged(f) }">
      <div class="sech">
        <b>{{ f === 'pre' ? '前段自訂' : '後段自訂' }}</b><small class="mono">{{ f === 'pre' ? '<instructions>' : '<notes>' }}</small>
        <Hint v-if="f === 'pre'">前段在快取段裡（斷點之前），每次都會變的變數放這裡會讓快取失效；適合放不常改的偏好。</Hint>
        <Hint v-else>後段排在這一次的資料之後；適合放常改、想讓 AI 比較注意的提醒。</Hint>
        <span v-if="fixChanged(f)" class="tag hot">已改</span>
        <span class="grow" />
        <button type="button" class="btn sm" :class="{ 'is-unavailable': !fixChanged(f) }" :aria-disabled="!fixChanged(f) || undefined" :data-restore-fix="f" @click="fixChanged(f) && ws.edit((s) => withPrePost(s, tkey, f, null))">恢復預設</button>
      </div>
      <pre v-if="defFix(f)" class="defp">{{ defFix(f) }}</pre>
      <textarea class="inp" rows="4" :value="fixVal(f)" :aria-label="f === 'pre' ? '前段自訂' : '後段自訂'" :data-fix="f" @input="fixInput(f, $event)" />
    </div>

    <TrialPanel :tkey="tkey" />
  </div>
</template>
