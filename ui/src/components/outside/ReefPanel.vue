<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { chanceText, choiceLabel, legTitle, rollChance } from '../../lib/outsideView'
import type { ReefAttr } from '@engine/src/features/wreck'

/**
 * 暗礁的通路（CYBERSPACE 8.4 節；M6-ui-outside）：這一段、DC、挑誰擲（三種基本功與成功率）、協助的人；失敗時事件的二選一（或三選一）。
 * 全部讀引擎的 reefView；擲的是 store 的 reef.leg、處理事件是 reef.choose。成功率、DC、協助的加值、灰掉的原因都是引擎給的，這裡沒有規則。
 */
const e = useEngine()
const ui = useUi()
const view = computed(() => e.reef.view())
const p = computed(() => view.value.passage)
/** 協助的人（沒選就是沒有人協助）；選到自己等於沒選（引擎也不收） */
const assist = ref('')
watch(() => p.value?.leg, () => { assist.value = '' })

async function roll(actor: string, attr: ReefAttr) {
  const r = await e.reef.leg({ actor, attr, ...(assist.value && assist.value !== actor ? { assist: assist.value } : {}) })
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
async function choose(choice: 'pay' | 'give_item' | 'fight', item?: string) {
  const r = await e.reef.choose(choice, item)
  if (r.status !== 'applied' && r.reason) ui.toast(r.reason, 'warn')
}
</script>

<template>
  <section v-if="p" class="panel cut pad reef" data-reef-passage>
    <div class="trh">
      <b data-leg-title>{{ legTitle(p) }}</b>
      <span class="tag" data-leg-dc>每一段 DC {{ p.dc }}</span>
      <span class="tag">{{ p.grade }} 級</span>
      <span v-if="p.back && p.big > 0" class="tag warn" data-leg-big>身上有 {{ p.big }} 件大件</span>
      <Hint title="暗礁的通路">每一段要擲一次：介面、潛行或意志，從隊伍裡挑一個人擲，另一個人可以協助（選了協助的人，成功率會變成有人協助時的值）。沒過的話，水道裡會出事，處理完照樣能過去。</Hint>
    </div>
    <p v-if="p.back && p.big > 0" class="note" data-back-note>回程帶著大件的東西，水道要多費一點力氣。</p>

    <template v-if="!p.event">
      <div class="assist">
        <label for="reef-assist">協助的人（每一次的加值 +{{ p.assist }}）</label>
        <select id="reef-assist" v-model="assist" data-assist>
          <option value="">沒有人協助</option>
          <option v-for="r in p.rollers" :key="r.id" :value="r.id">{{ r.name }}</option>
        </select>
      </div>
      <div v-for="r in p.rollers" :key="r.id" class="roller" :data-roller="r.id">
        <b>{{ r.name }}</b>
        <ReasonButton v-for="o in r.options" :key="o.attr" sm :reason="p.block" :data-roll="`${r.id}:${o.attr}`" @go="roll(r.id, o.attr)">
          擲{{ o.label }}<small class="ch">{{ chanceText(rollChance(o, r, assist)) }}</small>
        </ReasonButton>
      </div>
      <p v-if="p.block" class="blocking" data-leg-block>{{ p.block }}</p>
    </template>

    <div v-else class="event" data-reef-event>
      <p class="h"><b>{{ p.event.name }}</b></p>
      <p class="txt">{{ p.event.text }}</p>
      <div class="opts">
        <ReasonButton v-for="c in p.event.options" :key="c.choice" pri :reason="c.block" :data-choice="c.choice" @go="choose(c.choice)">{{ choiceLabel(c) }}</ReasonButton>
      </div>
      <div v-if="p.event.haul.length && p.event.options.some(o => o.choice === 'give_item')" class="haul">
        <span class="note">可以交出去的：</span>
        <ReasonButton v-for="id in p.event.haul" :key="id" sm :data-give="id" @go="choose('give_item', id)">{{ e.contentName('item', id) ?? id }}</ReasonButton>
      </div>
    </div>
  </section>
</template>

<style scoped>
.reef { display: grid; gap: var(--space-3); }
.trh { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.assist { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; font-size: var(--fs-sm); color: var(--ink-2); }
.assist select { background: var(--bg-2); color: var(--ink); border: 0; border-radius: 8px; padding: var(--space-2) var(--space-3); box-shadow: inset 0 0 0 1px var(--line-2); }
.roller { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.ch { margin-left: var(--space-2); color: var(--ink-3); font-weight: 700; }
.opts, .haul { display: flex; gap: var(--space-3); flex-wrap: wrap; align-items: center; }
.txt { margin: 0; color: var(--ink-2); line-height: 1.7; }
.note { margin: 0; color: var(--ink-3); font-size: var(--fs-fine); line-height: 1.6; }
.h { margin: 0; }
</style>
