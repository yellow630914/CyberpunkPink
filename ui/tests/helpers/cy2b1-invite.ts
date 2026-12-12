// 2B-1：給主角一張簾後館的邀請函（引擎的效果 curtain_invite；誰給邀請函是內容）。
// 取代原本 store 的示意捷徑 e.curtain.invite()：這裡開一個同內容的引擎副本、讀進現在的存檔、解出效果的變更，再由 store 的 commit 提交。
import { FakeProvider, Game, effectCtx } from '@engine/src'
import type { ContentPack, Feature } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import type { useEngine } from '../../src/stores/engine'

/** 成功回傳 null，否則是原因。content、features 要和這局 newGame 的 testContent、testFeatures 一樣 */
export function giveInvite(e: ReturnType<typeof useEngine>, content: ContentPack[], features: Feature[] = [], days?: number): string | null {
  const g = new Game({ features: [...allFeatures(), ...features], content: [CORE_PACK, ...content], fakeProvider: new FakeProvider() })
  const why = g.load(e.save())
  if (why) return why
  const fx = [{ kind: 'curtain_invite', ...(days ? { days } : {}) }]
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc ?? undefined })
  const bad = g.k.effects.validate(fx as never, ctx)
  if (bad.length > 0) return String(bad[0])
  const res = g.k.effects.resolve(fx as never, ctx)
  if (res.errors.length > 0) return String(res.errors[0])
  return e.commit({ summary: '你拿到一張簾後館的邀請函。', action: 'curtain.test_invite', changes: res.changes })
}
