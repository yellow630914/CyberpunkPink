<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CAT_NAME } from '@engine/src/features/fixer'
import type { IntelWith } from '@engine/src/features/fixer'
import Hint from '../Hint.vue'
import MoneyTag from '../MoneyTag.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { FACE_LABEL, hoursOf } from '../../lib/commissionView'
import { usePick } from '../../lib/usePick'
import type { FaceId } from '../../lib/commissionView'

/**
 * 踩點（UI 7.2）：未知清單、次數、副本的樣子、上一次的結果、手段、買情報。資料全部是引擎的 scoutView；
 * 手段能不能用、買情報的價錢與原因、次數用完的原因都是引擎寫的句子。派名冊的人去踩點引擎說「到名冊上派人去盯梢，週一帶回來。」（派工在名冊上做，M5-away），照列、灰掉。
 */
const props = defineProps<{ jobId: string }>()
const emit = defineEmits<{ (e: 'next'): void }>()
const e = useEngine()
const ui = useUi()

const sv = computed(() => e.fixer.scoutView(props.jobId))
const means = ref('')
watch(sv, v => { if (!means.value || !v.methods.some(m => m.id === means.value)) means.value = v.methods.find(m => m.block === null)?.id ?? v.methods[0]?.id ?? '' }, { immediate: true })
const method = computed(() => sv.value.methods.find(m => m.id === means.value) ?? null)
const methodName = (id: string): string => sv.value.methods.find(m => m.id === id)?.name ?? id
const skillName = (id: string): string => e.contentName('skill', id) ?? id
const working = ref(false)
const buyWith = ref<IntelWith>('cash')
/** 同一類可能有好幾項：帶未知清單裡的第幾項，買情報的選單才分得出來 */
const labelOf = (u: { id: string; cat_name: string }): string => `${sv.value.unknowns.findIndex(x => x.id === u.id) + 1}. ${u.cat_name}`
const hidden = computed(() => sv.value.unknowns.filter(u => !u.revealed))
/** 買到的那一項揭開了就是沒選，不換成下一項（lib/usePick.ts） */
const { id: buyTarget, item: target } = usePick(() => hidden.value, u => u.id)
const fresh = computed(() => new Set(sv.value.last?.revealed ?? []))
const DEGREE: Record<string, string> = { critical: '大成功', success: '成功', fail: '失敗', fumble: '大失敗' }

const gate = computed(() => e.blockOf('commit:fixer.scout'))
const scoutReason = computed(() => gate.value ?? method.value?.block ?? null)
const intel = computed(() => sv.value.intel.find(i => i.id === buyWith.value) ?? null)
/** 買情報灰掉的原因（0hw，0fy K13）：引擎擋住的原因先寫；沒有可買的、沒選付法、選的付法不能用（引擎寫了原因）；都沒有就是能買（null）。以前選的付法沒有擋時也退回一句「現在不能用」，鈕永遠是灰的。 */
const buyReason = computed(() => e.blockOf('commit:fixer.buy_intel')
  ?? (hidden.value.length === 0 ? '未知清單都揭開了。' : !target.value ? '先選要買哪一項。' : !intel.value ? '先選一種付法。' : intel.value.block))
/** 一個時段「從幾點到幾點」：只是把引擎給的分鐘數接在現在的時間後面 */
const span = computed(() => {
  const [h, m] = e.timeLabel.split(':').map(Number)
  const end = ((h! * 60 + m! + sv.value.minutes) % 1440 + 1440) % 1440
  return `${e.timeLabel} 起 ${hoursOf(sv.value.minutes)}，到 ${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`
})

async function scout() {
  if (!method.value || working.value) return
  working.value = true
  const r = await e.fixer.scout(props.jobId, method.value.id)
  working.value = false
  if (r.status === 'refused') ui.toast(r.reason ?? '現在踩不了點。', 'warn')
}
async function buy() {
  if (!target.value || working.value) return
  working.value = true
  const r = await e.fixer.buyIntel(props.jobId, target.value.id, buyWith.value)
  working.value = false
  if (r.status === 'refused') ui.toast(r.reason ?? '買不了。', 'warn')
}
</script>

<template>
  <div class="cols3" data-scout-tab>
    <section class="panel cut pad stack">
      <p class="h">未知清單・已揭開 {{ sv.unknowns.filter(u => u.revealed).length }}／{{ sv.unknowns.length }}</p>
      <div class="grid2" style="--col-min: 200px">
        <div v-for="u in sv.unknowns" :key="u.id" class="unk" :class="{ open: u.revealed, fresh: fresh.has(u.id), net: u.face === 'net' }" :data-unknown="u.id" :data-face="u.face ?? undefined">
          <span class="kc">{{ labelOf(u) }}<em v-if="u.face === 'net'" class="fm" data-face-mark>內海</em></span><b>{{ u.revealed ? u.text : '？？？？' }}</b>
          <small v-if="!u.revealed">{{ u.methods.map(methodName).join('・') }}可以揭開</small>
        </div>
      </div>
      <p class="h" style="margin-top: var(--space-4)">踩點次數 <span data-scouts>{{ sv.done }}／{{ sv.max }}</span><Hint>最多踩階段數那麼多次。從第 {{ sv.hard_from }} 次起，難度 +1（橘框）。大失敗（含自然 1）會驚動目標：駭入類是內海的追蹤度起始值增加，其他類是現實的警戒起始值增加。</Hint></p>
      <div class="pips"><i v-for="n in sv.max" :key="n" :class="{ used: n <= sv.done, hard: n >= sv.hard_from }" /></div>
      <p v-if="sv.trace_depart > 0" class="t-fine" data-trace-depart>現在出發的話，追蹤度從 {{ sv.trace_depart }} 開始（目標勢力對你的敵對值與踩點驚動，取高的）。</p>
      <p v-if="sv.alert_start > 0 || sv.trace_start > 0" class="t-fine warn-t" data-alarm>驚動了目標：進去的時候{{ sv.alert_start > 0 ? `警戒起始 +${sv.alert_start}` : '' }}{{ sv.trace_start > 0 ? `　追蹤度起始 +${sv.trace_start}` : '' }}。</p>
    </section>

    <section class="panel cut pad stack go-sec">
      <p class="h">副本預覽</p>
      <div class="track"><span v-for="s in sv.brief.rows" :key="s.n" class="node" :class="{ key: s.last }">{{ s.last ? '★ ' : '' }}第 {{ s.n }} 階段：<template v-if="s.known && s.faces">{{ s.faces.map(f => FACE_LABEL[f as FaceId] ?? f).join('、') }}</template><template v-else>？</template></span></div>
      <div v-if="sv.last" class="roll mono" data-last>
        上一次：{{ methodName(sv.last.method) }}（{{ skillName(sv.last.skill) }}）　1d20 {{ sv.last.natural }} → 合計 {{ sv.last.total }}，對 {{ sv.last.dc }}：{{ DEGREE[sv.last.degree] ?? sv.last.degree }}。
        <template v-if="sv.last.revealed.length">揭開了 {{ sv.last.revealed.length }} 項。</template>
        <b v-if="sv.last.degree === 'fumble'" class="warn-t" data-fumble>大失敗驚動了目標{{ sv.last.natural === 1 ? '（自然 1）' : '' }}：{{ sv.last.trace ? `追蹤度起始 +${sv.last.trace}` : `警戒起始 +${sv.last.alert ?? 0}` }}。</b>
      </div>
      <p class="t-fine" data-scout-preview-note>踩點揭開的路與看到的守衛，之後會畫在階段對話框的地圖預覽上。</p>
      <p class="t-fine">下一次：對 {{ sv.next_dc }}，花一個時段（{{ span }}）。大失敗（含自然 1）會驚動目標。</p>
      <div class="go"><button type="button" class="btn" @click="emit('next')">不踩了，去召集</button><ReasonButton pri :reason="scoutReason" data-scout @go="scout">去踩點</ReasonButton></div>
    </section>

    <aside class="stack side">
      <section class="panel cut pad means">
        <p class="h">手段・對 {{ sv.next_dc }}</p>
        <div class="row-list">
          <button v-for="m in sv.methods" :key="m.id" type="button" class="lrow" :class="{ on: means === m.id, 'is-unavailable': !!m.block }" :aria-disabled="!!m.block || undefined" :data-method="m.id" @click="m.block ? ui.toast(m.block, 'warn') : (means = m.id)">
            <span class="grow"><b>{{ m.name }}</b><small>{{ m.skills.map(skillName).join('或') }}・{{ m.cats.map(c => CAT_NAME[c]).join('、') }}</small><small v-if="m.block" class="warn-t">{{ m.block }}</small></span>
            <span class="mono">對 {{ m.dc }}</span>
          </button>
          <div v-for="l in sv.locked" :key="l.id" class="lrow is-unavailable" :data-locked="l.id"><span class="grow"><b>{{ l.name }}</b><small>{{ l.block }}</small></span></div>
        </div>
      </section>
      <section class="panel cut pad">
        <p class="h">買情報<Hint>指定一項，付錢或用掉一個人情就能直接揭開；不用擲骰、不花時間，也不算踩點次數。</Hint></p>
        <label class="buy"><span class="k">買哪一項</span>
          <select v-model="buyTarget" data-buy-target><option v-for="u in hidden" :key="u.id" :value="u.id">{{ labelOf(u) }}</option></select></label>
        <div class="row-list">
          <button v-for="o in sv.intel" :key="o.id" type="button" class="lrow" :class="{ on: buyWith === o.id, 'is-unavailable': !!o.block }" :aria-disabled="!!o.block || undefined" :data-intel="o.id" @click="buyWith = o.id">
            <span class="grow"><b>{{ o.name }}</b><small>{{ o.cost }}</small><small v-if="o.block" class="warn-t">{{ o.block }}</small></span>
            <MoneyTag v-if="o.id === 'cash'" kind="cash" :amount="o.price" :size="13" /><MoneyTag v-else kind="fav" icon-only :size="13" />
          </button>
        </div>
        <div class="go"><ReasonButton :reason="buyReason" data-buy @go="buy">買下去</ReasonButton></div>
      </section>
      <section class="panel cut pad"><p class="h">人選</p><p class="t-fine">自己去：{{ span }}。派名冊的人去踩點：{{ sv.locked.find(l => l.id === 'dispatch')?.block ?? '到名冊上派人去盯梢，週一帶回來。' }}</p></section>
    </aside>
  </div>
</template>

<style scoped>
.unk { background: var(--bg-2); padding: var(--space-3); display: grid; gap: var(--space-1); background-image: repeating-linear-gradient(135deg, transparent 0 6px, color-mix(in srgb, var(--ink) 5%, transparent) 6px 8px); }
.unk.open { background-image: none; }
.unk.net { box-shadow: inset 3px 0 0 var(--net); }
.unk .fm { font-style: normal; margin-left: var(--space-3); padding: 0 var(--space-2); border-radius: 4px; background: var(--net); color: var(--on-chip); }
.unk.fresh { box-shadow: inset 0 0 0 2px var(--a); }
.unk small { color: var(--ink-3); font-size: var(--fs-fine); }
.kc { font-size: var(--fs-fine); font-weight: 800; justify-self: start; color: var(--bg); background: var(--ink-2); }
.pips { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.pips i { width: 26px; height: 12px; background: var(--bg-2); }
.pips i.used { background: var(--a); }
.pips i.hard { box-shadow: inset 0 0 0 2px var(--warn); }
.track { display: flex; gap: var(--space-2); flex-wrap: wrap; }
.node { padding: var(--space-2) var(--space-3); background: var(--bg-2); font-size: var(--fs-xs); font-weight: 800; color: var(--ink-2); }
.node.key { box-shadow: inset 0 0 0 2px var(--ap); color: var(--ap); }
.roll { padding: var(--space-3); background: var(--bg-term); box-shadow: inset 3px 0 0 var(--a); font-size: var(--fs-xs); color: var(--ink-2); }
.buy { display: flex; gap: var(--space-3); align-items: center; margin-bottom: var(--space-3); }
.buy select { font: 800 var(--fs-sm) var(--font); background: var(--bg-term); color: var(--ink); border: 0; padding: var(--space-2); max-width: 100%; }
.lrow .grow { display: grid; }
/* 排不下三欄時：先看手段再按「去踩點」 */
@media (max-width: 1100px) {
  .side { display: contents; }
  .means { order: 1; }
  .go-sec { order: 2; grid-column: 1 / -1; }
  .means ~ section { order: 3; }
}
</style>
