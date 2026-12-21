<script setup lang="ts">
import type { WorldProblem } from '@engine/src'
import { useEditor } from '../../stores/editor'
import Hint from '../Hint.vue'

/** 右欄的「檢查」：這一件（改到一半是即時檢查，存下來是試載入的結果）與這個世界包的其他地方。只顯示引擎給的句子。 */
const ed = useEditor()
const SRC: Record<string, string> = { schema: '格式', age: '底線', load: '載入', pack: '整包', warning: '提醒', world: '世界' }
const color = (p: WorldProblem): string => (p.level === 'warning' ? 'var(--warn)' : p.source === 'age' ? 'var(--hp)' : 'var(--danger)')
const jumpable = (p: WorldProblem): boolean => !!(p.kind && p.id && ed.view.kinds[p.kind]?.some(e => e.id === p.id))
</script>

<template>
  <div class="cp">
    <div class="cnt">
      <span class="mono" :style="{ color: ed.selfCounts.errors ? 'var(--danger)' : undefined }">這一件 {{ ed.selfCounts.errors }} 個錯</span>
      <span class="mono k">{{ ed.selfCounts.warnings }} 個提醒</span>
      <span class="mono k">包裡其他地方 {{ ed.elsewhere.length }}</span>
      <Hint data-check-scope>只擋格式錯誤與年齡低於 18 的人物；數值多大、物品多強、價格多低都不擋。有錯也可以存，只是那一筆不會在遊戲裡出現。</Hint>
    </div>
    <template v-if="ed.draftNotes.length">
      <p class="h">AI 起草時留下的</p>
      <div v-for="(n, i) in ed.draftNotes" :key="i" class="iss" data-draft-note style="--c: var(--a)">{{ n }}</div>
    </template>
    <p class="h">這一件<span v-if="ed.dirty" class="k">（改到一半：只查格式與年齡，存下來才整組試載入）</span></p>
    <div v-if="!ed.sel" class="empty-note">選一筆內容。</div>
    <div v-else-if="!ed.selfProblems.length" class="empty-note" data-none>沒有問題。</div>
    <div v-for="(p, i) in ed.selfProblems" :key="i" class="iss" data-self :style="{ '--c': color(p) }"><span class="code mono">{{ SRC[p.source] }}</span>{{ p.msg }}<small v-if="p.path" class="mono">{{ p.path }}</small></div>
    <p class="h">這個世界包的其他地方</p>
    <div v-if="!ed.elsewhere.length" class="empty-note" data-none>沒有問題。</div>
    <component :is="jumpable(p) ? 'button' : 'div'" v-for="(p, i) in ed.elsewhere" :key="i" class="iss" data-else :class="{ btnish: jumpable(p) }" :style="{ '--c': color(p) }" :type="jumpable(p) ? 'button' : undefined" @click="jumpable(p) && ed.select(p.kind!, p.id!)">
      <span class="code mono">{{ SRC[p.source] }}</span>{{ p.msg }}<small v-if="p.kind" class="mono">{{ p.kind }}/{{ p.id }}</small>
    </component>
  </div>
</template>

<style scoped>
.cp { display: grid; gap: var(--space-3); min-width: 0; }
.cnt { display: flex; gap: var(--space-4); flex-wrap: wrap; font-size: var(--fs-sm); font-weight: 800; }
.iss { display: grid; grid-template-columns: auto 1fr; gap: var(--space-1) var(--space-3); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--c); font-size: var(--fs-sm); text-align: left; border: 0; color: var(--ink); width: 100%; overflow-wrap: anywhere; }
.iss small { grid-column: 2; color: var(--ink-3); }
.btnish { cursor: pointer; font-family: inherit; }
.code.mono { font-size: var(--fs-tiny); font-weight: 900; color: var(--c); }
.note { font-size: var(--fs-fine); color: var(--ink-3); line-height: 1.6; }
</style>
