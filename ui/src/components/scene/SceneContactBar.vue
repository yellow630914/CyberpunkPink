<script setup lang="ts">
import { computed } from 'vue'
import type { SceneView } from '@engine/src/features/scene'

/**
 * 目前的接觸與連接（0bc；UI.md 第 10 節、ADR 0080、LEWD_SYSTEM 3.5 節）：誰和誰、哪個部位接著哪個部位，放在場景最上面、手機也一直看得到，每回合跟著引擎的報告更新。
 * 全部讀引擎的場景 view：碰到彼此了沒有是 view.contact（多人每一對是 pairs[id].contact）、連著的是 view.links、精簡版只有 view.effects 的條數；
 * 這裡不判斷、不算，只排版。部位名字用外面給的 labelOf（內容篩選關掉私處的描寫時，那幾個部位的名字是收起來的）。
 */
const props = defineProps<{ view: SceneView; nameOf: (id: string) => string; labelOf: (id: string) => string; simple: boolean; solo: boolean }>()

const touching = computed(() => props.view.contact === true)
const apart = computed(() => props.view.contact === false)
/** 多人時主角和每個人：碰到了沒有（不在這一圈的人不列） */
const pairs = computed(() => (props.solo ? [] : Object.entries(props.view.pairs).filter(([id]) => !props.view.away.includes(id)).map(([id, p]) => ({ id, name: props.nameOf(id), contact: p.contact }))))
const multi = computed(() => pairs.value.length > 1)
const count = computed(() => (props.simple ? props.view.effects.count : props.view.links.length))
</script>

<template>
  <section class="panel cut pad cbar" :class="{ none: apart }" data-conn-bar role="status" aria-live="polite">
    <div class="top">
      <span class="k">目前連接・第 {{ view.round }} 回合</span>
      <b v-if="apart" class="st off" data-conn-state="none">還沒有碰到彼此</b>
      <b v-else-if="touching" class="st on" data-conn-state="touch">碰到了・連著 {{ count }} 條</b>
      <b v-else-if="solo" class="st" data-conn-state="solo">{{ count > 0 ? `連著 ${count} 條` : '還沒有連接' }}</b>
    </div>
    <p v-if="multi" class="who" data-conn-who>
      <span v-for="p in pairs" :key="p.id" class="pp" :class="{ on: p.contact }" :data-conn-of="p.id">{{ p.name }}：{{ p.contact ? '碰到了' : '還沒碰到' }}</span>
    </p>
    <p v-else-if="!multi && pairs.length === 1 && touching" class="who" data-conn-who><span class="pp on">你和{{ pairs[0]!.name }}</span></p>
    <p v-if="simple" class="t-fine" data-conn-simple>精簡版：由系統挑部位、自動接線，持續效果 {{ view.effects.count }} 條。</p>
    <ul v-else-if="view.links.length" class="ls" data-conn-links>
      <li v-for="l in view.links" :key="l.id" :class="{ new: l.fresh }" data-conn-link>
        <b>{{ nameOf(l.by_id) }}的{{ labelOf(l.mine) }}</b><span class="ar" aria-hidden="true">{{ l.kind === 'talk' ? '↔' : '→' }}</span><b>{{ nameOf(l.to_id) }}的{{ labelOf(l.theirs) }}</b>
        <small>{{ l.name }}</small>
      </li>
    </ul>
    <p v-else-if="!apart" class="t-fine" data-conn-empty>現在沒有連著的部位。</p>
  </section>
</template>

<style scoped>
.cbar { grid-area: contact; display: grid; gap: var(--space-2); min-width: 0; }
.top { display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-4); align-items: baseline; }
.st { font-size: var(--fs-md); overflow-wrap: anywhere; }
.st.off { color: var(--warn); }
.st.on { color: var(--ep); }
.who { margin: 0; display: flex; flex-wrap: wrap; gap: var(--space-2); }
.pp { padding: var(--space-1) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); font-weight: 800; color: var(--ink-3); }
.pp.on { color: var(--ink); box-shadow: inset 3px 0 0 var(--ep); }
.ls { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-2); }
.ls li { display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-2); align-items: baseline; padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-sm); min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.ls li.new { box-shadow: inset 3px 0 0 var(--ram); }
.ls .ar { font: 900 var(--fs-md) var(--mono); color: var(--a); }
.ls small { color: var(--ink-3); font-size: var(--fs-fine); }
</style>
