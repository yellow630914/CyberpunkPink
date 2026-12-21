<script setup lang="ts">
import { computed } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import AbilityTreeView from '../components/AbilityTreeView.vue'
import OutOfFight from '../components/abilities/OutOfFight.vue'
import { useEngine } from '../stores/engine'
import { useGuides } from '../lib/useGuides'

/**
 * 技能樹對話框（UI 8.4 節）：外框＋讀引擎的 AbilityTreeView。學技能在這裡，裝進橋在角色的「橋」分頁。
 * 最上面是戰鬥外的預備與姿態（OutOfFight；M7-deferred-entry，學會了才出現）；夜課、體悟在角色的成人分頁。
 */
defineProps<{ entryId: number; stacked?: boolean; tree?: string; skill?: string }>()
const eng = useEngine()
useGuides().triggerUi('tree')
const xp = computed(() => eng.skills.mine().xp)
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="技能樹" :sub="`歷練點 ${xp}`" size="xl">
    <template #header><Hint title="技能樹">學技能要花歷練點，花掉的點數會計入那棵樹的累計，累計夠了，就會開出更高的階。每開一階，多一個不佔容量的共鳴。學會與裝上是兩回事：能不能裝上，要看橋的容量。變灰的是現在學不了的技能（點開可看原因）。</Hint></template>
    <OutOfFight />
    <AbilityTreeView :tree="tree" :skill="skill" />
  </Dialog>
</template>
