<script setup lang="ts">
import { computed } from 'vue'
import Hint from '../Hint.vue'
import Icon from '../Icon.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { BASIC_SKILLS, ATTRS } from '../../data/creation'

/**
 * 十八項基本功與升一級（CORE_RULES 7.2 節）：角色視窗的概要（不給 actor，是主角）與名冊卡（actor 是那位夥伴）共用。
 * 級數、花多少歷練點、能不能升、5～6 級要有人教的那一句都是引擎的（stores/engine.ts 的 skills.basic*）；花的是那個人自己的歷練點。
 */
const props = defineProps<{ actor?: string }>()
const eng = useEngine()
const ui = useUi()
const rows = computed(() => eng.creation.skills.map((sk) => {
  const meta = BASIC_SKILLS.find((b) => b.name === sk.name)
  return { id: sk.id, name: sk.name, attr: eng.creation.attributes.find((a) => a.id === sk.attr)?.name ?? '', icon: meta?.icon ?? 'ic-bs_streetwise', hint: meta?.hint ?? '' }
}))
const levelOf = (id: string): number => eng.skills.basicLevel(id, props.actor)
function raise(id: string, name: string) {
  const why = eng.skills.basicUp(id, props.actor)
  if (why) ui.toast(why, 'warn')
  else ui.toast(`${name}升到 ${levelOf(id)} 級。`)
}
</script>

<template>
  <div class="basics">
    <div v-for="a in ATTRS" :key="a" class="bgrp">
      <div class="k">{{ a }}</div>
      <div v-for="b in rows.filter(x => x.attr === a)" :key="b.id" class="brow" :data-basic="b.id">
        <Icon :id="b.icon" :size="18" fit />
        <span class="bn">{{ b.name }}<Hint v-if="b.hint" :text="b.hint" /></span>
        <span class="bpips"><i v-for="n in 6" :key="n" :class="{ on: n <= levelOf(b.id), teach: n >= 5 }" /></span>
        <span class="bc mono" data-basic-cost>{{ levelOf(b.id) >= 6 ? '—' : eng.skills.basicCost(b.id, actor) }}</span>
        <ReasonButton sm :reason="eng.skills.basicBlock(b.id, actor)" data-act="basic-up" @go="raise(b.id, b.name)">＋</ReasonButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.basics { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-3) var(--space-5); }
.bgrp .k { margin: var(--space-2) 0 var(--space-1); }
.brow { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto 44px auto; gap: var(--space-3); align-items: center; padding: var(--space-2) 0; font-size: var(--fs-sm); }
.bn { display: inline-flex; gap: var(--space-2); align-items: center; font-weight: 700; }
.bpips { display: flex; gap: var(--space-1); }
.bpips i { width: 12px; height: 10px; border-radius: 2px; background: var(--bg-2); }
.bpips i.on { background: var(--a); }
.bpips i.teach { box-shadow: inset 0 0 0 1px var(--g4); }
.bc { font-size: var(--fs-fine); color: var(--ap); text-align: right; }
</style>
