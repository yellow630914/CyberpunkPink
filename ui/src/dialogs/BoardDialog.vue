<script setup lang="ts">
import { computed } from 'vue'
import Dialog from '../components/Dialog.vue'
import Hint from '../components/Hint.vue'
import ReasonButton from '../components/ReasonButton.vue'
import { useEngine } from '../stores/engine'
import { useUi } from '../stores/ui'
import { fmt } from '../lib/price'

/**
 * 牆報板（UI 3.1；DATA 14.11）：站在牆報板上，委託、任務線兩種貼文合在一張（線索欄先拿掉，裁決 14；線索貼文是引擎的 leadBoard，點了讀，讀了就算得知）。
 * 任務線的「接」是引擎的 acceptPost（接了貼文就撤下）；委託要選付法，所以「接」打開那位中間人的店。
 * 貼文的字、順序（新的在上）與能不能接都是引擎的。
 */
defineProps<{ entryId: number; stacked?: boolean }>()
const eng = useEngine()
const ui = useUi()
const posts = computed(() => eng.quest.posts())
const commissions = computed(() => eng.quest.commissionPosts())
const cityEvents = computed(() => eng.world.cityEvents())
const leadPosts = computed(() => eng.leads.board())
const total = computed(() => cityEvents.value.length + posts.value.length + commissions.value.length + leadPosts.value.length)
const gone = computed(() => !eng.quest.onBoard())

async function take(id: string) {
  const r = await eng.quest.accept(id)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在接不了。', 'warn')
  else ui.toast('接下了。')
}
async function read(id: string) {
  const r = await eng.leads.read(id)
  if (r.status !== 'applied') ui.toast(r.reason ?? '現在讀不了。', 'warn')
}
</script>

<template>
  <Dialog :entry-id="entryId" :stacked="stacked" title="牆報板" :sub="`${total} 則貼文`" size="md">
    <template #header><Hint title="牆報板">這裡貼著三種東西：任務、委託（中間人放出來的案子）、線索（讀了就記進備忘錄的「線索」頁）。任務線的貼文，接了就撤下；委託要到中間人那裡選付法。</Hint></template>
    <p v-if="gone" class="empty-note" data-board-away>你不在牆報板前。</p>
    <div v-else class="board" data-board>
      <!-- 城市公告：預告中、進行中的大事（引擎的 cityEventsView），有就放最上面 -->
      <section v-if="cityEvents.length" data-board-city>
        <p class="h">城市公告<span class="n">{{ cityEvents.length }}</span></p>
        <article v-for="c in cityEvents" :key="c.id" class="post" data-board-post="city" :data-event="c.id" :data-phase="c.phase">
          <span class="kind e">{{ c.phase === 'on' ? '進行中' : '預告' }}</span>
          <div class="txt"><b>{{ c.name }}（{{ c.leftText }}）</b><small>{{ c.text }}<template v-if="c.districts.length">　地點：{{ c.districts.join('、') }}</template></small></div>
        </article>
      </section>
      <section>
        <p class="h">任務<span class="n">{{ posts.length }}</span></p>
        <p v-if="!posts.length" class="empty-note" data-board-empty="quest">牆報板上現在沒有新的任務貼文。</p>
        <article v-for="p in posts" :key="p.quest" class="post" data-board-post="quest" :data-quest="p.quest">
          <span class="kind q">任務</span>
          <div class="txt"><b>{{ eng.quest.titleOf(p.quest) }}</b><small>{{ p.text }}</small></div>
          <ReasonButton data-sfx="confirm" pri sm :reason="p.block" data-board-take @go="take(p.quest)">接</ReasonButton>
        </article>
      </section>
      <section>
        <p class="h">委託<span class="n">{{ commissions.length }}</span></p>
        <p v-if="!commissions.length" class="empty-note" data-board-empty="commission">這一區的中間人今天沒有放出案子。</p>
        <article v-for="c in commissions" :key="c.id" class="post" data-board-post="commission" :data-offer="c.id">
          <span class="kind c">委託</span>
          <div class="txt"><b>{{ c.title }}</b><small>{{ c.fixerName }}・報酬 {{ fmt(c.reward) }}</small></div>
          <ReasonButton sm :reason="c.block" @go="ui.openRoot('fixer', { fixerId: c.fixer })">接</ReasonButton>
        </article>
      </section>
      <section>
        <p class="h">線索<span class="n">{{ leadPosts.length }}</span></p>
        <p v-if="!leadPosts.length" class="empty-note" data-board-empty="lead">牆報板上現在沒有沒讀過的線索。</p>
        <article v-for="l in leadPosts" :key="l.id" class="post" data-board-post="lead" :data-lead="l.id">
          <span class="kind l">線索</span>
          <div class="txt"><b>{{ l.hint }}</b></div>
          <ReasonButton sm :reason="null" data-board-read @go="read(l.id)">讀</ReasonButton>
        </article>
      </section>
    </div>
  </Dialog>
</template>

<style scoped>
.board { display: grid; gap: var(--space-4); }
.h .n { margin-left: var(--space-3); color: var(--ink-3); font-weight: 800; }
.post { display: grid; grid-template-columns: auto 1fr auto; gap: var(--space-4); align-items: center; padding: var(--space-4); background: var(--bg-2); border-radius: 10px; margin-bottom: var(--space-3); }
.txt { display: grid; min-width: 0; }
.txt small { color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.5; }
.kind { font-size: var(--fs-tiny); font-weight: 900; padding: var(--space-1) var(--space-3); border-radius: 5px; color: var(--on-a); }
.kind.q { background: var(--ap); }
.kind.c { background: var(--b); }
.kind.e { background: var(--warn); }
.kind.l { background: var(--ram); }
@media (max-width: 720px) { .post { grid-template-columns: 1fr auto; } .kind { grid-column: 1 / -1; justify-self: start; } }
</style>
