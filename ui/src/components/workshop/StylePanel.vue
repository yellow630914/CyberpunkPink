<script setup lang="ts">
import { ref, watch } from 'vue'
import { STYLE_CATEGORIES, moveStyle, styleRows, withStyle } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { withNewStyle, withoutStyle } from '../../lib/promptEdit'
import Hint from '../Hint.vue'

/** 文風（PROMPTS 6.6）：開關、順序、內容、套用到哪些任務、成人向；可以新增自己的。平常一種一列（開關與「改」），點開才有內容。預設的文風不能刪，只能關或恢復預設。 */
const ws = useWorkshop()
const STYLE_VAR = '{{style}}'
const rows = () => styleRows(ws.draft, ws.ctx.defaults)
const appliesText = (a: string[]): string => a.join('、')
const open = ref<string | null>(ws.focus?.startsWith('style-') ? ws.focus.slice(6) : null)
watch(() => ws.focus, (f) => { if (f?.startsWith('style-')) open.value = f.slice(6) })
function setApplies(id: string, v: string): void { ws.edit((s) => withStyle(s, ws.ctx.defaults, id, { applies: v.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean) })) }
function add(): void {
  const r = withNewStyle(ws.draft, ws.ctx.defaults)
  ws.edit(() => r.set)
  ws.focus = `style-${r.id}`
}
</script>

<template>
  <div data-styles>
    <h3>文風<Hint title="文風">開著的文風合成 {{ STYLE_VAR }}，放在硬規則的最後。套用到可以寫分類（{{ STYLE_CATEGORIES.join('、') }}）或任務的鍵。寫正文的預設匯入開著時，內建的文風自動停用。</Hint></h3>
    <p v-if="rows().length === 0" class="empty-note">沒有文風。</p>
    <div v-for="(r, i) in rows()" :id="`style-${r.id}`" :key="r.id" class="sec" :class="{ chg: r.changed.length > 0 || r.mine, shut: open !== r.id }" :data-style="r.id">
      <div class="sech">
        <b :title="r.id">{{ r.name }}</b>
        <span v-if="r.mine" class="tag">我新增的</span><span v-else-if="r.changed.length" class="tag hot">已改</span>
        <span v-if="r.adult" class="tag">成人向</span>
        <span class="grow" />
        <button type="button" class="switch" role="switch" :class="{ on: r.on }" :aria-checked="r.on" :aria-label="`${r.name}開關`" @click="ws.edit((s) => withStyle(s, ws.ctx.defaults, r.id, { on: !r.on }))" />
        <button type="button" class="btn sm" :aria-expanded="open === r.id" :aria-label="`${r.name}：${open === r.id ? '收起' : '改'}`" data-style-open @click="open = open === r.id ? null : r.id">{{ open === r.id ? '收起' : '改' }}</button>
      </div>
      <template v-if="open === r.id">
      <div class="grid2" style="--col-min: 240px">
        <label class="fld"><span>名字</span><input class="inp" :value="r.name" @input="ws.edit((s) => withStyle(s, ws.ctx.defaults, r.id, { name: ($event.target as HTMLInputElement).value }))"></label>
        <label class="fld"><span>套用到<Hint>分類或任務的鍵，用頓號分開。</Hint></span><input class="inp" :value="appliesText(r.applies)" @change="setApplies(r.id, ($event.target as HTMLInputElement).value)"></label>
      </div>
      <label class="fld"><span>內容</span><textarea class="inp" rows="5" :value="r.text" @input="ws.edit((s) => withStyle(s, ws.ctx.defaults, r.id, { text: ($event.target as HTMLTextAreaElement).value }))" /></label>
      <div class="setrow"><span class="nm">成人向<Hint>只在成人路由送。</Hint></span><button type="button" class="switch" role="switch" :class="{ on: !!r.adult }" :aria-checked="!!r.adult" aria-label="成人向" @click="ws.edit((s) => withStyle(s, ws.ctx.defaults, r.id, { adult: !r.adult }))" /></div>
      <div class="go left">
        <button v-if="r.mine || r.changed.length" type="button" class="btn sm" @click="ws.edit((s) => withoutStyle(s, r.id))">{{ r.mine ? '刪掉這一種' : '恢復預設' }}</button>
        <button type="button" class="btn sm" :aria-label="`${r.name}往前`" :class="{ 'is-unavailable': i === 0 }" @click="ws.edit((s) => moveStyle(s, ws.ctx.defaults, r.id, -1))">↑</button>
        <button type="button" class="btn sm" :aria-label="`${r.name}往後`" :class="{ 'is-unavailable': i === rows().length - 1 }" @click="ws.edit((s) => moveStyle(s, ws.ctx.defaults, r.id, 1))">↓</button>
      </div>
      </template>
    </div>
    <div class="go left"><button type="button" class="btn sm" data-add-style @click="add">新增文風</button></div>
  </div>
</template>
