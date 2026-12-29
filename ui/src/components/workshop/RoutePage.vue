<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ProviderId } from '@engine/src'
import { useWorkshop } from '../../stores/workshop'
import { useEngine } from '../../stores/engine'
import { useSettings } from '../../stores/settings'
import ModelSourceEditor from '../ModelSourceEditor.vue'
import Hint from '../Hint.vue'
import { ALL_TASKS, EFFORT_NAME, MAX_TOKENS_RANGE, PARAM_LABEL, TASK_EFFORTS, TEMPERATURE_RANGE, numberOf, paramCount, paramFields, routeRows, routeSet, routeSmallTo, smallTasks, withParam } from '../../lib/routeView'
import type { ParamField } from '../../lib/routeView'

/**
 * 模型與路由（PROMPTS 2.13）：來源的清單與連線測試（和設定的「AI 來源」是同一份）、成人路由，再加每個任務一列：來源、備用、參數。
 * 路由與參數寫進設定（taskSource、taskFallback、taskParams → 引擎的 src、fb、params），和設定共用。備用怎麼換（三條規則）、參數怎麼逐欄合併、不合法的值丟掉都是引擎的；
 * 這裡只編排。Anthropic 的來源那一列不顯示溫度（現在的 Claude 模型不收），任務自己的 effort 優先於來源的思考深度。
 */
const ws = useWorkshop()
const eng = useEngine()
const st = useSettings()
const rows = computed(() => routeRows(ws.ctx, st.s, (id) => eng.ai.defaultSource(id)))
const names = computed(() => eng.aiSources.map((s) => s.name))
const choices = (current: string | undefined): string[] => (current && !names.value.includes(current) ? [...names.value, current] : names.value)
const providerOf = (source: string, fallbackName: string): ProviderId | null => eng.aiSources.find((s) => s.name === (source || fallbackName))?.provider ?? null

function setRoute(kind: 'taskSource' | 'taskFallback', key: string, value: string): void {
  const next = { ...st.s[kind] }
  if (value) next[key] = value
  else delete next[key]
  st.s[kind] = next // 換整個物件：設定的監看才會把變動交給引擎
}
const paramOf = (task: string, f: ParamField): string => { const v = st.s.taskParams[task]?.[f]; return v === undefined ? '' : String(v) }
function setParam(task: string, f: ParamField, text: string): void {
  const v = f === 'effort' ? (text || undefined) : numberOf(text, f === 'maxTokens')
  st.s.taskParams = withParam(st.s.taskParams, task, f, v)
}
const RANGE: Record<'temperature' | 'maxTokens', readonly [number, number]> = { temperature: TEMPERATURE_RANGE, maxTokens: MAX_TOKENS_RANGE }
const SIZE_NAME: Record<string, string> = { L: '大', M: '中', S: '小' }
const smallPick = ref('')
const smalls = computed(() => smallTasks(ws.ctx))
function routeSmall(): void { st.s.taskSource = routeSmallTo(st.s.taskSource, ws.ctx, smallPick.value) }
/** 平常只列有自己設定的任務；「顯示全部」按過就記住 */
const listed = computed(() => (ws.routeAll ? rows.value : rows.value.filter((r) => routeSet(r, st.s.taskParams))))
/** 有自己設定的有幾列（「全部任務」那一列也算） */
const setCount = computed(() => rows.value.filter((r) => routeSet(r, st.s.taskParams)).length + (paramCount(st.s.taskParams, ALL_TASKS) > 0 ? 1 : 0))
const openTasks = ref(ws.routeAll || setCount.value > 0)
const shared = computed(() => paramFields(null))
</script>

<template>
  <div data-route-pane>
    <h3>模型與路由<Hint data-route-how>服務商、金鑰與連線測試、成人路由在上面；下面每個任務一列，選來源、備用和參數。和設定的「AI 來源」是同一份。</Hint></h3>
    <ModelSourceEditor :main-routes="false" />

    <details class="fold" :open="openTasks" data-route-tasks @toggle="openTasks = ($event.target as HTMLDetailsElement).open"><summary>每個任務的來源與參數<span v-if="setCount" class="tag hot">已改 {{ setCount }}</span> <Hint title="每個任務">來源沒指定的用預設（判定與寫正文用「主力」，其餘小任務用「便宜的小模型」）。備用的是主要來源連線失敗（逾時、網路、太多請求、服務暫時不行）之後換用的；被拒絕、金鑰錯、請求錯不換，成人路由沒有備用。參數一欄一欄蓋掉「全部任務」那一列；留空就是不送。Anthropic 的來源不顯示溫度（現在的 Claude 模型不收）。</Hint></summary>

    <div class="rr small" data-route-small-row>
      <span class="nm"><b>把小任務都指到</b><small>{{ smalls.length }} 個（判讀、獎勵這類）</small></span>
      <span class="rt-src">
        <select v-model="smallPick" class="inp" aria-label="小任務的來源" data-route-small-src>
          <option value="">預設</option>
          <option v-for="n in names" :key="n" :value="n">{{ n }}</option>
        </select>
      </span>
      <span class="pm"><button type="button" class="btn sm pri" data-route-small :class="{ 'is-unavailable': !smalls.length }" :aria-disabled="!smalls.length || undefined" @click="smalls.length && routeSmall()">指過去</button></span>
    </div>

    <div class="rt" data-route-table>
      <div class="rr all" data-route-row="*">
        <span class="nm"><b>全部任務</b></span>
        <span class="pm">
          <label v-for="f in shared" :key="f" class="pf"><small>{{ PARAM_LABEL[f] }}</small>
            <select v-if="f === 'effort'" class="inp" :value="paramOf(ALL_TASKS, f)" :aria-label="`全部任務的${PARAM_LABEL[f]}`" :data-param="f" @change="setParam(ALL_TASKS, f, ($event.target as HTMLSelectElement).value)">
              <option value="">不指定</option><option v-for="e in TASK_EFFORTS" :key="e" :value="e">{{ EFFORT_NAME[e] }}</option>
            </select>
            <input v-else class="inp" type="number" :min="RANGE[f][0]" :max="RANGE[f][1]" :step="f === 'temperature' ? 0.1 : 1" :value="paramOf(ALL_TASKS, f)" placeholder="不指定" :aria-label="`全部任務的${PARAM_LABEL[f]}`" :data-param="f" @change="setParam(ALL_TASKS, f, ($event.target as HTMLInputElement).value)">
          </label>
        </span>
      </div>
      <div v-for="r in listed" :key="r.id" class="rr" :class="{ chg: paramCount(st.s.taskParams, r.id) > 0 || !!r.source || !!r.fallback }" :data-route-row="r.id">
        <span class="nm"><b>{{ r.name }}<small v-if="r.size" class="tag" data-route-size>{{ SIZE_NAME[r.size] }}</small></b><small :title="r.id">{{ r.group }}</small></span>
        <span class="rt-src">
          <select class="inp" :value="r.source" :aria-label="`${r.name}的來源`" data-route-src @change="setRoute('taskSource', r.id, ($event.target as HTMLSelectElement).value)">
            <option value="">預設（{{ r.defaultSource }}）</option>
            <option v-for="n in choices(r.source)" :key="n" :value="n">{{ n }}</option>
          </select>
          <select class="inp" :value="r.fallback" :aria-label="`${r.name}的備用`" data-route-fb @change="setRoute('taskFallback', r.id, ($event.target as HTMLSelectElement).value)">
            <option value="">沒有備用</option>
            <option v-for="n in choices(r.fallback)" :key="n" :value="n">備用：{{ n }}</option>
          </select>
        </span>
        <span class="pm">
          <label v-for="f in paramFields(providerOf(r.source, r.defaultSource))" :key="f" class="pf"><small>{{ PARAM_LABEL[f] }}</small>
            <select v-if="f === 'effort'" class="inp" :value="paramOf(r.id, f)" :aria-label="`${r.name}的${PARAM_LABEL[f]}`" :data-param="f" @change="setParam(r.id, f, ($event.target as HTMLSelectElement).value)">
              <option value="">不指定</option><option v-for="e in TASK_EFFORTS" :key="e" :value="e">{{ EFFORT_NAME[e] }}</option>
            </select>
            <input v-else class="inp" type="number" :min="RANGE[f][0]" :max="RANGE[f][1]" :step="f === 'temperature' ? 0.1 : 1" :value="paramOf(r.id, f)" placeholder="不指定" :aria-label="`${r.name}的${PARAM_LABEL[f]}`" :data-param="f" @change="setParam(r.id, f, ($event.target as HTMLInputElement).value)">
          </label>
        </span>
        <small v-if="r.adultKey" class="ad">走成人路由時用「成人路由」的來源，沒有備用。</small>
      </div>
    </div>
    <div class="go left"><button type="button" class="btn sm" :aria-expanded="ws.routeAll" data-route-all @click="ws.setRouteAll(!ws.routeAll)">{{ ws.routeAll ? '只列改過的' : `顯示全部 ${rows.length} 個任務` }}</button></div>
    </details>
  </div>
</template>

<style scoped>
.rt { display: grid; gap: var(--space-2); }
.rr { display: grid; grid-template-columns: minmax(150px, 1.2fr) minmax(0, 2fr) minmax(0, 2.4fr); gap: var(--space-3) var(--space-4); align-items: start; padding: var(--space-3) var(--space-4); background: var(--bg-2); min-width: 0; }
.rr.small { margin-bottom: var(--space-3); box-shadow: inset 3px 0 0 var(--a); }
.rr.all { box-shadow: inset 3px 0 0 var(--ap); }
.rr.chg:not(.all) { box-shadow: inset 3px 0 0 var(--a); }
.nm { display: grid; gap: var(--space-1); min-width: 0; }
.nm b { font-size: var(--fs-ui); }
.nm small { color: var(--ink-3); font-size: var(--fs-fine); overflow-wrap: anywhere; }
.rt-src, .pm { display: grid; gap: var(--space-2); min-width: 0; }
.pm { grid-template-columns: repeat(auto-fit, minmax(min(100%, 120px), 1fr)); }
.pf { display: grid; gap: var(--space-1); min-width: 0; }
.pf small { color: var(--ink-3); font-size: var(--fs-tiny); font-weight: 800; }
.ad { grid-column: 1 / -1; color: var(--ink-3); font-size: var(--fs-tiny); }
.mono { font-family: var(--mono); }
@media (max-width: 900px) { .rr { grid-template-columns: minmax(0, 1fr); } }
</style>
