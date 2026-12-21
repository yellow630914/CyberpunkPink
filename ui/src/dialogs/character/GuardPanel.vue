<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../../components/Hint.vue'
import ReasonButton from '../../components/ReasonButton.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import type { GuardWhat } from '@engine/src/features/idol'

/**
 * 親衛隊（M5-idol；UI 第 8 節名聲那一塊的下面）：只有人氣到了第一級（引擎的 idolView.tier ≥ 1）的偶像才顯示。
 * 級與樣子的一句話、人氣、這一週還能動用幾次、能叫他們做的事（打聽、帶話；灰掉的帶引擎的原因）、做過頭的次數。全部是引擎的 idolView 與 useGuard。
 */
const e = useEngine()
const ui = useUi()
const v = computed(() => e.idol.view())
const shown = computed(() => !!v.value && v.value.idol && v.value.tier >= 1)
const jobs = computed(() => (v.value?.jobs ?? []).filter((j) => j.where === 'guard'))

async function use(what: GuardWhat) {
  const r = await e.idol.useGuard(what)
  const why = failText(r, '現在動用不了親衛隊。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(lastReport(r)?.outcome.summary ?? '辦完了。')
}
</script>

<template>
  <div v-if="shown && v" class="guard" data-guard>
    <p class="h">親衛隊・{{ v.tier }} 級<Hint title="親衛隊">人氣越高，替你跑腿的人越多。每一週能動用的次數有限；叫他們做事有機會做過頭，場面會變得難看，並惹出麻煩。人氣達到 {{ v.far.unseen_pop }} 以上，而且這一週沒有露面時，做過頭的機會更高。</Hint></p>
    <p class="look" data-guard-look>{{ v.look }}</p>
    <div class="kv"><span>人氣</span><b class="mono" data-guard-pop>{{ v.popularity }}<template v-if="v.next_at !== null">／下一級 {{ v.next_at }}</template></b></div>
    <div class="kv"><span>這一週還能動用</span><b class="mono" data-guard-left>{{ v.uses.left }}／{{ v.uses.max }}</b></div>
    <div class="kv"><span>做過頭</span><b class="mono" data-guard-far>{{ v.went_too_far }} 次</b></div>
    <p v-if="v.restless" class="warn" data-guard-restless>這一週沒露面，他們有點坐不住。</p>
    <div class="acts"><ReasonButton v-for="j in jobs" :key="j.id" sm :reason="j.why" :data-guard-use="j.id" @go="use(j.id as GuardWhat)">{{ j.name }}</ReasonButton></div>
  </div>
</template>

<style scoped>
.guard { display: grid; gap: var(--space-2); margin-top: var(--space-3); padding-top: var(--space-3); border-top: 2px solid var(--line); }
.h { margin: 0; display: flex; gap: var(--space-3); align-items: center; font-weight: 800; }
.look { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); }
.kv { display: flex; gap: var(--space-3); font-size: var(--fs-sm); }
.kv span { color: var(--ink-3); }
.warn { margin: 0; font-size: var(--fs-xs); color: var(--warn); }
.acts { display: flex; gap: var(--space-3); flex-wrap: wrap; }
</style>
