<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import PrepPanel from './PrepPanel.vue'
import type { Pick } from './PrepPanel.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { CELLS, CELL_NAME } from '../../lib/opinionView'
import type { OpinionSetup } from '@engine/src/features/opinion'

/**
 * 自己發起一場輿論戰（OPINION 第 8 節、UI 6.1；主畫面的入口、頻道的「直接開戰」、素材的「帶進輿論戰」共用）：選議題類型與目標勢力（嫁禍另選指定的一格），
 * 然後是開戰前的準備（PrepPanel）。從一件料來的（bring 是它的編號）議題的涉及與類型照那件料（引擎的 scoopSetup），那件料預先勾好。
 * 議題、對手、等級、能不能開都是引擎的答案（skeleton、startWar 的檢查）。
 */
const props = defineProps<{ bring?: string; scoop?: boolean }>()
const emit = defineEmits<{ (e: 'started'): void }>()
const e = useEngine()
const ui = useUi()
const kinds = computed(() => e.opinion.kinds())
const factions = computed(() => e.opinion.factions())
const kind = ref('')
const faction = ref('')
const target = ref<string>('whisper')
const working = ref(false)
const pick = reactive<Pick>({ desk: [], bring: props.bring ? [props.bring] : [], outsource: null })

watch(kinds, (list) => { if (!kind.value && list.length) kind.value = props.scoop ? 'ignite' : (list.find((k) => k.side === 'attack')?.id ?? list[0]!.id) }, { immediate: true })
// 從料來的：預設的目標勢力是那件料涉及的第一個
watch(() => props.bring, (ref0) => {
  if (!ref0) return
  const base = e.opinion.scoop(ref0)
  const f = (base.setup?.topic as { faction?: string } | undefined)?.faction
  if (f && !faction.value) faction.value = f
}, { immediate: true })
watch(factions, (list) => { if (!faction.value && list.length) faction.value = list[0]!.id }, { immediate: true })

const needsTarget = computed(() => kinds.value.find((k) => k.id === kind.value)?.needsTarget === true)
const base = computed<{ setup: OpinionSetup | null; block: string | null }>(() => {
  if (!kind.value || !faction.value) return { setup: null, block: '先選議題的類型與目標勢力。' }
  const t = needsTarget.value ? { target_cell: target.value } : {}
  if (props.bring) {
    const r = e.opinion.scoop(props.bring, { kind: kind.value as 'ignite' | 'smear' | 'frame', faction: faction.value, ...t })
    // 滅火與洗白不是攻擊，scoop 只給爆料、抹黑、嫁禍：選了別的類型照一般的自己發起
    if (['ignite', 'smear', 'frame'].includes(kind.value)) return r
  }
  return { setup: { topic: { kind: kind.value, faction: faction.value, ...t } }, block: null }
})
const prep = computed(() => (base.value.setup ? e.opinion.prep(base.value.setup) : { ...e.opinion.prep({ topic: {} } as OpinionSetup), block: base.value.block }))
const full = computed<OpinionSetup | null>(() => (base.value.setup ? { ...base.value.setup, ...(pick.desk.length ? { desk: [...pick.desk] } : {}), ...(pick.bring.length ? { bring: [...pick.bring] } : {}) } : null))
const why = computed(() => (working.value ? '處理中。' : !full.value ? base.value.block : prep.value.block ?? e.opinion.startBlock(full.value)))
async function go(): Promise<void> {
  if (!full.value || working.value) return
  working.value = true
  const r = await e.opinion.start(full.value)
  working.value = false
  if (r.status === 'refused') ui.toast(r.reason ?? '現在開不了。', 'warn')
  else emit('started')
}
</script>

<template>
  <div class="self" data-self>
    <section class="panel cut pad pick" data-self-pick>
      <p class="h">自己發起一場輿論戰</p>
      <label class="sel"><span class="k">議題的類型</span>
        <select v-model="kind" data-self-kind><option v-for="k in kinds" :key="k.id" :value="k.id">{{ k.name }}（{{ k.side === 'defend' ? '守' : '攻' }}）</option></select></label>
      <label class="sel"><span class="k">目標勢力</span>
        <select v-model="faction" data-self-faction><option v-for="f in factions" :key="f.id" :value="f.id">{{ f.name }}<template v-if="f.grade">（{{ f.grade }} 級）</template></option></select></label>
      <label v-if="needsTarget" class="sel"><span class="k">指定的一格</span>
        <select v-model="target" data-self-target><option v-for="c in CELLS" :key="c" :value="c">{{ CELL_NAME[c] }}</option></select></label>
      <p v-if="bring" class="t-fine" data-self-bring-note>這件料會先勾進牌庫。</p>
      <p class="t-fine">沒有委託人、沒有報酬：得到的是訂閱、公信力與勢力的聲望。</p>
    </section>
    <PrepPanel :prep="prep" :pick="pick" @update:pick="(p) => Object.assign(pick, p)">
      <div class="go"><ReasonButton data-sfx="confirm" pri :reason="why" data-self-start @go="go">開戰</ReasonButton></div>
    </PrepPanel>
  </div>
</template>

<style scoped>
.self { display: grid; gap: var(--space-4); }
.pick { display: grid; gap: var(--space-3); justify-items: start; }
.sel { display: inline-flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.sel select { font: 800 var(--fs-sm) var(--font); padding: var(--space-3) var(--space-4); background: var(--bg-term); border: 0; box-shadow: inset 0 0 0 2px var(--line); color: var(--ink); max-width: 100%; }
.go { display: flex; gap: var(--space-3); }
</style>
