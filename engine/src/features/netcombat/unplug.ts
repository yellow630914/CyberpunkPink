// L6 功能 netcombat：沉溺區的戰鬥中拔線（CYBERSPACE 6.7、8.1 節；docs/DECISIONS.md「M7 延後項目的處置」第 6 項；dev/adr/0028 第二節）。
//
// 開戰的人（netrun）在沉溺區的戰鬥寫 origin.ext.net.unplug：{ base, div, cap, fail, blocked? }（格式見 UnplugLink）。有它時拔線要過意志檢定：
//   DC = min(cap, base + floor(max(0, 角色的沉溺 + 這一場累積的沉溺) ÷ div))，和探索中的拔線同一條（netrun 的 unplugDc）；
//   過了照舊 setOut(自己, 'jacked_out')；沒過留在戰鬥裡（行動點照扣），沉溺 +fail（run.gainSink 帶 exact：開戰的人已經夾過單次上限，
//   不再乘這一區的倍率），這一場他不能再拔（暫定；unit.ext.net.unplug_failed）。
//   blocked[角色 id] 是這個人現在不能主動拔線的原因（這一層沒撐住 lock、這一層拔線失敗過了）：拔線灰掉。
// 沒有 unplug 的戰鬥（追蹤度區、沒有開戰的人）照舊：拔線自由、一定成功。

import type { BattleRun, BattleState, BattleUnit, BattleView } from '../../core'
import { isRecord, unitTag } from '../../core'
import { ensureNet } from './model'

/** 開戰的人給的拔線規則（origin.ext.net.unplug）。 */
export interface UnplugLink {
  base: number
  div: number
  cap: number
  /** 沒過時沉溺加多少（已經夾過這一區的單次上限） */
  fail: number
  /** 角色 id → 這個人現在不能主動拔線的原因（給玩家看的完整一句） */
  blocked: Record<string, string>
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** 這一場的拔線規則；沒有（或格式不對）是 null：拔線自由。 */
export function unplugOf(b: Pick<BattleState, 'origin'>): UnplugLink | null {
  const net = b.origin.ext?.net
  const u = isRecord(net) ? net.unplug : undefined
  if (!isRecord(u)) return null
  const base = num(u.base)
  const div = num(u.div)
  const cap = num(u.cap)
  const fail = num(u.fail)
  if (base === null || div === null || div <= 0 || cap === null || fail === null) return null
  const blocked: Record<string, string> = {}
  if (isRecord(u.blocked)) for (const [id, why] of Object.entries(u.blocked)) if (typeof why === 'string' && why.trim()) blocked[id] = why
  return { base, div, cap, fail: Math.max(0, Math.floor(fail)), blocked }
}

/** 這個人現在拔線的 DC（不用檢定是 null）：角色的沉溺加上這一場累積的。 */
export function jackOutDc(view: Pick<BattleView, 'battle' | 'state'>, u: BattleUnit): number | null {
  const link = unplugOf(view.battle)
  if (!link) return null
  const sink = (u.actor ? (view.state.actors[u.actor]?.sink ?? 0) : 0) + u.sink
  return Math.min(link.cap, link.base + Math.floor(Math.max(0, sink) / link.div))
}

/** 這個人現在不能拔線的原因（一條一個）；空的就是可以。 */
export function jackOutBlocks(view: Pick<BattleView, 'battle'>, u: BattleUnit): string[] {
  const link = unplugOf(view.battle)
  if (!link) return []
  const why = u.actor ? link.blocked[u.actor] : undefined
  if (why) return [why]
  if (isRecord(u.ext.net) && u.ext.net.unplug_failed === true) return ['這一場拔線失敗過了，不能再拔。']
  return []
}

/** 拔線一次（行動 net_jack_out 的本體；花費已經扣了）：沉溺區先過檢定，沒過付代價、留在戰鬥裡。 */
export function jackOut(run: BattleRun, u: BattleUnit): void {
  const dc = jackOutDc(run, u)
  if (dc !== null) {
    const link = unplugOf(run.battle)!
    const { ok } = run.save(u, 'resolve', undefined, dc, '拔線', [], ['unplug'])
    if (!ok) {
      ensureNet(u).unplug_failed = true
      const got = link.fail > 0 ? run.gainSink(u, link.fail, { exact: true }) : 0
      run.say(`${unitTag(u)} 想拔線，可是不想走：拔線沒有成功${got > 0 ? `（沉溺 +${got}）` : ''}，這一場不能再拔。`, undefined, { unit: u.id, unplug: 'fail', sink: got }, u)
      return
    }
  }
  if (!run.setOut(u, 'jacked_out')) run.say(`${unitTag(u)} 想拔線，但是被擋下了。`, undefined, { unit: u.id }, u)
}
