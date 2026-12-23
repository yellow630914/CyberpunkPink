import type { AudioAsset, AudioChannel, AudioCue, AudioGroup, AudioManifest, MusicPick } from '@engine/src'

/**
 * 播放層的邏輯（M7-audio-player；docs/art/AUDIO.md 第 3、4 節）。
 * 只管「放哪一槽、放多大聲、什麼時候停」：哪一拍放哪一槽、候選的順序是引擎的（Game.audio），這裡一條規則也不寫。
 * 不碰瀏覽器 API：後端、時鐘、網址都由外面給。
 */

/** 切到背景時靜音（Q43）的預設。M7-plan 9.8 AF 選 (b)：做成設定裡的勾選（預設開）；開關的值存在 audio/settings.ts 的獨立鍵，由 setMuteInBackground 交給這裡。 */
export const MUTE_IN_BACKGROUND = true

/** 後端解碼好的一段；bytes 是快取算大小用的 */
export interface AudioClip { readonly bytes: number }
/** 一個正在響的聲音 */
export interface AudioVoice { stop(fadeMs: number): void; readonly done: boolean }
export type AudioLoopSpec = boolean | { start: number; end?: number }

export interface AudioBackend {
  /** 第一次互動時（瀏覽器的 AudioContext.resume）；瀏覽器還不准出聲時可能一直不完成 */
  unlock(): Promise<void>
  /** 聲音現在真的在跑嗎；沒有這個函式的後端當作 unlock 完成就是在跑 */
  running?(): boolean
  /** 讀一個網址並解碼；讀不到或解碼失敗丟錯 */
  load(url: string): Promise<AudioClip>
  /** gain 是播放層算好的（素材 × 頻道 × 總）；fadeInMs 是淡入 */
  play(clip: AudioClip, o: { channel: AudioChannel; gain: number; loop: AudioLoopSpec; fadeInMs: number }): AudioVoice
  /** 合成音（名字是 synth: 後面那一段） */
  synth(preset: string, o: { channel: AudioChannel; gain: number }): AudioVoice
  setGain(voice: AudioVoice, gain: number): void
  suspend(): void
  resume(): void
  /** 播放層把這一段從快取丟掉 */
  release(clip: AudioClip): void
}

export interface AudioSettings {
  volumes: { master: number; bgm: number; sfx: number; ui: number; amb: number }
  muted: boolean
}

export interface AudioPlayerOptions {
  backend: AudioBackend
  manifest: AudioManifest
  /** 一槽要試的網址（照順序）；同步。app 裡用 audioUrls 加上玩家換的檔 */
  resolve(slot: string, asset: AudioAsset | null): string[]
  settings: AudioSettings
  /** 現在的毫秒（冷卻用） */
  now(): number
  /** 讀不到、解碼失敗、音樂槽寫了合成音時（不丟錯） */
  onWarn?(slot: string, msg: string): void
  /** 切到背景時靜音的初始值；沒給用 MUTE_IN_BACKGROUND（之後由 setMuteInBackground 改） */
  muteInBackground?: boolean
}

export interface AudioPlayer {
  cues(list: readonly AudioCue[]): Promise<void>
  ui(slot: string): Promise<void>
  music(pick: MusicPick): Promise<void>
  /** ready 在聲音真的開了的當下叫（不等音樂載完）；沒開成不叫，下一次互動再叫 unlock */
  unlock(ready?: () => void): Promise<void>
  setVisible(visible: boolean): void
  /** 切到背景時要不要靜音；人已經在背景時立刻 suspend／resume */
  setMuteInBackground(on: boolean): void
  setSettings(s: AudioSettings): void
  setManifest(m: AudioManifest): void
  preload(group: AudioGroup): Promise<void>
  playing(): { bgm: string | null; amb: string | null; voices: number }
}

interface Track { slot: string; sig: string; voice: AudioVoice; gain: number; url: string | null }
interface Sfx { voice: AudioVoice; url: string | null }

export function createAudioPlayer(o: AudioPlayerOptions): AudioPlayer {
  const b = o.backend
  let muteHidden = o.muteInBackground ?? MUTE_IN_BACKGROUND
  let manifest = o.manifest
  let slotMap = new Map(manifest.slots.map((s) => [s.id, s]))
  let settings = o.settings
  let unlocked = false
  let visible = true
  let lastPick: MusicPick | null = null
  const tracks: { bgm: Track | null; amb: Track | null } = { bgm: null, amb: null }
  let sfx: Sfx[] = []
  const lastAt = new Map<string, number>()
  const cache = new Map<string, AudioClip>()
  const loading = new Map<string, Promise<AudioClip>>()
  /** 換音樂的第幾次；只有最新的一次算數 */
  let musicSeq = 0

  const warn = (slot: string, msg: string): void => o.onWarn?.(slot, msg)
  const gainOf = (ch: AudioChannel, g: number): number => (settings.muted ? 0 : g * settings.volumes[ch] * settings.volumes.master)
  const silent = (): boolean => !unlocked || (muteHidden && !visible) || settings.muted

  /** 讀一段（先看快取；最近用過的在後面）；超過上限丟最久沒用的，正在放的不丟 */
  function get(url: string): Promise<AudioClip> {
    const hit = cache.get(url)
    if (hit) { cache.delete(url); cache.set(url, hit); return Promise.resolve(hit) }
    // 同一個網址還在載入中就等同一份
    let p = loading.get(url)
    if (!p) {
      p = load(url)
      loading.set(url, p)
      const done = (): void => { loading.delete(url) }
      void p.then(done, done)
    }
    return p
  }
  async function load(url: string): Promise<AudioClip> {
    const clip = await b.load(url)
    cache.set(url, clip)
    const cap = manifest.rule.decode_cache_mb * 1024 * 1024
    let total = 0
    for (const c of cache.values()) total += c.bytes
    sfx = sfx.filter((x) => !x.voice.done)
    const busy = new Set<string>([url])
    for (const u of [tracks.bgm?.url, tracks.amb?.url, ...sfx.map((x) => x.url)]) if (u) busy.add(u)
    for (const [u, c] of [...cache]) {
      if (total <= cap) break
      if (busy.has(u)) continue
      cache.delete(u); b.release(c); total -= c.bytes
    }
    return clip
  }

  /** 一槽照網址一個一個試；全部沒有回 null。音量在開始放的那一刻才算（載入途中按靜音、調音量照新的）；stale 是「這一次已經不算數了」 */
  async function sound(slot: string, ch: AudioChannel, gain: () => number, loop: AudioLoopSpec, fadeInMs: number, stale: () => boolean = () => false): Promise<{ voice: AudioVoice; url: string | null } | null> {
    const asset = slotMap.get(slot)?.asset ?? null
    for (const url of o.resolve(slot, asset)) {
      if (url.startsWith('synth:')) {
        if (ch === 'bgm' || ch === 'amb') { warn(slot, '音樂與環境音不放合成音。'); continue }
        try { return { voice: b.synth(url.slice('synth:'.length), { channel: ch, gain: gain() }), url: null } } catch (e) { warn(slot, String(e)); continue }
      }
      try {
        const clip = await get(url)
        if (stale()) return null
        return { voice: b.play(clip, { channel: ch, gain: gain(), loop, fadeInMs }), url }
      } catch (e) { warn(slot, `${url}：${e instanceof Error ? e.message : String(e)}`) }
      if (stale()) return null
    }
    return null
  }

  async function fx(slot: string, ch: AudioChannel, g: number, cooldown: number): Promise<void> {
    const now = o.now()
    const last = lastAt.get(slot)
    if (cooldown > 0 && last !== undefined && now - last < cooldown) return
    const v = await sound(slot, ch, () => gainOf(ch, g), false, 0)
    if (!v) return
    lastAt.set(slot, now)
    sfx = sfx.filter((x) => !x.voice.done)
    sfx.push(v)
    const max = manifest.rule.max_voices
    for (let i = 0; sfx.length - i > max; i++) sfx[i]!.voice.stop(0)
    sfx = sfx.filter((x) => !x.voice.done)
  }

  async function pickTrack(kind: 'bgm' | 'amb', list: readonly string[], fade: number, stale: () => boolean): Promise<void> {
    for (const slot of list) {
      const asset = slotMap.get(slot)?.asset ?? null
      const urls = o.resolve(slot, asset)
      if (urls.length === 0) continue
      const cur = tracks[kind]
      const sig = JSON.stringify(urls)
      if (cur && !cur.voice.done && cur.slot === slot && cur.sig === sig) return
      const ms = asset?.fade_ms ?? fade
      const gain = asset?.gain ?? 1
      const v = await sound(slot, kind, () => gainOf(kind, gain), asset?.loop ?? true, ms, stale)
      if (stale()) return
      if (!v) continue
      tracks[kind]?.voice.stop(ms)
      tracks[kind] = { slot, sig, voice: v.voice, gain, url: v.url }
      return
    }
    tracks[kind]?.voice.stop(fade)
    tracks[kind] = null
  }

  const music = (p: MusicPick): Promise<void> => {
    lastPick = p
    if (!unlocked) return Promise.resolve()
    // 最新的一次算數：前一次還在載入的（網址一直不回的也是）載完就丟，不排隊等它，也不會兩次同時挑到同一槽而響兩份
    const seq = ++musicSeq
    const stale = (): boolean => seq !== musicSeq
    return Promise.all([pickTrack('bgm', p.bgm, p.fade_ms, stale), pickTrack('amb', p.amb, p.fade_ms, stale)]).then(() => undefined)
  }

  return {
    async cues(list) { if (silent()) return; for (const c of list) await fx(c.slot, c.channel, c.gain, c.cooldown_ms ?? 0) },
    async ui(slot) { if (silent()) return; await fx(slot, 'ui', slotMap.get(slot)?.asset?.gain ?? 1, slotMap.get(slot)?.asset?.cooldown_ms ?? 0) },
    music,
    async unlock(ready) {
      await b.unlock()
      if (b.running && !b.running()) return
      unlocked = true
      ready?.()
      if (lastPick) await music(lastPick)
    },
    setVisible(v) { visible = v; if (!muteHidden) return; if (v) b.resume(); else b.suspend() },
    setMuteInBackground(on) { if (on === muteHidden) return; muteHidden = on; if (visible) return; if (on) b.suspend(); else b.resume() },
    setSettings(s) { settings = s; for (const k of ['bgm', 'amb'] as const) { const t = tracks[k]; if (t) b.setGain(t.voice, gainOf(k, t.gain)) } },
    setManifest(m) { manifest = m; slotMap = new Map(m.slots.map((s) => [s.id, s])) },
    async preload(group) {
      for (const slot of manifest.groups[group] ?? []) {
        for (const url of o.resolve(slot, slotMap.get(slot)?.asset ?? null)) {
          if (url.startsWith('synth:')) break
          try { await get(url); break } catch (e) { warn(slot, `${url}：${e instanceof Error ? e.message : String(e)}`) }
        }
      }
    },
    playing() { return { bgm: tracks.bgm?.slot ?? null, amb: tracks.amb?.slot ?? null, voices: sfx.filter((x) => !x.voice.done).length } },
  }
}
