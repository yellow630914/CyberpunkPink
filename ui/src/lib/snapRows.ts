import type { SnapshotSlot } from '@engine/src/core'
import type { useEngine } from '../stores/engine'

/**
 * 存檔視窗的「委託副本的快照」分頁：引擎留著的快照（state.snapshots）一份一列。
 * 能不能用、原因都是引擎給的；按下去走引擎現有的撤退、回到階段開始、重來，這裡不自己換狀態。
 */
type Engine = ReturnType<typeof useEngine>
export interface SnapRow {
  id: string
  kind: '入口' | '階段' | '戰鬥' | '輿論戰'
  label: string
  action: string
  reason: string | null
  /** 做；做不成回原因，成功回 null */
  run: () => Promise<string | null> | string | null
}

export function snapRows(e: Engine): SnapRow[] {
  const latest = new Map<string, SnapshotSlot>()
  for (const s of e.state.snapshots) latest.set(s.kind, s)
  const flow = e.pendingDefeat ? e.defeatFlow.view() : null
  const war = e.opinion.view()
  const lost = war.active ? war.choice : null
  const choiceOf = (id: 'retry' | 'stage'): string | null => { const c = flow?.choices.find((x) => x.id === id); return c ? c.why : '現在沒有在等戰敗的選擇。' }
  const act = async (p: Promise<{ status: string; reason?: string }>): Promise<string | null> => { const r = await p; return r.status === 'applied' ? null : r.reason ?? '現在做不了。' }
  const row = (kind: string, make: (s: SnapshotSlot) => Omit<SnapRow, 'id' | 'label'>): SnapRow[] => { const s = latest.get(kind); return s ? [{ id: s.id, label: s.label, ...make(s) }] : [] }
  return [
    ...row('battle', () => ({ kind: '戰鬥', action: '重來這場戰鬥', reason: e.inBattle ? (e.live.view().on ? '直播中不能重新開始' : null) : choiceOf('retry'), run: () => e.retryBattle() })),
    // 輿論戰打完之後快照還留著：沒有在打、也沒有在等選擇時不列
    ...(war.active || flow?.entry ? row('opinion', () => ({ kind: '輿論戰', action: '重來這一場', reason: flow ? choiceOf('retry') : lost ? lost.retry : '這一場還沒有分出勝負。', run: () => (flow ? e.retryBattle() : act(e.opinion.retry())) })) : []),
    ...row('stage', () => ({ kind: '階段', action: '回到這個階段開始時', reason: !flow && lost ? lost.back : choiceOf('stage'), run: () => (!flow && lost ? act(e.opinion.back()) : e.rewindToStage()) })),
    ...row('entry', () => ({ kind: '入口', action: '撤退', reason: e.commission.view()?.retreat.reason ?? null, run: () => act(e.commission.retreat()) })),
  ]
}
