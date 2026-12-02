<script setup lang="ts">
import { computed, ref } from 'vue'
import GradeBadge from '../GradeBadge.vue'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import type { Grade } from '../../data/types'

/**
 * 在場的鏡頭（義體、攝影臂、無人機、夾在定點的攝影臂、藏好的針孔）：每個鏡頭的視角文字、等級、能不能開直播；夾上、藏下、換地方、收回。
 * 一件事結束時，在場的每一個鏡頭各記一則紀錄。畫面只轉接：夾得上夾不上、花多久、原因都是引擎的（media.camBlock）。
 */
const e = useEngine()
const ui = useUi()
const v = computed(() => e.media.view())
const items = computed(() => e.media.camItems())
const pick = ref('')
const chosen = computed(() => items.value.find((i) => i.item === pick.value) ?? null)
const plan = computed(() => (chosen.value ? e.media.camBlock({ item: chosen.value.item }) : { block: '先選一件攝影臂或針孔。', minutes: 0 }))
const grade = (n: number): Grade => Math.min(5, Math.max(1, n)) as Grade

async function setup(): Promise<void> {
  if (!chosen.value) return
  const r = await e.media.setCamera({ item: chosen.value.item })
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
async function move(uid: string, item: string): Promise<void> {
  const r = await e.media.setCamera({ item, uid })
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
async function drop(uid: string): Promise<void> {
  const r = await e.media.dropCamera(uid)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在做不了。', 'warn')
}
</script>

<template>
  <section class="panel cut pad stack lens" data-lens-panel>
    <p class="h">在場的鏡頭<Hint title="鏡頭">一件事結束時，在場的每一個鏡頭各記一則紀錄，同一件事的好幾則可以剪成多機位。錄影義體、攝影臂、無人機能開直播；監視器（含針孔）不能。戰鬥中攝影臂的收合與夾上，在戰鬥的行動圈裡。</Hint></p>
    <p v-if="v.lenses.length === 0" class="empty-note" data-no-lens>現在沒有任何鏡頭在場：沒有人裝著錄影的義體，也沒有戴著或夾著攝影臂、帶著錄影無人機。</p>
    <ul v-else class="list">
      <li v-for="l in v.lenses" :key="l.id" class="lrow" data-lens :data-lens-id="l.id">
        <span class="grow"><b>{{ l.label }}</b><small><span data-lens-pov>{{ l.pov_text }}</span></small></span>
        <GradeBadge :grade="grade(l.grade)" small />
        <span v-if="l.live" class="tag hot" data-live-ok>能開直播</span>
        <span v-else class="tag" data-live-no>不能開直播</span>
        <span v-if="l.first_person" class="tag">第一人稱</span>
      </li>
    </ul>

    <p class="h">夾著的攝影臂與藏好的針孔</p>
    <p v-if="v.cams.length === 0" class="empty-note" data-no-cam>還沒有夾上或藏下任何一台。</p>
    <ul v-else class="list">
      <li v-for="c in v.cams" :key="c.uid" class="lrow" data-cam :data-cam-uid="c.uid">
        <span class="grow"><b>{{ c.name }}</b><small>{{ c.recording ? '現在錄著' : '現在沒有錄（不在那個地點，或東西不在背包裡）' }}</small></span>
        <ReasonButton sm :reason="e.media.camBlock({ item: c.item, uid: c.uid }).block" data-cam-move @go="move(c.uid, c.item)">換到這裡</ReasonButton>
        <button type="button" class="btn sm" data-cam-drop @click="drop(c.uid)">收回</button>
      </li>
    </ul>
    <div class="setup">
      <select v-model="pick" class="inp" aria-label="攝影臂或針孔" data-cam-pick>
        <option value="">選一件（背包裡的攝影臂、針孔）</option>
        <option v-for="i in items" :key="i.item" :value="i.item">{{ i.name }}（{{ i.kind === 'arm' ? '夾在這裡' : '藏在這裡' }}・剩 {{ i.qty }}）</option>
      </select>
      <ReasonButton sm :reason="plan.block" data-cam-set @go="setup">{{ chosen?.kind === 'pinhole' ? '藏下針孔' : '夾在這裡' }}</ReasonButton>
      <small v-if="chosen && !plan.block && plan.minutes > 0" class="t-fine" data-cam-minutes>要花 {{ plan.minutes }} 分鐘。</small>
    </div>
  </section>
</template>

<style scoped>
.h { margin: 0; font-weight: 800; }
.list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.lrow .grow { display: grid; }
.setup { display: flex; gap: var(--space-3); align-items: center; flex-wrap: wrap; }
.inp { background: var(--bg-term); color: var(--ink); border: 0; box-shadow: inset 0 0 0 2px var(--line); padding: var(--space-3) var(--space-4); font: 600 var(--fs-sm) var(--font); min-width: 0; max-width: 100%; }
</style>
