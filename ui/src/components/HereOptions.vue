<script setup lang="ts">
import { vRevealAsk } from '../lib/revealDetail'
import { computed, watch } from 'vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { askingHere, defaultOption, runHere, type HereOption } from '../lib/here'

/**
 * 「這裡」的選單（UI.md 1.1 節的到達規則）：到了就列出來，不自動執行。預設選項黃框、帶 E 的鍵帽；
 * 做不到的灰掉，點了說原因。判定中（M7-live-text-ui-2）全部灰掉，原因是引擎的 JUDGING_BLOCK（store 的 judgeWhy）。
 */
const props = defineProps<{ options: HereOption[]; compact?: boolean }>()
const ui = useUi()
const eng = useEngine()
/** 這個選項現在不能按的原因：判定中是引擎的那一句，其餘是選項自己的 */
const whyOf = (o: HereOption): string | null => eng.judgeWhy ?? (o.reason ? shown(o.reason) : null)
/** 開場小窗（出門彈窗）還沒按「接下來」或「現在不管」時，灰掉的原因多補一句是它擋著（只改字，規則是引擎的） */
const introNote = '（上面的開場小窗還開著：先按它的「接下來」或「現在不管」。）'
const shown = (r: string): string => (eng.quest.intro() ? `${r}${introNote}` : r)
/** 畫面上只在選單底下寫一行，不在每個灰掉的選項各寫一遍（0ll-D）；提示與點下去的 toast 仍帶整句 */
const introOnce = computed(() => eng.quest.intro() !== null && props.options.some(o => !!o.reason))
/** 好幾個選項灰掉的原因是同一句（例：開場正在進行）：選單底下只寫一次，每個選項不再各寫一遍（0lm-a；提示與點下去的 toast 仍帶整句） */
const sharedWhy = computed<string | null>(() => {
  const n = new Map<string, number>()
  for (const o of props.options) if (o.reason) n.set(o.reason, (n.get(o.reason) ?? 0) + 1)
  let best: string | null = null
  for (const [r, c] of n) if (c >= 2 && (best === null || c > n.get(best)!)) best = r
  return best
})
const def = computed(() => defaultOption(props.options))
function click(o: HereOption) {
  const why = whyOf(o)
  if (why) { ui.toast(why, 'warn'); return }
  runHere(o)
}
/** 這個選單有人在問「確定嗎」；選項不見了或換了一批（換了地方）就取消 */
const asking = computed(() => (askingHere.value && props.options.some(o => o.id === askingHere.value!.id) ? askingHere.value : null))
watch(() => props.options.map(o => o.id).join('|'), () => { if (askingHere.value && !props.options.some(o => o.id === askingHere.value!.id) && !asking.value) askingHere.value = null })
function yes() {
  const o = asking.value
  if (!o) return
  const why = whyOf(o)
  askingHere.value = null
  if (why) { ui.toast(why, 'warn'); return }
  o.run()
}
</script>

<template>
  <div class="here-opts" :class="{ compact }">
    <button v-for="o in options" :key="o.id" type="button" class="hopt" :class="{ auto: def && o.id === def.id, 'is-unavailable': !!whyOf(o) }"
      :aria-disabled="whyOf(o) ? 'true' : undefined" :title="whyOf(o) || undefined" :data-opt="o.id" :aria-keyshortcuts="def && o.id === def.id ? 'E' : undefined" @click="click(o)">
      <kbd v-if="def && o.id === def.id" class="ekey" aria-hidden="true">E</kbd>
      <span class="nm">{{ o.name }}</span><small v-if="o.sub" class="sub">{{ o.sub }}</small>
      <!-- 灰掉的原因直接寫出來（手機沒有滑鼠停上去的提示；0go-10）：只寫選項自己的原因，判定中的暫時原因在行動列上 -->
      <small v-if="o.reason && o.reason !== sharedWhy" class="why" data-opt-why>{{ o.reason }}</small>
    </button>
    <small v-if="sharedWhy" class="hopt-intro" data-opt-shared-why>{{ sharedWhy }}</small>
    <small v-if="introOnce" class="hopt-intro" data-opt-intro>{{ introNote }}</small>
    <div v-if="asking" class="ask" v-reveal-ask role="alertdialog" aria-label="確認" data-here-confirm>
      <p>{{ asking.confirm }}</p>
      <div class="go"><button type="button" class="btn sm pri" data-here-yes @click="yes">確定</button><button type="button" class="btn sm ghost" data-here-no @click="askingHere = null">取消</button></div>
    </div>
  </div>
</template>

<style scoped>
.here-opts { display: grid; gap: var(--space-3); }
.here-opts.compact { display: flex; flex-wrap: wrap; }
.hopt { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); border: 0; border-radius: 10px; font-weight: 700; font-size: var(--fs-ui); color: var(--ink); cursor: pointer; text-align: left; max-width: 880px; }
.hopt:hover { background: var(--bg-3); }
.hopt.auto { box-shadow: inset 0 0 0 2px var(--ap); background: color-mix(in srgb, var(--ap) 16%, var(--bg-2)); }
.hopt { flex-wrap: wrap; }
.hopt .why { flex-basis: 100%; color: var(--warn); font-size: var(--fs-fine); font-weight: 700; line-height: 1.5; }
.hopt-intro { flex-basis: 100%; color: var(--warn); font-size: var(--fs-fine); font-weight: 700; line-height: 1.5; }
.hopt .sub { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
.ekey { flex: none; min-width: 22px; height: 22px; display: grid; place-items: center; border-radius: 5px; background: var(--ap); color: #17111F; font: 900 var(--fs-label) var(--mono); box-shadow: 0 2px 0 #9b7a26; }
.ask { display: grid; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: color-mix(in srgb, var(--warn) 16%, var(--bg-2)); box-shadow: inset 3px 0 0 var(--warn); max-width: 880px; flex-basis: 100%; }
.ask p { margin: 0; font-size: var(--fs-ui); font-weight: 700; overflow-wrap: anywhere; }
.ask .go { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
