<script setup lang="ts">
import { useWorkshop } from '../../stores/workshop'
import { withCustom, withNewCustom, withoutCustom } from '../../lib/promptEdit'
import { taskLabel, treeKeys } from '../../lib/workshopView'
import Hint from '../Hint.vue'

/** 自訂條目（PROMPTS 13.4）：玩家自己加的一段話，選目標任務（空的是全部）與位置（前段的 <instructions> 或後段的 <notes>）。 */
const ws = useWorkshop()
const keys = () => treeKeys(ws.ctx)
function toggleTask(id: string, k: string, tasks: string[]): void {
  ws.edit((s) => withCustom(s, id, { tasks: tasks.includes(k) ? tasks.filter((x) => x !== k) : [...tasks, k] }))
}
function add(): void {
  const r = withNewCustom(ws.draft)
  ws.edit(() => r.set)
  ws.focus = `custom-${r.id}`
}
</script>

<template>
  <div data-custom>
    <p class="setgrp">自訂條目<Hint title="自訂條目">前段放在快取段裡，每次都會變的變數放前段會讓快取失效（檢查會提醒）；後段排在這一次的資料之後。</Hint></p>
    <p v-if="ws.draft.custom.length === 0" class="empty-note">還沒有自訂條目。</p>
    <div v-for="c in ws.draft.custom" :id="`custom-${c.id}`" :key="c.id" class="sec chg" :data-custom-id="c.id">
      <div class="sech">
        <b>{{ c.name }}</b><small class="mono">{{ c.id }}</small><span v-if="c.adult" class="tag">成人向</span><span class="grow" />
        <button type="button" class="switch" role="switch" :class="{ on: c.on }" :aria-checked="c.on" :aria-label="`${c.name}開關`" @click="ws.edit((s) => withCustom(s, c.id, { on: !c.on }))" />
        <button type="button" class="btn sm" @click="ws.edit((s) => withoutCustom(s, c.id))">刪掉</button>
      </div>
      <label class="fld"><span>名字</span><input class="inp" :value="c.name" @input="ws.edit((s) => withCustom(s, c.id, { name: ($event.target as HTMLInputElement).value }))"></label>
      <div class="setrow"><span class="nm">位置</span>
        <span class="segs"><button v-for="[v, n] in ([['system', '前段（instructions）'], ['end', '後段（notes）']] as const)" :key="v" type="button" :class="{ on: c.position === v }" @click="ws.edit((s) => withCustom(s, c.id, { position: v }))">{{ n }}</button></span></div>
      <div class="setrow"><span class="nm">成人向<Hint>只在成人路由送。</Hint></span><button type="button" class="switch" role="switch" :class="{ on: !!c.adult }" :aria-checked="!!c.adult" aria-label="成人向" @click="ws.edit((s) => withCustom(s, c.id, { adult: !c.adult }))" /></div>
      <details class="fld"><summary>目標任務：{{ c.tasks.length ? `${c.tasks.length} 個` : '全部' }}<Hint>沒有勾任何一個就是全部任務；勾了才只送給那幾個。</Hint></summary>
        <div class="chips mt"><button v-for="k in keys()" :key="k" type="button" class="tag chainbtn" :class="{ hot: c.tasks.includes(k) }" :aria-pressed="c.tasks.includes(k)" @click="toggleTask(c.id, k, c.tasks)">{{ taskLabel(k).name }}</button></div></details>
      <label class="fld"><span>內容</span><textarea class="inp" rows="4" :value="c.text" :aria-label="`${c.name}的內容`" @input="ws.edit((s) => withCustom(s, c.id, { text: ($event.target as HTMLTextAreaElement).value }))" /></label>
    </div>
    <div class="go left"><button type="button" class="btn sm" data-add-custom @click="add">新增自訂條目</button></div>
  </div>
</template>
