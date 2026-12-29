<script setup lang="ts">
import { computed, ref } from 'vue'
import type { CheckValue, FormField, PathKey } from '@engine/src'
import { readCheck, writeCheck } from '@engine/src'
import FieldGroup from './FieldGroup.vue'
import RefInput from './RefInput.vue'
import { useEditor } from '../../stores/editor'
import { recOf } from '../../lib/formShow'

/**
 * 檢定的三格（v0.1.9 E2b）：先選基本功，選了才出現屬性與難度。讀寫都是引擎的 readCheck、writeCheck（兩種寫法它自己分）；
 * 物件寫法另外的欄位（有條件的難度……）收在「更多」。讀不懂的內容不到這裡，由外面留 JSON 格。
 */
const props = defineProps<{ field: FormField; at: PathKey[]; value: unknown; readonly?: boolean; id?: string }>()
const emit = defineEmits<{ (e: 'commit', v: unknown): void }>()
const ed = useEditor()
const m = computed(() => props.field.check!)
const now = computed<CheckValue>(() => readCheck(m.value.form, props.value) ?? {})
const skillAttr = computed(() => (now.value.skill ? ed.entryOf(['skill'], now.value.skill)?.attr : undefined))
const attrs = computed(() => m.value.fields[1].options ?? [])
const attrName = (a: unknown): string => attrs.value.find((o) => o.value === a)?.label ?? String(a ?? '')
const on = computed(() => now.value.skill !== undefined || now.value.attr !== undefined)
const put = (p: CheckValue): void => emit('commit', writeCheck(m.value, { ...now.value, ...p }, props.value))
/** 屬性一定要寫的寫法：跟著這項基本功自己的屬性 */
function setSkill(skill: string | undefined): void {
  const own = skill ? ed.entryOf(['skill'], skill)?.attr : undefined
  put(skill === undefined ? { skill, attr: undefined } : { skill, ...(m.value.fields[1].required && typeof own === 'string' ? { attr: own } : {}) })
}
const OTHER = '#'
const custom = ref(false)
const dcAt = computed(() => m.value.dcs.find((d) => d.value === now.value.dc || d.dc === now.value.dc))
const typing = computed(() => custom.value || (now.value.dc !== undefined && !dcAt.value))
function setDc(raw: string): void { custom.value = raw === OTHER; const d = m.value.dcs.find((x) => String(x.value) === raw); if (d) put({ dc: d.value }) }
const rest = computed(() => (props.field.fields ?? []).filter((f) => !['skill', 'attr', 'dc'].includes(f.key)))
const restLayout = computed(() => ({ common: [], more: [{ label: '其他', keys: rest.value.map((f) => f.key) }] }))
</script>

<template>
  <div class="ck" data-check>
    <label class="c"><span class="k">基本功</span><RefInput :id="id" :value="now.skill" :kinds="['skill']" :readonly="readonly" label="基本功" data-check-skill @commit="setSkill" /></label>
    <template v-if="on">
      <label class="c"><span class="k">屬性</span>
        <select class="inp" :disabled="readonly" :value="now.attr ?? ''" data-check-attr @change="put({ attr: ($event.target as HTMLSelectElement).value || undefined })">
          <option v-if="!m.fields[1].required || !now.attr" value="">{{ skillAttr ? `照基本功（${attrName(skillAttr)}）` : '照基本功' }}</option>
          <option v-for="o in attrs" :key="String(o.value)" :value="String(o.value)">{{ o.label }}</option>
        </select>
      </label>
      <label class="c"><span class="k">難度</span>
        <span class="dc">
          <select class="inp" :disabled="readonly" :value="typing ? OTHER : String(dcAt?.value ?? '')" data-check-dc @change="setDc(($event.target as HTMLSelectElement).value)">
            <option v-for="d in m.dcs" :key="d.dc" :value="String(d.value)">{{ d.label }}（{{ d.dc }}）</option>
            <option :value="OTHER">自己填</option>
          </select>
          <input v-if="typing" class="inp num" type="number" min="1" max="40" step="1" aria-label="難度的數字" :readonly="readonly" :value="typeof now.dc === 'number' ? now.dc : dcAt?.dc ?? ''" data-check-dc-num @change="put({ dc: Number(($event.target as HTMLInputElement).value) || undefined })">
        </span>
      </label>
      <button v-if="!readonly" type="button" class="btn sm ghost" data-check-clear @click="emit('commit', undefined)">不檢定</button>
      <FieldGroup v-if="rest.length" class="rest" :fields="rest" :layout="restLayout" :at="at" :value="recOf(value)" :also="['skill', 'attr', 'dc']" :readonly="readonly" />
    </template>
  </div>
</template>

<style scoped>
.ck { display: grid; gap: var(--space-3); grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr)); align-items: end; min-width: 0; }
.ck > .btn { justify-self: start; }
.c { display: grid; gap: var(--space-1); min-width: 0; align-self: start; }
.dc { display: flex; gap: var(--space-2); min-width: 0; }
.num { flex: 0 0 5em; }
.rest { grid-column: 1 / -1; }
.inp { width: 100%; min-width: 0; font: 500 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3); }
</style>
