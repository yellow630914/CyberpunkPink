<script setup lang="ts">
import { computed } from 'vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 遭遇卡（UI 7.4.4 節）：被看到或走到守衛旁邊時引擎寫下一張待選的卡，地圖暫停（引擎做的）；這裡只顯示它。
 * 標題、是誰、為什麼、怎麼發現的、誰先手、增援，與每個選擇（按鈕叫引擎的 contactAct；不能選的原因是引擎的 block）。
 */
const e = useEngine()
const ui = useUi()
const c = computed(() => e.commission.contact())
async function pick(id: string) {
  const r = await e.commission.contactAct(id)
  if (r.status === 'refused') ui.toast(r.reason ?? '現在不能這樣選。', 'warn')
}
const gradeText = (g: number | null): string => (g === null ? '' : `（${g} 級）`)
</script>

<template>
  <div v-if="c" class="ov" data-contact-card role="dialog" aria-modal="true" :aria-label="c.title">
    <section class="panel cut pad card">
      <p class="h" data-contact-title>{{ c.title }}</p>
      <p class="who"><b data-contact-name>{{ c.name }}</b><template v-if="c.faction">・{{ e.contentName('faction', c.faction) ?? c.faction }}</template><span v-if="c.zone" class="tag" data-contact-zone>{{ c.zone }}</span></p>
      <p v-if="c.why" class="t-fine" data-contact-why>{{ c.why }}</p>
      <p class="t-fine" data-contact-found>{{ c.found }}</p>
      <ul class="foes" data-contact-foes><li v-for="f in c.foes" :key="f.name + f.grade">{{ f.name }}{{ gradeText(f.grade) }}<template v-if="f.count > 1"> ×{{ f.count }}</template></li></ul>
      <p class="t-fine" data-contact-first>{{ c.first === 'ally' ? '我方先手。' : '對方先手。' }}</p>
      <p v-if="c.reinforce" class="t-fine warn-t" data-contact-reinforce>警戒夠高，開戰會多 {{ c.reinforce }} 個增援。</p>
      <div class="choices">
        <ReasonButton v-for="x in c.choices" :key="x.id" :pri="x.id === 'engage'" :reason="x.block" :data-contact-choice="x.id" @go="pick(x.id)">{{ x.label }}</ReasonButton>
      </div>
    </section>
  </div>
</template>

<style scoped>
@media (max-width: 720px) {
  .ov { padding: 0; place-items: end stretch; }
  .card { width: 100%; max-height: 90dvh; border-radius: 12px 12px 0 0; animation: sheet-up var(--dur-fast, .2s) ease-out; }
  .choices { display: grid; grid-template-columns: 1fr; }
  .choices :deep(.btn) { min-height: 48px; }
}
@keyframes sheet-up { from { transform: translateY(40px); opacity: .4; } }
@media (prefers-reduced-motion: reduce) { .card { animation: none; } }
.ov { position: fixed; inset: 0; z-index: var(--z-dialog); display: grid; place-items: center; padding: var(--space-4); background: color-mix(in srgb, var(--bg) 70%, transparent); }
.card { width: min(480px, 100%); display: grid; gap: var(--space-3); max-height: 90dvh; overflow: auto; }
.who { margin: 0; }
.foes { margin: 0; padding-left: var(--space-5); font-size: var(--fs-sm); }
.choices { display: flex; flex-wrap: wrap; gap: var(--space-3); }
</style>
