<script setup lang="ts">
import { computed, ref } from 'vue'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import { lastReport, useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { awayMoneyKind, jobRowTexts, pctOf, termsText } from '../../lib/awayView'
import { heOf } from '../../lib/peopleView'

/**
 * 名冊卡上的「派工」小選單（UI 第 13 節、FIXER 第 7 節）：這個人可以派去的每一件事（看哪幾項基本功、等級、成功率、預估的錢）；灰掉的帶原因；確認才送。
 * 全部是引擎的 awayView 與 assign：成功率、錢、能不能派都不在這裡算。契約人那一列沒有出場費，寫照契約分帳。
 */
const props = defineProps<{ who: string }>()
const emit = defineEmits<{ (e: 'close'): void }>()
const e = useEngine()
const ui = useUi()

const row = computed(() => e.away.view().rows.find((r) => r.who === props.who) ?? null)
const view = computed(() => e.away.view())
const kind = computed(() => awayMoneyKind(e.away.pool()))
/** 他／她／對方：照這個人的性別（heOf） */
const he = computed(() => heOf(e.people.npc(props.who)))
const pick = ref<{ job: string; grade: number } | null>(null)
const nm = (id: string): string => e.contentName('skill', id) ?? id
const picked = computed(() => {
  const r = row.value
  const p = pick.value
  if (!r || !p) return null
  const job = r.jobs.find((j) => j.id === p.job)
  const line = job?.rows.find((x) => x.grade === p.grade)
  return job && line ? { job, line } : null
})
const blocks = computed(() => (pick.value ? e.away.blocks(props.who, pick.value.job, pick.value.grade) : []))

async function send() {
  const p = pick.value
  if (!p) return
  const r = await e.away.assign({ who: props.who, job: p.job, grade: p.grade })
  const why = failText(r, '現在派不出去。')
  if (why) { ui.toast(why, 'warn'); return }
  ui.toast(lastReport(r)?.outcome.summary ?? '派出去了。')
  emit('close')
}
</script>

<template>
  <div v-if="row" class="menu" :data-away-menu="who">
    <p class="h">派{{ he }}去<Hint title="派工">派出去的人在週一 06:00 結算：擲一次、算錢，可能帶回東西或出事；一個人一週只能派一件，叫回來之後，這一週不能再派。成功率、金額與 DC 由遊戲計算。</Hint></p>
    <p v-if="termsText(row, he)" class="note" data-terms>{{ termsText(row, he) }}</p>
    <p v-else class="note" data-terms>出場費 <MoneyTag :kind="kind" :amount="row.fee" :size="12" />（從結果的錢裡扣）</p>
    <div v-if="!row.jobs.length" class="empty-note" data-no-jobs>這個人現在沒有可以派的事。</div>
    <div v-for="j in row.jobs" :key="j.id" class="job" :class="{ off: j.block }" :data-away-job="j.id">
      <div class="jh"><b>{{ j.name }}</b><span v-for="s in j.skills" :key="s" class="tag">{{ nm(s) }}</span><span v-if="j.free" class="tag">不收出場費</span></div>
      <small v-if="j.note" class="k">{{ j.note }}</small>
      <div v-if="j.block" class="why" data-job-block>{{ j.block }}</div>
      <div class="grades">
        <button v-for="t in jobRowTexts(j)" :key="t.grade" type="button" class="g" :class="{ on: pick?.job === j.id && pick?.grade === t.grade }" :aria-disabled="j.block ? 'true' : undefined" :title="j.block || undefined"
          :data-away-pick="`${j.id}:${t.grade}`" @click="j.block ? ui.toast(j.block, 'warn') : (pick = { job: j.id, grade: t.grade })">
          <span v-if="t.label">{{ t.label }}・</span>成功率 <b class="mono" data-chance>{{ pctOf(t.chance) }}</b>・預估 <MoneyTag :kind="kind" :amount="t.mineFull" :size="12" />
        </button>
      </div>
    </div>
    <div v-if="row.blocks.length" class="why" data-person-blocks><div v-for="b in row.blocks" :key="b">{{ b }}</div></div>
    <div v-if="picked" class="confirm" data-away-confirm>
      <p>派{{ row.name }}去「{{ picked.job.name }}」<template v-if="picked.job.graded">（{{ picked.line.grade }} 級）</template>，週一回來。成功率 {{ pctOf(picked.line.chance) }}、帶回東西 {{ pctOf(picked.line.great) }}、出事 {{ pctOf(picked.line.mishap) }}（DC {{ picked.line.dc }}）；整件事 <MoneyTag :kind="kind" :amount="picked.line.pay" :size="12" />。</p>
      <div v-for="b in blocks" :key="b" class="why">{{ b }}</div>
      <div class="go left">
        <button type="button" class="btn sm" @click="pick = null">再想想</button>
        <button type="button" class="btn sm pri" :aria-disabled="blocks.length ? 'true' : undefined" data-away-go @click="blocks.length ? ui.toast(blocks[0]!, 'warn') : send()">確定，派出去</button>
      </div>
    </div>
    <div class="go left"><button type="button" class="btn sm ghost" data-away-close @click="emit('close')">收起</button><small class="k">你的信譽接得到 {{ view.grade_cap }} 級的事。</small></div>
  </div>
</template>

<style scoped>
.menu { display: grid; gap: var(--space-3); background: var(--bg-2); padding: var(--space-4); }
.h { margin: 0; display: flex; gap: var(--space-3); align-items: center; font-weight: 800; }
.note { margin: 0; font-size: var(--fs-sm); color: var(--ink-2); display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.job { display: grid; gap: var(--space-2); padding: var(--space-3) var(--space-3); background: var(--bg-term); }
.job.off { opacity: .7; }
.jh { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.grades { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.g { border: 0; background: var(--bg-2); color: var(--ink-1); padding: var(--space-2) var(--space-3); font-size: var(--fs-sm); cursor: pointer; display: inline-flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
.g.on { box-shadow: inset 0 0 0 2px var(--a); }
.why { font-size: var(--fs-xs); color: var(--warn); font-weight: 700; }
.confirm { display: grid; gap: var(--space-3); padding: var(--space-3); box-shadow: inset 0 0 0 2px var(--a); font-size: var(--fs-sm); }
.confirm p { margin: 0; }
.go.left { justify-content: flex-start; flex-wrap: wrap; align-items: center; }
</style>
