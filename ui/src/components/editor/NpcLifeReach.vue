<script setup lang="ts">
import { computed } from 'vue'
import { lifeRowReach } from '@engine/src'
import { useEditor } from '../../stores/editor'

/**
 * 右欄「誰會擲」（npc_life 才有；M7-ui-editor-graph、M7-deferred-entry；NPC_SYSTEM 第 9 節）：這一列的 who 會擲到世界裡的誰。
 * 全是引擎的 lifeRowReach（和執行時同一條比對）：沒寫 who 是所有人、點名的 NPC、身分類展開成世界裡的哪幾個人、世界裡沒有的 id。
 * 一個人這一次擲不擲（專情的門檻、冷卻、條件）是擲的時候才看，這裡不判斷。
 */
const ed = useEditor()
const reach = computed(() => (ed.draft ? lifeRowReach(ed.view, ed.draft) : null))
const KIND_NAME: Record<string, string> = { runner: '跑者', citizen: '市民', staff: '工作人員' }
const CLASS_NAMES: Record<string, string> = { runner: '跑者（runner）', citizen: '市民（citizen）', staff: '工作人員（staff）' }
const byClass = (c: string) => reach.value?.npcs.filter(n => n.by.includes(c)) ?? []
/** 不屬於任何身分類的點名（直接點了 id） */
const named = computed(() => (reach.value?.npcs ?? []).filter(n => n.by.some(b => !(b in CLASS_NAMES))))
</script>

<template>
  <div v-if="!ed.draft || !reach" class="empty-note">選一列 NPC 的日子。</div>
  <div v-else class="rc" data-reach>
    <p class="h">這一列會擲到誰<small class="k">名單是引擎照 who 算的；專情的門檻、冷卻與條件是擲的時候才看。</small></p>
    <div v-if="reach.all" class="empty-note" data-reach-all>沒寫 who：每一個會過自己日子的人。世界裡有 {{ reach.npcs.length }} 位 NPC。</div>
    <div v-else-if="!reach.npcs.length && !reach.classes.length && !reach.missing.length" class="empty-note" data-reach-none>who 是空的：誰都不擲。</div>
    <template v-if="named.length">
      <p class="h2">點名的 NPC（{{ named.length }}）</p>
      <button v-for="n in named" :key="n.id" type="button" class="row" data-reach-npc @click="ed.select('npc', n.id)">
        <span class="tag">NPC</span><span class="grow"><b>{{ n.name }}</b><small class="mono">{{ n.id }}</small></span>
      </button>
    </template>
    <template v-for="c in reach.classes" :key="c">
      <p class="h2" data-reach-class>身分類：{{ CLASS_NAMES[c] ?? c }}（{{ byClass(c).length }}）</p>
      <button v-for="n in byClass(c)" :key="n.id" type="button" class="row" data-reach-class-npc @click="ed.select('npc', n.id)">
        <span class="tag">{{ KIND_NAME[n.kind] ?? n.kind }}</span><span class="grow"><b>{{ n.name }}</b><small class="mono">{{ n.id }}</small></span>
      </button>
      <div v-if="!byClass(c).length" class="empty-note">世界的資料裡沒有這一類的人。</div>
    </template>
    <p v-if="reach.runtime" class="k" data-reach-runtime>執行時才生成的人與名冊上沒有資料的角色也可能被擲到。</p>
    <template v-if="reach.missing.length">
      <p class="h2">世界裡沒有的 id（{{ reach.missing.length }}）</p>
      <div v-for="m in reach.missing" :key="m" class="row" data-reach-missing><span class="tag warn">沒有</span><span class="grow"><b class="mono">{{ m }}</b><small class="miss">世界裡沒有這個人（可能是執行時才生成的，或寫錯了）</small></span></div>
    </template>
  </div>
</template>

<style scoped>
.rc { display: grid; gap: var(--space-3); min-width: 0; }
.h, .h2 { margin: 0; font-weight: 800; font-size: var(--fs-sm); display: grid; gap: var(--space-2); }
.h2 { font-size: var(--fs-fine); color: var(--ink-2); }
.row { display: flex; gap: var(--space-3); align-items: center; padding: var(--space-3); background: var(--bg-2); border: 0; color: var(--ink); text-align: left; width: 100%; font-size: var(--fs-sm); font-family: inherit; overflow-wrap: anywhere; }
button.row { cursor: pointer; }
.row:disabled { opacity: .7; cursor: default; }
.grow { flex: 1; min-width: 0; display: grid; }
.row small { color: var(--ink-3); font-size: var(--fs-fine); }
.miss { color: var(--danger) !important; font-weight: 800; }
</style>
