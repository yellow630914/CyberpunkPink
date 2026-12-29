<script setup lang="ts">
import { ref } from 'vue'
import type { RegexRule } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { cleanRows, regexRows, withBuiltinRegex, withClean, withNewRegex, withRegex, withoutRegex } from '../../lib/promptEdit'
import Hint from '../Hint.vue'

/** 正文正則（PROMPTS 6.8）與輸出清理（2.6）：內建的兩條只能停用；清理的清單隨提示詞組存。 */
const ws = useWorkshop()
const newTag = ref('')
const rows = () => regexRows(ws.draft)
const cleans = () => cleanRows(ws.draft, ws.ctx.defaults)
const has = (r: RegexRule, p: 'input' | 'output'): boolean => (r.places ?? ['output']).includes(p)
function togglePlace(r: RegexRule, p: 'input' | 'output'): void {
  const cur = r.places ?? ['output']
  const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]
  ws.edit((s) => withRegex(s, r.id, { places: next.length ? next : ['output'] }))
}
function add(): void {
  const r = withNewRegex(ws.draft)
  ws.edit(() => r.set)
  ws.focus = `regex-${r.id}`
}
function setClean(i: number, patch: Partial<{ mode: 'strip' | 'unwrap'; on: boolean }>): void {
  const list = cleans()
  list[i] = { ...list[i]!, ...patch }
  ws.edit((s) => withClean(s, ws.ctx.defaults, list))
}
function addTag(): void {
  const t = newTag.value.trim()
  if (!t || cleans().some((x) => x.tag === t)) return
  ws.edit((s) => withClean(s, ws.ctx.defaults, [...cleans(), { tag: t, mode: 'strip', on: true }]))
  newTag.value = ''
}
</script>

<template>
  <div data-regex>
    <p class="setgrp">正文正則<Hint title="正文正則">作用在寫正文的輸出（或玩家的輸入）。內建的兩條（刪思考標籤、換 net 標記）只能停用，停用時檢查會警告。編不過的正則檢查會標出來。</Hint></p>
    <div v-for="r in rows()" :id="`regex-${r.id}`" :key="r.id" class="sec" :class="{ chg: !r.builtin }" :data-regex-id="r.id">
      <div class="sech">
        <b :title="r.id">{{ r.name ?? r.id }}</b><span v-if="r.builtin" class="tag">內建，只能停用</span><span class="grow" />
        <button type="button" class="switch" role="switch" :class="{ on: r.on }" :aria-checked="r.on" :aria-label="`${r.name ?? r.id}開關`" @click="r.builtin ? ws.edit((s) => withBuiltinRegex(s, r.builtin!, !r.on)) : ws.edit((s) => withRegex(s, r.id, { on: !r.on }))" />
        <button v-if="!r.builtin" type="button" class="btn sm" @click="ws.edit((s) => withoutRegex(s, r.id))">刪掉</button>
      </div>
      <template v-if="r.builtin"><div class="kv"><span>找</span><b class="mono">{{ r.find }}</b></div><div class="kv"><span>換成</span><b class="mono">{{ r.replace || '（刪掉）' }}</b></div></template>
      <template v-else>
        <div class="grid2" style="--col-min: 240px">
          <label class="fld"><span>名字</span><input class="inp" :value="r.name" @input="ws.edit((s) => withRegex(s, r.id, { name: ($event.target as HTMLInputElement).value }))"></label>
          <label class="fld"><span>旗標<Hint>g 一定會加上。</Hint></span><input class="inp mono" :value="r.flags ?? ''" @input="ws.edit((s) => withRegex(s, r.id, { flags: ($event.target as HTMLInputElement).value }))"></label>
        </div>
        <label class="fld"><span>找（正規式）</span><input class="inp mono" :value="r.find" :aria-label="`${r.name ?? r.id}的樣式`" @input="ws.edit((s) => withRegex(s, r.id, { find: ($event.target as HTMLInputElement).value }))"></label>
        <label class="fld"><span>換成</span><input class="inp mono" :value="r.replace" @input="ws.edit((s) => withRegex(s, r.id, { replace: ($event.target as HTMLInputElement).value }))"></label>
        <div class="setrow"><span class="nm">作用在</span><span class="segs"><button type="button" :class="{ on: has(r, 'output') }" @click="togglePlace(r, 'output')">AI 的輸出</button><button type="button" :class="{ on: has(r, 'input') }" @click="togglePlace(r, 'input')">玩家的輸入</button></span></div>
        <div class="setrow"><span class="nm">改哪一份<Hint>存檔的正文（預設）、只改送給模型的歷史、只改顯示。</Hint></span>
          <span class="segs"><button v-for="[v, n] in ([['store', '存檔的正文'], ['prompt', '送給模型的歷史'], ['display', '顯示']] as const)" :key="v" type="button" :class="{ on: (r.scope ?? 'store') === v }" @click="ws.edit((s) => withRegex(s, r.id, { scope: v }))">{{ n }}</button></span></div>
      </template>
    </div>
    <div class="go left"><button type="button" class="btn sm" data-add-regex @click="add">新增正則</button></div>

    <p id="clean-list" class="setgrp">輸出清理<Hint title="輸出清理">寫正文的結果存檔前先經過這份清單：整段剝掉（連內文）或只剝標籤留內文。清單隨提示詞組存、匯出、切換。</Hint></p>
    <div v-for="(t, i) in cleans()" :key="t.tag" class="setrow" :class="{ off: !t.on }" :data-clean="t.tag">
      <span class="nm mono">&lt;{{ t.tag }}&gt;</span>
      <span class="segs"><button type="button" :class="{ on: t.mode === 'strip' }" @click="setClean(i, { mode: 'strip' })">整段剝掉</button><button type="button" :class="{ on: t.mode === 'unwrap' }" @click="setClean(i, { mode: 'unwrap' })">只剝標籤</button></span>
      <span class="ends"><button type="button" class="switch" role="switch" :class="{ on: t.on }" :aria-checked="t.on" :aria-label="`${t.tag}開關`" @click="setClean(i, { on: !t.on })" />
        <button type="button" class="btn sm" :aria-label="`刪掉${t.tag}`" @click="ws.edit((s) => withClean(s, ws.ctx.defaults, cleans().filter((x) => x.tag !== t.tag)))">刪掉</button></span>
    </div>
    <div class="setrow"><label class="nm" for="clean-new">新增標籤</label><input id="clean-new" v-model="newTag" class="inp" placeholder="例如 options" @keydown.enter="addTag"><button type="button" class="btn sm" @click="addTag">加上</button></div>
  </div>
</template>

<style scoped>
.ends { display: inline-flex; align-items: center; gap: var(--space-3); }
</style>
