// 冒煙 M5・第三波：直播場館、AI、簾後看板（dev/work/M5-smoke.md 第 2 點）。固定種子；AI 除了「AI 開著」那一條都關著；
// 迷宮館與簾後館沿用 M4 冒煙的三個決定（規則表每一幕一場遭遇、種子挑走得完的〔簾後館 3、迷宮館 11〕、內海的戰鬥用 playNetSmart）。
// 錄影只認義體：潛艙店與簾後館的情境不走診所裝義體，用 RECORDER_STUB（義體被動效果的替身）；成人時段直播與 AI 用真的錄影義眼（MEDIA_SETUPS.recorder）。

import { describe, expect, it, vi } from 'vitest'
import type { Report } from '../../src'
import { meterOf } from '../../src'
import { openChannel, readChannel } from '../../src/features/channel'
import { CURTAIN_BOARD_ACTION, boardView, curtainMondayOf, curtainOf, curtainWeekIndex } from '../../src/features/curtain'
import { cutLive, goLive, planOfPicks, readLive, slotEnd, slotScene, slotStart, LIVE_CHAT_SLOT } from '../../src/features/live'
import { convertDraft, readMedia } from '../../src/features/media'
import type { Game } from '../../src/shell/game'
import {
  CURTAIN_NIGHTS, CURTAIN_NO_LIVE_HEAT, MEDIA_SETUPS, RECORDER_STUB, curtainEnter, curtainPrelude, flow, makeCurtainGame, makeDiveGame, mazeSignUp, passTime, playCurtainRun, playMaze, refitForRookie, sceneCast, sceneDo,
  sceneEndTurn, standAt, stopScene, diveIn, roundTrip, M5_ACTION_PREFIXES, prefixProblems,
} from '../../src/testkit'
import { toMinutes } from '../../src'
import { sceneRawOf } from '../../src/features/scene'
import { ActionBlocked } from '../../src'

vi.setConfig({ testTimeout: 120_000 })

/** 這個檔裡開過的每一局（最後檢查報告的前綴） */
const ALL: Game[] = []
const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const subs = (g: Game): number => meterOf(g.k, g.state, 'subs')
const live = (g: Game) => readLive(g.state)

// ---- 迷宮館 ----

describe('第三波・迷宮館', () => {
  it('迷宮館一趟開播：同一場直播走三層、破關之後收播；訂閱與打賞進頻道（館方抽兩成）；多一則直播的紀錄', async () => {
    const f = flow('迷宮館直播')
    const { game: g } = makeDiveGame({ seed: 4, features: [RECORDER_STUB] })
    ALL.push(g)
    g.state.actors.pc!.ext.rec = 1
    await f.step('開頻道、換館方的比賽構裝、潛入、報名新手組（種子 11）', () => {
      g.commit(openChannel(g.k, g.state, '冒煙頻道'))
      refitForRookie(g)
      diveIn(g)
      mazeSignUp(g, 'rookie', 11)
      expect(actions([g.state.reports.find((r) => r.action === 'maze.enter')!])).toEqual(['maze.enter'])
    })
    const s0 = subs(g)
    await f.step('開播：掛在這一趟上（樣板 st_maze）', () => {
      expect(actions(g.commit(goLive(g.k, g.state)))).toEqual(['live.go'])
      expect(live(g).session).toMatchObject({ mode: 'activity', template: 'st_maze', house: { id: 'maze' } })
    })
    await f.step('走完三層：結算之後直播收了、log 多一場、訂閱多了、頻道這一週算開過', async () => {
      await playMaze(g)
      expect(live(g).session).toBeNull()
      expect(live(g).log).toHaveLength(1)
      expect(live(g).log[0]).toMatchObject({ template: 'st_maze', mode: 'activity' })
      expect(subs(g)).toBeGreaterThan(s0)
      expect(readChannel(g.state).week.lives).toBeGreaterThan(0)
    })
  })
})

// ---- 簾後館 ----

interface CurtainRun {
  plain: Game
  on: Game
}

/** 同一個種子、同一條走法：一局整趟開著內場直播、一局沒開，走完。 */
async function curtainPair(dive: boolean): Promise<CurtainRun> {
  const make = (): Game => {
    const { game: g } = makeCurtainGame({ seed: 3, actors: sceneCast('ann'), features: [RECORDER_STUB], content: [CURTAIN_NO_LIVE_HEAT] })
    g.state.actors.pc!.ext.rec = 1
    g.commit(openChannel(g.k, g.state, '冒煙頻道'))
    curtainPrelude(g, { dive })
    curtainEnter(g, CURTAIN_NIGHTS.a)
    ALL.push(g)
    return g
  }
  const plain = make()
  const on = make()
  on.commit(goLive(on.k, on.state))
  for (const g of [plain, on]) await playCurtainRun(g)
  return { plain, on }
}

const resultOf = (g: Game): Record<string, unknown> => g.state.reports.find((r) => r.action === 'curtain.result')!.timeline[0]!.data as Record<string, unknown>

for (const dive of [false, true]) {
  describe(`第三波・簾後館（${dive ? '潛入裡的簾口' : '街上的簾口'}）`, () => {
    it('一趟開內場直播：館方的打賞是沒開播時的兩倍、拿到一段內場帶、頻道的訂閱沒變、不算頻道這一週的直播', async () => {
      const f = flow(`簾後館內場直播（${dive ? '潛入' : '街上'}）`)
      let run: CurtainRun | null = null
      await f.step('同一個種子走兩趟（開播的、沒開播的）', async () => {
        run = await curtainPair(dive)
      })
      const { plain, on } = run!
      await f.step('館方的打賞加倍：開播的是沒開播的兩倍（只加倍一次）；結算多一段「內場直播 ×2」', () => {
        const [a, b] = [resultOf(plain), resultOf(on)]
        expect(a.tips).toBeGreaterThan(0)
        expect(b.tips).toBe((a.tips as number) * 2)
        expect(b.live_mult).toBe(2)
      })
      await f.step('拿到一段內場帶（親密類、house:curtain、館方授權）；沒開播的沒有', () => {
        expect(Object.values(readMedia(plain.state).footage)).toEqual([])
        const tapes = Object.values(readMedia(on.state).footage)
        expect(tapes).toHaveLength(1)
        expect(tapes[0]).toMatchObject({ type: 'intimate', tags: ['house:curtain'], origin: 'given', uses: 3 })
      })
      await f.step('頻道的訂閱沒變、這一週沒算開過直播、直播自己沒有給打賞', () => {
        expect(subs(on)).toBe(subs(plain))
        expect(readChannel(on.state).week.lives).toBe(0)
        expect(live(on).log[0]).toMatchObject({ subs: 0, tips: 0, off_channel: true })
      })
    })
  })
}

describe('第三波・簾後館檔期榜', () => {
  it('走完一趟之後過一個週一：檔期榜結一次（只一份報告）；別隊由模擬補上、有名次', async () => {
    const f = flow('檔期榜')
    const { game: g } = makeCurtainGame({ seed: 3, actors: sceneCast('ann') })
    ALL.push(g)
    await f.step('走完一趟（街上的簾口）：這一週有打賞', async () => {
      curtainPrelude(g)
      curtainEnter(g, CURTAIN_NIGHTS.a)
      await playCurtainRun(g)
      expect(curtainOf(g.state).week!.tips).toBeGreaterThan(0)
    })
    await f.step('過到下一個週一：檔期榜結算一次', () => {
      const week = curtainWeekIndex(g.k, toMinutes(g.state.time))
      const rs = passTime(g, curtainMondayOf(g.k, week + 1) - toMinutes(g.state.time) + 60)
      expect(rs.filter((r) => r.action === CURTAIN_BOARD_ACTION)).toHaveLength(1)
      expect(boardView(g.k, g.state)).not.toBeNull()
      void week
    })
    await f.step('再過一週：沒上場那一週不出報告', () => {
      const week = curtainWeekIndex(g.k, toMinutes(g.state.time))
      const rs = passTime(g, curtainMondayOf(g.k, week + 1) - toMinutes(g.state.time) + 60)
      expect(rs.filter((r) => r.action === CURTAIN_BOARD_ACTION)).toHaveLength(0)
    })
  })
})

// ---- 成人時段直播 ----

describe('第三波・成人時段直播', () => {
  it('開一場單人場景再收播：開播（不擲檢定）→ 開始表演（場景）→ 演完 → 收播；熱度換成訂閱與打賞、多一則紀錄', async () => {
    const f = flow('成人時段直播')
    const { game: g } = MEDIA_SETUPS.recorder()
    ALL.push(g)
    const s0 = subs(g)
    const cash0 = g.state.money.cred
    await f.step('站在家門口、開成人檔的時段直播（2 小時）：推進一半的時間、場景 pending', () => {
      standAt(g, 'tw_tower', 'F1')
      expect(actions(g.commit(slotStart(g.k, g.state, { kind: 'adult', hours: 2 })))).toEqual(['live.start'])
      expect(live(g).session).toMatchObject({ mode: 'slot', kind: 'adult', scene: 'pending' })
    })
    await f.step('開始表演：開一場單人場景，說話做得了', () => {
      expect(actions(g.commit(slotScene(g.k, g.state)))).toEqual(['live.scene', 'scene.start'])
      expect(sceneRawOf(g.state)).toMatchObject({ kind: 'solo', audience: true })
      expect(live(g).session!.scene).toBe('on')
      sceneDo(g, { kind: 'talk', text: '大家好' })
      try {
        sceneDo(g, { kind: 'faster' })
      } catch (e) {
        if (!(e instanceof ActionBlocked)) throw e
        sceneEndTurn(g)
      }
    })
    await f.step('演完（停下場景）：scene 記 done；收播：訂閱與打賞進帳、live.end 一份、多一則紀錄', () => {
      stopScene(g)
      expect(live(g).session!.scene).toBe('done')
      const recs0 = Object.keys(readMedia(g.state).records).length
      expect(actions(g.commit(slotEnd(g.k, g.state)))).toEqual(['live.end'])
      expect(live(g).session).toBeNull()
      expect(subs(g)).toBeGreaterThan(s0)
      expect(g.state.money.cred).toBeGreaterThan(cash0)
      expect(Object.keys(readMedia(g.state).records).length).toBeGreaterThan(recs0)
    })
    void roundTrip
    void cutLive
  })
})

// ---- AI 開著（假的服務商） ----

describe('第三波・AI 開著（假的服務商）', () => {
  it('時段直播的判讀（live_plan）與素材的標題（footage_caption）：判讀的結果當計畫、標題換了；數字不動', async () => {
    const f = flow('AI 開著')
    const t = MEDIA_SETUPS.recorder({
      fake: { byTask: { intent: [{ json: { picks: { tags: ['funny', 'late'], direction: ['bold'] } } }], text: [{ json: { title: '倉庫槍戰全紀錄', blurb: '一場乾淨的槍戰。' } }] } },
      ai: { ai: 1 },
    })
    const g = t.game
    ALL.push(g)
    await f.step('玩家寫一段話：判讀回標籤與方向，交給時段直播當計畫、記在報告裡', async () => {
      standAt(g, 'tw_tower', 'F1')
      const r = await g.readIntent('live_plan', '今天要搞笑，開到很晚，什麼都敢說！')
      expect(r).toMatchObject({ picks: { tags: ['funny', 'late'], direction: ['bold'] }, source: 'ai' })
      const plan = planOfPicks(r.picks)
      const [report] = g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2, text: '今天要搞笑，開到很晚，什麼都敢說！', plan }))
      expect((report!.timeline[0]!.data as { plan: unknown }).plan).toEqual({ tags: ['funny', 'late'], direction: 'bold' })
      g.commit(slotEnd(g.k, g.state))
      expect(live(g).log).toHaveLength(1)
    })
    await f.step('收播留下一則紀錄；轉成素材：報告帶代辦、AI 回了標題之後標題換了、品質與次數不動', async () => {
      const id = Object.keys(readMedia(g.state).records)[0]!
      const [r] = g.commit(convertDraft(g.k, g.state, id))
      expect(r!.texts).toEqual([{ slot: 'footage_caption', ref: id }])
      const f0 = structuredClone(Object.values(readMedia(g.state).footage)[0]!)
      await g.textsIdle()
      const f1 = Object.values(readMedia(g.state).footage)[0]!
      expect(f1.title).toBe('倉庫槍戰全紀錄')
      expect({ q: f1.quality, u: f1.uses, t: f1.type }).toEqual({ q: f0.quality, u: f0.uses, t: f0.type })
    })
    void LIVE_CHAT_SLOT
  })
})

describe('第三波・整體', () => {
  it('這個檔裡每一局的報告前綴都在 M5 的清單裡', () => {
    expect(ALL.length).toBeGreaterThanOrEqual(8)
    for (const g of ALL) expect(prefixProblems(g, M5_ACTION_PREFIXES)).toEqual([])
  })
})
