<script setup lang="ts">
import { provide, ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import EmbedScope from '../components/EmbedScope.vue'
import Tabs from '../components/Tabs.vue'
import RosterDialog from './RosterDialog.vue'
import RelationsDialog from './RelationsDialog.vue'
import FactionsPanel from './FactionsPanel.vue'

/**
 * 人脈（0lj-I）：名冊與關係合在一個視窗，上面三個分頁（名冊、關係、勢力；勢力是各勢力的敵對值）。兩個分頁各自就是原本的名冊、關係視窗（嵌在這裡畫，沒有自己的外框）；
 * 從別處打開名冊（roster）或關係（relations，可帶 npcId）時停在對應的分頁。這裡只換分頁，什麼規則都沒有。
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ entryId: number; stacked?: boolean; initial?: string }>()
const tab = ref(props.initial === 'relations' ? 'relations' : props.initial === 'factions' ? 'factions' : 'roster')
/** 名冊卡片的「關係」：切到這個視窗的關係分頁並選到那個人，不再疊開第二個人脈視窗（0ll-a） */
const pickNpc = ref<string | null>(null)
provide('peopleShowRelations', (npcId: string): void => { pickNpc.value = npcId; tab.value = 'relations' })
const TABS = [{ id: 'roster', label: '名冊' }, { id: 'relations', label: '關係' }, { id: 'factions', label: '勢力' }]
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="人脈" size="xl">
    <template #header><Tabs v-model="tab" :tabs="TABS" /></template>
    <EmbedScope>
    <RosterDialog v-if="tab === 'roster'" :entry-id="entryId" :stacked="stacked" v-bind="$attrs" />
    <FactionsPanel v-else-if="tab === 'factions'" />
    <RelationsDialog v-else :entry-id="entryId" :stacked="stacked" v-bind="{ ...$attrs, ...(pickNpc ? { npcId: pickNpc } : {}) }" />
    </EmbedScope>
  </Dialog>
</template>
