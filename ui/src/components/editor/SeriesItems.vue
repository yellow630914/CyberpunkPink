<script setup lang="ts">
import { computed, ref } from 'vue'
import { editNodes, editOutline, editRewards } from '@engine/src'
import type { SeriesPlanItem } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import DesignBeats from './DesignBeats.vue'
import DesignNodes from './DesignNodes.vue'
import DesignRewards from './DesignRewards.vue'
import RewriteWish from './RewriteWish.vue'
import SeriesEvent from './SeriesEvent.vue'
import { useSeriesDesign } from '../../stores/seriesDesign'
import { ITEM_KIND_NAME, ITEM_STATUS_NAME, STALE_NAME, itemName } from '../../lib/designView'

/** 系列設計第四步（SD-7；UI 15.2.4）：每一件一張卡，看內容、改內容、只重寫這一件。只編排：狀態、錯誤、建議重寫都是引擎說的。 */
const s = useSeriesDesign()
const d = computed(() => s.design!)
const items = computed(() => d.value.plan!.items)
const open = ref<string[]>([])
const isOpen = (k: string): boolean => open.value.includes(k)
const toggle = (k: string): void => { open.value = isOpen(k) ? open.value.filter(x => x !== k) : [...open.value, k] }
/** 每一件自己的「想怎麼改」；寫成了就清掉 */
const wishes = ref<Record<string, string>>({})
const wishOf = (k: string): string => wishes.value[k] ?? ''
async function send(k: string, go: () => Promise<void>): Promise<void> { await go(); if (d.value?.outcome === 'done') delete wishes.value[k] }
const write = (k: string): Promise<void> => send(k, () => s.writeItems([k], wishOf(k)))
const stage = (k: string, which: 'nodes' | 'rewards'): Promise<void> => send(k, () => s.rewriteStage(k, which, wishOf(k)))
const stale = (k: string): string => (d.value.stale[k] ?? []).map(w => STALE_NAME[w]).join('、')
/** 收合時露一行內容 */
const peek = (x: SeriesPlanItem): string => (x.kind === 'event' ? d.value.events[x.key]?.text : d.value.quests[x.key]?.outline?.summary) ?? x.gist
const hasBody = (x: SeriesPlanItem): boolean => s.statusOf(x.key) !== 'link' && (x.kind === 'event' ? !!d.value.events[x.key] : !!d.value.quests[x.key]?.outline)
const issues = (k: string) => s.issuesOf(k).filter(p => p.problem.level === 'error')
const verb = (k: string): string => ({ partial: '接著寫', done: '重寫' } as Record<string, string>)[s.statusOf(k)] ?? (hasDraft(k) ? '重寫' : '寫這一件')
const hasDraft = (k: string): boolean => !s.pending.includes(k)
/** 還沒寫好、沒寫成、建議重寫、有錯的，按鈕露在外面；寫好的打開才看得到重寫（名單短一點） */
const needs = (k: string): boolean => s.statusOf(k) !== 'link' && (s.statusOf(k) !== 'done' || !!stale(k) || issues(k).length > 0)
</script>

<template>
  <div class="its" data-series-items>
    <div v-for="x in items" :key="x.key" class="card" :data-status="s.statusOf(x.key)" :data-key="x.key" data-series-card>
      <div class="top"><button type="button" class="head" :aria-expanded="hasBody(x) ? isOpen(x.key) : undefined" @click="hasBody(x) && toggle(x.key)">
        <span class="tag" :class="{ hot: x.kind === 'quest' }">{{ ITEM_KIND_NAME[x.kind] }}</span>
        <span class="grow"><b>{{ itemName(items, x.key) }}</b><small v-if="!isOpen(x.key)" class="peek">{{ peek(x) }}</small></span>
        <small v-if="s.statusOf(x.key) !== 'todo'" class="k st">{{ ITEM_STATUS_NAME[s.statusOf(x.key)] }}</small>
        <i v-if="hasBody(x)" class="ar" aria-hidden="true">{{ isOpen(x.key) ? '▾' : '▸' }}</i>
      </button>
        <ReasonButton v-if="needs(x.key)" free sm :reason="s.writeReason" data-series-write @go="write(x.key)">{{ verb(x.key) }}</ReasonButton>
      </div>
      <p v-if="stale(x.key)" class="stale" data-series-stale>建議重寫：{{ stale(x.key) }}</p>
      <details v-if="d.errors[x.key]?.length" class="iss" data-series-error><summary>這一次沒寫成{{ hasDraft(x.key) ? '，原本的稿還在' : '' }}</summary><p v-for="(e, i) in d.errors[x.key]" :key="i">{{ e }}</p></details>
      <p v-for="(p, i) in issues(x.key)" :key="i" class="iss" data-series-issue>{{ p.shown }}</p>
      <div v-show="isOpen(x.key)" class="body">
        <div v-if="hasDraft(x.key)" class="acts">
          <RewriteWish :model-value="wishOf(x.key)" @update:model-value="wishes[x.key] = $event" />
          <ReasonButton v-if="!needs(x.key)" free sm :reason="s.writeReason" data-series-write @go="write(x.key)">{{ verb(x.key) }}</ReasonButton>
          <template v-if="x.kind === 'quest'">
            <ReasonButton free sm :reason="s.writeReason" data-series-nodes @go="stage(x.key, 'nodes')">只重寫內容</ReasonButton>
            <ReasonButton free sm :reason="s.writeReason" data-series-rewards @go="stage(x.key, 'rewards')">只重寫報酬</ReasonButton>
          </template>
        </div>
        <SeriesEvent v-if="x.kind === 'event' && d.events[x.key]" :draft="d.events[x.key]!" :lead="x.moment === 'lead'" :catalog="d.catalog" @change="s.editEvent(x.key, $event)" />
        <template v-for="q in x.kind === 'quest' && d.quests[x.key]?.outline ? [d.quests[x.key]!] : []" :key="x.key">
          <details class="part"><summary>大綱（{{ q.outline!.beats.length }} 點）</summary><div class="beats"><DesignBeats :outline="q.outline!" @change="s.editQuest(x.key, editOutline(q, $event))" /></div></details>
          <details v-if="q.nodes" class="part" open><summary>任務點</summary><DesignNodes :outline="q.outline!" :nodes="q.nodes" :catalog="d.catalog" @change="s.editQuest(x.key, editNodes(q, $event))" /></details>
          <details v-if="q.nodes && q.rewards" class="part"><summary>報酬</summary><DesignRewards :design="q" :catalog="d.catalog" @change="s.editQuest(x.key, editRewards(q, $event))" /></details>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.its { display: grid; gap: var(--space-3); min-width: 0; }
.card { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-2); min-width: 0; }
.card[data-status='done'], .card[data-status='link'] { box-shadow: inset 3px 0 0 var(--ok); }
.card[data-status='failed'] { box-shadow: inset 3px 0 0 var(--danger); }
.card[data-status='partial'] { box-shadow: inset 3px 0 0 var(--warn); }
.top { display: flex; gap: var(--space-3); align-items: center; min-width: 0; }
.top > .btn { flex: none; }
.head { display: flex; gap: var(--space-3); align-items: center; flex: 1; min-width: 0; padding: 0; background: none; border: 0; color: var(--ink); text-align: left; cursor: pointer; font-family: inherit; }
.head b { overflow-wrap: anywhere; }
.head .st, .head .ar, .head .tag { flex: none; }
.ar { font-style: normal; color: var(--ink-3); }
.grow { flex: 1; min-width: 0; }
.peek { display: block; font-size: var(--fs-fine); color: var(--ink-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stale, .iss { margin: 0; font-size: var(--fs-sm); overflow-wrap: anywhere; }
.stale { color: var(--warn); }
.iss { color: var(--danger); }
.iss summary { cursor: pointer; }
.iss p { margin: var(--space-1) 0 0; font-size: var(--fs-fine); color: var(--ink-3); }
.acts { display: flex; flex-wrap: wrap; gap: var(--space-3); }
.body { display: grid; gap: var(--space-3); min-width: 0; }
.part > summary { cursor: pointer; font-size: var(--fs-sm); font-weight: var(--fw-label); padding: var(--space-2) 0; }
.beats { display: grid; gap: var(--space-2); }
</style>
