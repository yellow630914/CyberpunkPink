// 白箱 S6：假的 Web Audio（只有 ui/src/audio/webBackend.ts 用到的那些）與假的 IndexedDB。時間由測試推。
type Ev = [what: string, value: number, at: number]
export class FakeParam {
  value = 1
  events: Ev[] = []
  setValueAtTime(v: number, t: number): void { this.events.push(['set', v, t]); this.value = v }
  linearRampToValueAtTime(v: number, t: number): void { this.events.push(['ramp', v, t]) }
  exponentialRampToValueAtTime(v: number, t: number): void { if (!(v > 0)) throw new RangeError('exponential ramp to 0'); this.events.push(['exp', v, t]) }
  cancelScheduledValues(t: number): void { this.events.push(['cancel', 0, t]) }
}
export class FakeNode {
  out: FakeNode[] = []
  gain = new FakeParam()
  frequency = new FakeParam()
  type = ''
  buffer: unknown = null
  loop = false
  loopStart = 0
  loopEnd = 0
  started: number[] = []
  stopped: number[] = []
  private ended: Array<() => void> = []
  constructor(readonly kind: string) {}
  connect(n: FakeNode): void { this.out.push(n) }
  disconnect(): void { this.out = [] }
  start(t = 0): void { this.started.push(t) }
  /** 沒有開始就停會丟錯，和瀏覽器一樣 */
  stop(t = 0): void { if (this.started.length === 0) throw new Error('InvalidStateError'); this.stopped.push(t) }
  addEventListener(name: string, fn: () => void): void { if (name === 'ended') this.ended.push(fn) }
  end(): void { for (const f of this.ended) f() }
}
/**
 * 假的 AudioContext。allowed 是「瀏覽器准不准出聲」（自動播放的規定）：不准的時候 resume 一直等，不成功也不失敗，和 Chrome 一樣。
 */
export class FakeAudioContext {
  static made: FakeAudioContext[] = []
  static allowed = true
  /** 解碼時丟錯（不是聲音的檔、不支援的格式） */
  static decodeFails = false
  state: 'suspended' | 'running' = 'suspended'
  currentTime = 0
  sampleRate = 8000
  destination = new FakeNode('destination')
  nodes: FakeNode[] = []
  log: string[] = []
  constructor() { FakeAudioContext.made.push(this) }
  private mk(kind: string): FakeNode { const n = new FakeNode(kind); this.nodes.push(n); return n }
  createGain(): FakeNode { return this.mk('gain') }
  createBufferSource(): FakeNode { return this.mk('source') }
  createOscillator(): FakeNode { return this.mk('osc') }
  createBiquadFilter(): FakeNode { return this.mk('filter') }
  createBuffer(ch: number, len: number): unknown { const d = new Float32Array(len); return { length: len, numberOfChannels: ch, getChannelData: () => d } }
  resume(): Promise<void> {
    this.log.push('resume')
    if (!FakeAudioContext.allowed) return new Promise(() => undefined)
    this.state = 'running'
    return Promise.resolve()
  }
  suspend(): Promise<void> { this.log.push('suspend'); this.state = 'suspended'; return Promise.resolve() }
  decodeAudioData(b: ArrayBuffer): Promise<unknown> {
    if (FakeAudioContext.decodeFails) return Promise.reject(new DOMException('Unable to decode audio data', 'EncodingError'))
    return Promise.resolve({ length: b.byteLength, numberOfChannels: 2 })
  }
  of(kind: string): FakeNode[] { return this.nodes.filter((n) => n.kind === kind) }
}
export function resetAudio(): void { FakeAudioContext.made = []; FakeAudioContext.allowed = true; FakeAudioContext.decodeFails = false }

/**
 * 假的 IndexedDB：一個物件庫（或幾個），鍵是 keyPath 或另外給的。可以弄壞：
 * - openFails：打開時失敗幾次；blocked：打開時被別的分頁擋住
 * - commitFails：請求成功、交易最後才失敗幾次（空間滿了時瀏覽器常常這樣）
 * - closed：現在這條連線被瀏覽器關掉（再開一次就好）
 */
export function fakeIdb() {
  const data = new Map<string, Map<string, unknown>>()
  const keyPath = new Map<string, string | undefined>()
  const s = { openFails: 0, blocked: 0, commitFails: 0, opens: 0, version: 0, conn: null as null | { closed: boolean }, data }
  const later = (fn: () => void): void => { queueMicrotask(fn) }
  function dbOf() {
    const conn = { closed: false }
    s.conn = conn
    return {
      objectStoreNames: { contains: (n: string) => data.has(n) },
      createObjectStore(n: string, o?: { keyPath?: string }) { data.set(n, new Map()); keyPath.set(n, o?.keyPath) },
      transaction(names: string | string[], mode = 'readonly') {
        if (conn.closed) throw new DOMException('The database connection is closing.', 'InvalidStateError')
        void names
        const tx: Record<string, unknown> = { error: null, oncomplete: null, onerror: null, onabort: null }
        const undo: Array<() => void> = []
        const call = (k: string): void => { (tx[k] as null | (() => void))?.() }
        const finish = (): void => {
          if (mode !== 'readonly' && s.commitFails > 0) {
            s.commitFails--
            for (const u of undo) u()
            tx.error = new DOMException('The quota has been exceeded.', 'QuotaExceededError')
            call('onabort')
          } else call('oncomplete')
        }
        let open = 0
        const req = (run: () => unknown): Record<string, unknown> => {
          const r: Record<string, unknown> = { result: undefined, error: null, onsuccess: null, onerror: null }
          open++
          later(() => { r.result = run(); (r.onsuccess as null | (() => void))?.(); open--; later(() => later(() => { if (open === 0) finish() })) })
          return r
        }
        tx.objectStore = (n: string) => {
          const m = data.get(n)!
          const keep = (k: string): void => { const had = m.has(k); const old = m.get(k); undo.push(() => { if (had) m.set(k, old); else m.delete(k) }) }
          return {
            put: (v: Record<string, unknown>, key?: string) => req(() => { const k = key ?? String(v[keyPath.get(n)!]); keep(k); m.set(k, v); return k }),
            get: (k: string) => req(() => m.get(k)),
            getAll: () => req(() => [...m.values()]),
            delete: (k: string) => req(() => { keep(k); m.delete(k); return undefined }),
          }
        }
        return tx
      },
    }
  }
  const factory = {
    open() {
      s.opens++
      const r: Record<string, unknown> = { result: undefined, error: null }
      const call = (k: string): void => { (r[k] as undefined | (() => void))?.() }
      later(() => {
        if (s.blocked > 0) { s.blocked--; call('onblocked'); return }
        if (s.openFails > 0) { s.openFails--; r.error = new DOMException('Internal error opening backing store', 'UnknownError'); call('onerror'); return }
        r.result = dbOf()
        if (s.version === 0) { s.version = 1; call('onupgradeneeded') }
        call('onsuccess')
      })
      return r
    },
  }
  return { ...s, state: s, factory: factory as unknown as IDBFactory }
}
