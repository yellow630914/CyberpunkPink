<script setup lang="ts">
import { ref } from 'vue'
import Tabs from '../Tabs.vue'
import SoundVolumes from './SoundVolumes.vue'
import SoundAssets from './SoundAssets.vue'
import SoundLog from './SoundLog.vue'
import SoundCredits from './SoundCredits.vue'
import './sound.css'

/** 設定的「聲音」分頁（M7-audio-ui）：音量、聲音素材、聲音紀錄、製作名單四個子頁；SettingsDialog 只掛這一個元件。 */
const sub = ref('volume')
const SUBS = [{ id: 'volume', label: '音量' }, { id: 'assets', label: '聲音素材' }, { id: 'log', label: '聲音紀錄' }, { id: 'credits', label: '製作名單' }]
</script>

<template>
  <div data-snd-tab>
    <Tabs v-model="sub" :tabs="SUBS" class="snd-subtabs" />
    <div class="snd-body">
      <SoundVolumes v-if="sub === 'volume'" />
      <SoundAssets v-else-if="sub === 'assets'" />
      <SoundLog v-else-if="sub === 'log'" />
      <SoundCredits v-else />
    </div>
  </div>
</template>

<style scoped>
.snd-subtabs { margin-bottom: var(--space-5); }
</style>
