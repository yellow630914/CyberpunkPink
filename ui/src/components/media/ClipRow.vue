<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ClipRow } from '@engine/src/features/media'
import ReasonButton from '../ReasonButton.vue'
import Hint from '../Hint.vue'
import CountField from './CountField.vue'
import MaterialLine from './MaterialLine.vue'
import { GROUP_NAME, cardName } from '../../lib/mediaView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'

/**
 * 一支片的一列：角度、三個數字（看點、可信、風險）、次數、是哪一種牌；重剪（沒有製作時灰掉）、改標題與簡介（retitle）。
 * 玩家寫的標題與簡介原樣送出，上限與截斷是引擎的（CountField 只數字數、變紅，不擋）。
 */
const props = defineProps<{ clip: ClipRow; selected: boolean }>()
const emit = defineEmits<{ (e: 'select'): void }>()
const e = useEngine()
const ui = useUi()
const editing = ref(false)
const title = ref(props.clip.titled ? props.clip.title : '')
const intro = ref(props.clip.titled ? props.clip.intro ?? '' : '')
const recutting = ref(false)
const angles = computed(() => e.media.angleList())
const lim = e.media.limits

async function save(): Promise<void> {
  const r = await e.media.retitle(props.clip.ref, { title: title.value, intro: intro.value })
  if (r.status !== 'applied') { ui.toast(r.reason ?? '現在改不了。', 'warn'); return }
  notices.value = e.media.lastNotices()
  editing.value = false
}
async function recut(angle: string): Promise<void> {
  const r = await e.media.recut({ ref: props.clip.ref, angle })
  if (r.status === 'applied') recutting.value = false
  else ui.toast(r.reason ?? '現在重剪不了。', 'warn')
}
/** 存了之後引擎回的提醒（標題或簡介超過字數被截掉）：原樣顯示 */
const notices = ref<string[]>([])
</script>

<template>
  <div class="clip" :class="{ on: selected }" data-clip :data-clip-id="clip.ref" :data-spent="clip.spent || undefined">
    <button type="button" class="lrow pick" :class="{ on: selected }" data-select @click="emit('select')">
      <MaterialLine :item="clip" />
    </button>
    <div class="meta">
      <span class="tag hot" data-angle>{{ clip.angle_name }}</span>
      <span class="tag">{{ GROUP_NAME[(angles.find((a) => a.id === clip.angle)?.group) ?? 'neutral'] }}</span>
      <span class="num" data-draw>看點 <b>{{ clip.draw }}</b></span>
      <span class="num" data-trust>可信 <b>{{ clip.trust }}</b></span>
      <span class="num" data-risk>風險 <b>{{ clip.risk }}</b><small>（d20 擲出 {{ clip.risk }} 以下出事）</small></span>
      <span class="tag" data-card>{{ cardName(clip.card?.kind) }}</span>
      <span v-if="clip.blame" class="tag warn">責任導向：{{ e.media.nameOf(clip.blame) }}</span>
      <span v-if="clip.recut" class="tag">重剪過了</span>
    </div>
    <p v-if="clip.intro" class="intro" data-intro>{{ clip.intro }}</p>
    <div class="acts">
      <ReasonButton sm :reason="clip.can_recut ? null : clip.recut_why" data-recut @go="recutting = !recutting">重剪</ReasonButton>
      <button type="button" class="btn sm" data-edit @click="editing = !editing">改標題與簡介</button>
      <Hint title="重剪">重剪只會更換角度並重算三個數字，不改來源、不扣使用次數、不花時間；每支片只能重剪一次，而且需要有製作。</Hint>
    </div>
    <div v-if="recutting" class="recut" data-recut-box>
      <ReasonButton v-for="a in angles" :key="a.id" sm :reason="e.media.recutBlock({ ref: clip.ref, angle: a.id })" :data-recut-angle="a.id" @go="recut(a.id)">{{ a.name }}</ReasonButton>
    </div>
    <div v-if="editing" class="edit" data-edit-box>
      <CountField v-model="title" field="clip-title" label="標題" :limit="lim.title" :placeholder="clip.title" />
      <CountField v-model="intro" field="clip-intro" label="簡介" :limit="lim.intro" multiline :placeholder="clip.intro ?? ''" />
      <div class="acts"><button type="button" class="btn sm pri" data-edit-save @click="save">存起來</button></div>
    </div>
    <p v-for="(n, i) in notices" :key="i" class="notice" data-notice>{{ n }}</p>
  </div>
</template>

<style scoped>
.clip { display: grid; gap: var(--space-3); padding: var(--space-3); background: var(--bg-1); box-shadow: inset 0 0 0 2px var(--line); min-width: 0; }
.clip.on { box-shadow: inset 0 0 0 2px var(--a); }
.clip[data-spent] { opacity: .5; }
.pick { padding: 0; background: transparent; }
.meta { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; font-size: var(--fs-sm); }
.num b { font-family: var(--mono); font-size: var(--fs-lg); }
.num small { color: var(--ink-3); font-size: var(--fs-xs); }
.intro { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); overflow-wrap: anywhere; }
.acts { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.recut, .edit { display: flex; gap: var(--space-3); flex-wrap: wrap; }
.edit { display: grid; }
.notice { margin: 0; color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
</style>
