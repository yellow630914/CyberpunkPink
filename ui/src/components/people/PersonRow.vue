<script setup lang="ts">
import { computed, inject } from 'vue'
import type { NearbyPerson } from '@engine/src/features/npcs'
import ReasonButton from '../ReasonButton.vue'
import PortraitAvatar from '../image/PortraitAvatar.vue'
import { avatarSubject } from '../../lib/avatarView'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { failText } from '../../lib/lifeView'
import { HERE_USE, NO_PERSON_SCREEN, approachTarget, factionOf, identityOf, personTag, questTopics, usePerson, useLabel, walkToApproach } from '../../lib/peopleView'

/**
 * 附近的人的一列（NearbyPeople 與地圖上「這一格的人」共用；dev/work/M6-people-ui.md 第 2 項）。
 * 能互動的（near）：名字、身分的小字、認識的人的親密度與關係標籤（引擎給的 known、affinity、rel）；具名的人（npc）有「談」「關係」，
 * 其他列出他的 uses（有 block 的灰掉、原因是引擎的），按了走人的格子動作路由表（lib/peopleView 的 PERSON_USE_ROUTES）。
 * 不能互動的（folded；0lj-D）：資訊和 near 一樣看得到（頭像、陣營、身分、認識與否／親密度／關係標籤，認識的人能開「關係」），只是沒有要相鄰才能做的「談」與 uses；另有引擎給的原因 why、approach 有而且 steps > 0 時一個「走過去」（走的目的地是引擎給的 approach.to）。
 * 這裡沒有任何規則：誰在旁邊、能不能做、為什麼不能都是引擎的 nearbyPeople。
 */
const props = defineProps<{ p: NearbyPerson; folded?: boolean }>()
const e = useEngine()
const ui = useUi()

const npc = computed(() => (props.p.npc ? e.people.npc(props.p.id) : null))
const role = computed(() => personTag(props.p))
// 主畫面的 runUse：顧店的人身上的項目走同一條路（沒有主畫面時說還沒有畫面）
const hereUse = inject(HERE_USE, null)
const stage = computed(() => (props.p.known ? e.people.stage(props.p.id).name : ''))
const target = computed(() => approachTarget(props.p))
const inRoom = computed(() => !!e.world.view().room)

function approach() {
  if (e.judgeWhy) { ui.toast(e.judgeWhy, 'warn'); return } // 判定中走路也被引擎擋下（M7-live-text-ui-2）
  const r = walkToApproach(props.p, (to) => e.world.walk(to))
  if (!r.ok) ui.toast(r.reason ?? '現在走不過去。', 'warn')
}
/** 掛在這個人身上的任務（引擎的 topics）：和對話選單的「談」同一條路（e.quest.talk）；開頭那一種引擎只寫「談那件事」，這裡補上任務名 */
const quests = computed(() => questTopics(props.p, e.quest.titleOf))
async function talkQuest(quest: string) {
  const why = failText(await e.quest.talk(quest), '現在談不了這件事。')
  if (why) ui.toast(why, 'warn')
}
async function doUse(id: string) {
  const why = await usePerson({ net: e.net, colony: e.colony, here: { use: hereUse ?? (async () => ({ status: 'refused', reason: NO_PERSON_SCREEN })) } }, props.p, id)
  if (why) ui.toast(why, 'warn')
}
</script>

<template>
  <div v-if="!folded" class="person" :data-here-person="p.id" data-nearby-near>
    <PortraitAvatar v-if="p.npc" :subject="avatarSubject(p.id)" :name="p.name" size="md" />
    <div v-else class="ava" aria-hidden="true" />
    <div class="bd">
      <b data-person-name>{{ p.name }}</b>
      <span v-if="role" class="fac-tag" data-person-role>{{ role }}</span>
      <span v-if="npc && npc.faction" class="fac-tag">{{ factionOf(npc, e.people.look) }}</span>
      <div v-if="npc" class="r">{{ identityOf(npc) }}</div>
      <div v-if="p.doing" class="doing" data-person-doing>{{ p.doing }}</div>
      <div v-if="p.npc" class="heart" data-person-heart>{{ p.known ? `♥ ${p.affinity} ${stage}` : '還不認識' }}<span v-if="p.rel" class="tag" data-person-rel>{{ p.rel.name }}</span></div>
      <div class="acts">
        <template v-if="p.npc">
          <button type="button" class="hot" data-talk @click="ui.openRoot('talk', { npcId: p.id })">談</button>
          <button v-if="p.known" type="button" data-relations @click="ui.openRoot('relations', { npcId: p.id })">關係</button>
        </template>
        <button v-for="t in quests" :key="`q:${t.quest}`" type="button" :data-person-quest="t.quest" @click="talkQuest(t.quest)">{{ t.name }}</button>
        <ReasonButton v-for="u in p.uses" :key="u.id" sm :reason="u.block" :data-person-use="u.id" @go="doUse(u.id)">{{ useLabel(u.name, inRoom) }}</ReasonButton>
      </div>
    </div>
  </div>
  <div v-else class="person fold" :class="{ named: p.npc }" :data-folded-person="p.id" data-nearby-folded>
    <PortraitAvatar v-if="p.npc" :subject="avatarSubject(p.id)" :name="p.name" size="md" />
    <div class="bd">
      <b data-person-name>{{ p.name }}</b>
      <span v-if="role" class="fac-tag" data-person-role>{{ role }}</span>
      <span v-if="npc && npc.faction" class="fac-tag" data-person-faction>{{ factionOf(npc, e.people.look) }}</span>
      <div v-if="npc" class="r" data-person-identity>{{ identityOf(npc) }}</div>
      <div v-if="p.doing" class="doing" data-person-doing>{{ p.doing }}</div>
      <div v-if="p.npc" class="heart" data-person-heart>{{ p.known ? `♥ ${p.affinity} ${stage}` : '還不認識' }}<span v-if="p.rel" class="tag" data-person-rel>{{ p.rel.name }}</span></div>
      <div v-if="p.why" class="why" data-why>{{ p.why }}</div>
      <div v-if="target || (p.npc && p.known)" class="acts">
        <button v-if="p.npc && p.known" type="button" data-relations @click="ui.openRoot('relations', { npcId: p.id })">關係</button>
        <button v-if="target" type="button" data-approach :class="{ 'is-unavailable': !!e.judgeWhy }" :aria-disabled="e.judgeWhy ? 'true' : undefined" :title="e.judgeWhy ?? undefined" @click="approach">走過去</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.person { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: var(--space-4); align-items: start; padding: var(--space-3); background: var(--bg-2); border-radius: 12px; margin-bottom: var(--space-3); }
.person.fold { grid-template-columns: minmax(0, 1fr); background: var(--bg-1); box-shadow: inset 0 0 0 1px var(--line-2); }
.person.fold.named { grid-template-columns: 40px minmax(0, 1fr); }
.ava { width: 40px; height: 40px; border-radius: 10px; background: var(--bg-1); position: relative; overflow: hidden; }
.ava::before { content: ""; position: absolute; left: 11px; top: 7px; width: 20px; height: 20px; border-radius: 50%; background: var(--b); }
.ava::after { content: ""; position: absolute; left: 4px; top: 26px; width: 34px; height: 22px; border-radius: 12px 12px 0 0; background: var(--b); }
.bd { min-width: 0; overflow-wrap: anywhere; }
.r { font-size: var(--fs-fine); color: var(--ink-3); }
.doing { font-size: var(--fs-fine); color: var(--ink-3); font-style: italic; }
.why { font-size: var(--fs-fine); color: var(--ink-3); margin-top: var(--space-1); }
.heart { color: var(--a); font-size: var(--fs-fine); font-weight: 800; display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.fac-tag { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); margin-left: var(--space-2); }
.acts { display: flex; gap: var(--space-2); margin-top: var(--space-3); flex-wrap: wrap; }
.acts button { font-size: var(--fs-fine); font-weight: 800; padding: var(--space-2) var(--space-3); border-radius: 7px; background: var(--bg-1); color: var(--ink-2); border: 0; cursor: pointer; }
.acts button.hot { background: var(--a); color: var(--on-a); }
.acts button[aria-disabled="true"] { opacity: .55; }
</style>
