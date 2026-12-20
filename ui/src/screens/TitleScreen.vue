<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Logo from '../components/Logo.vue'
import Hint from '../components/Hint.vue'
import { useGame } from '../stores/game'
import { useEngine } from '../stores/engine'
import { useSaves } from '../stores/saves'
import { useEditor } from '../stores/editor'
import { useSettings } from '../stores/settings'
import { useUi } from '../stores/ui'
import { coverUrl, pickCover } from '../lib/defaultArt'

/**
 * 標題畫面（樣稿 docs/mockups/title.html 的「標題」）：繼續、新遊戲、讀檔、匯入存檔、世界編輯器、設定；右邊是現在這一局。
 * 打開遊戲先到這裡（router.ts 的進場守衛）：沒有進行中的局時，「繼續」讀「最近一局」（0f7），沒有它才讀最新的存檔，都沒有就灰掉，右邊寫「還沒有進行中的局」。
 * 讀檔與設定是疊在標題上的對話框；新遊戲與世界編輯器換全頁。
 */
const router = useRouter()
const g = useGame()
const eng = useEngine()
const sv = useSaves()
const st = useSettings()
const ui = useUi()
/** 存檔數：手動的格子加快速存檔（玩家自己按下去存的）；自動存檔是自動格與「最近一局」（0fd K25：快速存檔原本算在自動裡） */
const nSaves = () => sv.slots.filter(Boolean).length + (sv.quick ? 1 : 0)
const nAuto = () => sv.autos.filter(Boolean).length + (sv.current ? 1 : 0)
/**
 * 首頁背景（0kl）：每次打開從預設圖裡隨機挑一張（橫螢幕：街景與三張橫的主視覺；直螢幕〔寬 < 高〕：三張直的海報；都是不帶標誌的版本）。
 * 亂數只在打開時抽一次；轉動裝置時換成另一組，但抽到的位置不變，畫面不會一直跳。
 */
const roll = Math.random()
const portrait = ref(typeof window !== 'undefined' && window.innerWidth < window.innerHeight)
const onSize = () => { portrait.value = window.innerWidth < window.innerHeight }
const cover = computed(() => coverUrl(portrait.value ? pickCover(0, 1, () => roll) : pickCover(1, 0, () => roll)))
/** 有進行中的局（主角存在）才讀得到 g 與引擎裡這一局的資料 */
const playing = computed(() => eng.hasCharacter)
/**
 * 繼續要讀哪一格（0f7）：先讀「最近一局」（上次在玩的那一局，自動寫的；同一個角色）；
 * 沒有它（舊使用者、清過瀏覽器資料）才退回存檔時間最新的一格（自動、手動、快速）；都沒有是 null。
 */
const newest = computed(() => {
  if (sv.current) return { list: 'current' as const, i: 0, s: sv.current, last: true }
  const all = [
    ...sv.slots.map((s, i) => (s ? { list: 'slots' as const, i, s, last: false } : null)),
    ...sv.autos.map((s, i) => (s ? { list: 'autos' as const, i, s, last: false } : null)),
    sv.quick ? { list: 'quick' as const, i: 0, s: sv.quick, last: false } : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null)
  all.sort((x, y) => (y.s.savedAt ?? '').localeCompare(x.s.savedAt ?? ''))
  return all[0] ?? null
})
const canContinue = computed(() => playing.value || newest.value !== null)
/** 繼續：有進行中的局就回主畫面；沒有就讀最新的存檔（讀不進來顯示引擎的原因） */
async function goOn() {
  if (playing.value) { router.push('/'); return }
  await sv.whenReady // 存檔還在讀（含舊版的搬家）時，繼續要等它
  const n = newest.value
  if (!n) return
  // 0jc：重新整理後第一件事就是繼續：先把瀏覽器裡的玩家世界包讀進來，讀檔才套得回這一局開局用的包
  await useEditor().warm()
  const err = n.list === 'quick' ? sv.quickLoad() : sv.loadFrom(n.list, n.i)
  if (err) { ui.toast(err, 'warn'); return }
  // 0ji：換頁時 App 會 closeAll，世界包對不上的載入報告要等換頁完成再打開才留得住
  await router.push('/')
  await nextTick()
  sv.reopenPackReport()
}
/** Enter 做第一個能用的選項（0ap U1）：能繼續就繼續；沒有局也沒有存檔時繼續是灰的，Enter 改成開新遊戲，ENTER 的提示跟著換位置。沒有對話框開著、焦點不在別的按鈕上時才作用。 */
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Enter' || ui.stack.length) return
  const t = e.target as HTMLElement
  if (t && t.closest('button, input, select, textarea, a')) return
  if (!sv.ready) return // 存檔還在讀：還不知道能不能繼續，先不動
  if (canContinue.value) goOn()
  else router.push('/newgame')
}
onMounted(() => { window.addEventListener('keydown', onKey); window.addEventListener('resize', onSize) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); window.removeEventListener('resize', onSize) })
</script>

<template>
  <div class="title">
    <div class="bg" aria-hidden="true"><img :src="cover" alt="" draggable="false" data-cover><div class="shade" /></div>
    <main class="tm">
      <section class="hero">
        <div class="brand"><Logo /></div>
        <h1>CyberpunkPink</h1>
        <p class="sub">緋　夜　城</p>
        <p class="yr mono">2069 · 自由市</p>
        <nav class="menu" aria-label="標題選單">
          <button type="button" class="mi" :class="{ pri: canContinue }" :aria-disabled="!canContinue ? 'true' : undefined" data-continue @click="canContinue && goOn()">
            <b>繼續</b>
            <small v-if="playing">第 {{ g.day }} 天 {{ g.timeLabel }}・{{ g.districtName }}</small>
            <small v-else-if="newest">{{ newest.last ? '接上次玩的：' : '讀最新的存檔：' }}{{ newest.s.label }}</small>
            <small v-else>還沒有存檔，先開新遊戲</small>
            <kbd v-if="canContinue" data-enter-hint="continue">ENTER</kbd>
          </button>
          <button type="button" class="mi" :class="{ pri: !canContinue }" data-newgame @click="router.push('/newgame')"><b>新遊戲</b><small>選世界與內容篩選，再建角；難度在建角的最後一步</small><kbd v-if="!canContinue" data-enter-hint="newgame">ENTER</kbd></button>
          <button type="button" class="mi" @click="ui.openRoot('saves')"><b>讀檔</b><small>{{ sv.ready ? `${nSaves()} 個存檔、${nAuto()} 個自動存檔` : '讀取存檔中…' }}</small></button>
          <button type="button" class="mi" @click="ui.openRoot('saves', { tab: 'io' })"><b>匯入存檔</b><small>讀一個從別台機器匯出的檔案</small></button>
          <button type="button" class="mi" @click="router.push('/editor')"><b>世界編輯器</b><small>做自己的世界包</small></button>
          <button type="button" class="mi" data-workshop @click="router.push('/workshop')"><b>AI 工坊</b><small>任務、模型與路由、提示詞組</small></button>
          <button type="button" class="mi" @click="ui.openRoot('settings')"><b>設定</b><small>AI 來源、內容篩選與顯示</small></button>
        </nav>
        <p class="notice">本作含成人內容，只供年滿 18 歲的玩家遊玩。<b>遊戲裡所有的角色都是成年人。</b></p>
        <p class="ver mono">v0.1 · 存檔格式 2 · 基本世界 2026-11-20</p>
      </section>
      <aside class="panel cut pad last" data-last>
        <template v-if="playing">
          <p class="h">現在這一局<Hint>這是瀏覽器裡現在這一局。讀檔會換成別的存檔。</Hint></p>
          <p class="place">{{ g.districtName }}</p>
          <h2>{{ eng.pc?.name ?? g.character.name }}</h2>
          <div class="kv"><span>出身</span><b>{{ g.character.origin }}</b></div>
          <div class="kv"><span>時間</span><b>第 {{ g.day }} 天 {{ g.weekday }} {{ g.timeLabel }}</b></div>
          <div class="kv"><span>難度</span><b>{{ st.s.difficulty }}</b></div>
          <div class="go"><button type="button" class="btn pri" @click="goOn">繼續</button></div>
        </template>
        <!-- 還沒讀進來，但有存檔可以接（「繼續」會讀它）：不寫「還沒有進行中的局」（0ip-M：左邊寫「繼續：接上次玩的」，右邊卻說沒有） -->
        <template v-else-if="newest">
          <p class="h" data-last-save>{{ newest.last ? '上次玩的那一局' : '最新的存檔' }}<Hint>還沒讀進來；按「繼續」會讀這一份，接著玩。</Hint></p>
          <p class="place">緋夜城</p>
          <h2>{{ newest.s.label }}</h2>
          <div v-if="newest.s.savedAt" class="kv"><span>存檔時間</span><b>{{ new Date(newest.s.savedAt).toLocaleString('zh-TW', { hour12: false }) }}</b></div>
          <div class="go"><button type="button" class="btn pri" data-last-continue @click="goOn">繼續</button></div>
        </template>
        <template v-else>
          <p class="h">還沒有進行中的局<Hint>開新遊戲建一個角色，或從存檔繼續。</Hint></p>
          <p class="place">緋夜城</p>
          <h2>從這裡開始</h2>
          <div class="go"><button data-sfx="confirm" type="button" class="btn pri" @click="router.push('/newgame')">新遊戲</button></div>
        </template>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.title { min-height: 100vh; min-height: 100dvh; position: relative; overflow: hidden; display: grid; }
.bg { position: absolute; inset: 0; background: radial-gradient(ellipse at 70% 20%, color-mix(in srgb, var(--a) 22%, transparent), transparent 60%), radial-gradient(ellipse at 10% 90%, color-mix(in srgb, var(--b) 25%, transparent), transparent 55%); pointer-events: none; }
.bg img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; display: block; }
/* 暗化：左邊（選單）壓重、整體再壓一層；直螢幕選單疊在圖上，整張壓重一點。底色用主題的 --bg，淺色主題也讀得清楚 */
.bg .shade { position: absolute; inset: 0; background: linear-gradient(to right, color-mix(in srgb, var(--bg) 88%, transparent) 0%, color-mix(in srgb, var(--bg) 62%, transparent) 45%, color-mix(in srgb, var(--bg) 25%, transparent) 100%), linear-gradient(to top, color-mix(in srgb, var(--bg) 70%, transparent), transparent 40%); }
@media (max-width: 900px), (max-aspect-ratio: 1/1) { .bg .shade { background: linear-gradient(to bottom, color-mix(in srgb, var(--bg) 32%, transparent) 0%, color-mix(in srgb, var(--bg) 62%, transparent) 45%, color-mix(in srgb, var(--bg) 86%, transparent) 100%); } }
/* 選單貼左（首頁圖把左邊空給選單）、這一局的進度貼右；不限最寬，大螢幕不會把選單推到圖中間 */
.tm { position: relative; display: grid; grid-template-columns: minmax(0, 520px) 340px; justify-content: space-between; gap: var(--space-7); align-items: center; padding: clamp(12px, 3vh, 48px) clamp(16px, 5vw, 96px); width: 100%; }
.brand { display: flex; gap: var(--space-4); align-items: center; font-weight: 900; letter-spacing: 3px; color: var(--ink-2); }
/* 標題不拆行（CyberpunkPink 是一個字）：字級跟著欄寬與螢幕高度縮 */
h1 { font-size: clamp(30px, min(4.6vw, 7vh), 64px); margin: var(--space-3) 0 0; letter-spacing: 2px; white-space: nowrap; color: var(--ink); text-shadow: 0 0 24px color-mix(in srgb, var(--a) 60%, transparent); }
.sub { font-size: clamp(18px, min(2.4vw, 3.4vh), 28px); font-weight: 800; letter-spacing: 8px; color: var(--ink-2); margin: var(--space-2) 0 0; }
.yr { color: var(--a-hi); margin: var(--space-1) 0 var(--space-4); letter-spacing: 4px; }
/* 選單收緊一點：1080（含 150% 縮放的 720 高）不用捲動 */
.menu { display: grid; gap: var(--space-2); max-width: 480px; }
.mi { display: grid; grid-template-columns: 1fr auto; text-align: left; padding: var(--space-2) var(--space-4); background: var(--bg-1); border: 0; color: var(--ink); cursor: pointer; box-shadow: inset 0 0 0 2px var(--line); clip-path: polygon(0 0, calc(100% - 10px) 0, 100% 10px, 100% 100%, 10px 100%, 0 calc(100% - 10px)); }
.mi b { font-size: var(--fs-md); }
.mi small { grid-column: 1; color: var(--ink-3); font-size: var(--fs-sm); }
.mi kbd { grid-row: 1 / span 2; grid-column: 2; align-self: center; font: 800 var(--fs-tiny) var(--mono); color: var(--ink-3); }
.mi:hover, .mi:focus-visible { box-shadow: inset 0 0 0 2px var(--a); }
.mi:disabled { opacity: 0.5; cursor: not-allowed; }
.mi.pri { background: var(--a); color: #fff; box-shadow: none; }
.mi.pri small, .mi.pri kbd { color: #ffe3ef; }
.notice { font-size: var(--fs-sm); color: var(--ink-3); margin-top: var(--space-4); max-width: 480px; }
.notice b { color: var(--ink-2); }
.ver { font-size: var(--fs-fine); color: var(--ink-3); }
.last h2 { margin: 0 0 var(--space-3); font-size: var(--fs-page); }
.place { margin: 0; color: var(--a-hi); font-weight: 800; font-size: var(--fs-sm); letter-spacing: 2px; }
@media (max-width: 900px) { .tm { grid-template-columns: 1fr; padding: var(--space-7) var(--space-5); } }
</style>
