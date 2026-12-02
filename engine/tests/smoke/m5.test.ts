// 冒煙 M5・第一波（dev/work/M5-smoke.md 第 2 點）：媒體鏈、頻道、直播、輿論戰、委託（輿論）、每週結算。
// 固定種子、AI 關閉；內容一律是 testkit 的 bodyWorld()（最小的假世界）加規則表（dataRules）；全部功能；走真正的功能與真正的提交。
// 每一條是 `flow` 的一串有名字的步驟：斷了寫出斷在第幾步。前一條的結尾是下一條的開頭（同一局）。

import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import { meterOf, toMinutes } from '../../src'
import { airEpisode } from '../../src/features/channel'
import { goLive, livePreview, slotEnd, slotStart } from '../../src/features/live'
import { cut, convertDraft, mediaView, readMedia, upload } from '../../src/features/media'
import { post } from '../../src/features/social'
import type { Game } from '../../src/shell/game'
import type { OpinionPlayResult } from '../../src/testkit'
import { M5_ACTION_PREFIXES, commitViolations, prefixProblems } from '../../src/testkit'
import { BODY_BLOCKS, MEDIA_SETUPS, OPINION_SETUPS, flow, opinionPlay, passUntil, playOut, playStage, standAt } from '../../src/testkit'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { go, latestJob } from '../../src/features/fixer'
import { opinionView, readWar } from '../../src/features/opinion'

vi.setConfig({ testTimeout: 60_000 })

const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const meter = (g: Game, kind: string, key?: string): number => meterOf(g.k, g.state, kind, key)
const media = (g: Game) => readMedia(g.state)

/** 第一波的主幹用同一局：能錄影、有頻道的一局（前一條的結尾是下一條的開頭）。 */
const MAIN = MEDIA_SETUPS.recorder()
MAIN.game.k.probe.start()
/** 這個檔裡開過的每一局（最後檢查報告的前綴） */
const ALL: Game[] = [MAIN.game]
const track = <T extends { game: Game }>(t: T): T => (ALL.push(t.game), t)
const BAT = { mode: 'meat', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy', id: 'en_tw_mook' }, { from: 'enemy', id: 'en_tw_mook' }], origin: { escapable: true, place: '診所街的後巷' } } as const

describe('第一波・媒體鏈', () => {
  it('打一場小戰鬥 → 紀錄 → 素材 → 剪成片 → 次數對 → 雜談 → 發文 → 上架', async () => {
    const f = flow('媒體鏈')
    const g = MAIN.game
    const { k } = g
    let rec = ''
    let ft = ''
    await f.step('打一場小戰鬥：打完結算；多一則有錄到的紀錄（錄的人是主角、等級 3）', async () => {
      standAt(g, BODY_BLOCKS.clinics, 'E1')
      expect(Object.keys(media(g).records)).toHaveLength(0)
      g.startBattle(structuredClone(BAT) as never)
      expect(playOut(g).outcome).toBe('win')
      await g.finishBattle()
      const rs = Object.values(media(g).records)
      expect(rs).toHaveLength(1)
      expect(rs[0]).toMatchObject({ source: { kind: 'battle' }, type: 'battle', by: 'pc', grade: 3 })
      rec = rs[0]!.id
    })
    await f.step('轉成素材：三次、來源記錄標了 made', () => {
      const rs = g.commit(convertDraft(k, g.state, rec))
      expect(actions(rs)).toContain('media.convert')
      ft = media(g).records[rec]!.made!
      expect(media(g).footage[ft]).toMatchObject({ uses: 3, origin: 'own', authentic: 'real', from_record: rec })
    })
    let clip = ''
    await f.step('回家剪成片：素材少一次、片是剩下的 2 次；片與來源的次數對', () => {
      standAt(g, 'tw_tower', 'F1')
      const rs = g.commit(cut(k, g.state, { parts: [ft], angle: 'hero', title: '我的第一支片', intro: '冒煙用。' }))
      expect(actions(rs)).toContain('media.cut')
      expect(media(g).footage[ft]!.uses).toBe(2)
      const c = Object.values(media(g).clips)
      expect(c).toHaveLength(1)
      clip = c[0]!.id
      // 片的次數取來源「剪完扣過之後」剩下最少的（MEDIA 2.1 節）：3 → 剪一次剩 2，片是 2
      expect(media(g).clips[clip]).toMatchObject({ uses: 2, angle: 'hero', from: [ft] })
    })
    const subs0 = meter(g, 'subs')
    const cred0 = meter(g, 'credibility')
    await f.step('用那支片開一集雜談：評價與訂閱變了、片少一次、素材不動', () => {
      const rs = g.commit(airEpisode(k, g.state, { show: 'talk', materials: [clip] }))
      expect(actions(rs)).toContain('channel.episode')
      expect(media(g).clips[clip]!.uses).toBe(1)
      expect(media(g).footage[ft]!.uses).toBe(2)
      expect(meter(g, 'subs')).not.toBe(subs0)
    })
    await f.step('用素材發一篇文：追蹤變了、素材少一次；發文不動公信力', () => {
      const fol0 = meter(g, 'followers')
      const cred1 = meter(g, 'credibility')
      const rs = g.commit(post(k, g.state, ft))
      expect(actions(rs)).toContain('social.post')
      expect(media(g).footage[ft]!.uses).toBe(1)
      expect(meter(g, 'followers')).toBeGreaterThan(fol0)
      expect(meter(g, 'credibility')).toBe(cred1)
    })
    await f.step('直接上架一次（素材）：少一次、用掉與那件事的結果同一份報告', () => {
      const rs = g.commit(upload(k, g.state, { ref: ft }))
      expect(actions(rs)).toContain('media.upload')
      expect(media(g).footage[ft]!.uses).toBe(0)
      void cred0
    })
    expect(f.done).toHaveLength(6)
    expect(mediaView(k, g.state).footage.length).toBe(1)
  })
})

describe('第一波・直播', () => {
  it('時段直播（閒聊、2 小時）：時間過了、收播有訂閱與打賞、多一則紀錄', async () => {
    const f = flow('時段直播')
    const g = MAIN.game
    const { k } = g
    const t0 = toMinutes(g.state.time)
    let subs0 = 0
    let cred0 = 0
    let recs0 = 0
    await f.step('站在家門口、開播：推進一半的時間（60 分）、報告 live.start', () => {
      standAt(g, 'tw_tower', 'F1')
      subs0 = meter(g, 'subs')
      cred0 = g.state.money.cred
      recs0 = Object.keys(media(g).records).length
      const rs = g.commit(slotStart(k, g.state, { kind: 'chat', hours: 2 }))
      expect(actions(rs)).toEqual(['live.start'])
      expect(toMinutes(g.state.time) - t0).toBe(60)
    })
    await f.step('收播：再過 60 分；訂閱與打賞進帳（熱度換的）；多一則 live 的紀錄、這一場記進 live 的 log', () => {
      const rs = g.commit(slotEnd(k, g.state))
      expect(actions(rs)).toEqual(['live.end'])
      expect(toMinutes(g.state.time) - t0).toBe(120)
      expect(meter(g, 'subs')).toBeGreaterThan(subs0)
      expect(g.state.money.cred).toBeGreaterThan(cred0)
      expect(Object.keys(media(g).records)).toHaveLength(recs0 + 1)
      const log = (g.state.ext.live as { log: Array<{ id: string; mode: string }> }).log
      expect(log.at(-1)).toMatchObject({ mode: 'slot' })
    })
  })

  it('在一場戰鬥上開活動直播：打贏收播；訂閱、打賞進帳、收播的紀錄一則', async () => {
    const f = flow('活動直播')
    const g = MAIN.game
    const { k } = g
    const logN = (): number => (g.state.ext.live as { log: unknown[] }).log.length
    const n0 = logN()
    const s0 = meter(g, 'subs')
    await f.step('進一場戰鬥：第一輪還沒有人動手時開播；live 有 session', () => {
      standAt(g, BODY_BLOCKS.clinics, 'E1')
      g.startBattle(structuredClone(BAT) as never)
      expect(livePreview(k, g.state).ok).toBe(true)
      g.commit(goLive(k, g.state))
      expect((g.state.ext.live as { session: unknown }).session).not.toBeNull()
    })
    await f.step('打到贏、結算：session 收掉、log 多一場、訂閱變了', async () => {
      expect(playOut(g).outcome).toBe('win')
      await g.finishBattle()
      expect((g.state.ext.live as { session: unknown }).session).toBeNull()
      expect(logN()).toBe(n0 + 1)
      expect(meter(g, 'subs')).toBeGreaterThan(s0)
    })
  })

  it('再一場：開播之後撤退（重來這場戰鬥＝回到快照）：直播的結算留著、只算一次', async () => {
    const f = flow('撤退的直播')
    const g = MAIN.game
    const { k } = g
    const logIds = (): string[] => (g.state.ext.live as { log: Array<{ id: string }> }).log.map((e) => e.id)
    const before = logIds()
    let subs1 = 0
    let cred1 = 0
    await f.step('進一場戰鬥、開播、打一小段', () => {
      g.startBattle(structuredClone(BAT) as never)
      g.commit(goLive(k, g.state))
    })
    await f.step('重來這一場：直播當場收（標 lost）、log 多一筆、訂閱打賞留著', () => {
      const subs0 = meter(g, 'subs')
      const cred0 = g.state.money.cred
      expect(g.retryBattle()).toBeNull()
      expect((g.state.ext.live as { session: unknown }).session).toBeNull()
      const after = logIds()
      expect(after).toHaveLength(before.length + 1)
      const e = (g.state.ext.live as { log: Array<{ subs: number; tips: number; lost?: boolean }> }).log.at(-1)!
      expect(e.lost).toBe(true)
      subs1 = meter(g, 'subs')
      cred1 = g.state.money.cred
      expect(subs1).toBe(subs0 + e.subs)
      expect(cred1).toBe(cred0 + e.tips)
    })
    await f.step('再打到贏：不會再多算那一場（log 的 id 不重複、訂閱只多這一場新的）', async () => {
      g.commit(goLive(k, g.state))
      expect(playOut(g).outcome).toBe('win')
      await g.finishBattle()
      const ids = logIds()
      expect(new Set(ids).size).toBe(ids.length)
      expect(ids).toHaveLength(before.length + 2)
      expect(meter(g, 'subs')).toBeGreaterThan(subs1)
      expect(g.state.money.cred).toBeGreaterThan(cred1)
    })
  })
})


describe('第一波・輿論戰', () => {
  it('自己發起一場輿論戰（帶兩件料）→ 打完 → 聲望、敵對值與訂閱變了', async () => {
    const f = flow('輿論戰')
    const { game: g, setup } = track(OPINION_SETUPS.basic())
    const subs0 = meter(g, 'subs')
    const cred0 = meter(g, 'credibility')
    const host0 = meter(g, 'hostility', 'f_gang')
    let uses0 = 0
    await f.step('開戰：帶進去的兩件料各扣 1 次、變成牌庫裡的牌', () => {
      const lib = Object.values(media(g).clips)
      uses0 = lib.reduce((n, c) => n + c.uses, 0)
      const rs = g.launch('opinion', setup, { by: 'shell' })
      expect(actions(rs)).toContain('opinion.start')
      expect(readWar(g.state)).not.toBeNull()
      expect(Object.values(media(g).clips).reduce((n, c) => n + c.uses, 0)).toBe(uses0 - 2)
    })
    await f.step('打完（出牌、佔領、結束回合）：分出勝負（大勝或勝）、結算交回', () => {
      const r = opinionPlay(g)
      expect(r.stop).toBe('done')
      expect(r.cards + r.captures).toBeGreaterThan(0)
      expect(readWar(g.state)).toBeNull()
      const end = g.state.reports.filter((x) => x.action === 'opinion.end').at(-1)!
      expect(['major', 'minor']).toContain(end.outcome.result)
    })
    await f.step('後果：訂閱與公信力變了、敵對值（野良）變了；沒有任何一個入口給街頭信譽', () => {
      expect(meter(g, 'subs')).toBeGreaterThan(subs0)
      expect(meter(g, 'credibility')).not.toBe(cred0)
      expect(meter(g, 'hostility', 'f_gang')).toBeGreaterThan(host0)
      expect(g.state.reports.filter((x) => x.action?.startsWith('opinion.')).flatMap((x) => x.changes).some((c) => c.op === 'meter' && c.kind === 'rep')).toBe(false)
    })
  })

  it('強度 3 的對手（追擊、收買、找上門）：拒絕收買、被找上門都走得完，打到結算', () => {
    const { game: g, setup } = track(OPINION_SETUPS.hard())
    g.launch('opinion', setup, { by: 'shell' })
    const r = opinionPlay(g, { bribe: 'refuse', lost: 'accept' })
    expect(['done', 'lost']).toContain(r.stop)
    expect(readWar(g.state)).toBeNull()
    expect(actions(r.reports)).toContain('opinion.turn')
  })
})

/** 輿論委託的一趟：中間人桌上的三階段，第一階段選輿論（短戰）、第二階段現實、最後一階段輿論。回傳打完最後一階段的結果。 */
async function opinionCommission(g: Game, finalPolicy: Parameters<typeof opinionPlay>[1] = {}): Promise<OpinionPlayResult> {
  const { k } = g
  const job = latestJob(g.state)!
  g.commit(go(k, g.state, job.id))
  g.commit(chooseFace(k, g.state, 'opinion'))
  g.commit(chooseBranch(k, g.state, 'assault'))
  expect(opinionPlay(g).stop).toBe('done')
  expect(readRun(g.state)).toMatchObject({ stage: 2, step: 'face' })
  await playStage(g)
  expect(readRun(g.state)).toMatchObject({ stage: 3, step: 'face' })
  g.commit(chooseFace(k, g.state, 'opinion'))
  g.commit(chooseBranch(k, g.state, 'assault'))
  return opinionPlay(g, finalPolicy)
}

describe('第一波・輿論委託', () => {
  it('接一件主面是輿論的委託：輿論短戰 → 現實 → 輿論（贏）→ 入帳', async () => {
    const f = flow('輿論委託')
    const { game: g } = track(OPINION_SETUPS.commission())
    const cash0 = g.state.money.cash
    let r: OpinionPlayResult | null = null
    await f.step('第一階段選輿論（短戰）、第二階段現實、最後一階段輿論打贏', async () => {
      r = await opinionCommission(g)
      expect(r.stop).toBe('done')
    })
    await f.step('做完入帳：報告有 commission.finish 與 fixer.payout、錢多了、委託不在手上', () => {
      expect(actions(r!.reports)).toEqual(expect.arrayContaining(['commission.finish', 'fixer.payout']))
      expect(g.state.money.cash).toBeGreaterThan(cash0)
      expect(readRun(g.state)).toBeNull()
    })
  })

  it('最後一階段打輸：等著三選一；重來這一場 → 回到開戰之前、可以再打', async () => {
    const { game: g } = track(OPINION_SETUPS.commission({ lose: true }))
    const r = await opinionCommission(g)
    expect(r.stop).toBe('lost')
    expect(g.blockOf('commit:test.x')).not.toBeNull()
    expect(readWar(g.state)!.pending).toBe('lost')
    expect(opinionPlay(g, { lost: 'retry' }).reports.map((x) => x.action)).toContain('rewind')
    expect(readWar(g.state)).toBeNull()
    expect(readRun(g.state)).toMatchObject({ stage: 3 })
  })

  it('最後一階段打輸：回到這個階段開始 → 委託沒有失敗、可以換一面再走', async () => {
    const { game: g } = track(OPINION_SETUPS.commission({ lose: true }))
    const r = await opinionCommission(g)
    expect(r.stop).toBe('lost')
    expect(opinionPlay(g, { lost: 'back' }).reports.map((x) => x.action)).toContain('rewind')
    expect(readRun(g.state)).not.toBeNull()
    expect(readWar(g.state)).toBeNull()
    expect(opinionView(g.k, g.state).active).toBe(false)
  })

  it('最後一階段打輸：接受結果（＝失敗）→ 回到入口、委託不在手上', async () => {
    const { game: g } = track(OPINION_SETUPS.commission({ lose: true }))
    const r = await opinionCommission(g)
    expect(r.stop).toBe('lost')
    const reports = opinionPlay(g, { lost: 'accept' }).reports
    expect(reports.map((x) => x.action)).toEqual(expect.arrayContaining(['opinion.accept']))
    expect(readWar(g.state)).toBeNull()
  })
})


describe('第一波・每週結算', () => {
  it('過一個週一：頻道的每週、社群的每週、帳單都結了一次，互不重複；再過一週各再結一次', async () => {
    const f = flow('每週結算')
    const g = MAIN.game
    const count = (name: string, from: number): number => g.state.reports.slice(from).filter((r) => r.action === name).length
    let mark = 0
    await f.step('站在家門口、過到下一個週一的早上', () => {
      standAt(g, 'tw_tower', 'F1')
      mark = g.state.reports.length
      passUntil(g, { day: 7, hour: 8 })
    })
    await f.step('頻道的每週、社群的每週、帳單各一次', () => {
      for (const name of ['channel.weekly', 'social.weekly', 'bill.settle']) expect(count(name, mark), name).toBe(1)
    })
    await f.step('再過一週：各再結一次，沒有補多、也沒有漏', () => {
      mark = g.state.reports.length
      passUntil(g, { day: 14, hour: 8 })
      for (const name of ['channel.weekly', 'social.weekly', 'bill.settle']) expect(count(name, mark), name).toBe(1)
    })
  })
})


describe('第一波・整體', () => {
  it('這個檔裡每一局的報告前綴都在 M5 的清單裡；主幹那一局每一份報告的 changes 套用之後等於實際的狀態變化（不變式 2）', () => {
    expect(ALL.length).toBeGreaterThan(5)
    for (const g of ALL) expect(prefixProblems(g, M5_ACTION_PREFIXES)).toEqual([])
    const events = MAIN.game.k.probe.stop()
    expect(events.length).toBeGreaterThan(0)
    expect(commitViolations(MAIN.game.k, events)).toEqual([])
  })
})
