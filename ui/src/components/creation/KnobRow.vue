<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import { useSettings } from '../../stores/settings'
import { useUi } from '../../stores/ui'
import { KNOBS, knobNext, knobRange, knobText, type KnobKey } from '../../lib/creationKnobs'

/**
 * 建角各步驟就地調的一個起始數字（M7-ui-creation-knobs）：名字、− 數值 ＋、預設值，改過的標「改過」。
 * 值存在設定（和以前的特質點同一個地方），經 rulesFromUi 送進引擎的存檔規則；範圍在 lib/creationKnobs.ts。
 * over 是引擎算出來的「超出幾點」（呼叫的步驟從引擎的總覽拿）：大於 0 時這一列寫「超出 N，要退掉一些」，不自動退。
 * 只編排，沒有規則。
 */
const props = defineProps<{ k: KnobKey; over?: number }>()
const st = useSettings()
const ui = useUi()
const kn = computed(() => KNOBS[props.k])
const val = computed(() => st.s[props.k])
const changed = computed(() => !st.isDefault(props.k))
function step(dir: 1 | -1) {
  const v = knobNext(props.k, val.value, dir)
  if (v === null) { ui.toast(knobRange(props.k), 'warn'); return }
  st.s[props.k] = v
}
</script>

<template>
  <div class="setrow knob" :class="{ chg: changed }" :data-knob="k">
    <span class="nm">{{ kn.name }}<Hint :text="kn.hint" /><span v-if="changed" class="tag hot" data-knob-changed>改過</span></span>
    <span class="stepper"><button type="button" :aria-label="`${kn.name}減少`" data-knob-dec @click="step(-1)">−</button><b data-knob-val>{{ knobText(k, val) }}</b><button type="button" :aria-label="`${kn.name}增加`" data-knob-inc @click="step(1)">＋</button></span>
    <span class="kdf">預設 <b>{{ knobText(k, kn.def) }}</b></span>
    <p v-if="over && over > 0" class="blocking kover" data-knob-over>超出 {{ over }}，要退掉一些。</p>
  </div>
</template>

<style scoped>
.kdf { font-size: var(--fs-fine); color: var(--ink-3); text-align: right; white-space: nowrap; }
.kdf b { color: var(--ink-2); }
.kover { grid-column: 1 / -1; margin: 0; }
@media (max-width: 720px) { .knob .kdf { grid-column: 1 / -1; text-align: left; } }
</style>
