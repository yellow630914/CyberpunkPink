<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import GridMap from '../GridMap.vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import PrepPanel from '../opinion/PrepPanel.vue'
import type { Pick as OpPick } from '../opinion/PrepPanel.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { useGuides } from '../../lib/useGuides'
import { FACE_CLASS, FACE_ICON, FACE_LABEL, auxLine, branchChar, hasNetStage, mapCell, markLegend, netStageLine, runCellKind, stageTitle, traceText } from '../../lib/commissionView'
import type { FaceId } from '../../lib/commissionView'
import { hiddenText, prevRouteText, prevStage, previewLayers, rollLine, stageLogText, stageSteps } from '../../lib/commissionFlow'
import { COVER_TEXT } from '../../lib/runMode'

/**
 * 階段開頭的對話框（UI 7.4.3 節）：每一段開頭三步——（第 2 段起先看「上一段做完了」）① 選面 → ② 輔助結算（沒有輔助面的人就跳過）→ ③ 選路（輿論面是準備）。
 * 全部照 commissionView：面與路選不了的原因、喘口氣能不能、輔助的骰值與連動都是引擎給的；這裡只排版，按鈕叫 chooseFace、chooseBranch、breathe。
 * 對話框後面是這一段的地圖預覽（引擎的 preview：每條路的入口、踩點看過的守衛、★）；滑過一條路就亮出它的入口。
 * 縮小成畫面底下一條（還能看日誌與地圖，走路由引擎擋）。選了輿論面時，第三步原封不動放 PrepPanel。
 */
const e = useEngine()
const ui = useUi()
const v = computed(() => e.commission.view())
// 指南 g_link：第一次看到可以選兩個面以上的階段
const guides = useGuides()
watch(() => (v.value?.faces ?? []).filter(f => f.open).length, (n) => { if (n >= 2) guides.triggerUi('link') }, { immediate: true })
const open = defineModel<boolean>('open', { default: true })
/** 事件（與選完的結果）、任務的結果開著時先讓：回應完再出現，不疊在一起（v0.1.7 C9）。選到一半的東西留著 */
const behind = computed(() => ui.frontOpen || e.event.view() !== null)
// Esc＝「縮小」。掛成一層才輪得到（不然 Esc 會開系統選單）。遮罩不吃點擊，玩家能用滑鼠開別的對話框、選單或跳出事件：那時讓它們先接 Esc
const onTop = computed(() => !!v.value && (v.value.step === 'face' || v.value.step === 'branch') && open.value && ui.stack.length === 0 && !ui.menuOpen && !behind.value)
let dropLayer: (() => void) | null = null
onMounted(() => {
  watch(onTop, (on) => {
    dropLayer?.()
    dropLayer = on ? ui.addLayer({ locked: false, close: () => { open.value = false } }) : null
  }, { immediate: true })
})
onBeforeUnmount(() => dropLayer?.())
const sel = ref<string | null>(null)
const hover = ref<string | null>(null)
/** 第 2 段起：「上一段做完了」那一格看過了（按「開始這一段」收成一行）；只是畫面的進度，不是規則 */
const begun = ref(false)
const opPick = reactive<OpPick>({ desk: [], bring: [], outsource: null })
const chosen = computed(() => v.value?.faces.find(f => f.chosen)?.face ?? null)
const opFace = computed(() => v.value?.step === 'branch' && chosen.value === 'opinion')
/** 選好之後才變成不能走的（例如剛倒下還在燒傷）：引擎的原因 */
const selBlock = computed(() => v.value?.branches.find(b => b.id === sel.value)?.block ?? null)
const opPrep = computed(() => (opFace.value && sel.value ? e.opinion.facePrep(sel.value) : null))
const nameOf = (id: string): string => e.fixer.actorName(id)
const skillName = (id: string): string => e.contentName('skill', id) ?? id
const linkName = (id: string): string => v.value?.links.find(l => l.id === id)?.name ?? e.contentName('commission_link', id) ?? id
const steps = computed(() => (v.value ? stageSteps(v.value) : []))
const hasAux = computed(() => steps.value.some(s => s.id === 'aux'))
const auxLines = computed(() => (v.value?.aux ?? []).filter(a => a.result).map(a => ({ face: a.face, text: auxLine(a.result!, nameOf, linkName, skillName), link: a.result!.link ? linkName(a.result!.link) : null })))
const nowLabel = computed(() => (steps.value.find(s => s.state === 'now')?.label ?? '').replace(/^[①②③④]/, ''))
const hours = computed(() => (v.value ? `${v.value.stageMinutes / 60} 小時` : ''))

// ---- 上一段做完了 ----
const seenBranch = reactive<Record<string, string>>({})
watch(() => v.value?.branches, (bs) => { for (const b of bs ?? []) seenBranch[`${v.value?.id}:${b.id}`] = b.name }, { immediate: true })
const prev = computed(() => (v.value ? prevStage(v.value) : null))
const prevName = computed(() => (prev.value && v.value ? v.value.track[prev.value.stage - 1]?.name ?? `第 ${prev.value.stage} 階段` : ''))
const prevHow = computed(() => (prev.value && v.value ? prevRouteText(prev.value, seenBranch[`${v.value.id}:${prev.value.branch}`] ?? '') : ''))
const prevLinks = computed(() => (prev.value ? prev.value.links.map(linkName) : []))
/** 上一段走的是內海：離開時的追蹤度與拿到的東西（追蹤度是引擎的；東西是子網裡抄下來的那份帳） */
const prevNet = computed(() => (prev.value && v.value && prev.value.face === 'net' ? netStageLine(prev.value.stage, v.value.trace.value, e.commission.netStage(prev.value.stage)?.loot ?? null) : null))
const showPrev = computed(() => !!prev.value && v.value?.step === 'face')
const showTrace = computed(() => (v.value ? hasNetStage(v.value) : false))

// 0jg：來源要回傳字串。回傳新陣列的話，每次 view 重算（正文寫到一半、狀態一動）都算「變了」，選好的路就被清掉，第一次按出發像沒反應
watch(() => `${v.value?.stage ?? ''}|${v.value?.step ?? ''}`, (now, was) => {
  sel.value = null; hover.value = null; opPick.desk = []; opPick.bring = []; opPick.outsource = null; open.value = true
  if (now.split('|')[0] !== was?.split('|')[0]) begun.value = false
})

async function act(f: () => Promise<{ status: string; reason?: string }>): Promise<boolean> {
  const r = await f()
  if (r.status === 'refused') { ui.toast(r.reason ?? '現在做不了。', 'warn'); return false }
  return true
}
const chooseFace = (face: FaceId) => act(() => e.commission.chooseFace(face))
/** 選了路，主要按鈕才黏到底下：剛點的那一列要是被它蓋到，捲回看得到的地方 */
function pick(id: string, ev: MouseEvent): void {
  sel.value = id
  const row = ev.currentTarget as HTMLElement | null
  void nextTick(() => row?.scrollIntoView?.({ block: 'nearest' }))
}
async function enter() {
  if (!sel.value) return
  const input = opFace.value
    ? (opPick.outsource ? { outsource: opPick.outsource } : { ...(opPick.desk.length ? { desk: [...opPick.desk] } : {}), ...(opPick.bring.length ? { bring: [...opPick.bring] } : {}) })
    : {}
  if (await act(() => e.commission.chooseBranch(sel.value!, input))) sel.value = null
}
type Branch = NonNullable<typeof v.value>['branches'][number]
const needText = (b: Branch): string => {
  const n = b.need
  if (!n) return '沒有條件'
  if ('basic' in n) return `${skillName(n.basic)} ${n.level} 級`
  if ('link' in n) return `連動「${linkName(n.link)}」`
  if ('cash' in n) return `付 ${n.cash} 現金`
  return '踩點揭開的路'
}
/** 這條路要擲什麼與成功率、沒成功的代價（0hi）：全是引擎 branchViews 給的，這裡只排字 */
// 0ih：選不了的路（要幾級、沒有帶人…）整列灰掉，原因寫在下面一行；不再寫成功率與失敗代價，免得玩家以為可以選
const rollOf = (b: Branch) => (b.block ? { how: '', fail: '' } : rollLine(b, skillName))
const rollText = (b: Branch): string => rollOf(b).how
const hiddenNote = computed(() => (v.value ? hiddenText(v.value.hidden) : ''))
/** 上一段做完那一筆的警戒與追蹤度變化（stage_log 最後一筆；第 2 段起才有） */
const prevLog = computed(() => (prev.value && v.value ? v.value.stage_log.filter(l => l.stage === prev.value!.stage).at(-1) ?? null : null))
const preview = computed(() => e.commission.preview())
const entryOf = (id: string): string => preview.value?.entries.find(x => x.branch === id)?.marker ?? ''
/** 代勞的連動（對這一段生效、還沒用掉）：多一條「直接到守衛那裡」 */
const skipLink = computed(() => v.value?.links.find(l => l.effect.skip_explore && l.stage === v.value!.stage && !l.used) ?? null)
const guardNote = computed(() => {
  const g = preview.value?.guards ?? []
  if (!preview.value) return ''
  if (!g.length) return '這一段的守衛：沒踩點看過，進去才知道。'
  return `這一段的守衛（踩點看過）：${g.map(x => `${x.patrol ? '巡邏' : '站崗'}${x.count > 1 ? `×${x.count}` : ''}在 (${x.at[0]}, ${x.at[1]})`).join('、')}。`
})

// ---- 後面的地圖預覽 ----
const sheet = computed(() => e.commission.previewSheet())
const branchKind = (id: string): string => v.value?.branches.find(b => b.id === id)?.kind ?? ''
const layer = computed(() => previewLayers(preview.value, hover.value ?? sel.value, id => branchChar(branchKind(id)), id => v.value?.branches.find(b => b.id === id)?.name ?? id))
/** ★（這一段的目標）在哪一格：預覽也照主畫面的規則，圖上別的 T、& 畫成地板，不然玩家以為每個 T 都要去、沒有人質卻看到 &（0ik ⑩） */
const pvStar = computed(() => preview.value?.goal?.at ?? null)
const pvKind = (x: number, y: number): string | null | undefined => runCellKind(sheet.value?.kinds[y]?.[x], pvStar.value?.[0] === x && pvStar.value?.[1] === y, !!pvStar.value)
const pvCell = (x: number, y: number) => mapCell(pvKind(x, y))
const pvLegend = computed(() => markLegend(sheet.value?.kinds.map((row, y) => row.map((_k, x) => pvKind(x, y)))))
const pvFog = () => 'visible' as const
/** 預覽說明裡列的入口種類：照這一段真的有的路（不再固定寫「攻、潛、談」；0i8） */
const entryKinds = computed(() => [...new Set((preview.value?.entries ?? []).map(en => branchChar(branchKind(en.branch))))].join('、'))
const showMap = computed(() => !!sheet.value && v.value?.step === 'branch')
</script>

<template>
  <div v-if="v && (v.step === 'face' || v.step === 'branch') && open && !behind" class="ov" data-stage-dialog role="dialog" aria-modal="true" :aria-label="stageTitle(v.stage, v.stageName)">
    <div v-if="showMap && sheet" class="pv" data-stage-preview aria-label="這一段的地圖預覽">
      <GridMap :w="sheet.w" :h="sheet.h" :cell="pvCell" :fog="pvFog" :layer="layer" :pad="false" :keys="false" :max-cell="40" :label="`${preview?.sheet ?? ''}的預覽`" fit-height="min(62dvh, var(--pv-fit, 62dvh))" />
      <p v-if="pvLegend.length" class="t-fine pvnote" data-pv-legend><span v-for="l in pvLegend" :key="l.mark"><b>{{ l.mark }}</b>＝{{ l.name }}　</span></p>
      <p class="t-fine pvnote" data-pv-note>入口（{{ entryKinds }}）、★ 目標<template v-if="preview?.guards.length">、踩點看過的守衛</template>；選一條路會亮出它的入口。</p>
    </div>
    <section class="panel cut pad card" data-stage-card>
      <div class="hd">
        <p class="h" data-stage-title>{{ stageTitle(Math.min(v.stage, v.stages), v.stageName) }}</p>
        <button type="button" class="btn sm" data-stage-hide title="縮成底下一條，先看日誌與地圖，再回來選" @click="open = false">縮小</button>
      </div>
      <p v-if="v.brief !== v.stageName" class="t-fine" data-stage-brief>{{ v.brief }}</p>
      <ol class="steps" aria-label="這一段開頭的步驟"><li v-for="s in steps" :key="s.id" :class="s.state === 'done' ? 'ok' : s.state === 'now' ? 'now' : ''" :data-step="s.state" :data-step-id="s.id">{{ s.state === 'done' ? '✓ ' : '' }}{{ s.label }}</li></ol>

      <!-- 上一段做完了（第 2 段起） -->
      <section v-if="showPrev && prev && begun" class="prev compact" data-prev-stage-done>
        <p class="t-fine">✓ 上一段做完了：{{ stageTitle(prev.stage, prevName) }}（{{ FACE_LABEL[prev.face] }}面{{ prevHow ? `・${prevHow}` : '' }}）<button type="button" class="btn sm" @click="begun = false">再看一次</button></p>
      </section>
      <section v-else-if="showPrev && prev" class="prev" data-prev-stage>
        <p class="h">上一段做完了：{{ stageTitle(prev.stage, prevName) }}</p>
        <p data-prev-how>你在{{ FACE_LABEL[prev.face] }}面{{ prevHow ? `走「${prevHow}」` : '' }}。城裡過了 {{ hours }}。</p>
        <p v-if="prevLog" class="t-fine" data-prev-delta>這一段：{{ stageLogText(prevLog, showTrace) }}</p>
        <p class="t-fine" data-prev-pressure>警戒 {{ v.alert.value }}（到過 {{ v.alert.peak }}）<template v-if="showTrace">・追蹤度 {{ v.trace.value }}<template v-if="v.trace.peak > v.trace.value">（到過 {{ traceText(v.trace.peak) }}）</template></template></p>
        <p v-if="prevNet" class="t-fine" data-net-last>{{ prevNet }}</p>
        <p v-if="prevLinks.length" class="t-fine" data-prev-links>拿到的連動：<span v-for="n in prevLinks" :key="n" class="tag mint">{{ n }}</span></p>
        <p v-else class="t-fine">這一段沒有拿到連動。</p>
        <div class="go">
          <ReasonButton sm :reason="v.breathe.reason" data-breathe @go="act(() => e.commission.breathe())">喘口氣</ReasonButton>
          <button type="button" class="btn pri" data-begin-stage @click="begun = true">開始這一段</button>
        </div>
      </section>

      <!-- ① 選面 -->
      <template v-if="v.step === 'face'">
        <p class="h">① 選面<Hint>每一面的玩法各不相同：現實在街區地圖上走動，內海潛進網內，輿論打一場輿論戰。這一段沒開放的面會變淡。選了就不能換。</Hint></p>
        <div class="faces3" data-faces>
          <button v-for="f in v.faces" :key="f.face" type="button" class="facec" :class="{ on: f.chosen, off: !f.open || !!f.block, closed: !f.open, locked: !!f.locked }" :aria-disabled="(!!f.block && !f.chosen) || undefined" :data-face="f.face" :data-locked="f.locked ? '1' : undefined" @click="f.block ? ui.toast(f.block, 'warn') : chooseFace(f.face)">
            <span class="fc" :class="FACE_CLASS[f.face]">{{ FACE_ICON[f.face] }}</span>
            <b>{{ f.name }}</b>
            <small v-if="!f.open" data-face-closed>這一段沒有開這一面</small>
            <small v-else-if="f.block" data-face-block>{{ f.block }}</small>
            <small v-else-if="v.aux.find(a => a.face === f.face)?.people.length">輔助：{{ v.aux.find(a => a.face === f.face)!.people.map(p => p.name).join('、') }}</small>
            <small v-else>可以選這一面。</small>
            <small v-for="n in f.notes ?? []" :key="n" class="warn-t" data-face-note>{{ n }}</small>
          </button>
        </div>
        <div class="go"><ReasonButton sm :reason="v.breathe.reason" data-breathe @go="act(() => e.commission.breathe())">喘口氣</ReasonButton></div>
      </template>

      <!-- ② 輔助結算 -->
      <template v-if="v.step === 'branch'">
        <p class="t-fine" data-face-chosen>你選了「{{ FACE_LABEL[chosen ?? 'meat'] }}」。</p>
        <div v-if="hasAux" class="aux" data-aux>
          <p class="h">② 輔助結算</p>
          <p v-for="(l, i) in auxLines" :key="i" class="mono" data-aux-line>{{ l.text }}</p>
          <p v-if="!auxLines.length" class="t-fine">沒有輔助面的結算。</p>
        </div>

        <!-- ③ 選路（輿論是準備） -->
        <p class="h">{{ opFace ? '③ 準備' : (hasAux ? '③' : '②') + ' 選路' }}：在{{ FACE_LABEL[chosen ?? 'meat'] }}怎麼走<Hint>強攻一定可以選。潛行與交涉要求基本功夠高，出發那一下才擲骰；由連動與踩點開出來的路另有標示；條件不夠的路變淡，並寫出原因。選了就不能換。</Hint></p>
        <div class="row-list" data-branches>
          <button v-for="b in v.branches" :key="b.id" type="button" class="lrow br" :class="{ on: sel === b.id, 'is-unavailable': !!b.block }" :aria-disabled="!!b.block || undefined" :data-branch="b.id" @click="b.block ? ui.toast(b.block, 'warn') : pick(b.id, $event)" @mouseenter="hover = b.id" @mouseleave="hover = null" @focus="hover = b.id" @blur="hover = null">
            <span class="bt" :class="b.mark">{{ branchChar(b.kind) }}</span>
            <span class="grow">
              <b>{{ b.name }}<small v-if="entryOf(b.id)" class="in" data-branch-entry>入口 {{ entryOf(b.id) }}</small></b>
              <small data-branch-need>{{ needText(b) }}<template v-if="rollText(b)">・{{ rollText(b) }}</template></small>
              <small v-if="rollOf(b).fail" class="warn-t" data-branch-fail>{{ rollOf(b).fail }}</small>
              <small v-if="COVER_TEXT[b.kind]" data-branch-effect>在地圖上：{{ COVER_TEXT[b.kind] }}</small>
              <small v-if="b.block" class="warn-t" data-branch-block>{{ b.block }}</small>
            </span>
            <span v-if="b.mark === 'link'" class="tag mint">連動</span><span v-else-if="b.mark === 'scouted'" class="tag gold">踩點</span>
          </button>
        </div>
        <p v-if="hiddenNote" class="t-fine" data-branch-hidden>{{ hiddenNote }}</p>
        <p v-if="skipLink" class="skip" data-skip-link>代勞（「{{ skipLink.name }}」）：直接到守衛那裡，不必先探索。</p>
        <p v-if="guardNote" class="t-fine" data-guard-note>{{ guardNote }}</p>
        <PrepPanel v-if="opPrep" :prep="opPrep.prep" :pick="opPick" :face="{ setup: opPrep.setup, preview: opPrep.preview }" data-op-prep @update:pick="(p) => Object.assign(opPick, p)" />
        <p v-else-if="opFace" class="t-fine" data-op-prep-wait>選了一條路之後，這裡會顯示這一場輿論戰的準備。</p>
        <div class="go" :class="{ pin: sel }">
          <ReasonButton sm :reason="v.breathe.reason" data-breathe @go="act(() => e.commission.breathe())">喘口氣</ReasonButton>
          <ReasonButton pri :reason="sel ? (selBlock ?? opPrep?.prep.block ?? e.blockOf('commit:commission.branch')) : '先選一條路。'" data-enter @go="enter">{{ opPick.outsource ? '外包並進入這一段' : '出發：進入這一段' }}</ReasonButton>
        </div>
      </template>
    </section>
  </div>
  <!-- 縮小：畫面底下一條，點開繼續（還能看日誌與地圖；走路由引擎擋） -->
  <button v-else-if="v && (v.step === 'face' || v.step === 'branch') && !behind" type="button" class="bar" data-stage-bar @click="open = true">第 {{ Math.min(v.stage, v.stages) }} 階段：{{ nowLabel }} ▸ 點開繼續</button>
</template>

<style scoped>
.ov { position: fixed; inset: 0; z-index: var(--z-dialog); pointer-events: none; display: grid; grid-template-columns: minmax(340px, 600px) minmax(0, 1fr); gap: var(--space-4); align-items: center; padding: var(--space-4); background: color-mix(in srgb, var(--scrim) 72%, transparent); }
.card, .pv { pointer-events: auto; }
.card { grid-column: 1; grid-row: 1; display: grid; gap: var(--space-3); max-height: 92dvh; overflow: auto; min-width: 0; }
.pv { grid-column: 2; grid-row: 1; display: grid; gap: var(--space-2); justify-items: center; min-width: 0; opacity: .95; }
.pv :deep(.gm-wrap) { width: 100%; }
.pvnote { margin: 0; text-align: center; }
.hd { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); }
.hd .h { margin: 0; }
.steps { display: flex; gap: var(--space-2); flex-wrap: wrap; font-size: var(--fs-fine); font-weight: 800; list-style: none; margin: 0; padding: 0; }
.steps li { padding: var(--space-2) var(--space-3); background: var(--bg-2); color: var(--ink-3); }
.steps li.ok { color: var(--ok); } .steps li.now { background: var(--a); color: var(--on-a); }
.prev { display: grid; gap: var(--space-2); padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); }
.prev p { margin: 0; }
.prev.compact { padding: var(--space-2) var(--space-3); box-shadow: inset 3px 0 0 var(--ok); }
.faces3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-3); }
.facec { display: grid; gap: var(--space-2); justify-items: start; text-align: left; padding: var(--space-4); background: var(--bg-2); border: 0; color: var(--ink); font: inherit; cursor: pointer; }
.facec.on { box-shadow: inset 0 0 0 3px var(--a); }
.facec.locked { box-shadow: inset 3px 0 0 var(--net); }
.facec.off { opacity: .55; }
.facec.closed { background-image: repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--ink) 8%, transparent) 6px 8px); }
.facec small { color: var(--ink-2); font-size: var(--fs-xs); }
.fc { width: 30px; height: 30px; display: grid; place-items: center; font-weight: 900; border-radius: 6px; background: var(--bg-3); }
.fc.m { background: var(--ink-2); color: var(--bg); } .fc.n { background: var(--net); color: var(--bg); } .fc.o { background: var(--ep); color: var(--bg); }
.aux { padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--ram); font-size: var(--fs-xs); color: var(--ink-2); display: grid; gap: var(--space-1); }
.aux .h, .aux p { margin: 0; }
.br .bt { width: 26px; height: 26px; display: grid; place-items: center; font-weight: 900; background: var(--bg-3); flex: none; }
[data-prev-links] .tag { margin-left: var(--space-2); } /* 0ll-a：兩個連動名字不黏在一起（r44） */
.br .bt.link { background: var(--ram); color: var(--bg); } .br .bt.scouted { background: var(--ap); color: var(--bg); }
.lrow .grow { display: grid; gap: var(--space-1); }
.lrow .in { margin-left: var(--space-3); color: var(--ink-3); font-weight: 800; }
.tag.mint { background: var(--ram); color: var(--bg); } .tag.gold { background: var(--ap); color: var(--bg); }
.skip { margin: 0; padding: var(--space-2) var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--ram); font-size: var(--fs-sm); }
.go { display: flex; gap: var(--space-3); flex-wrap: wrap; justify-content: flex-end; }
.bar { position: fixed; left: var(--space-4); right: var(--space-4); bottom: calc(var(--mtabs-h, 0px) + env(safe-area-inset-bottom, 0px)); z-index: var(--z-dialog); box-sizing: border-box; min-height: var(--stage-bar-h, 44px); line-height: 1.4; padding: var(--space-3) var(--space-5) calc(var(--space-3) + var(--space-2)); border: 0; background: var(--a); color: var(--on-a); font: 800 var(--fs-ui, var(--fs-sm)) var(--font); cursor: pointer; text-align: left; clip-path: polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%); }
/* 手機：整頁的面板從底下拉上來，按鈕放大，沒開的面不顯示；預覽地圖放在上面 */
@media (max-width: 960px) {
  /* 地圖與圖例整塊留著（有底色，不透出後面的日誌），剩下的高度給面板；面板裡面捲。選好路之後主要按鈕才黏在底下：還沒選就黏著，會蓋住最後一張路線卡，點下去按到「出發」 */
  .ov { display: flex; flex-direction: column; justify-content: flex-end; align-items: stretch; overflow: auto; }
  .pv { flex: none; background: var(--bg-1); opacity: 1; padding: var(--space-2); }
  .card { flex: 0 1 auto; min-height: 0; }
  .card:has(> .go.pin) { scroll-padding-bottom: 72px; }
  .card > .go.pin { position: sticky; bottom: calc(-1 * var(--space-4)); z-index: 1; padding: var(--space-3) 0; background: var(--bg-1); box-shadow: 0 -2px 0 var(--line); }
}
@media (--bp-phone) {
  /* 停在底部分頁列上面，不蓋住它（點分頁會先縮小這個框） */
  .ov { padding: 0; gap: 0; bottom: calc(var(--mtabs-h, 0px) + env(safe-area-inset-bottom, 0px)); }
  .card { max-height: none; min-height: 60dvh; border-radius: 12px 12px 0 0; animation: fx-sheet-up var(--dur-fast, .2s) ease-out; }
  /* 0i8：手機上預覽地圖只畫 26dvh 高，整張看得到；底色不透出後面的日誌，圖例不裁掉（v0.1.4 P3） */
  .pv { --pv-fit: 26dvh; }
  .faces3 { grid-template-columns: minmax(0, 1fr); }
  .facec.closed { display: none; }
  .go .btn { min-height: 44px; flex: 1 1 auto; }
  .lrow { min-height: 52px; }
  .bar { left: 0; right: 0; }
}
</style>
