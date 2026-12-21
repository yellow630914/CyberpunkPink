<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import Hint from '../Hint.vue'
import {
  CONTENT_TAGS, CONTENT_TAG_INFO, DESIGNER_DISTRICTS_MAX, DESIGNER_PEOPLE_MAX, DESIGNER_PREFIXES,
  designerErrorBrief, designerNeedsFix, designerPeopleChoices, designerPeopleGroups, designerSettingsProblems, editOutline, startDesign, winnerOf,
} from '@engine/src'
import type { DesignerBeat, DesignerSettings, DesignerStage, QuestDesign } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import UnsavedConfirm from './UnsavedConfirm.vue'
import { useEditor } from '../../stores/editor'
import { useEngine } from '../../stores/engine'
import { useWorkshop } from '../../stores/workshop'
import { textKey } from '../../i18n/script'

/**
 * 任務設計師的面板（UI 15.2.4；QD-5；dev/adr/0125）：玩家寫需求、選線的種類與區 → 看大綱（可以改）→ 下一步 → 放進編輯器（新增，還沒存）。
 * 只編排：切目錄、組任務線、檢查、回送都是引擎 studio 的；跑 AI 只經過 useEngine().prompts.design。
 * 玩家寫的需求原樣交給 settings.request：不掃、不改寫、不加內容檢查（最高準則）。
 */
const ed = useEditor()
const eng = useEngine()
const ws = useWorkshop()

const PREFIX_NAMES: Record<string, string> = { oth: '其他', fx: '中間人', cp: '夥伴', fc: '勢力' }
const STAGES: Array<[DesignerStage, string]> = [['outline', '大綱'], ['nodes', '任務點'], ['rewards', '報酬']]
const KIND_NAMES: Record<string, string> = { story: '劇情', check: '檢定', choice: '選擇', combat: '戰鬥' }
const BEAT_KINDS = Object.keys(KIND_NAMES)
const STATUS_TEXT: Record<string, string> = { todo: '還沒跑', done: '跑好了', failed: '沒過', stale: '要重跑' }

const form = reactive({ request: '', prefix: 'oth' as string, districts: [] as string[], people: [] as string[], adult: false, tags: [] as string[] })
const running = ref(false)
const progress = ref('')
let ctrl: AbortController | null = null
onBeforeUnmount(() => { ctrl?.abort() })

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

/** 跑一個階段：換上結果、記用量；取消之後之前的稿留著（引擎回傳的就是留著的那一份） */
async function run(go: (c: AbortController) => Promise<QuestDesign>): Promise<void> {
  const prev = design.value
  if (!prev || running.value) return
  ctrl = new AbortController()
  running.value = true
  progress.value = ''
  try {
    const next = await go(ctrl)
    ws.addUsage(next.records.slice(prev.records.length))
    ed.design = next
  } finally {
    running.value = false
    progress.value = ''
    ctrl = null
  }
}
const onProgress = (p: { stage: string; batch: number; batches: number; feedback: boolean }): void => {
  const name = STAGES.find(([s]) => s === p.stage)?.[1] ?? p.stage
  progress.value = `正在寫${name}${p.batches > 1 ? `（第 ${p.batch}／${p.batches} 批）` : ''}${p.feedback ? '（回送修正）' : ''}`
}
async function outline(): Promise<void> {
  if (startReason.value) return
  ed.design = startDesign(ed.view, settings.value)
  await run(c => eng.prompts.design.outline(ed.design!, { signal: c.signal, save: eng.prompts.saveId(), onProgress }))
}
const rest = (): Promise<void> => run(c => eng.prompts.design.rest(ed.ctx, ed.packId, ed.design!, { signal: c.signal, save: eng.prompts.saveId(), onProgress }))
const fix = (): Promise<void> => run(c => eng.prompts.design.fix(ed.ctx, ed.packId, ed.design!, { signal: c.signal, save: eng.prompts.saveId(), onProgress }))
const cancel = (): void => { ctrl?.abort() }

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

function openIt(): void {
  const d = design.value
  if (!d?.quest) return
  // 編輯器裡還有沒存的新一筆時，先問（確定才換掉）
  ed.guard(() => { if (ed.openDraft('quest', d.quest!, d.problems.filter(p => p.stage === null).map(p => p.shown))) ed.design = null })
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
      <button type="button" class="btn sm" data-design-close @click="ed.designOpen = false">關起來</button>
    </div>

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

    <div class="go">
      <ReasonButton free sm pri :reason="startReason" data-design-outline @go="outline">寫大綱</ReasonButton>
      <button v-if="running" type="button" class="btn sm" data-design-cancel @click="cancel">取消</button>
      <span v-if="running" class="k" data-design-progress>{{ progress || '送出中…' }}</span>
    </div>
    <div v-if="outcomeBrief" class="blocking" data-design-outcome>
      <p class="head">{{ outcomeBrief.head }}</p>
      <details v-if="outcomeBrief.more.length" data-design-error-more>
        <summary>細節</summary>
        <p v-for="(m, i) in outcomeBrief.more" :key="i" class="more">{{ m }}</p>
      </details>
    </div>

    <UnsavedConfirm reveal />
    <template v-if="design">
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
        <ReasonButton free sm pri :reason="restReason" data-design-rest @go="rest">寫任務點與報酬</ReasonButton>
        <ReasonButton v-if="needsFix" free sm :reason="running ? '正在跑。' : null" data-design-fix @go="fix">請 AI 再修一次</ReasonButton>
      </div>

      <div class="stages">
        <div v-for="[s, name] in STAGES" :key="s" class="stage" :data-status="design.status[s]" data-design-stage>
          <b>{{ name }}</b><span class="k">{{ STATUS_TEXT[design.status[s]] }}</span>
          <div v-for="(e, i) in issuesOf(s)" :key="i" class="iss" data-design-issue>{{ e }}</div>
        </div>
        <div v-if="wholeIssues.length" class="stage" data-status="failed" data-design-whole>
          <b>整條任務</b><span class="k">有問題</span>
          <div v-for="(e, i) in wholeIssues" :key="i" class="iss" data-design-issue>{{ e }}</div>
        </div>
      </div>

      <div v-if="design.quest" class="go">
        <ReasonButton free sm pri data-design-open @go="openIt">放進編輯器</ReasonButton>
        <span class="k">放進去之後是「新增，還沒存」。</span>
      </div>
    </template>
  </div>
</template>

<style scoped>
.qd { display: grid; gap: var(--space-3); min-width: 0; }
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
@media (max-width: 720px) { .beat { grid-template-columns: minmax(0, 1fr); } .beat .gist, .beat .acts { grid-column: auto; } }
</style>
