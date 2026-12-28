// v0.1.8 S4 第 5 項：輿論戰被對手帶走、在戰敗畫面選「回到這個階段開始時」（defeat.stage）時，開戰時帶進牌庫的料各退一次使用次數，
// 和戰敗畫面的「重來這一場」（defeat.retry）、輿論戰自己的「回到這個階段開始」（opinion.back）一樣。真的 media、opinion、defeat、director。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { defeatFeature, defeatOf, retryDefeat, skipDefeat, stageDefeat } from '../../src/features/defeat'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { mediaFeature, readMedia } from '../../src/features/media'
import { opinionFeature, readWar, resolveVisit } from '../../src/features/opinion'
import { METER_CONTENT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

const PACK = {
  id: 's4_opinion',
  content: {
    district: [{ id: 'd_a', name: '甲區' }],
    city_card: ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout', 'city_quiet'].map((id) => ({ id, name: id, effect: { kind: 'none' } })),
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['f_alpha'], people: [], types: ['scandal'] } }],
    pr_opponent: [{ id: 'pr_gang', name: '會抓人的幫派', faction: 'f_beta', strength: 2, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'round > 99' }], once: [{ do: 'visit', when: 'always' }], capture: true }],
    defeat_event: [{ id: 'df_taken', name: '被帶走', kind: 'generic', factions: [], default: true, fails_commission: true, versions: { default: { text: '你醒來的時候人在別的地方。', stages: [{ options: [{ id: 'o1', label: '繼續。' }] }] } } }],
  },
} as unknown as ContentPack

const toy: Feature = {
  id: 's4_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 's4_toy', validate: () => [] })
    for (const [kind, def] of [
      ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }], ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }],
    ] as Array<[string, Rec]>) k.meters.define({ kind, owner: 's4_toy', ...def } as never)
  },
}
const give = (g: G, changes: Change[]) => g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } } as ReportDraft)
const usesOf = (g: G, ref: string): number => readMedia(g.state).footage[ref]!.uses

/** 存階段的快照（stage 是 false 時不存）、帶一件料開戰、被對手帶走，停在戰敗。 */
function taken(stage: boolean): { g: G; ref: string } {
  const { game: g } = makeGame({
    features: [toy, mediaFeature, opinionFeature, defeatFeature, directorFeature, eventRunFeature], content: [METER_CONTENT, PACK], seed: 7,
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' }, rules: { defeatView: 'skippable' } } as unknown as Partial<GameState>,
  })
  give(g, [{ op: 'media.make', footage: { title: '素材', text: '', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_alpha'], people: [] }, uses: 3, made_at: 1, origin: 'own', celebrity: false, self: false, adult: false } } as never])
  const ref = `ft${readMedia(g.state).seq}`
  if (stage) mark(g)
  begin(g, ref)
  return { g, ref }
}
const mark = (g: G) => give(g, [{ op: 'snapshot.take', kind: 'stage', label: '階段開始', replace: true } as Change])
function begin(g: G, ref: string): void {
  g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_gang', bring: [ref] })
  expect(usesOf(g, ref)).toBe(2)
  ;(g.state.ext.opinion as Rec).war.pending = 'visit'
  g.commit(resolveVisit(g.k, g.state))
  expect(readWar(g.state)).toBeNull()
  expect(defeatOf(g.state)?.entry).toMatchObject({ reason: 'opinion_captured', retry: 'opinion' })
}

describe('不變式 5011：輿論戰被帶走之後，戰敗畫面的「回到這個階段開始時」也退回帶進牌庫的料', () => {
  it('有階段快照：回到階段，那件料的次數退回；連做幾次不越退越多', () => {
    const { g, ref } = taken(true)
    for (let i = 0; i < 3; i++) {
      const [r] = g.commit(stageDefeat(g.k, g.state))
      expect(r!.rewind?.kind).toBe('stage')
      expect(usesOf(g, ref)).toBe(3)
      if (i < 2) { mark(g); begin(g, ref) }
    }
  })

  it('戰敗事件先跳過再回到階段一樣退；沒有階段快照（改走重來）與「重來這一場」照舊退', () => {
    const a = taken(true)
    a.g.commit(skipDefeat(a.g.k, a.g.state))
    a.g.commit(stageDefeat(a.g.k, a.g.state))
    expect(usesOf(a.g, a.ref)).toBe(3)
    const b = taken(false)
    b.g.commit(stageDefeat(b.g.k, b.g.state))
    expect(usesOf(b.g, b.ref)).toBe(3)
    const c = taken(true)
    c.g.commit(retryDefeat(c.g.k, c.g.state))
    expect(usesOf(c.g, c.ref)).toBe(3)
  })
})
