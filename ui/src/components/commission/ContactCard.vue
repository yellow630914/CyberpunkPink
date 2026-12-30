<script setup lang="ts">
import { computed } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import Dialog from '../Dialog.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 遭遇卡（UI 7.4.4 節）：被看到或走到守衛旁邊時引擎寫下一張待選的卡，地圖暫停（引擎做的）；這裡只顯示它。
 * 標題、是誰、為什麼、怎麼發現的、誰佔先機、增援，與每個選擇（按鈕叫引擎的 contactAct；不能選的原因是引擎的 block）。
 */
const e = useEngine()
const ui = useUi()
/** 事件（與選完的結果）、任務的結果開著時先讓：回應完再出現，不疊在一起蓋住「開戰」（v0.1.7 C9；設定、存讀檔也讓） */
const c = computed(() => (ui.frontOpen || ui.systemOpen || e.event.view() !== null ? null : e.commission.contact()))
async function pick(id: string) {
  const r = await e.commission.contactAct(id)
  if (r.status === 'refused') ui.toast(r.reason ?? '現在不能這樣選。', 'warn')
}
const gradeText = (g: number | null): string => (g === null ? '' : `（${g} 級）`)
</script>

<template>
  <Dialog v-if="c" :entry-id="0" :title="c.title" size="sm" locked silent data-contact-card>
    <div class="card">
      <p class="who"><b data-contact-name>{{ c.name }}</b><template v-if="c.faction">・{{ e.contentName('faction', c.faction) ?? c.faction }}</template><span v-if="c.zone" class="tag" data-contact-zone>{{ c.zone }}</span></p>
      <p v-if="c.why" class="t-fine" data-contact-why>{{ c.why }}</p>
      <p class="t-fine" data-contact-found>{{ c.found }}</p>
      <ul class="foes" data-contact-foes><li v-for="f in c.foes" :key="f.name + f.grade">{{ f.name }}{{ gradeText(f.grade) }}<template v-if="f.count > 1"> ×{{ f.count }}</template></li></ul>
      <p v-if="c.first" class="t-fine" data-contact-first>{{ c.first === 'ally' ? '我方佔先機。' : '對方佔先機。' }}</p>
      <p v-if="c.reinforce" class="t-fine warn-t" data-contact-reinforce>警戒夠高，開戰會多 {{ c.reinforce }} 個增援。</p>
    </div>
    <template #footer>
      <div class="choices">
        <ReasonButton v-for="x in c.choices" :key="x.id" :pri="x.id === 'engage'" :reason="x.block" :data-contact-choice="x.id" @go="pick(x.id)">{{ x.label }}</ReasonButton>
      </div>
    </template>
  </Dialog>
</template>

<style scoped>
.card { display: grid; gap: var(--space-3); }
.who { margin: 0; }
.foes { margin: 0; padding-left: var(--space-5); font-size: var(--fs-sm); }
.choices { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-3); }
@media (--bp-phone) {
  .choices { display: grid; grid-template-columns: 1fr; width: 100%; }
  .choices :deep(.btn) { min-height: 48px; }
}
</style>
