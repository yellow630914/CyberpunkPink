<script setup lang="ts">
import { withoutGradeMark } from '../../lib/gearView'
import { COMBAT_ICONS } from '../../data/combatIcons'
import type { BattleActionOption } from '@engine/src'
import type { MechPanelModel } from '../../lib/mechPanel'

/**
 * 機體面板（機甲與內海的構裝體，M6-ui-mech）：啟動（灰掉時原因是引擎的句子）、啟動中換檔（四檔，灰掉的檔帶原因）與解除。
 * 這裡不判斷能不能做、回灌是幾 %：一切讀 battleOptions 的行動與 features/mech 的 mechView；按下去走 useBattle 的 runAction 與 shiftMech（經引擎宣告的 picks）。
 */
defineProps<{ panel: MechPanelModel; icon: (a: BattleActionOption) => string }>()
const emit = defineEmits<{ (e: 'act', id: string): void; (e: 'shift', gear: string): void }>()
const why = (r: string | null): string | undefined => r ?? undefined
</script>

<template>
  <div class="mp" data-mech-panel :data-active="panel.active ? 'true' : undefined">
    <span class="k">{{ panel.activate?.action.id === 'net_body' ? '構裝體' : '機甲' }}<template v-if="panel.frame">・{{ withoutGradeMark(panel.frame.name, panel.frame.grade) }}<small>（{{ panel.frame.grade }} 級）</small></template></span>
    <div class="bt-btns">
      <button v-if="panel.activate" type="button" class="btn" :class="{ 'is-unavailable': !!panel.activate.reason }" :aria-disabled="panel.activate.reason ? 'true' : undefined" :title="why(panel.activate.reason) ?? panel.activate.action.desc"
        :data-action="panel.activate.action.id" @click="emit('act', panel.activate.action.id)">
        <svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[icon(panel.activate.action)]" /></svg>{{ panel.activate.action.name }}<small v-if="panel.activate.action.cost.ap">{{ panel.activate.action.cost.ap }}</small>
      </button>
      <button v-if="panel.release" type="button" class="btn" :class="{ 'is-unavailable': !!panel.release.reason }" :aria-disabled="panel.release.reason ? 'true' : undefined" :title="why(panel.release.reason) ?? panel.release.action.desc"
        :data-action="panel.release.action.id" @click="emit('act', panel.release.action.id)">
        <svg class="bt-i" viewBox="0 0 512 512" aria-hidden="true"><path :d="COMBAT_ICONS[icon(panel.release.action)]" /></svg>{{ panel.release.action.name }}<small v-if="panel.release.action.cost.ap">{{ panel.release.action.cost.ap }}</small>
      </button>
    </div>
    <p v-if="panel.activate?.reason" class="t-fine why" data-activate-why>{{ panel.activate.reason }}</p>
    <div v-if="panel.shift && panel.gears.length" class="grp" data-mech-gears>
      <span class="k">同步檔位<small>（每輪換一次；檢定／回灌）</small></span>
      <div class="segs" role="group" aria-label="機甲的同步檔位">
        <button v-for="g in panel.gears" :key="g.id" type="button" :class="{ on: g.current, 'is-unavailable': !!g.reason || !!panel.shift.reason }"
          :aria-pressed="g.current" :aria-disabled="g.reason || panel.shift.reason ? 'true' : undefined" :title="why(g.reason ?? panel.shift.reason)" :data-gear="g.id" @click="emit('shift', g.id)">{{ g.name }}<small>{{ g.check >= 0 ? '+' : '' }}{{ g.check }}・{{ g.backlashPct === null ? '開不了' : `${g.backlashPct}%` }}</small></button>
      </div>
      <p v-if="panel.shift.reason" class="t-fine why" data-shift-why>{{ panel.shift.reason }}</p>
      <p v-if="panel.advancedBlock" class="t-fine why" data-advanced-why>{{ panel.advancedBlock }}</p>
    </div>
  </div>
</template>

<style scoped>
.mp { display: grid; gap: var(--space-2); min-width: 0; }
.k small { margin-left: var(--space-2); color: var(--ink-3); font-weight: 400; }
.mp .bt-btns .btn .bt-i { display: inline-block; vertical-align: -3px; margin-right: var(--space-2); }
.grp { display: grid; gap: var(--space-2); }
.segs { display: flex; }
.segs button { flex: 1 1 0; min-width: 0; padding-inline: var(--space-2); min-height: 40px; }
.segs small { display: block; font: 700 var(--fs-tiny) var(--mono); opacity: .8; }
.segs button.on.is-unavailable { opacity: .7; filter: none; box-shadow: inset 0 0 0 2px var(--a) !important; }
.why { margin: 0; color: var(--warn); white-space: pre-line; }
</style>
