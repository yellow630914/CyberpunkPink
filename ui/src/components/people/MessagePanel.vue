<script setup lang="ts">
import { computed, ref } from 'vue'
import type { MsgKind } from '@engine/src/features/npcs'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { messageRows } from '../../lib/peopleView'
import type { MessageRow } from '../../lib/peopleView'

/**
 * 遠端傳訊（關係頁的「傳訊」；使用者 2026-12-04：認識的人不在身邊也能傳訊，能做的事有限）。
 * 選單、每一項能不能做、原因、DC 與成功率都是引擎的 messageOptions（傳訊聊天、問近況、約見面，加上話題：任務話題能遠端談，其餘「這要當面說。」）。
 * 送出走 store 的 people.message（約見面的地點是街區 id，不選就是現在站的街區）、話題走 quest.talk 帶 remote。這裡不判斷誰能傳、一天幾次。
 */
const props = defineProps<{ npcId: string }>()
const e = useEngine()
const ui = useUi()
const rows = computed<MessageRow[]>(() => messageRows(e.people.messageOptions(props.npcId)))
/** 約見面的地點（街區）：空字串是「現在站的街區」 */
const where = ref('')
const blocks = computed(() => e.world.graph().blocks.filter((b) => b.kind === 'block'))

async function send(r: MessageRow) {
  const res = r.topic
    ? await e.quest.talk(r.topic, { remote: true })
    : await e.people.message(r.kind as MsgKind, props.npcId, r.needsPlace && where.value ? { where: where.value } : {})
  const why = failText(res, '現在傳不了訊。')
  if (why) ui.toast(why, 'warn')
}
</script>

<template>
  <div class="msg" data-message-panel>
    <p class="h">傳訊<Hint title="傳訊">認識的人不在身邊時也能傳訊，但只能聊傳訊聊天、問近況、約見面和任務的話題；送禮、主動行動、親密、招募、請教與上課，以及交件與回報，都要當面。每一種話題，每人每天一次。</Hint></p>
    <div v-for="r in rows" :key="r.topic ?? r.kind" class="irow" :data-msg-kind="r.kind" :data-msg-topic="r.topic ?? undefined">
      <span class="in"><b>{{ r.name }}</b><small v-if="r.reason" class="why" data-reason>{{ r.reason }}</small><small v-else-if="r.note" data-note>{{ r.note }}</small></span>
      <label v-if="r.needsPlace && r.ok" class="place"><span class="sr-only">約見面的街區</span>
        <select v-model="where" class="inp" aria-label="約見面的街區" data-msg-place><option value="">現在站的街區</option><option v-for="b in blocks" :key="b.id" :value="b.id">{{ b.name }}</option></select>
      </label>
      <span v-if="r.dcText" class="dc mono" :title="r.dcTitle">{{ r.dcText }}</span>
      <span v-if="r.chanceText" class="ch mono">{{ r.chanceText }}</span>
      <ReasonButton sm pri :reason="r.reason" :data-msg-do="r.kind" @go="send(r)">{{ r.topic ? '談' : '傳' }}</ReasonButton>
    </div>
    <div v-if="!rows.length" class="empty-note">查不到這個人。</div>
  </div>
</template>

<style scoped>
.msg { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
.msg .h { margin: 0; }
.irow { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); background: var(--bg-2); border-radius: 10px; flex-wrap: wrap; }
.in { display: grid; gap: var(--space-1); flex: 1; min-width: 12em; }
.in small { color: var(--ink-3); font-size: var(--fs-fine); }
.in .why { color: var(--warn); }
.dc, .ch { font-size: var(--fs-fine); color: var(--ink-2); }
.place .inp { max-width: 11em; }
</style>
