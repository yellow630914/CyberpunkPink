<script setup lang="ts">
import type { WorldProblem } from '@engine/src'
import { useEditor } from '../../stores/editor'
import Hint from '../Hint.vue'

/** 右欄的「檢查」：這一件（改到一半是即時檢查，存下來是試載入的結果）與這個世界包的其他地方。只顯示引擎給的句子。 */
const ed = useEditor()
const SRC: Record<string, string> = { schema: '格式', age: '底線', load: '載入', pack: '整包', warning: '提醒', world: '世界' }
const color = (p: WorldProblem): string => (p.level === 'warning' ? 'var(--warn)' : p.source === 'age' ? 'var(--hp)' : 'var(--danger)')
/** 說得出是哪一格的，點了就過去 */
const at = (p: WorldProblem): string => p.path || p.at || ''
/** 這一件的句子不必再寫一次自己的代號 */
const bare = (p: WorldProblem): string => p.msg.replace(`${p.kind}/${p.id}：`, '')
const nameOf = (p: WorldProblem): string => ed.refsOf([p.kind!]).find(r => r.id === p.id)?.name ?? p.id!
function go(p: WorldProblem): void { if (jumpable(p) && ed.select(p.kind!, p.id!) && at(p)) ed.goField(at(p)) }
const jumpable = (p: WorldProblem): boolean => !!(p.kind && p.id && ed.view.kinds[p.kind]?.some(e => e.id === p.id))
</script>

<template>
  <div class="cp" :aria-busy="ed.checking">
    <template v-if="ed.draftNotes.length">
      <p class="h">AI 起草時留下的</p>
      <div v-for="(n, i) in ed.draftNotes" :key="i" class="iss" data-draft-note style="--c: var(--a)">{{ n }}</div>
    </template>
    <p class="h">這一件<span v-if="ed.checking" class="k" data-checking>檢查中</span><Hint data-check-scope>只擋格式錯誤與年齡低於 18 的人物；數值多大、物品多強、價格多低都不擋。有錯也可以存，只是那一筆不會在遊戲裡出現。改到一半只查格式與年齡，存下來才整組試載入。</Hint></p>
    <div v-if="!ed.sel" class="empty-note">選一筆內容。</div>
    <div v-else-if="!ed.selfProblems.length" class="empty-note" data-none>沒有問題。</div>
    <component :is="at(p) ? 'button' : 'div'" v-for="(p, i) in ed.selfProblems" :key="i" class="iss" data-self :class="{ btnish: at(p) }" :style="{ '--c': color(p) }" :type="at(p) ? 'button' : undefined" @click="at(p) && ed.goField(at(p))">
      <span class="code mono">{{ SRC[p.source] }}</span><span>{{ bare(p) }}</span><small v-if="at(p)" :title="at(p)" data-at>{{ ed.labelOf(at(p)) }}</small>
    </component>
    <details v-if="ed.elsewhere.length" class="els" data-elsewhere>
      <summary>這個世界包的其他地方 {{ ed.elsewhere.length }}</summary>
      <component :is="jumpable(p) ? 'button' : 'div'" v-for="(p, i) in ed.elsewhere" :key="i" class="iss" data-else :class="{ btnish: jumpable(p) }" :style="{ '--c': color(p) }" :type="jumpable(p) ? 'button' : undefined" @click="go(p)">
        <span class="code mono">{{ SRC[p.source] }}</span><span>{{ p.msg }}</span><small v-if="p.kind">{{ ed.kindLabel(p.kind) }}<template v-if="p.id">・{{ nameOf(p) }}</template></small>
      </component>
    </details>
  </div>
</template>

<style scoped>
.cp { display: grid; gap: var(--space-3); min-width: 0; }
.iss { display: grid; grid-template-columns: auto 1fr; gap: var(--space-1) var(--space-3); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--c); font-size: var(--fs-sm); text-align: left; border: 0; color: var(--ink); width: 100%; overflow-wrap: anywhere; }
.iss small { grid-column: 2; color: var(--ink-3); }
.btnish { cursor: pointer; font-family: inherit; }
.code.mono { font-size: var(--fs-tiny); font-weight: 900; color: var(--c); }
.els > summary { cursor: pointer; font-size: var(--fs-sm); color: var(--ink-3); padding: var(--space-2) 0; }
.els[open] { display: grid; gap: var(--space-2); }
</style>
