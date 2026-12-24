<script setup lang="ts">
import { computed } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { splitSites } from '../lib/diveView'

/**
 * 內海裡的「地圖」（0ik ⑨）：網內沒有現實的街區圖（引擎的區域地圖只畫現實的區，網內開它會畫成蜂巢）。
 * 這裡列網內的去處：你在哪一塊、哪些地方現在去得了、去不了的原因；要移動到「去處與登出」按前往。
 * 只讀引擎的 dive.view 與 world.view，不判斷能不能去。
 */
const e = useEngine()
const ui = useUi()
const view = computed(() => e.dive.view())
const here = computed(() => e.world.view().block?.name ?? '')
const sites = computed(() => splitSites(view.value.sites, (s) => s.name === here.value))
</script>

<template>
  <section class="panel cut pad np" data-net-places>
    <p class="h">內海・{{ here || '網內' }}</p>
    <p class="t-fine">你的意識在網內，這裡沒有現實的街區圖。網內的地方靠「去處」在彼此之間移動；身體還躺在{{ view.dive?.name ?? '接入點' }}。</p>
    <ul class="list">
      <li v-for="s in sites.head" :key="s.id" :class="{ 'is-unavailable': !!s.block, here: s.name === here }" :data-net-place="s.id">
        <b>{{ s.name }}<template v-if="s.name === here">（你在這）</template></b>
        <small v-if="s.desc">{{ s.desc }}</small>
        <small v-if="s.block" class="why">{{ s.block }}</small>
      </li>
      <li v-if="!sites.head.length" class="empty-note">現在沒有去處。</li>
    </ul>
    <details v-if="sites.rest.length" data-net-places-more>
      <summary>還有 {{ sites.rest.length }} 處（全部 {{ view.sites.length }} 處）</summary>
      <ul class="list">
        <li v-for="s in sites.rest" :key="s.id" :class="{ 'is-unavailable': !!s.block, here: s.name === here }" :data-net-place="s.id">
          <b>{{ s.name }}<template v-if="s.name === here">（你在這）</template></b>
          <small v-if="s.desc">{{ s.desc }}</small>
          <small v-if="s.block" class="why">{{ s.block }}</small>
        </li>
      </ul>
    </details>
    <button type="button" class="btn sm pri" data-net-places-go @click="ui.openRoot('dive')">去處與登出</button>
  </section>
</template>

<style scoped>
.np { display: grid; gap: var(--space-3); min-width: 0; }
.h { margin: 0; font-weight: 800; }
.t-fine { margin: 0; color: var(--ink-3); }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.list li { display: grid; gap: var(--space-1); padding: var(--space-2) var(--space-3); background: var(--bg-2); box-shadow: inset 3px 0 0 var(--line-2); min-width: 0; }
.list li.here { box-shadow: inset 3px 0 0 var(--a); }
.list small { color: var(--ink-3); overflow-wrap: anywhere; }
.list small.why { color: var(--warn); }
.np summary { cursor: pointer; font-weight: 800; color: var(--ink-2); margin-bottom: var(--space-2); }
.np .btn { justify-self: start; }
</style>
