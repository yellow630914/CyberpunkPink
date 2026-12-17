<script setup lang="ts">
import { tidyTitle } from '../../lib/displayName'
import { hintShown } from '../../lib/hoursShown'
import { computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import type { QuestLogEntry } from '@engine/src/features/quest'
import { useEngine } from '../../stores/engine'
import { useUi } from '../../stores/ui'
import { markerOfOpen } from '../../lib/questNext'
import { journalSections } from '../../lib/questView'
import { withoutAdultMark } from '../../lib/adultMark'
import Hint from '../Hint.vue'
import ReasonButton from '../ReasonButton.vue'

/**
 * 任務日誌（備忘錄的「任務」頁籤；UI 3.1、SERIES 第 8 節）：依線分組，每組分進行中、已完成、已停住三段。
 * 開著的任務點寫名字、地名、還要帶的隊友與期限（引擎說緊了才標紅）；做完的寫選了哪一項；失效的進度放最下面。
 * 只顯示引擎給的字：沒有旗標、計數器，也不列還沒開著的任務點。
 */
const eng = useEngine()
const ui = useUi()
const router = useRouter()
const groups = computed(() => eng.quest.log())
const orphans = computed(() => eng.quest.orphans())
/** 「現在不管」放著的開頭（引擎的 skippedIntros）：隨時可以再拿出來（0i8；以前選了之後就找不回來） */
const skipped = computed(() => eng.quest.skipped())
async function reopen(id: string): Promise<void> {
  const r = await eng.quest.reopen(id)
  if (r.status === 'refused') ui.toast(r.reason ?? '現在開不了。', 'warn')
}
/** 紅點與「看過」都是引擎的（new、動作 quest.seen；存進存檔，讀檔後還在） */
const isNew = (q: QuestLogEntry): boolean => q.new
const see = (q: QuestLogEntry): void => { if (q.new) void eng.quest.see(q.id) }
/** 離開這一頁（切頁籤、關掉備忘錄）算看過了 */
function seeAll() { for (const g of eng.quest.log()) for (const q of g.quests) see(q) }
onBeforeUnmount(seeAll)
defineExpose({ seeAll })
/** 點一個開著、有寫在哪的任務點：關掉備忘錄，回主畫面帶路（在這一塊走過去、在別的街區走向出口、「回家」走向家；0hi） */
async function guide(q: QuestLogEntry, n: GuideNode): Promise<void> {
  const m = markerOfOpen(q, n)
  if (!m) return
  // 「看過」是一個還在跑的動作（0ih：第一次點「帶我去」時它還沒結束，走路被「正在判定」擋下）：先等所有還沒看過的做完，再關掉備忘錄、帶路
  for (const g of eng.quest.log()) for (const x of g.quests) if (x.new) await eng.quest.see(x.id)
  ui.requestGuide(m)
  if (router.currentRoute.value.path !== '/') void router.push('/')
}
type GuideNode = Pick<QuestLogEntry['open'][number], 'node' | 'title' | 'where'> & { waiting?: string | undefined; deadline?: QuestLogEntry['open'][number]['deadline'] }
const deadlineText = (d: NonNullable<QuestLogEntry['open'][number]['deadline']>): string =>
  d.kind === 'days' ? (d.remaining_days !== undefined ? `剩 ${d.remaining_days} 天` : '有期限') : `${d.event_name ?? '大事'}期間`
</script>

<template>
  <section class="journal" data-quest-journal>
    <p v-if="!groups.length && !orphans.length && !skipped.length" class="empty-note" data-journal-empty>還沒有任務。和人談談、走進街區、看看牆報板。</p>
    <template v-for="g in groups" :key="g.line">
      <p class="h gh" data-journal-line>{{ g.name }}</p>
      <template v-for="sec in journalSections(g)" :key="sec.section">
        <p class="sec" :data-journal-section="sec.section">{{ sec.name }}</p>
        <article v-for="q in sec.quests" :key="q.id" class="qcard" :class="sec.section" role="button" tabindex="0" data-journal-quest :data-quest="q.id" @click="see(q)" @keydown.enter.prevent="see(q)" @keydown.space.prevent="see(q)">
          <header>
            <b>{{ tidyTitle(q.title) }}</b>
            <i v-if="isNew(q)" class="dot" data-journal-new role="img" aria-label="有新的進度" />
            <span v-if="q.ending" class="tag">{{ q.ending.title }}</span>
            <span v-else-if="q.why" class="tag warn">{{ q.why }}</span>
          </header>
          <p v-if="q.summary" class="sum">{{ q.summary }}</p>
          <ul v-if="q.open.length" class="nodes">
            <li v-for="n in q.open" :key="n.node" data-journal-open>
              <b>{{ n.title }}</b>
              <small v-if="n.where">{{ n.where.name }}</small>
              <small v-if="n.waiting" class="wait" data-journal-waiting>還缺：{{ n.waiting }}</small>
              <small v-if="n.where?.hint" data-journal-hint>{{ hintShown(n.where.hint) }}</small>
              <small v-if="n.allies?.length">要帶：{{ n.allies.map(a => a.name).join('、') }}</small>
              <small v-if="n.deadline" class="dl" :class="{ urgent: n.deadline.urgent }" data-journal-deadline :data-urgent="n.deadline.urgent">{{ deadlineText(n.deadline) }}</small>
              <button v-if="n.where && q.status === 'active'" type="button" class="btn sm" data-journal-guide @click.stop="guide(q, n)">帶我去</button>
            </li>
          </ul>
          <ul v-if="q.next?.length" class="nodes next" data-journal-next-list>
            <li v-for="n in q.next" :key="n.node" data-journal-next>
              <span class="nx">下一步</span><b>{{ n.title }}</b><small v-if="n.where">{{ n.where.name }}</small><small>{{ n.why }}</small>
              <button v-if="n.where && q.status === 'active'" type="button" class="btn sm" data-journal-guide @click.stop="guide(q, { node: n.node, title: n.title, where: n.where, waiting: n.why })">帶我去</button>
            </li>
          </ul>
          <ul v-if="q.done.length" class="nodes done">
            <li v-for="n in q.done" :key="n.node" data-journal-done>
              <span class="ck" aria-hidden="true">✓</span><span>{{ n.title }}</span>
              <small v-if="n.branch" data-journal-branch>選了：{{ withoutAdultMark(n.branch) }}</small>
            </li>
          </ul>
          <ul v-if="q.missed.length" class="nodes missed">
            <li v-for="n in q.missed" :key="n.node" data-journal-missed><span>{{ n.title }}</span><small>{{ n.why }}</small></li>
          </ul>
        </article>
      </template>
    </template>
    <template v-if="skipped.length">
      <p class="h gh" data-journal-skipped>先放著的<Hint>你選過「現在不管」的事。想開的時候按「現在開」，會跳出和當初一樣的開頭。</Hint></p>
      <article v-for="s in skipped" :key="s.quest" class="qcard skipped" data-journal-skip :data-quest="s.quest">
        <header><b>{{ tidyTitle(s.title) }}</b><span v-if="s.block" class="tag warn" data-skip-why>{{ s.block }}</span></header>
        <div><ReasonButton sm :reason="s.block" data-skip-reopen @go="reopen(s.quest)">現在開</ReasonButton></div>
      </article>
    </template>
    <template v-if="orphans.length">
      <p class="h gh">已失效</p>
      <article v-for="(o, i) in orphans" :key="i" class="qcard orphan" data-journal-orphan>
        <header><b>{{ o.node ? `${o.quest}（${o.node}）` : o.quest }}</b><span class="tag warn">已失效</span></header>
        <p class="sum">這份進度在現在的內容裡找不到對應的任務，保留著，不會再推進。</p>
      </article>
    </template>
  </section>
</template>

<style scoped>
.journal { display: grid; gap: var(--space-3); align-content: start; }
.gh { margin: var(--space-4) 0 0; }
.sec { margin: var(--space-3) 0 0; color: var(--ink-3); font: 900 var(--fs-fine) var(--mono); letter-spacing: 2px; }
.qcard { padding: var(--space-4); background: var(--bg-2); border-radius: 10px; cursor: default; display: grid; gap: var(--space-3); }
.qcard.done { opacity: .85; }
.qcard.closed, .qcard.orphan { opacity: .7; }
.qcard header { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.qcard header b { font-size: var(--fs-md); }
.dot { width: 8px; height: 8px; border-radius: 50%; background: var(--danger); flex: none; }
.tag { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); }
.tag.warn { color: var(--warn); }
.sum { margin: 0; color: var(--ink-2); font-size: var(--fs-sm); line-height: 1.6; }
.nodes { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
.nodes li { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-3); font-size: var(--fs-ui); }
.nodes small { color: var(--ink-3); font-size: var(--fs-fine); font-weight: 700; }
.nodes .dl.urgent { color: var(--danger); font-weight: 900; }
.nodes.done li { color: var(--ink-2); }
.nodes.next .nx { font-size: var(--fs-tiny); font-weight: 800; padding: var(--space-1) var(--space-3); border-radius: 5px; background: var(--bg-3); color: var(--ink-2); }
.ck { color: var(--ok); font-weight: 900; }
.nodes.missed li { color: var(--ink-3); text-decoration: line-through; }
.nodes.missed small { text-decoration: none; }
</style>
