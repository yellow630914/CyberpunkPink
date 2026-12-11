<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import PrepPanel from '../opinion/PrepPanel.vue'
import type { Pick as OpPick } from '../opinion/PrepPanel.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { FACE_CLASS, FACE_ICON, FACE_LABEL, auxLine, branchChar, stepPips } from '../../lib/commissionView'
import type { FaceId } from '../../lib/commissionView'

/**
 * 階段開頭的對話框（最小版，0ew-6 換完整版面）：選面 → 輔助結算的結果 → 選路與「出發」。
 * 照 commissionView 列這一步能做的事，按鈕叫現有的 chooseFace、chooseBranch、breathe；選不了的原因都是引擎給的（face.block、branch.block）。
 * 選了輿論面時，出發前多一張準備（誰坐編輯台、帶哪些料、外包），開場與議題是引擎的 facePrep。
 */
const e = useEngine()
const ui = useUi()
const v = computed(() => e.commission.view())
const open = defineModel<boolean>('open', { default: true })
const sel = ref<string | null>(null)
const opPick = reactive<OpPick>({ desk: [], bring: [], outsource: null })
const chosen = computed(() => v.value?.faces.find(f => f.chosen)?.face ?? null)
const opFace = computed(() => v.value?.step === 'branch' && chosen.value === 'opinion')
const opPrep = computed(() => (opFace.value && sel.value ? e.opinion.facePrep(sel.value) : null))
const nameOf = (id: string): string => e.fixer.actorName(id)
const skillName = (id: string): string => e.contentName('skill', id) ?? id
const linkName = (id: string): string => v.value?.links.find(l => l.id === id)?.name ?? e.contentName('commission_link', id) ?? id
const auxLines = computed(() => (v.value?.aux ?? []).filter(a => a.result).map(a => auxLine(a.result!, nameOf, linkName, skillName)))
const pips = computed(() => (v.value ? stepPips(v.value.step) : []))
watch(() => [v.value?.stage, v.value?.step], () => { sel.value = null; opPick.desk = []; opPick.bring = []; opPick.outsource = null; open.value = true })

async function act(f: () => Promise<{ status: string; reason?: string }>): Promise<boolean> {
  const r = await f()
  if (r.status === 'refused') { ui.toast(r.reason ?? '現在做不了。', 'warn'); return false }
  return true
}
const chooseFace = (face: FaceId) => act(() => e.commission.chooseFace(face))
async function enter() {
  if (!sel.value) return
  const input = opFace.value
    ? (opPick.outsource ? { outsource: opPick.outsource } : { ...(opPick.desk.length ? { desk: [...opPick.desk] } : {}), ...(opPick.bring.length ? { bring: [...opPick.bring] } : {}) })
    : {}
  if (await act(() => e.commission.chooseBranch(sel.value!, input))) sel.value = null
}
const needText = (b: NonNullable<typeof v.value>['branches'][number]): string => {
  const n = b.need
  if (!n) return '沒有條件'
  if ('basic' in n) return `${skillName(n.basic)} ${n.level} 級`
  if ('link' in n) return `連動「${linkName(n.link)}」`
  if ('cash' in n) return `付 ${n.cash} 現金`
  return '踩點揭開的路'
}
</script>

<template>
  <div v-if="v && (v.step === 'face' || v.step === 'branch') && open" class="ov" data-stage-dialog role="dialog" aria-modal="true" :aria-label="`第 ${v.stage} 階段・${v.stageName}`">
    <section class="panel cut pad card">
      <div class="hd">
        <p class="h" data-stage-title>第 {{ Math.min(v.stage, v.stages) }} 階段・{{ v.stageName }}</p>
        <button type="button" class="btn sm" data-stage-hide title="先看地圖，再回來選" @click="open = false">收起</button>
      </div>
      <p class="t-fine" data-stage-brief>{{ v.brief }}</p>
      <div class="steps" aria-label="這一段的五步"><span v-for="p in pips" :key="p.label" :class="p.state === 'done' ? 'ok' : p.state === 'now' ? 'now' : ''" :data-step="p.state">{{ p.label }}</span></div>

      <div v-if="v.step === 'face'" class="faces3" data-faces>
        <button v-for="f in v.faces" :key="f.face" type="button" class="facec" :class="{ on: f.chosen, off: !f.open || !!f.block, locked: !!f.locked }" :aria-disabled="(!!f.block && !f.chosen) || undefined" :data-face="f.face" @click="f.block ? ui.toast(f.block, 'warn') : chooseFace(f.face)">
          <span class="fc" :class="FACE_CLASS[f.face]">{{ FACE_ICON[f.face] }}</span>
          <b>{{ f.name }}</b>
          <small v-if="f.block" data-face-block>{{ f.block }}</small>
          <small v-else-if="v.aux.find(a => a.face === f.face)?.people.length">輔助：{{ v.aux.find(a => a.face === f.face)!.people.map(p => p.name).join('、') }}</small>
          <small v-else>可以選這一面。</small>
        </button>
      </div>
      <div v-if="auxLines.length" class="aux" data-aux><p v-for="(l, i) in auxLines" :key="i" class="mono">{{ l }}</p></div>

      <template v-if="v.step === 'branch'">
        <p class="h">在{{ FACE_LABEL[chosen ?? 'meat'] }}怎麼走<Hint>強攻一定可以選。潛行與交涉要基本功夠；連動與踩點開出來的路另有標示；條件不夠的路變淡並寫原因。選了就不能換。</Hint></p>
        <div class="row-list" data-branches>
          <button v-for="b in v.branches" :key="b.id" type="button" class="lrow br" :class="{ on: sel === b.id, 'is-unavailable': !!b.block }" :aria-disabled="!!b.block || undefined" :data-branch="b.id" @click="b.block ? ui.toast(b.block, 'warn') : (sel = b.id)">
            <span class="bt" :class="b.mark">{{ branchChar(b.kind) }}</span>
            <span class="grow"><b>{{ b.name }}</b><small>{{ needText(b) }}</small><small v-if="b.block" class="warn-t" data-branch-block>{{ b.block }}</small></span>
            <span v-if="b.mark === 'link'" class="tag mint">連動</span><span v-else-if="b.mark === 'scouted'" class="tag gold">踩點</span>
          </button>
        </div>
        <PrepPanel v-if="opPrep" :prep="opPrep.prep" :pick="opPick" :face="{ setup: opPrep.setup, preview: opPrep.preview }" data-op-prep @update:pick="(p) => Object.assign(opPick, p)" />
        <p v-else-if="opFace" class="t-fine" data-op-prep-wait>選了一條路之後，這裡會顯示這一場輿論戰的準備。</p>
        <div class="go"><ReasonButton pri :reason="sel ? (opPrep?.prep.block ?? e.blockOf('commit:commission.branch')) : '先選一條路。'" data-enter @go="enter">{{ opPick.outsource ? '外包並進入這一段' : '出發：進入這一段' }}</ReasonButton></div>
      </template>
      <div class="go"><ReasonButton sm :reason="v.breathe.reason" data-breathe @go="act(() => e.commission.breathe())">喘口氣</ReasonButton></div>
    </section>
  </div>
</template>

<style scoped>
.ov { position: fixed; inset: 0; z-index: var(--z-dialog); display: grid; place-items: center; padding: var(--space-4); background: color-mix(in srgb, var(--bg) 70%, transparent); }
.card { width: min(640px, 100%); display: grid; gap: var(--space-3); max-height: 92dvh; overflow: auto; }
.hd { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
.hd .h { margin: 0; }
.steps { display: flex; gap: var(--space-2); flex-wrap: wrap; font-size: var(--fs-fine); font-weight: 800; }
.steps span { padding: var(--space-2) var(--space-3); background: var(--bg-2); color: var(--ink-3); }
.steps span.ok { color: var(--ok); } .steps span.now { background: var(--a); color: var(--on-a); }
.faces3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.facec { display: grid; gap: var(--space-2); justify-items: start; text-align: left; padding: var(--space-4); background: var(--bg-2); border: 0; color: var(--ink); font: inherit; cursor: pointer; }
.facec.on { box-shadow: inset 0 0 0 3px var(--a); }
.facec.locked { box-shadow: inset 3px 0 0 var(--net); }
.facec.off { opacity: .55; }
.facec small { color: var(--ink-2); font-size: var(--fs-xs); }
.fc { width: 30px; height: 30px; display: grid; place-items: center; font-weight: 900; border-radius: 6px; background: var(--bg-3); }
.fc.m { background: var(--ink-2); color: var(--bg); } .fc.n { background: var(--net); color: var(--bg); } .fc.o { background: var(--ep); color: var(--bg); }
.aux { padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--ram); font-size: var(--fs-xs); color: var(--ink-2); display: grid; gap: var(--space-1); }
.br .bt { width: 26px; height: 26px; display: grid; place-items: center; font-weight: 900; background: var(--bg-3); flex: none; }
.br .bt.link { background: var(--ram); color: var(--bg); } .br .bt.scouted { background: var(--ap); color: var(--bg); }
.lrow .grow { display: grid; }
.tag.mint { background: var(--ram); color: var(--bg); } .tag.gold { background: var(--ap); color: var(--bg); }
.go { display: flex; gap: var(--space-3); }
@media (max-width: 720px) { .faces3 { grid-template-columns: minmax(0, 1fr); } }
</style>
