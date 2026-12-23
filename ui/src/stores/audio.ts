import { defineStore } from 'pinia'
import { reactive, ref, shallowRef, watch } from 'vue'
import type { AudioAsset, AudioGroup, AudioManifest } from '@engine/src'
import { router } from '../router'
import { useEngine } from './engine'
import { createAudioPlayer, type AudioPlayer, type AudioSettings } from '../audio/player'
import { webBackend } from '../audio/webBackend'
import { audioUrls } from '../audio/urls'
import { loadAudioSettings, saveAudioSettings, loadMuteInBackground, saveMuteInBackground } from '../audio/settings'
import { defaultOverrides, isUrlRow, readUrlBlob, urlFile, type StoredSound } from '../audio/overrides'

/**
 * 聲音（M7-audio-player；docs/art/AUDIO.md）：把播放層接上引擎與瀏覽器。
 * 這裡只編排：新提交的報告（engine.feed）交給 engine.audio.cues、狀態或畫面變了問 engine.audio.music、清單換了換清單；
 * 哪一拍放哪一槽、候選的順序都是引擎的，這裡不判斷。設定頁、聲音素材頁、靜音鍵是 M7-audio-ui（第 48 張）。
 * 設定與玩家換的檔存在這台機器的瀏覽器，不進存檔。
 */
export interface AudioLogRow { slot: string; why: string; at: number }
const LOG_MAX = 50
/** 音檔放在 ui/public/audio/（檔不進 repo）；素材的相對路徑接在這後面 */
const BASE = `${import.meta.env.BASE_URL}audio/`
const hasDom = typeof window !== 'undefined' && typeof document !== 'undefined'

export const useAudio = defineStore('audio', () => {
  const engine = useEngine()
  const overrides = defaultOverrides()
  /** 槽 → 玩家換的檔的 blob 網址（resolve 讀它） */
  const urls = new Map<string, string>()
  /** 換過的槽的清單（不含內容；畫面列「聲音素材」用） */
  const overrideRows = ref<StoredSound[]>([])
  const settings = reactive<AudioSettings>(loadAudioSettings(hasDom ? localStorage : memStorage(), engine.audio.manifest().rule))
  /** 最近 50 個提示與原因（聲音紀錄） */
  const log = ref<AudioLogRow[]>([])
  /** 最近 50 則讀不到、解碼失敗的警告 */
  const warnings = ref<Array<{ slot: string; msg: string; at: number }>>([])
  const unlocked = ref(false)
  /** 切到背景時靜音（設定裡的勾選，預設開；M7-audio-ui） */
  const muteInBackground = ref(hasDom ? loadMuteInBackground(localStorage) : true)
  /** 正在試聽的音樂或環境音的槽（音效與介面音一響就完，不記） */
  const previewing = ref<string | null>(null)
  const player = shallowRef<AudioPlayer>(createAudioPlayer({
    backend: hasDom ? webBackend() : nullBackend(),
    manifest: engine.audio.manifest(),
    resolve: (slot: string, asset: AudioAsset | null) => audioUrls(slot, asset, urls, BASE),
    settings: { volumes: { ...settings.volumes }, muted: settings.muted },
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    muteInBackground: muteInBackground.value,
    onWarn: (slot, msg) => { warnings.value = [...warnings.value, { slot, msg, at: Date.now() }].slice(-LOG_MAX) },
  }))

  const isTitle = (): boolean => router.currentRoute.value.path === '/title'
  const refreshMusic = (): void => { void player.value.music(engine.audio.music({ title: isTitle() })) }
  /** 清單只看內容：同一份（engine.audio.manifest 同一個核心問到同一份）就不重設，每次提交都叫也不重建槽的對照表（0df） */
  let manifestSet: AudioManifest | null = null
  const refreshManifest = (): void => { const m = engine.audio.manifest(); if (m === manifestSet) return; manifestSet = m; player.value.setManifest(m) }

  function setSettings(s: AudioSettings): void {
    settings.volumes = { ...s.volumes }
    settings.muted = s.muted
    if (hasDom) saveAudioSettings(localStorage, s)
    player.value.setSettings({ volumes: { ...s.volumes }, muted: s.muted })
  }

  function setMuteInBackground(on: boolean): void {
    muteInBackground.value = on
    if (hasDom) saveMuteInBackground(localStorage, on)
    player.value.setMuteInBackground(on)
  }

  /** 讀出換過的槽，每一槽做一個 blob 網址（換的是網址的那一列：網址直接放進去） */
  async function loadOverrides(): Promise<void> {
    try {
      const rows = await overrides.list()
      for (const u of urls.values()) if (u.startsWith('blob:')) URL.revokeObjectURL(u)
      urls.clear()
      for (const r of rows) {
        // 一槽一槽接住：讀不出來的那一槽照樣列出來（才按得到「還原」），別的槽照樣用
        try {
          const blob = await overrides.get(r.slot)
          if (!blob) continue
          if (isUrlRow(r)) { const u = await readUrlBlob(blob); if (u) urls.set(r.slot, u) } else urls.set(r.slot, URL.createObjectURL(blob))
        } catch { /* 這一槽放原本的聲音 */ }
      }
      overrideRows.value = rows
    } catch { /* 這個瀏覽器存不了：沒有換過的檔 */ }
    refreshMusic()
  }
  /** 把一槽換成自己的檔（合計上限由畫面在呼叫之前用 overrideFits 問） */
  async function setOverride(slot: string, file: { name: string; type: string; data: Blob }): Promise<void> {
    await overrides.put(slot, file)
    await loadOverrides()
  }
  /** 把一槽換成一個網址（不檢查網址指到哪） */
  const setOverrideUrl = (slot: string, url: string): Promise<void> => setOverride(slot, urlFile(url))
  async function removeOverride(slot: string): Promise<void> {
    await overrides.remove(slot)
    await loadOverrides()
  }
  async function removeAllOverrides(): Promise<void> {
    // 做到一半失敗也要重讀：清單和瀏覽器裡剩下的一致
    try { for (const r of overrideRows.value) await overrides.remove(r.slot) }
    finally { await loadOverrides() }
  }

  // ---- 試聽（素材頁）：音效與介面音照一次提示放；音樂與環境音放到按停止，停止後回到引擎挑的 ----
  /** 回 null 是放了；否則是一句原因（靜音中） */
  async function preview(slot: string): Promise<string | null> {
    const view = engine.audio.manifest().slots.find((x) => x.id === slot)
    if (!view) return '沒有這一槽。'
    if (settings.muted) return '現在是全部靜音，先在設定的「聲音」打開。'
    await player.value.unlock()
    const rule = engine.audio.manifest().rule
    if (view.channel === 'bgm' || view.channel === 'amb') {
      previewing.value = slot
      await player.value.music({ bgm: view.channel === 'bgm' ? [slot] : [], amb: view.channel === 'amb' ? [slot] : [], fade_ms: rule.fade_ms })
    } else if (view.channel === 'ui') {
      await player.value.ui(slot)
    } else {
      await player.value.cues([{ slot, channel: view.channel, gain: view.asset?.gain ?? 1, report: 'preview', beat: -1, why: '試聽' }])
    }
    return null
  }
  function stopPreview(): void { if (previewing.value !== null) { previewing.value = null; refreshMusic() } }
  /** 調音量放開之後的範例聲（介面音、音效；音樂與環境音聽現在放的） */
  const sample = (ch: 'master' | 'sfx' | 'ui' | 'bgm' | 'amb'): void => { if (ch === 'sfx') void preview('sfx_hit'); else if (ch === 'master' || ch === 'ui') void preview('ui_click') }
  /** 重新檢查：把全部群組預載一遍，讀不到的進警告 */
  async function check(): Promise<void> {
    warnings.value = []
    await player.value.unlock()
    for (const g of Object.keys(engine.audio.manifest().groups) as AudioGroup[]) await player.value.preload(g)
  }
  const clearLog = (): void => { log.value = [] }
  const clearWarnings = (): void => { warnings.value = [] }

  /** 最近一次解鎖嘗試：聲音真的開了才完成（瀏覽器不准時一直不完成） */
  let opening: Promise<void> | null = null
  const preloaded = new Set<AudioGroup>()
  const preload = (g: AudioGroup): void => { if (unlocked.value && !preloaded.has(g)) { preloaded.add(g); void player.value.preload(g) } }
  function preloadFor(): void {
    preload('title'); preload('ui'); preload('common')
    if (engine.hasCharacter) { preload('city'); preload('place') }
    if (engine.inBattle) preload('battle')
    if (/^\/(netcombat|subnet|outside)/.test(router.currentRoute.value.path)) preload('net')
  }

  if (hasDom) {
    void loadOverrides()
    // 瀏覽器只認某些互動（滑鼠按下、觸控放開、按鍵；觸控的 pointerdown 與 Esc 不算）：都聽，聲音真的開了才停
    const listening = new AbortController()
    const unlock = (): void => {
      opening = new Promise<void>((done) => {
        void player.value.unlock(() => {
          if (!unlocked.value) { unlocked.value = true; listening.abort(); preloadFor() }
          done()
        }).catch(() => undefined)
      })
    }
    for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, unlock, { capture: true, signal: listening.signal })
    document.addEventListener('visibilitychange', () => player.value.setVisible(document.visibilityState === 'visible'))
    // 新提交的報告才放音效（讀檔、回退不放）
    watch(() => engine.feed.seq, () => {
      const cues = engine.audio.cues(engine.feed.reports)
      if (cues.length > 0) log.value = [...log.value, ...cues.map((c) => ({ slot: c.slot, why: c.why, at: Date.now() }))].slice(-LOG_MAX)
      void player.value.cues(cues)
    })
    // 狀態或畫面變了：清單可能換了（讀檔、開新局、換世界包），音樂照引擎的候選重挑
    watch([() => engine.state, () => router.currentRoute.value.path], () => { refreshManifest(); refreshMusic(); preloadFor() }, { immediate: true })
  }

  return {
    settings, setSettings, muteInBackground, setMuteInBackground, previewing, preview, stopPreview, sample, check, clearLog, clearWarnings, setOverrideUrl, removeAllOverrides, overrides, overrideRows, setOverride, removeOverride, loadOverrides, log, warnings, unlocked,
    /** 介面音（按鈕等；App 層集中監聽 lib/uiSound.ts 呼叫；還沒點過頁面時不放） */
    ui: async (slot: string): Promise<void> => {
      if (!opening) return
      // 剛點的那一下可能還在開：等一下下；開不了就不放（不排著，免得之後一次全響）
      if (!unlocked.value) await Promise.race([opening, new Promise((r) => setTimeout(r, 500))])
      if (unlocked.value) await player.value.ui(slot)
    },
    playing: () => player.value.playing(),
    manifest: () => engine.audio.manifest(),
  }
})

/** 沒有瀏覽器時（測試、伺服端）的後端：什麼都不做 */
function nullBackend(): Parameters<typeof createAudioPlayer>[0]['backend'] {
  const voice = { stop(): void { /* */ }, done: true }
  return { unlock: async () => undefined, load: async () => ({ bytes: 0 }), play: () => voice, synth: () => voice, setGain: () => undefined, suspend: () => undefined, resume: () => undefined, release: () => undefined }
}
function memStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  return { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }
}
