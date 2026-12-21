<script setup lang="ts">
import { ref } from 'vue'
import Dialog from '../components/Dialog.vue'
import EmbedScope from '../components/EmbedScope.vue'
import Tabs from '../components/Tabs.vue'
import CutDialog from './CutDialog.vue'
import ChannelDialog from './ChannelDialog.vue'
import SocialDialog from './SocialDialog.vue'

/**
 * 媒體（0lj-I）：素材、頻道、社群合在一個視窗，上面三個分頁。三個分頁各自就是原本的素材與剪片、頻道、社群視窗（嵌在這裡畫，沒有自己的外框）；
 * 從別處打開素材（cut，可帶 tab、record）、頻道（channel）、社群（social，可帶 tab、source）時停在對應的分頁。這裡只換分頁，什麼規則都沒有。
 */
defineOptions({ inheritAttrs: false })
const props = defineProps<{ entryId: number; stacked?: boolean; initial?: string }>()
const tab = ref(props.initial === 'channel' || props.initial === 'social' ? props.initial : 'cut')
const TABS = [{ id: 'cut', label: '素材' }, { id: 'channel', label: '頻道' }, { id: 'social', label: '社群' }]
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="媒體" size="xl">
    <template #header><Tabs v-model="tab" :tabs="TABS" /></template>
    <EmbedScope>
    <CutDialog v-if="tab === 'cut'" :entry-id="entryId" :stacked="stacked" v-bind="$attrs" />
    <ChannelDialog v-else-if="tab === 'channel'" :entry-id="entryId" :stacked="stacked" v-bind="$attrs" />
    <SocialDialog v-else :entry-id="entryId" :stacked="stacked" v-bind="$attrs" />
    </EmbedScope>
  </Dialog>
</template>
