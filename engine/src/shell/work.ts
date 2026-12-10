// L7 外殼：背景工作的登記處（0eb；dev/adr/0104）。
//
// 寫正文的路有好幾條（任務鏈套用之後寫正文那一段、開場白、照報告重寫、續寫與重寫、文字槽），各自在背景跑。
// 「都寫完了沒」不再一條一條問：每一條在開始時把自己那一份工作（一個 Promise）登記在這裡，idle() 等到登記的全部結束。
// - 結束是「Promise 落定」：寫好、失敗、被拒、被停掉、逾時都算，idle 不看結果、永遠不丟錯。
// - 等的時候新登記的也等（例：一段寫完又排了下一段）；轉到登記處是空的才回來。
// - 自己記著在跑的東西的來源（文字槽的背景執行，Filler）用 watch 接上：idle 也等它的 idle。
// 新的寫正文路徑只要把那一份工作交給 track（或把來源交給 watch），Game.textsIdle 就會等到它。

/** 自己記著在跑的工作的來源（文字槽、填表的背景執行）：pending 是還在跑的件數，idle 等它們都結束（永遠不丟錯）。 */
export interface WorkSource {
  readonly pending: number
  idle(): Promise<void>
}

export class WorkSet {
  /** 還沒落定的工作（落定時自己拿掉） */
  private jobs = new Set<Promise<void>>()
  private sources: WorkSource[] = []

  /**
   * 登記一份工作：它落定（成功、失敗、被拒、被停掉、逾時）之前 idle 不回來。回傳原本那一個 Promise（呼叫的人照樣等它、照樣收到它的錯）。
   * 傳進來的不是 Promise（寫錯）就當作已經結束。
   */
  track<T>(job: Promise<T>): Promise<T> {
    if (!job || typeof (job as { then?: unknown }).then !== 'function') return job
    const settled: Promise<void> = job.then(
      () => { this.jobs.delete(settled) },
      () => { this.jobs.delete(settled) },
    )
    this.jobs.add(settled)
    return job
  }

  /** 接上一個自己記著在跑的來源（同一個接兩次只算一次）。 */
  watch(source: WorkSource): void {
    if (!this.sources.includes(source)) this.sources.push(source)
  }

  /** 還在跑的件數（登記的工作加上每個來源的 pending）。 */
  get pending(): number {
    let n = this.jobs.size
    for (const s of this.sources) n += s.pending
    return n
  }

  /**
   * 登記的工作與接上的來源都結束了（等的時候新登記的也等）。永遠不丟錯。
   * 每一輪都等真的工作落定，不空轉；保險：一個寫壞的來源（pending 一直不是 0、idle 卻馬上回來）轉滿 IDLE_ROUNDS 輪就回來，不卡死。
   */
  async idle(): Promise<void> {
    for (let i = 0; i < IDLE_ROUNDS && this.pending > 0; i++) {
      await Promise.allSettled([...this.jobs, ...this.sources.map((s) => s.idle())])
    }
  }
}

/** idle 最多等幾輪（一輪是「當時登記的全部落定」；正常只有幾輪：寫完一段又排了下一段才多一輪）。 */
export const IDLE_ROUNDS = 1000
