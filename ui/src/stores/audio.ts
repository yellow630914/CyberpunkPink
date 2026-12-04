import { defineStore } from 'pinia'
import { reactive, ref, shallowRef, watch } from 'vue'
import type { AudioAsset, AudioGroup } from '@engine/src'
import { router } from '../router'
import { useEngine } from './engine'
import { createAudioPlayer, type AudioPlayer, type AudioSettings } from '../audio/player'
import { webBackend } from '../audio/webBackend'
import { audioUrls } from '../audio/urls'
import { loadAudioSettings, saveAudioSettings } from '../audio/settings'
import { defaultOverrides, type StoredSound } from '../audio/overrides'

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
  const player = shallowRef<AudioPlayer>(createAudioPlayer({
    backend: hasDom ? webBackend() : nullBackend(),
    manifest: engine.audio.manifest(),
    resolve: (slot: string, asset: AudioAsset | null) => audioUrls(slot, asset, urls, BASE),
    settings: { volumes: { ...settings.volumes }, muted: settings.muted },
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    onWarn: (slot, msg) => { warnings.value = [...warnings.value, { slot, msg, at: Date.now() }].slice(-LOG_MAX) },
  }))

  const isTitle = (): boolean => router.currentRoute.value.path === '/title'
  const refreshMusic = (): void => { void player.value.music(engine.audio.music({ title: isTitle() })) }
  const refreshManifest = (): void => { player.value.setManifest(engine.audio.manifest()) }

  function setSettings(s: AudioSettings): void {
    settings.volumes = { ...s.volumes }
    settings.muted = s.muted
    if (hasDom) saveAudioSettings(localStorage, s)
    player.value.setSettings({ volumes: { ...s.volumes }, muted: s.muted })
  }

  /** 讀出換過的槽，每一槽做一個 blob 網址 */
  async function loadOverrides(): Promise<void> {
    try {
      const rows = await overrides.list()
      for (const u of urls.values()) URL.revokeObjectURL(u)
      urls.clear()
      for (const r of rows) {
        const blob = await overrides.get(r.slot)
        if (blob) urls.set(r.slot, URL.createObjectURL(blob))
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
  async function removeOverride(slot: string): Promise<void> {
    await overrides.remove(slot)
    await loadOverrides()
  }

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
    const unlock = (): void => {
      if (unlocked.value) return
      unlocked.value = true
      void player.value.unlock().then(preloadFor)
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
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
    settings, setSettings, overrides, overrideRows, setOverride, removeOverride, loadOverrides, log, warnings, unlocked,
    /** 介面音（按鈕等；第 48 張接） */
    ui: (slot: string): Promise<void> => player.value.ui(slot),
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
