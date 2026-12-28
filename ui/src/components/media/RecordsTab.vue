<script setup lang="ts">
import { computed } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'
import LensPanel from './LensPanel.vue'
import { MARK_NAME, SELF_TEXT, TYPE_COLOR, atText, shownMarks, sourceName } from '../../lib/mediaView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 紀錄（對話框的第一個分頁）：引擎的每一則紀錄一列——紅點「錄到」或變淡的「沒錄到」、類型、視角與「畫面裡有你」、哪一天、記號；
 * 「做成素材」按鈕：不能做的灰掉、原因用引擎給的句子。品質是引擎算的（qualityParts），每一項扣分（紀錄放太久、戰敗的畫面……）原樣列出。
 */
const props = defineProps<{ focus?: string | null }>()
const e = useEngine()
const ui = useUi()
const rows = computed(() => e.media.view().records)
/** 這一則現在轉的話品質與每一項扣分（引擎的 qualityParts；轉不了是 null） */
const quote = (id: string) => e.media.recordQuote(id)
const minus = (id: string) => (quote(id)?.parts ?? []).filter((p) => p.value < 0)
async function convert(id: string): Promise<void> {
  const r = await e.media.convert(id)
  if (r.status === 'applied') ui.toast('做成素材了。')
  else ui.toast(r.reason ?? '現在做不了。', 'warn')
}
void props
</script>

<template>
  <div class="stack" data-records-tab>
    <LensPanel />
    <p v-if="rows.length === 0" class="empty-note" data-no-record>還沒有任何紀錄。<Hint>戰鬥、場景、事件結束時，任務點做完時，或委託副本走完一個階段時，在場的鏡頭會各記一則。自由行動不記。</Hint></p>
    <div v-for="r in rows" :key="r.id" class="lrow rec" :class="{ missed: r.by === null, focus: focus === r.id }" data-record :data-record-id="r.id" :data-made="r.made || undefined" :data-missed="r.by === null || undefined">
      <span class="dot" :class="{ on: r.by !== null }" :aria-label="r.by !== null ? '錄到' : '沒錄到'" data-dot>●</span>
      <span class="grow">
        <b data-label>{{ r.label }}</b>
        <small>
          <span class="tc" :style="{ '--c': TYPE_COLOR[r.type] }">{{ r.type_name }}</span>
          <span data-at>{{ atText(r.at) }}</span>・<span data-pov>{{ r.pov_text }}</span>
          <span class="tag" data-source :data-source-kind="r.source.kind">來源：{{ sourceName(r.source.kind) }}</span>
          <span v-if="r.by !== null">・{{ r.by_name }}拍的</span>
          <span v-if="r.marks.includes('self')" class="tag hot" data-self>{{ SELF_TEXT }}</span>
          <span v-for="m in shownMarks(r.marks)" :key="m" class="tag">{{ MARK_NAME[m] }}</span>
          <span v-if="r.by === null" class="tag" data-miss>沒錄到</span>
          <span v-else class="tag hot" data-got>錄到</span>
          <span v-if="r.retracted" class="tag warn" data-retracted>這段經歷被收回了</span>
          <span v-if="r.made" class="tag" data-made-tag>已經做成素材</span>
        </small>
        <small v-if="r.can && quote(r.id)" class="q" data-quote>
          做成素材的品質 {{ quote(r.id)!.value }}（上限 {{ quote(r.id)!.cap }}）
          <span v-for="p in minus(r.id)" :key="p.label" class="tag warn" data-old>品質 {{ p.value }}（{{ p.label }}）</span>
          <Hint title="品質怎麼來">
            <p v-for="p in quote(r.id)!.parts" :key="p.label">{{ p.label }}　{{ p.value > 0 ? '+' : '' }}{{ p.value }}</p>
          </Hint>
        </small>
      </span>
      <ReasonButton sm pri :reason="r.can ? null : r.why" data-convert @go="convert(r.id)">做成素材</ReasonButton>
    </div>
  </div>
</template>

<style scoped>
.rec { align-items: flex-start; }
.rec.missed { opacity: .5; }
.rec.focus { box-shadow: inset 0 0 0 2px var(--a); }
.dot { color: var(--ink-3); flex: none; padding-top: var(--space-1); }
.dot.on { color: var(--hp); }
.grow { display: grid; gap: var(--space-2); }
.grow small { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
.tc { font-weight: 800; padding: var(--space-1) var(--space-3); background: var(--c); color: var(--on-chip); }
.q { color: var(--ink-2); }
</style>
