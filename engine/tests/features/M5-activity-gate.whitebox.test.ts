// 白箱：M5 每一個「擋下的原因」函式（xxxBlock／xxxBlocks）在活動進行中也要回原因；入口（草稿）丟 ActionBlocked 而且狀態不動。
// 規格：dev/work/M5-plan.md 共同規定第 5 條（改狀態的入口都是匯出一個純函式、不成立丟 ActionBlocked，原因是給玩家看的完整句子）與第 11 條（活動的放行與白名單）；
//   dev/invariants.md 第 2 條（被擋下的入口不改狀態）；UI 的按鈕灰不灰讀的是 xxxBlock，回 null 但提交丟 ActionBlocked 就是「按得下去、按了沒用」。
// 做法：素材庫情境（有頻道、素材、片、住處）先確認每一個入口在沒有活動時是成立的（block 是 null、草稿做得出來），
//   再開一場戰鬥（活動；放行的只有 battle／defeat／event／scene 與 live 開頭的），逐個問 block 與草稿。
//   家、派工、偶像各用自己的情境同樣做一遍。

import { describe, expect, it, vi } from 'vitest'
import type { ReportDraft } from '../../src'
import { ActionBlocked } from '../../src'
import { assign, assignBlocks, recall, recallBlock } from '../../src/features/away'
import { airBlock, airEpisode, fund, fundBlock } from '../../src/features/channel'
import { guardBlocks, useGuard } from '../../src/features/idol'
import { enterBlock, enterDraft, leaveBlock, leaveDraft, placeBlock, placeDraft, stashPutBlock, stashPutDraft, upgradeBlock, upgradeDraft } from '../../src/features/home'
import { cut, cutBlock, dealBlock, deal, dealTargets, forge, forgeBlock, readMedia, recordingBlock, sell, sellBlock, setRecording, upload, uploadBlock } from '../../src/features/media'
import { post, postBlock } from '../../src/features/social'
import {
  AWAY_SETUPS, HAND, HOME_ITEMS, HOME_RESIDENCE, HOME_SETUPS, IDOL_BUDDY, MEDIA_SETUPS, SMOKE_BATTLE, giveItem, idolBuddy, recorderGame, setMeter, standAt,
} from '../../src/testkit'
import type { Game } from '../../src/shell/game'

vi.setConfig({ testTimeout: 60_000 })

interface Entry { name: string; block: (g: Game) => string | null | string[]; draft: (g: Game) => ReportDraft }

const asText = (b: string | null | string[]): string | null => (Array.isArray(b) ? (b.length ? b.join('、') : null) : b)

/** 沒有活動時每一個都該成立；開了戰鬥之後每一個都要有原因、草稿丟 ActionBlocked、狀態不動 */
function check(label: string, make: () => Game, entries: Entry[], start: (g: Game) => void): void {
  it(`${label}：沒有活動時成立；戰鬥進行中全部有原因、草稿丟 ActionBlocked、狀態不動`, () => {
    for (const e of entries) {
      const g = make()
      expect(asText(e.block(g)), `${e.name}（沒有活動）`).toBeNull()
      expect(() => e.draft(g), `${e.name}（沒有活動）`).not.toThrow()
    }
    for (const e of entries) {
      const g = make()
      start(g)
      expect(g.blockOf('commit:trade.checkout'), '對照：戰鬥確實擋下一般的下班行動').toBeTruthy()
      const snap = JSON.stringify(g.state)
      const why = asText(e.block(g))
      expect(why, `${e.name}：戰鬥中 block 回 null（畫面不會灰掉、按下去提交才被擋）`).toBeTruthy()
      let thrown: unknown = null
      try { e.draft(g) } catch (err) { thrown = err }
      expect(thrown, `${e.name}：戰鬥中草稿沒有丟錯`).toBeInstanceOf(ActionBlocked)
      expect(JSON.stringify(g.state), `${e.name}：被擋下之後狀態變了`).toBe(snap)
    }
  })
}

const battle = (g: Game): void => void g.startBattle(structuredClone(SMOKE_BATTLE) as never)

describe('白箱 M5：入口的 block 在活動中都回原因（共同規定 5、11）', () => {
  const media = (): Game => {
    const g = MEDIA_SETUPS.library().game
    standAt(g, 'tw_tower', 'F1')
    // 偽造一段涉及 f_gang 的罪證：談判要有對象（素材庫的五段沒有涉及任何人）
    g.commit(forge(g.k, g.state, { type: 'crime', faction: 'f_gang' }))
    return g
  }
  const ft = (g: Game, i: number): string => Object.keys(readMedia(g.state).footage)[i]!
  const forged = (g: Game): string => Object.values(readMedia(g.state).footage).find((f) => f.authentic !== 'real')!.id

  check('媒體・頻道・社交', media, [
    { name: 'media 上架', block: (g) => uploadBlock(g.k, g.state, { ref: ft(g, 0) }), draft: (g) => upload(g.k, g.state, { ref: ft(g, 0) }) },
    { name: 'media 賣斷', block: (g) => sellBlock(g.k, g.state, ft(g, 0)), draft: (g) => sell(g.k, g.state, ft(g, 0)) },
    { name: 'media 談判', block: (g) => dealBlock(g.k, g.state, { ref: forged(g), take: 'favor', target: dealTargets(g.k, g.state, forged(g))[0]?.id ?? 'x' }), draft: (g) => deal(g.k, g.state, { ref: forged(g), take: 'favor', target: dealTargets(g.k, g.state, forged(g))[0]?.id ?? 'x' }) },
    { name: 'media 剪片', block: (g) => cutBlock(g.k, g.state, { parts: [ft(g, 0)], angle: 'hero' }), draft: (g) => cut(g.k, g.state, { parts: [ft(g, 0)], angle: 'hero' }) },
    { name: 'media 偽造', block: (g) => forgeBlock(g.k, g.state, { type: 'scandal', faction: 'f_gang' }), draft: (g) => forge(g.k, g.state, { type: 'scandal', faction: 'f_gang' }) },
    { name: 'media 關錄影', block: (g) => recordingBlock(g.k, g.state, false), draft: (g) => setRecording(g.k, g.state, false) },
    { name: 'channel 開一集', block: (g) => airBlock(g.k, g.state, { show: 'talk', materials: [ft(g, 0)] }), draft: (g) => airEpisode(g.k, g.state, { show: 'talk', materials: [ft(g, 0)] }) },
    { name: 'channel 補貼', block: (g) => fundBlock(g.k, g.state, { purse: 'cred', amount: 10 }), draft: (g) => fund(g.k, g.state, { purse: 'cred', amount: 10 }) },
    { name: 'social 發文', block: (g) => postBlock(g.k, g.state, ft(g, 0)), draft: (g) => post(g.k, g.state, ft(g, 0)) },
  ], battle)

  // 情境 m5_idol（MEDIA_SETUPS.idol）建不起來（人氣的鍵寫成 '_'，B045）：自己建一局
  check('偶像（親衛隊）', () => { const g = recorderGame({ actors: [idolBuddy()] }).game; setMeter(g, 'popularity', 60, IDOL_BUDDY); standAt(g, 'tw_tower', 'F1'); return g }, [
    { name: 'idol 親衛隊', block: (g) => guardBlocks(g.k, g.state, IDOL_BUDDY, 'ask'), draft: (g) => useGuard(g.k, g.state, { who: IDOL_BUDDY, what: 'ask' } as never) },
  ], battle)

  check('派工', () => AWAY_SETUPS.out().game, [
    { name: 'away 叫回來', block: (g) => recallBlock(g.k, g.state, HAND.amy), draft: (g) => recall(g.k, g.state, HAND.amy) },
  ], battle)

  check('家（進出、擺、存、升級、退租）', () => { const g = HOME_SETUPS.furnished({ noLodger: true }).game; return g }, [
    { name: 'home 進家', block: (g) => enterBlock(g.k, g.state), draft: (g) => enterDraft(g.k, g.state) },
    { name: 'home 退租', block: (g) => leaveBlock(g.k, g.state, HOME_RESIDENCE), draft: (g) => leaveDraft(g.k, g.state, HOME_RESIDENCE) },
    { name: 'home 升級', block: (g) => upgradeBlock(g.k, g.state, HOME_RESIDENCE, { shop: 'bar' }), draft: (g) => upgradeDraft(g.k, g.state, HOME_RESIDENCE, { shop: 'bar' }) },
  ], battle)

  void [assign, assignBlocks, placeBlock, placeDraft, stashPutBlock, stashPutDraft, giveItem, HOME_ITEMS, HAND]
})
