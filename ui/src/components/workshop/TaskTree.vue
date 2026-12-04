<script setup lang="ts">
import { useWorkshop } from '../../stores/workshop'
import { CAT_NAMES, taskLabel } from '../../lib/workshopView'

/** 左邊的樹（PROMPTS 2.2）：分頁，和任務頁的分組（任務、文字槽、判讀）。改過的前面一個點，有錯的紅點，有沒處理的衝突的黃點。 */
const ws = useWorkshop()
</script>

<template>
  <nav class="tree" aria-label="AI 工坊的分類">
    <button v-for="[c, n] in CAT_NAMES" :key="c" type="button" class="lrow" :class="{ on: ws.cat === c }" :data-cat="c" @click="ws.cat = c">{{ n }}</button>
    <template v-if="ws.cat === 'task'">
      <template v-for="g in ws.groups" :key="g.name">
        <p class="h grp">{{ g.name }}</p>
        <button v-for="k in g.keys" :key="k" type="button" class="lrow sub" :class="{ on: ws.selected === k }" :data-key="k" @click="ws.selectTask(k)">
          <i v-if="ws.errorKeys.has(k)" class="dot err" aria-label="有錯" /><i v-else-if="ws.conflictKeys.has(k)" class="dot conf" aria-label="有衝突" data-conflict-dot /><i v-else-if="ws.changedKeys.has(k)" class="dot" aria-label="改過" data-changed-dot />
          <span class="grow">{{ taskLabel(k).name }}</span><small class="mono">{{ k.includes(':') ? k.split(':')[1] : k }}</small>
        </button>
      </template>
    </template>
  </nav>
</template>
