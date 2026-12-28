<script setup lang="ts">
import type { WorldRef } from '@engine/src'
import { flagName } from '@engine/src'
import Hint from '../Hint.vue'
import Tabs from '../Tabs.vue'
import UsageGraph from './UsageGraph.vue'
import { useEditor } from '../../stores/editor'

/** 右欄的「用在哪」：讀什麼、寫什麼、誰引用我、它引用的、later、feed、讀了卻沒人寫的旗標。全是引擎 usageOf 的結果，這裡只排版。 */
const ed = useEditor()
const refName = (r: WorldRef): string => `${ed.tables[r.kind]?.['x-cpp'].label ?? r.kind}・${r.id}`
</script>

<template>
  <div v-if="!ed.usage" class="empty-note">選一筆內容。</div>
  <div v-else class="up">
    <Tabs v-model="ed.usesView" :tabs="[{ id: 'list', label: '清單' }, { id: 'graph', label: '圖' }]" />
    <UsageGraph v-if="ed.usesView === 'graph'" />
    <template v-else>
    <template v-for="sec in ([['它讀的', ed.usage.reads], ['它寫的', ed.usage.writes]] as const)" :key="sec[0]">
      <p class="h">{{ sec[0] }}</p>
      <div v-if="!sec[1].flags.length && !sec[1].counters.length" class="empty-note">沒有旗標或計數器。</div>
      <div v-for="(l, kindName) in { flag: sec[1].flags, counter: sec[1].counters }" :key="kindName" class="grp">
        <div v-for="n in l" :key="n.name" class="kv" :data-use="`${sec[0]}-${kindName}`">
          <span class="mono nm">{{ kindName === 'flag' ? '旗標' : '計數器' }} {{ flagName(n.name) }}</span>
          <small class="mono">{{ n.paths.join('、') }}</small>
          <small v-if="sec[0] === '它讀的'">寫它的：{{ n.writers.map(refName).join('、') || '沒有人寫' }}</small>
          <small v-else>讀它的：{{ n.readers.map(refName).join('、') || '沒有人讀' }}<template v-if="n.writers.length">；也寫它：{{ n.writers.map(refName).join('、') }}</template></small>
        </div>
      </div>
    </template>
    <div v-if="ed.usage.unwrittenFlags.length" class="iss" data-unwritten><b>讀了卻沒人寫的旗標</b><span v-for="f in ed.usage.unwrittenFlags" :key="f" class="mono">{{ flagName(f) }}</span><small>載入檢查要求被讀的旗標有地方寫，這一筆在遊戲裡可能不會出現。</small></div>

    <p class="h">它引用的<Hint>這一筆的欄位裡，值是另一筆內容的 id 的地方（欄位表的引用與 later 的對象、事件）。</Hint></p>
    <div v-if="!ed.usage.refs.length" class="empty-note">沒有引用別的內容。</div>
    <button v-for="(r, i) in ed.usage.refs" :key="i" type="button" class="row btnish" data-ref :aria-disabled="!r.exists ? 'true' : undefined" @click="r.exists && ed.select(r.kind, r.id)">
      <span class="tag">{{ ed.tables[r.kind]?.['x-cpp'].label ?? r.kind }}</span><span class="grow mono">{{ r.id }}</span><small class="mono">{{ r.path }}</small><small v-if="!r.exists" class="miss">世界裡沒有這一筆</small>
    </button>
    <p class="h">引用它的</p>
    <div v-if="!ed.usage.usedBy.length" class="empty-note">沒有別的內容用到它。</div>
    <button v-for="(r, i) in ed.usage.usedBy" :key="i" type="button" class="row btnish" data-used-by @click="ed.select(r.kind, r.id)">
      <span class="tag">{{ ed.tables[r.kind]?.['x-cpp'].label ?? r.kind }}</span><span class="grow mono">{{ r.id }}</span><small class="mono">{{ r.path }}</small>
    </button>
    <template v-if="ed.usage.scheduledBy.length">
      <p class="h">被誰排出來（later.event）</p>
      <button v-for="(r, i) in ed.usage.scheduledBy" :key="i" type="button" class="row btnish" @click="ed.select(r.kind, r.id)"><span class="tag">{{ ed.tables[r.kind]?.['x-cpp'].label ?? r.kind }}</span><span class="grow mono">{{ r.id }}</span><small class="mono">{{ r.path }}</small></button>
    </template>
    <template v-if="ed.usage.laters.length">
      <p class="h">它排出去的延遲結果（later）<Hint>這個池子不經過 NPC 自己的日子，所以專情的門檻、幾天擲一次與補擲上限都管不到它。</Hint></p>
      <div v-for="(l, i) in ed.usage.laters" :key="i" class="kv" data-later>
        <span class="mono nm">{{ l.at ?? (l.afterHours !== undefined ? `${l.afterHours} 小時後` : '之後') }}<template v-if="l.npc">・{{ l.npc }}</template><template v-if="l.event">・事件 {{ l.event }}</template></span>
        <small class="mono">{{ l.path }}<template v-if="l.flags.length">・旗標 {{ l.flags.map(flagName).join('、') }}</template><template v-if="l.feeds">・貼文 {{ l.feeds }}</template><template v-if="l.repeatDays">・每 {{ l.repeatDays }} 天</template></small>
      </div>
    </template>
    <template v-if="ed.usage.feeds.length">
      <p class="h">它發的貼文（feed）</p>
      <div v-for="(f, i) in ed.usage.feeds" :key="i" class="kv" data-feed>
        <span class="nm">{{ f.who ?? '（沒寫發文的人）' }}<template v-if="f.as">（{{ f.as }}）</template><template v-if="f.delayHours !== undefined">・{{ f.delayHours }} 小時後</template></span>
        <small>{{ f.text }}</small><small class="mono">{{ f.path }}</small>
      </div>
    </template>
    </template>
  </div>
</template>

<style scoped>
.up { display: grid; gap: var(--space-3); min-width: 0; }
.up .h { margin-bottom: 0; }
.grp { display: grid; gap: var(--space-2); }
.kv { display: grid; gap: var(--space-1); padding: var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.kv small, .row small { color: var(--ink-3); font-size: var(--fs-fine); }
.nm { font-weight: 800; }
.row { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; width: 100%; font-size: var(--fs-sm); overflow-wrap: anywhere; flex-wrap: wrap; font-family: inherit; }
.row:disabled { opacity: .7; cursor: default; }
.btnish { cursor: pointer; }
/* 欄位位置很長時換到下一行，代號不被擠成一字一行 */
.grow { flex: 1 1 9rem; min-width: 0; }
.miss { color: var(--danger) !important; font-weight: 800; }
.iss { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); }
</style>
