<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import {
  CONTENT_TAGS, CONTENT_TAG_INFO, DESIGNER_DISTRICTS_MAX, DESIGNER_PEOPLE_MAX, DESIGNER_PREFIXES,
  designerSettingsProblems, editOutline, startDesign, winnerOf,
} from '@engine/src'
import type { DesignerBeat, DesignerSettings, DesignerStage, QuestDesign } from '@engine/src'
import ReasonButton from '../ReasonButton.vue'
import { useEditor } from '../../stores/editor'
import { useEngine } from '../../stores/engine'
import { useWorkshop } from '../../stores/workshop'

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
const npcs = computed(() => (ed.view.kinds.npc ?? []).map(nameOf))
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
  if (ed.openDraft('quest', d.quest, d.problems.filter(p => p.stage === null).map(p => p.line))) ed.design = null
}

const outcomeText = computed<string | null>(() => {
  const d = design.value
  if (!d) return null
  if (d.outcome === 'unavailable') return 'AI 沒有開，或這個任務沒有指定來源；到設定或 AI 工坊指定。'
  if (d.outcome === 'failed') return d.error?.message ?? '這一次沒成功。'
  if (d.outcome === 'cancelled') return '取消了，之前的稿還在。'
  return null
})
const hasErrors = computed(() => !!design.value && (STAGES.some(([s]) => design.value!.errors[s].length > 0) || design.value.problems.some(p => p.problem.level === 'error')))
</script>

<template>
  <div class="qd" data-design-panel>
    <div class="edh">
      <b>請 AI 起草一條任務線</b>
      <span class="grow" />
      <button type="button" class="btn sm" data-design-close @click="ed.designOpen = false">關起來</button>
    </div>
    <p class="note">寫下想要的任務，AI 先寫大綱，你可以改，再寫任務點與報酬。組好的一筆會放進編輯器，是「新增，還沒存」；按「存下來」才寫進世界包。</p>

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

    <div class="fld"><span class="k">點名的人（0～{{ DESIGNER_PEOPLE_MAX }} 位）</span>
      <span class="chips" data-design-people>
        <button v-for="n in npcs" :key="n.id" type="button" class="chip" :class="{ on: form.people.includes(n.id) }" :data-id="n.id" @click="toggle(form.people, n.id, DESIGNER_PEOPLE_MAX)">{{ n.name }}</button>
        <span v-if="!npcs.length" class="k">世界裡沒有人。</span>
      </span>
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
    <p v-if="outcomeText" class="blocking" data-design-outcome>{{ outcomeText }}</p>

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
        <ReasonButton v-if="hasErrors" free sm :reason="running ? '正在跑。' : null" data-design-fix @go="fix">請 AI 再修一次</ReasonButton>
      </div>

      <div class="stages">
        <div v-for="[s, name] in STAGES" :key="s" class="stage" :data-status="design.status[s]" data-design-stage>
          <b>{{ name }}</b><span class="k">{{ STATUS_TEXT[design.status[s]] }}</span>
          <div v-for="(e, i) in design.errors[s]" :key="i" class="iss">{{ e }}</div>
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
