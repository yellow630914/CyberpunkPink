<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Dialog from '../components/Dialog.vue'
import Tabs from '../components/Tabs.vue'
import Hint from '../components/Hint.vue'
import { GUIDE_CATEGORY_NAME } from '../lib/useGuides'
import { useEngine } from '../stores/engine'
import { favorRows } from '../lib/peopleView'
import { useUi } from '../stores/ui'
import QuestJournal from '../components/quest/QuestJournal.vue'
import SeriesJournal from '../components/quest/SeriesJournal.vue'
import LeadJournal from '../components/quest/LeadJournal.vue'

/**
 * 備忘錄（UI 3.6 節）：角色寫的筆記，加上「指南」分頁。指南只列收進來的（所以也是「你碰過哪些系統」的清單），
 * 照類分組；沒看過的有紅點。指南是介面的說明，用系統的樣式（等寬字、SYS 標籤），和筆記分開。
 */
const props = defineProps<{ entryId: number; stacked?: boolean; tab?: string }>()
const ui = useUi()
const eng = useEngine()
// 人情是引擎的（features/favors）：欠你的與你欠的
const favors = computed(() => [...favorRows(eng.people.favors(), 'owed_to_pc', eng.people.favorName), ...favorRows(eng.people.favors(), 'owed_by_pc', eng.people.favorName)])
const guideLog = computed(() => eng.guides.log())
const unseen = computed(() => guideLog.value.unseen)
/** 任務日誌的紅點：有沒看過的進度（引擎的 new，加上畫面端記的看過） */
const questDot = computed(() => eng.quest.log().some(gr => gr.quests.some(q => q.new)))
const tab = ref(props.tab ?? (questDot.value ? 'quests' : unseen.value.length ? 'guides' : 'notes'))
const journal = ref<InstanceType<typeof QuestJournal> | null>(null)
watch(tab, (_t, old) => { if (old === 'quests') journal.value?.seeAll() })
const tabs = computed(() => [{ id: 'notes', label: '筆記' }, { id: 'quests', label: '任務', dot: questDot.value }, { id: 'leads', label: '線索' }, { id: 'guides', label: '指南', dot: unseen.value.length > 0 }])
const groups = computed(() => eng.guides.list().map(g => ({ cat: GUIDE_CATEGORY_NAME[g.category] ?? g.category, items: g.guides })))
const gotCount = computed(() => groups.value.reduce((n, g) => n + g.items.length, 0))
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="備忘錄" :sub="`指南 ${gotCount} 張`" size="lg">
    <template #header><Tabs v-model="tab" :tabs="tabs" /></template>
    <section v-if="tab === 'notes'" class="row-list">
      <p class="empty-note">還沒有筆記。任務的進度在「任務」頁。</p>
      <p class="h mt">人情</p>
      <div class="grid2"><div v-for="f in favors" :key="f.id" class="lrow"><span class="grow"><b>{{ f.whoName }}</b><small>{{ f.note || f.when }}</small></span><span :class="f.dir === 'owed_by_pc' ? 'warn-t' : 'ok-t'" class="mono">{{ f.dir === 'owed_by_pc' ? '你欠' : '欠你' }}・{{ f.size }}</span></div><div v-if="!favors.length" class="empty-note">沒有人情的往來。</div></div>
    </section>
    <template v-else-if="tab === 'quests'"><QuestJournal ref="journal" /><SeriesJournal /></template>
    <LeadJournal v-else-if="tab === 'leads'" />
    <section v-else class="guides">
      <p class="h">還沒碰過的系統不列出來<Hint>紅點表示收進來但還沒看的。關掉「跳出指南」之後，新的指南會直接收到這裡。</Hint></p>
      <template v-for="grp in groups" :key="grp.cat">
        <p class="cat">{{ grp.cat }}</p>
        <div class="grid2"><button v-for="x in grp.items" :key="x.id" type="button" class="lrow gl" @click="ui.open('guide', { guideId: x.id })">
          <span class="sys">SYS</span>
          <span class="grow"><b>{{ x.title }}</b><small>{{ x.summary }}・{{ x.pages.length }} 頁</small></span>
          <i v-if="!guideLog.seen.includes(x.id)" class="dot" aria-label="沒看過" />
        </button></div>
      </template>
    </section>
  </Dialog>
</template>

<style scoped>
.mt { margin-top: var(--space-4); }
.cat { font: 900 var(--fs-fine) var(--mono); color: var(--ram); letter-spacing: 2px; margin: var(--space-4) 0 var(--space-3); }
.gl { margin-bottom: var(--space-2); font-family: var(--mono); }
.sys { font: 900 var(--fs-tiny) var(--mono); padding: var(--space-1) var(--space-3); border-radius: 4px; background: var(--bg-term); color: var(--ram); flex: none; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); flex: none; }
</style>
