<script setup lang="ts">
import { computed, ref } from 'vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { textCount } from '../../lib/mediaView'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'

/**
 * 還沒有頻道：一個取名的小表單與「開頻道」（MEDIA 4：任何人都能開，不花錢；訂閱從規則表的起始數字算）。
 * 名字原樣送出（不 trim、不篩選、不用 maxlength 擋）：超過字數上限的，字數變紅、照樣送出，由引擎照「字」截斷並告訴你。
 */
const e = useEngine()
const ui = useUi()
const name = ref('')
const rules = computed(() => e.channel.rules())
const used = computed(() => textCount(name.value))
const over = computed(() => used.value > rules.value.name_max)
const reason = computed(() => e.channel.openBlock(name.value))
async function open(): Promise<void> {
  const r = await e.channel.open(name.value)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在開不了頻道。', 'warn')
}
</script>

<template>
  <section class="panel cut pad open" data-open-form>
    <p class="h">開一個頻道</p>
    <p class="t-fine">還沒有頻道。<Hint>開頻道不花錢，開了之後才能開節目與直播；訂閱從 {{ rules.start_subs }} 起算，公信力 50，推薦權重 0。</Hint></p>
    <label class="nm">
      <span class="k">頻道的名字</span>
      <input v-model="name" class="inp" type="text" aria-label="頻道的名字" data-name placeholder="例：夜班之後">
    </label>
    <small class="cnt mono" :class="{ over }" data-count>{{ used }}／{{ rules.name_max }}</small>
    <small v-if="over" class="over" data-over>超過了：照樣送出，由系統只留前 {{ rules.name_max }} 個字並告訴你。</small>
    <div class="go"><ReasonButton data-sfx="confirm" pri :reason="reason" data-open @go="open">開頻道</ReasonButton></div>
  </section>
</template>

<style scoped>
.open { max-width: 520px; margin: var(--space-4) auto; display: grid; gap: var(--space-4); }
.nm { display: grid; gap: var(--space-2); }
.inp { width: 100%; background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-md) var(--font); }
.cnt { color: var(--ink-3); font-size: var(--fs-fine); }
.cnt.over, .over { color: var(--danger); font-weight: 800; }
</style>
