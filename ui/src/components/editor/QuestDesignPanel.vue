<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import Hint from '../Hint.vue'
import {
  CONTENT_TAGS, CONTENT_TAG_INFO, DESIGNER_DISTRICTS_MAX, DESIGNER_PEOPLE_MAX, DESIGNER_PREFIXES,
  assembleDesign, designReady, designerErrorBrief, designerNeedsFix, designerPeopleChoices, designerPeopleGroups, designerSettingsProblems, editNodes, editOutline, editRewards, recutDesign, startDesign, winnerOf,
} from '@engine/src'
import type { DesignerBeat, DesignerRunOpts, DesignerSettings, DesignerStage, QuestDesign } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import UnsavedConfirm from './UnsavedConfirm.vue'
import DesignNodes from './DesignNodes.vue'
import DesignRewards from './DesignRewards.vue'
import { useEditor } from '../../stores/editor'
import { useEngine } from '../../stores/engine'
import { useWorkshop } from '../../stores/workshop'
import { useUi } from '../../stores/ui'
import { BEAT_KIND_NAME as KIND_NAMES } from '../../lib/designView'
import { textKey } from '../../i18n/script'

/**
 * 任務設計師的面板（UI 15.2.4；QD-5；dev/adr/0125）：玩家寫需求、選線的種類與區 → 看大綱、任務點、報酬（都可以改）→ 放進編輯器（新增，還沒存）。
 * 需求那幾格、進行中的設計、正在跑的請求都在 editor store：關掉面板照樣跑完，重新整理接著做（SD-2）。
 * 只編排：切目錄、組任務線、檢查、回送都是引擎 studio 的；跑 AI 只經過 useEngine().prompts.design。
 * 玩家寫的需求原樣交給 settings.request：不掃、不改寫、不加內容檢查（最高準則）。
 */
const ed = useEditor()
const eng = useEngine()
const ws = useWorkshop()
const ui = useUi()

const PREFIX_NAMES: Record<string, string> = { oth: '其他', fx: '中間人', cp: '夥伴', fc: '勢力' }
const STAGES: Array<[DesignerStage, string]> = [['outline', '大綱'], ['nodes', '任務點'], ['rewards', '報酬']]
const BEAT_KINDS = Object.keys(KIND_NAMES)
const STATUS_TEXT: Record<string, string> = { todo: '還沒跑', done: '跑好了', failed: '沒過', stale: '要重跑' }

const form = ed.designForm
const { designRunning: running, designProgress: progress } = storeToRefs(ed)
/** 進行中的那一局（點名的人的介紹照它判斷揭露了沒）；沒有局是 null */
const runState = () => (eng.hasCharacter ? eng.state : null)

const design = computed<QuestDesign | null>(() => ed.design)
const nameOf = (e: Parameters<typeof winnerOf>[0]): { id: string; name: string } => ({ id: e.id, name: String(winnerOf(e).entry.name ?? e.id) })
const districts = computed(() => (ed.view.kinds.district ?? []).map(nameOf))
const allNpcs = computed(() => (ed.view.kinds.npc ?? []).map(nameOf))
/** 點名的人可以挑誰：已選的區裡的人（沒選區就是全部；引擎的 designerPeopleChoices）；已經點名的一定留在最前面（區改了也還看得到、取消得掉）；搜尋框照名字、id、本業篩 */
const peopleQuery = ref('')
const peopleChoices = computed(() => designerPeopleChoices(ed.view, form.districts))
/** 已點名的人（留在最前面）與其餘的人（照區分組；搜尋也比對區名，引擎的 designerPeopleGroups；繁簡不分，和 ⌘K 同一把比對鍵） */
const pickedPeople = computed(() => {
  const info = new Map(peopleChoices.value.map(r => [r.id, r]))
  const names = new Map(allNpcs.value.map(n => [n.id, n.name]))
  return form.people.map(id => ({ id, name: names.get(id) ?? id, note: info.get(id)?.note ?? '' }))
})
const peopleGroups = computed(() => designerPeopleGroups(ed.view, form.districts, peopleQuery.value, textKey)
  .map(g => ({ ...g, rows: g.rows.filter(r => !form.people.includes(r.id)) })).filter(g => g.rows.length > 0))
/** 畫面上列出的人（已點名的在最前面，再來照組） */
const shownPeople = computed(() => [...pickedPeople.value, ...peopleGroups.value.flatMap(g => g.rows)])
const hasPeopleShown = computed(() => shownPeople.value.length > 0)
/** 沒勾成人時 tags 一定是空陣列（請求裡就沒有成人的字） */
const settings = computed<DesignerSettings>(() => ({
  request: form.request, prefix: form.prefix as DesignerSettings['prefix'], districts: [...form.districts], people: [...form.people],
  tags: form.adult ? [...form.tags] : [],
}))
const startReason = computed<string | null>(() => {
  if (running.value) return '正在跑。'
  const probs = designerSettingsProblems(ed.view, settings.value)
  if (probs.length) return probs.join('')
  if (form.adult && form.tags.length === 0) return '勾了成人，要至少選一個題材標籤。'
  return null
})
const restReason = computed<string | null>(() => (running.value ? '正在跑。' : !design.value?.outline ? '先寫大綱。' : null))

function toggle(list: string[], id: string, max: number): void {
  const i = list.indexOf(id)
  if (i >= 0) list.splice(i, 1)
  else if (list.length < max) list.push(id)
}
const toggleTag = (t: string): void => { const i = form.tags.indexOf(t); if (i >= 0) form.tags.splice(i, 1); else form.tags.push(t) }

const run = (go: (o: DesignerRunOpts) => Promise<QuestDesign>): Promise<void> => {
  const save = eng.prompts.saveId()
  return ed.runDesign((signal, onDraft) => go({ signal, save, onProgress, onDraft }), rows => ws.addUsage(rows))
}
const onProgress = (p: { stage: string; batch: number; batches: number; feedback: boolean }): void => {
  const name = STAGES.find(([s]) => s === p.stage)?.[1] ?? p.stage
  progress.value = `正在寫${name}${p.batches > 1 ? `（第 ${p.batch}／${p.batches} 批）` : ''}${p.feedback ? '（回送修正）' : ''}`
}
/** 會丟掉整份稿的兩件事先問一次：重寫大綱、清掉重來 */
const asking = ref<'outline' | 'clear' | null>(null)
const askReason = computed<string | null>(() => (running.value ? '正在跑。' : null))
async function outline(sure = false): Promise<void> {
  if (startReason.value) return
  if (design.value?.outline && !sure) { asking.value = 'outline'; return }
  asking.value = null
  ed.design = startDesign(ed.view, settings.value, runState())
  await run(o => eng.prompts.design.outline(ed.design!, o))
}
function clear(sure = false): void {
  if (design.value?.outline && !sure) { asking.value = 'clear'; return }
  asking.value = null
  ed.clearDesign()
}
const answer = (): void => { if (asking.value === 'clear') clear(true); else void outline(true) }
/** 接著跑之前目錄照現在的世界與這一局重切（稿可能放了一陣子） */
const now = (): QuestDesign => recutDesign(ed.view, design.value!, runState())
const rest = (): Promise<void> => run(o => eng.prompts.design.rest(ed.ctx, ed.packId, now(), o))
const rewards = (): Promise<void> => run(o => eng.prompts.design.rest(ed.ctx, ed.packId, now(), { ...o, only: 'rewards' }))
const fix = (): Promise<void> => run(o => eng.prompts.design.fix(ed.ctx, ed.packId, now(), o))
const cancel = (): void => ed.cancelDesign()

// ---- 大綱的修改（改完用引擎的 editOutline；後面的稿會標成要重跑） ----
function change(fn: (beats: DesignerBeat[]) => void): void {
  const d = design.value
  if (!d?.outline) return
  const o = JSON.parse(JSON.stringify(d.outline)) as typeof d.outline
  fn(o.beats)
  ed.design = editOutline(d, o)
}
const setBeat = (i: number, key: 'title' | 'kind' | 'gist', v: string): void => change(b => { (b[i] as unknown as Record<string, string>)[key] = v })
function drop(i: number): void {
  change((b) => {
    const gone = b[i]!.key
    b.splice(i, 1)
    for (const x of b) x.after = x.after.filter(k => k !== gone)
  })
}
function move(i: number, by: -1 | 1): void {
  change((b) => { const j = i + by; if (j < 0 || j >= b.length) return; const t = b[i]!; b[i] = b[j]!; b[j] = t })
}

/** 組起來、整條檢查一次（改過內容之後才要；剛跑完的已經檢查過） */
function check(): void { if (design.value) ed.design = assembleDesign(ed.ctx, ed.packId, design.value) }
const ready = computed(() => !!design.value && designReady(design.value))
const errorCount = computed(() => design.value?.problems.filter(p => p.problem.level === 'error').length ?? 0)
function openIt(): void {
  if (!design.value?.quest) {
    check()
    if (!design.value?.quest) return
    // 改過之後第一次檢查：有錯先讓玩家看到，再按一次照樣放
    if (errorCount.value) { ui.toast(`有 ${errorCount.value} 個錯，列在上面。再按一次照樣放進去。`, 'warn'); return }
  }
  const notes = design.value.problems.filter(p => p.stage === null).map(p => p.shown)
  // 編輯器裡還有沒存的新一筆時，先問（確定才換掉）
  ed.guard(() => { ed.placeDesign(notes) })
}

/** 任務點與報酬那一顆：寫到一半就接著寫；任務點好了、報酬還沒就只接著寫報酬 */
const nodesDone = computed(() => design.value?.status.nodes === 'done')
const rewardsLeft = computed(() => nodesDone.value && design.value?.status.rewards !== 'done')
const restName = computed(() => (design.value?.partial ? '接著寫任務點與報酬' : design.value?.nodes ? '重寫任務點與報酬' : '寫任務點與報酬'))
/** 一個階段的狀態字；任務點分批寫到一半時寫明寫了幾點 */
const statusText = (s: DesignerStage): string => {
  const d = design.value!
  return s === 'nodes' && d.partial ? `寫到一半（${d.partial.length}／${d.outline?.beats.length ?? 0}）` : STATUS_TEXT[d.status[s]]!
}

/** 最後一次跑的結果：只給第一句白話（技術細節收在 more，可展開）。正在跑時不顯示（上一輪的取消、錯誤不留在畫面上）。 */
const outcomeBrief = computed<{ head: string; more: string[] } | null>(() => {
  const d = design.value
  if (!d || running.value) return null
  if (d.outcome === 'unavailable') return { head: 'AI 沒有開，或這個任務沒有指定來源；到設定或 AI 工坊指定。', more: [] }
  if (d.outcome === 'failed') return designerErrorBrief(d.error)
  // 還沒有任何稿時不說「之前的稿還在」
  if (d.outcome === 'cancelled') return { head: d.outline || d.nodes || d.rewards || d.quest ? '取消了，之前的稿還在。' : '取消了。', more: [] }
  return null
})
/** 有哪一階段失敗、或整條檢查有錯：給「請 AI 再修一次」（引擎的 runFix 照失敗的階段重跑） */
const needsFix = computed(() => !!design.value && designerNeedsFix(design.value))
/** 一個階段底下列的錯：階段自己沒過的原因，加上整條檢查歸到這一階段的錯誤（去重） */
function issuesOf(s: DesignerStage): string[] {
  const d = design.value
  if (!d || running.value) return []
  const shown = new Map(d.problems.map(p => [p.line, p.shown]))
  const lines = [...d.errors[s].map(l => shown.get(l) ?? l), ...d.problems.filter(p => p.problem.level === 'error' && p.stage === s).map(p => p.shown)]
  return [...new Set(lines)]
}
/** 整條檢查的錯誤裡，程式寫的欄位出的（沒有歸到任何一階段） */
const wholeIssues = computed<string[]>(() => {
  const d = design.value
  if (!d || running.value) return []
  return [...new Set(d.problems.filter(p => p.problem.level === 'error' && p.stage === null).map(p => p.shown))]
})
</script>

<template>
  <div class="qd" data-design-panel>
    <div class="edh">
      <b>請 AI 起草一條任務線</b><Hint data-design-how>寫下想要的任務，AI 先寫大綱，你可以改，再寫任務點與報酬。組好的一筆會放進編輯器，是「新增，還沒存」；按「存下來」才寫進世界包。</Hint>
      <span class="grow" />
      <ReasonButton v-if="design || form.request" free sm :reason="askReason" data-design-clear @go="clear()">清掉重來</ReasonButton>
      <button type="button" class="btn sm" data-design-close @click="ed.designOpen = false">關起來</button>
    </div>

    <p v-if="ed.designNote" class="blocking" data-design-note>{{ ed.designNote }}</p>
    <div v-if="ed.designUnread" class="blocking go" data-design-unread>
      <span>這個世界包有一份舊的草稿讀不懂了。刪掉它，現在寫的才會存下來。</span>
      <button type="button" class="btn sm" @click="ed.dropUnread()">刪掉舊的</button>
    </div>
    <div v-if="asking === 'clear'" class="ask" role="alertdialog" aria-label="丟掉現在的稿" data-design-ask>
      <span>現在的大綱、任務點與報酬會不見。</span>
      <button type="button" class="btn sm pri" data-design-ask-yes @click="answer">清掉</button>
      <button type="button" class="btn sm" data-design-ask-no @click="asking = null">留著</button>
    </div>
    <fieldset class="box" :disabled="running">
    <label class="fld"><span class="k">需求</span>
      <textarea v-model="form.request" class="inp" rows="4" data-design-request placeholder="想要什麼樣的任務？" />
    </label>

    <div class="fld"><span class="k">線的種類</span>
      <span class="segs" data-design-prefix>
        <button v-for="p in DESIGNER_PREFIXES" :key="p" type="button" :class="{ on: form.prefix === p }" :data-prefix="p" @click="form.prefix = p">{{ PREFIX_NAMES[p] ?? p }}</button>
      </span>
    </div>

    <div class="fld"><span class="k">區（最多 {{ DESIGNER_DISTRICTS_MAX }} 個）</span>
      <span class="chips" data-design-district>
        <button v-for="d in districts" :key="d.id" type="button" class="chip" :class="{ on: form.districts.includes(d.id) }" :data-id="d.id" @click="toggle(form.districts, d.id, DESIGNER_DISTRICTS_MAX)">{{ d.name }}</button>
      </span>
    </div>

    <div class="fld"><span class="k">點名的人（0～{{ DESIGNER_PEOPLE_MAX }} 位；已選 {{ form.people.length }} 位）</span>
      <input v-model="peopleQuery" type="search" class="inp" aria-label="搜尋人" placeholder="搜尋名字或本業" data-design-people-search />
      <div class="pbox" data-design-people>
        <span v-if="pickedPeople.length" class="chips" data-design-people-picked>
          <button v-for="n in pickedPeople" :key="n.id" type="button" class="chip on" :data-id="n.id" :title="n.note || undefined" @click="toggle(form.people, n.id, DESIGNER_PEOPLE_MAX)">{{ n.name }}<small v-if="n.note" class="sub">・{{ n.note }}</small></button>
        </span>
        <div v-for="g in peopleGroups" :key="g.district" class="pgrp" data-design-people-group :data-district="g.district">
          <div class="gh k">{{ g.name }}</div>
          <span class="chips">
            <button v-for="n in g.rows" :key="n.id" type="button" class="chip" :data-id="n.id" :title="n.note || undefined" @click="toggle(form.people, n.id, DESIGNER_PEOPLE_MAX)">{{ n.name }}<small v-if="n.note" class="sub">・{{ n.note }}</small></button>
          </span>
        </div>
        <span v-if="!allNpcs.length" class="k">世界裡沒有人。</span>
        <span v-else-if="!hasPeopleShown" class="k">沒有符合的人。</span>
      </div>
    </div>

    <div class="fld">
      <label class="chk"><input v-model="form.adult" type="checkbox" data-design-adult /> 成人</label>
      <span v-if="form.adult" class="chips" data-design-tags>
        <button v-for="t in CONTENT_TAGS" :key="t" type="button" class="chip" :class="{ on: form.tags.includes(t) }" :data-tag="t" @click="toggleTag(t)">{{ CONTENT_TAG_INFO[t].name }}</button>
      </span>
    </div>

    </fieldset>

    <div class="go">
      <ReasonButton free sm :pri="!design?.outline" :reason="startReason" data-design-outline @go="outline()">{{ design?.outline ? '重寫大綱' : '寫大綱' }}</ReasonButton>
      <button v-if="running" type="button" class="btn sm" data-design-cancel @click="cancel">取消</button>
      <span v-if="running" class="k" data-design-progress>{{ progress || '送出中…' }}</span>
    </div>
    <div v-if="asking === 'outline'" class="ask" role="alertdialog" aria-label="丟掉現在的稿" data-design-ask>
      <span>現在的大綱、任務點與報酬會不見。</span>
      <button type="button" class="btn sm pri" data-design-ask-yes @click="answer">重寫</button>
      <button type="button" class="btn sm" data-design-ask-no @click="asking = null">留著</button>
    </div>
    <div v-if="outcomeBrief" class="blocking" data-design-outcome>
      <p class="head">{{ outcomeBrief.head }}</p>
      <details v-if="outcomeBrief.more.length" data-design-error-more>
        <summary>細節</summary>
        <p v-for="(m, i) in outcomeBrief.more" :key="i" class="more">{{ m }}</p>
      </details>
    </div>

    <UnsavedConfirm reveal />
    <fieldset v-if="design" class="box" :disabled="running">
      <div v-if="design.outline" class="outl" data-design-outline-box>
        <p class="h">大綱：{{ design.outline.title }}</p>
        <p class="note">{{ design.outline.summary }}</p>
        <div v-for="(b, i) in design.outline.beats" :key="b.key" class="beat" data-design-beat>
          <span class="mono k">{{ i + 1 }}</span>
          <input class="inp" :value="b.title" aria-label="標題" @change="setBeat(i, 'title', ($event.target as HTMLInputElement).value)" />
          <select class="inp" :value="b.kind" aria-label="種類" @change="setBeat(i, 'kind', ($event.target as HTMLSelectElement).value)">
            <option v-for="k in BEAT_KINDS" :key="k" :value="k">{{ KIND_NAMES[k] }}</option>
          </select>
          <textarea class="inp gist" rows="2" :value="b.gist" aria-label="這一點要做什麼" @change="setBeat(i, 'gist', ($event.target as HTMLTextAreaElement).value)" />
          <span class="acts">
            <button type="button" class="btn sm" aria-label="上移" :aria-disabled="i === 0 ? 'true' : undefined" @click="move(i, -1)">↑</button>
            <button type="button" class="btn sm" aria-label="下移" :aria-disabled="i === design.outline.beats.length - 1 ? 'true' : undefined" @click="move(i, 1)">↓</button>
            <button type="button" class="btn sm" aria-label="刪掉" @click="drop(i)">刪</button>
          </span>
        </div>
      </div>

      <div class="go">
        <ReasonButton v-if="rewardsLeft" free sm pri :reason="restReason" data-design-rewards-run @go="rewards">接著寫報酬</ReasonButton>
        <ReasonButton free sm :pri="!nodesDone" :reason="restReason" data-design-rest @go="rest">{{ restName }}</ReasonButton>
        <ReasonButton v-if="nodesDone && !rewardsLeft" free sm :reason="restReason" data-design-rewards-run @go="rewards">只重寫報酬</ReasonButton>
        <ReasonButton v-if="needsFix" free sm :reason="running ? '正在跑。' : null" data-design-fix @go="fix">請 AI 再修一次</ReasonButton>
      </div>

      <div class="stages">
        <div v-for="[s, name] in STAGES" :key="s" class="stage" :data-status="design.status[s]" data-design-stage>
          <b>{{ name }}</b><span class="k">{{ statusText(s) }}</span>
          <div v-for="(e, i) in issuesOf(s)" :key="i" class="iss" data-design-issue>{{ e }}</div>
          <DesignNodes v-if="s === 'nodes' && design.outline && design.nodes" :outline="design.outline" :nodes="design.nodes" :catalog="design.catalog" @change="ed.design = editNodes(design, $event)" />
          <DesignRewards v-if="s === 'rewards' && design.outline && design.rewards" :design="design" :catalog="design.catalog" @change="ed.design = editRewards(design, $event)" />
        </div>
        <div v-if="wholeIssues.length" class="stage" data-status="failed" data-design-whole>
          <b>整條任務</b><span class="k">有問題</span>
          <div v-for="(e, i) in wholeIssues" :key="i" class="iss" data-design-issue>{{ e }}</div>
        </div>
      </div>

      <div v-if="design.quest || ready" class="go">
        <ReasonButton free sm pri :reason="askReason" data-design-open @go="openIt">放進編輯器</ReasonButton>
        <ReasonButton v-if="!design.quest" free sm :reason="askReason" data-design-check @go="check">檢查</ReasonButton>
        <span class="k">放進去之後是「新增，還沒存」。</span>
      </div>
    </fieldset>
  </div>
</template>

<style scoped>
.qd { display: grid; gap: var(--space-3); min-width: 0; }
.box { display: grid; gap: var(--space-3); min-width: 0; margin: 0; padding: 0; border: 0; }
.ask { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); padding: var(--space-3); background: var(--bg-3); box-shadow: inset 3px 0 0 var(--warn); font-size: var(--fs-sm); }
.edh { display: flex; gap: var(--space-4); align-items: center; flex-wrap: wrap; }
.grow { flex: 1; min-width: 0; }
.note { font-size: var(--fs-fine); color: var(--ink-3); line-height: 1.6; margin: 0; }
.fld { display: grid; gap: var(--space-2); min-width: 0; }
.inp { width: 100%; min-width: 0; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); font: 600 var(--fs-ui) var(--font); }
.chips, .segs { display: flex; flex-wrap: wrap; gap: var(--space-2); }
.chip, .segs button { background: var(--bg-2); color: var(--ink); border: 0; padding: var(--space-2) var(--space-3); cursor: pointer; font: 600 var(--fs-sm) var(--font); }
.chip.on, .segs button.on { box-shadow: inset 0 0 0 2px var(--a); background: var(--bg-3); }
.pbox { display: grid; gap: var(--space-3); max-height: 16rem; overflow-y: auto; padding: var(--space-2); background: var(--bg-term); box-shadow: inset 0 0 0 2px var(--line); min-width: 0; }
.pgrp { display: grid; gap: var(--space-1); }
.pgrp .gh { position: sticky; top: 0; background: var(--bg-term); }
.chip .sub { color: var(--ink-3); font-weight: 400; }
.blocking .head { margin: 0; }
.blocking .more { margin: var(--space-1) 0 0; font-size: var(--fs-fine); color: var(--ink-3); overflow-wrap: anywhere; }
.chk { display: flex; gap: var(--space-2); align-items: center; font-size: var(--fs-sm); }
.go { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.outl { display: grid; gap: var(--space-2); }
.beat { display: grid; grid-template-columns: auto minmax(0, 2fr) minmax(0, 1fr); gap: var(--space-2); align-items: start; padding: var(--space-3); background: var(--bg-2); }
.beat .gist { grid-column: 2 / -1; resize: vertical; }
.beat .acts { grid-column: 2 / -1; display: flex; gap: var(--space-2); }
.stages { display: grid; gap: var(--space-2); }
.stage { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; padding: var(--space-3); background: var(--bg-2); }
.stage[data-status='done'] { box-shadow: inset 3px 0 0 var(--ok); }
.stage[data-status='failed'] { box-shadow: inset 3px 0 0 var(--danger); }
.stage[data-status='stale'] { box-shadow: inset 3px 0 0 var(--warn); }
.stage .iss { flex-basis: 100%; font-size: var(--fs-sm); color: var(--danger); overflow-wrap: anywhere; }
@media (--bp-phone) { .beat { grid-template-columns: minmax(0, 1fr); } .beat .gist, .beat .acts { grid-column: auto; } }
</style>
