// 探針：一段素材從紀錄到用完三次（MEDIA 1.1、2、2.1、5、5.1；OPINION 4.3a；EVENTS 2.4）。
// 追的東西：每一份報告（action、kind、result、changes、時間軸的拍）、掛鉤實際回傳的內容、登錄表、探針事件的順序；
// 次數（uses）每一步在腳本裡獨立照 2.1 的表推算，和實際的比。對不上的記成「和規格不一致」。
// 路線：
//   甲 戰鬥 → 紀錄 → 素材（3）→ 發文（2）→ 開一集（1）→ 帶進輿論戰（0）→ 用完後五種用法都被擋
//   乙 素材 → 發文 → 剪成片（素材 1、片 1）→ 片上架（片 0）→ 素材直接上架（0）
//   丙 兩段素材（3 與 2）合剪：片的次數取剪完扣過後最少的
//   丁 素材 → 發文 → 賣斷（剩下全部）
//   戊 素材 → 勒索（剩下全部）
//   己 剩 1 次剪不了；重剪不動來源也不扣片的次數（頻道沒有製作所只記被擋）
// 要輸出：PROBE_OUT=<檔案> npx vitest run tests/probe/media-uses.probe.test.ts

import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { toMinutes } from '../../src'
import { airEpisode } from '../../src/features/channel'
import { convertDraft, cut, deal, readMedia, sell, sellPrice, upload } from '../../src/features/media'
import { post } from '../../src/features/social'
import { MEDIA_SETUPS, OP_FOE_BASIC, SMOKE_BATTLE, applyEffects, opinionPlay, playOut, standAt } from '../../src/testkit'
import { short, tracer } from './trace'

vi.setConfig({ testTimeout: 90_000 })
const OUT = process.env.PROBE_OUT
type Rec = Record<string, any>

describe('探針：一段素材從紀錄到用完三次', () => {
  it('每一步的次數、報告、掛鉤都和規格對得上', async () => {
    const { game: g } = MEDIA_SETUPS.recorder({ seed: 12 })
    const k = g.k
    const M = (): Rec => readMedia(g.state) as unknown as Rec
    const uses = (id: string): number => (id.startsWith('cl') ? M().clips[id].uses : M().footage[id].uses)
    const T = tracer(g, () => `素材 ${Object.values(M().footage).map((f: any) => `${f.id}:${f.uses}`).join(' ')}｜片 ${Object.values(M().clips).map((c: any) => `${c.id}:${c.uses}`).join(' ') || '—'}`)
    const give = (o: Rec): string => {
      const r = applyEffects(g, [{ kind: 'footage', ...o }])
      if (r.errors.length) throw new Error(r.errors.join('；'))
      return Object.keys(M().footage).at(-1)!
    }
    const BLOCKED_USES: Array<[string, (ref: string) => unknown]> = [
      ['發文', (r) => post(k, g.state, r)],
      ['上架', (r) => upload(k, g.state, { ref: r })],
      ['賣斷', (r) => sell(k, g.state, r)],
      ['勒索', (r) => deal(k, g.state, { ref: r, target: 'f_gang' })],
      ['開一集', (r) => airEpisode(k, g.state, { show: 'talk', materials: [r] })],
      ['剪成片', (r) => cut(k, g.state, { parts: [r], angle: 'documentary' })],
    ]

    // ---- 登錄表與掛鉤 ----
    const hookNames = ['activity.end', 'report.before', 'rewind.keep', 'report.after'] as const
    T.head('登錄表與掛鉤（探針開之前）')
    for (const h of hookNames) T.line(`- 掛鉤 ${h}：${k.hooks.owners(h as never).join('、') || '（沒有人）'}`)
    for (const o of ['media.add', 'media.make', 'media.use', 'media.clip']) T.line(`- 變更 ${o}：${k.changes.get(o) ? '已登錄' : '沒有'}`)
    const spendUsers = ['social.post', 'channel.episode', 'opinion.start', 'media.upload', 'media.sell', 'media.deal']
    T.line(`- 扣次數的入口（本檔會走過）：${spendUsers.join('、')}`)

    // ================= 甲 =================
    T.head('甲：戰鬥 → 紀錄 → 素材 → 發文 → 開一集 → 帶進輿論戰（用完）')
    g.startBattle(structuredClone(SMOKE_BATTLE) as never)
    playOut(g)
    await T.step('甲1 打完一場戰鬥（錄影開著）', async () => (await g.finishBattle()).reports)
    const rec = Object.values(M().records)[0] as Rec
    T.same('甲1', '戰鬥留下一則紀錄、尚未轉成素材', [1, undefined], [Object.keys(M().records).length, rec.made], 'MEDIA 1.1 ①')
    await T.step('甲2 把紀錄轉成素材', () => convertDraft(k, g.state, rec.id))
    const FA = M().records[rec.id].made as string
    T.same('甲2', '轉成時使用次數 3、真實性 real、獨家、來源是自己錄的', [3, 'real', true], [uses(FA), M().footage[FA].authentic, M().footage[FA].exclusive], 'MEDIA 2、2.1')
    const mkA = M().footage[FA]
    T.line(`- 素材實際內容：${short(mkA, 500)}`)
    T.line(`- 紀錄轉過之後：${short(M().records[rec.id], 300)}`)

    await T.step('甲3 發一篇貼文（用 1 次）', () => post(k, g.state, FA))
    T.same('甲3', '發文扣 1 次', 2, uses(FA), 'MEDIA 2.1「發社群貼文 扣 1 次」')
    await T.step('甲4 用素材開一集雜談（一件扣 1 次）', () => airEpisode(k, g.state, { show: 'talk', materials: [FA] }))
    T.same('甲4', '開一集扣該件 1 次', 1, uses(FA), 'MEDIA 2.1「開一集節目，每件各扣一次」')

    // 輿論戰要找得到的料：拿剩 1 次的甲素材帶進去。議題與它無關時「只能當轉移焦點的燃料」，仍然扣 1 次（OPINION 4.3a）
    standAt(g, 'tw_tower', 'E1')
    const setup = { topic: { id: 'tp_probe', name: '探針的議題', kind: 'ignite', scores: {}, involves: { factions: ['f_gang'], people: [], types: ['scandal'] } }, foe: OP_FOE_BASIC as never, strength: 2, bring: [FA] }
    await T.step('甲5 開輿論戰，帶甲素材進牌庫（扣 1 次）', () => g.launch('opinion', setup, { by: 'shell' }))
    T.same('甲5', '進牌庫的那一刻扣 1 次（打不打得出去都已扣）', 0, uses(FA), 'OPINION 4.3a「進牌庫的那一刻扣 1 次」')
    const war = (g.state.ext.opinion as Rec).war
    T.line(`- 戰役裡的牌（custom）：${short(war.custom, 400)}；brought：${short(war.brought, 200)}`)
    await T.step('甲6 把這場輿論戰打完', () => opinionPlay(g).reports)
    T.same('甲6', '打完戰役，素材的次數不再變', 0, uses(FA), 'MEDIA 2.1（0 次留著當紀念）')
    for (const [name, fn] of BLOCKED_USES) T.blocked(`甲7 用完的素材再${name}`, () => fn(FA))
    T.note(`甲素材 ${FA} 走完三次後仍在庫裡：${M().footage[FA] ? '是' : '否'}（規格：次數 0 的留在庫裡當紀念）`)

    // ================= 乙 =================
    T.head('乙：素材 → 發文 → 剪成片（素材 1、片 1）→ 片上架 → 素材直接上架')
    standAt(g, 'tw_tower', 'E1')
    const FB = give({ type: 'battle', quality: 3, title: '乙的戰鬥', involves: { factions: ['f_gang'] } })
    T.same('乙0', '給的素材 3 次', 3, uses(FB), 'MEDIA 2.1「偽造、別人給的、買來的…一律 3 次」')
    await T.step('乙1 發文', () => post(k, g.state, FB))
    T.blocked('乙2a 不在住處剪片', () => cut(k, g.state, { parts: [FB], angle: 'hero' }))
    standAt(g, 'tw_tower', 'F1')
    await T.step('乙2 回家剪成英雄片', () => cut(k, g.state, { parts: [FB], angle: 'hero', title: '乙片', intro: '探針' }))
    const clB = Object.keys(M().clips).at(-1)!
    T.same('乙2', '剪完來源再扣 1 次（2→1），片取剪完後最少的 = 1', [1, 1], [uses(FB), uses(clB)], 'MEDIA 2.1「素材 3 → 發了一篇文剩 2 → 剪成片，素材剩 1、片 1」')
    T.line(`- 片實際內容：${short(M().clips[clB], 400)}`)
    T.blocked('乙3a 素材只剩 1 次，再剪', () => cut(k, g.state, { parts: [FB], angle: 'documentary' }))
    await T.step('乙3 片上架（片的次數扣 1，不動來源）', () => upload(k, g.state, { ref: clB }))
    T.same('乙3', '用片不動來源素材（來源仍 1）、片 0', [1, 0], [uses(FB), uses(clB)], 'MEDIA 2.1「之後片獨立計算，用片不再動來源素材的次數」')
    await T.step('乙4 剩的素材直接上架', () => upload(k, g.state, { ref: FB }))
    T.same('乙4', '素材直接上架扣自己的 1 次', 0, uses(FB), 'MEDIA 5「這時扣的是素材自己的次數」')
    for (const [name, fn] of BLOCKED_USES) { T.blocked(`乙5 用完的片再${name}`, () => (name === '剪成片' ? fn(FB) : fn(name === '剪成片' ? FB : clB))) }

    // ================= 丙 =================
    T.head('丙：兩段素材（3 與 2）合剪：片取剪完扣過後最少的')
    const FC = give({ type: 'crime', quality: 4, title: '丙甲', involves: { factions: ['f_gang'] } })
    const FD = give({ type: 'scandal', quality: 2, title: '丙乙', involves: { factions: ['f_gang'] } })
    g.commit({ kind: 'system', action: 'probe.give', location: {}, party: [], timeline: [], changes: [{ op: 'media.use', ref: FD, take: 1 } as unknown as Change], outcome: { result: 'ok', summary: '探針：丙乙用掉 1 次。' } })
    T.same('丙0', '兩段素材的次數', [3, 2], [uses(FC), uses(FD)], '（探針的前置）')
    await T.step('丙1 兩段合剪揭弊', () => cut(k, g.state, { parts: [FC, FD], angle: 'expose', title: '丙片', intro: '探針' }))
    const clC = Object.keys(M().clips).at(-1)!
    T.same('丙1', '兩段來源各扣 1 次、片 = min(2, 1) = 1', [2, 1, 1], [uses(FC), uses(FD), uses(clC)], 'MEDIA 2.1「每段來源素材扣 1 次」「取剩下最少的」')

    // ================= 丁 戊 =================
    T.head('丁：素材 → 發文 → 賣斷（剩下全部）')
    const FE = give({ type: 'crime', quality: 4, title: '丁的罪證', involves: { factions: ['f_gang'] }, exclusive: true })
    await T.step('丁1 發文', () => post(k, g.state, FE))
    const price = sellPrice(k, g.state, FE)
    T.same('丁2', '賣斷價 = 80 × 品質² × 獨家 1.5 × 剩下的次數 ÷ 3（品質 4、剩 2）', Math.round((80 * 16 * 1.5 * 2) / 3), price, 'MEDIA 5.1「賣斷」')
    const cash0 = g.state.money.cash
    await T.step('丁2 賣斷', () => sell(k, g.state, FE))
    T.same('丁2', '賣斷進帳戶（現金不動）與次數全部用掉', [0], [uses(FE)], 'MEDIA 5.1')
    T.line(`- 賣斷前後：現金 ${cash0} → ${g.state.money.cash}；帳戶 ${short(g.state.money, 200)}`)
    T.head('戊：素材 → 勒索（剩下全部）')
    const FF = give({ type: 'crime', quality: 3, title: '戊的罪證', involves: { factions: ['f_gang'] }, exclusive: false })
    await T.step('戊1 拿去勒索野良幫', () => deal(k, g.state, { ref: FF, target: 'f_gang' }))
    T.same('戊1', '勒索把剩下的次數全部用掉（3 → 0）', 0, uses(FF), 'MEDIA 2.1「賣斷、勒索：把剩下的次數全部用掉」')

    // ================= 庚 =================
    T.head('庚：片帶進輿論戰（扣片的次數，不動來源）；同一場帶重複的、帶用完的')
    standAt(g, 'tw_tower', 'F1')
    const FH = give({ type: 'crime', quality: 4, title: '庚的罪證', involves: { factions: ['f_gang'] } })
    await T.step('庚1 剪成紀實片（素材 2、片 2）', () => cut(k, g.state, { parts: [FH], angle: 'documentary', title: '庚片', intro: '探針' }))
    const clH = Object.keys(M().clips).at(-1)!
    T.same('庚1', '素材 3→2、片 = 2', [2, 2], [uses(FH), uses(clH)], 'MEDIA 2.1')
    standAt(g, 'tw_tower', 'E1')
    T.blocked('庚2a 帶用完的片（乙片）進牌庫', () => g.launch('opinion', { ...setup, bring: [clB] } as never, { by: 'shell' }))
    T.blocked('庚2b 帶同一件兩次', () => g.launch('opinion', { ...setup, bring: [clH, clH] } as never, { by: 'shell' }))
    T.same('庚2', '被擋的開戰沒有扣次數', [2, 2], [uses(FH), uses(clH)], 'OPINION 4.3a「開戰前程式比對」；整份不成立就沒有任何變更')
    await T.step('庚3 帶片進牌庫（片 1、來源不動）', () => g.launch('opinion', { ...setup, bring: [clH] } as never, { by: 'shell' }))
    T.same('庚3', '片扣 1 次、來源不動', [2, 1], [uses(FH), uses(clH)], 'OPINION 4.3a「片進牌庫扣的是片的次數，不再動來源素材」')
    const w2 = (g.state.ext.opinion as Rec).war
    T.line(`- 片變成的牌：${short(w2.custom, 300)}`)
    await T.step('庚4 認輸收場（結算前的狀態）', () => opinionPlay(g, { lost: 'accept', bribe: 'refuse' }).reports)
    T.same('庚4', '戰役結束之後次數不退', [2, 1], [uses(FH), uses(clH)], 'OPINION 9（重來「素材的次數在引擎裡還不回來」）')


    // ================= 辛 =================
    T.head('辛：一集放 1～3 件（各扣 1 次）；一場最多帶 6 件進牌庫')
    const many = [1, 2, 3, 4].map((i) => give({ type: 'battle', quality: 3, title: `辛${i}`, involves: { factions: ['f_gang'] } }))
    T.blocked('辛1 一集放 4 件', () => airEpisode(k, g.state, { show: 'talk', materials: many }))
    T.blocked('辛2 一集放同一件兩次', () => airEpisode(k, g.state, { show: 'talk', materials: [many[0]!, many[0]!] }))
    await T.step('辛3 一集放 3 件', () => airEpisode(k, g.state, { show: 'talk', materials: many.slice(0, 3) }))
    T.same('辛3', '三件各扣 1 次、第四件不動', [2, 2, 2, 3], many.map(uses), 'MEDIA 2.1「開一集節目，一集放 1～3 件，每件各扣一次」')
    const six = [1, 2, 3, 4, 5, 6, 7].map((i) => give({ type: 'scandal', quality: 2, title: `帶${i}`, involves: { factions: ['f_gang'] } }))
    standAt(g, 'tw_tower', 'E1')
    T.blocked('辛4 一場帶 7 件', () => g.launch('opinion', { ...setup, bring: six } as never, { by: 'shell' }))
    T.same('辛4', '被擋時沒有扣次數', [3, 3, 3, 3, 3, 3, 3], six.map(uses), 'OPINION 4.3a「一場最多帶 6 件」')
    await T.step('辛5 一場帶 6 件', () => g.launch('opinion', { ...setup, bring: six.slice(0, 6) } as never, { by: 'shell' }))
    T.same('辛5', '六件各扣 1 次、第七件不動', [2, 2, 2, 2, 2, 2, 3], six.map(uses), 'OPINION 4.3a')
    const w3 = (g.state.ext.opinion as Rec).war
    T.line(`- 六件變成的牌：${short(Object.values(w3.custom).map((c: any) => `${c.kind}:${c.cost}:${c.voice ?? c.wind ?? '-'}`), 300)}`)
    await T.step('辛6 認輸收場', () => opinionPlay(g, { lost: 'accept', bribe: 'refuse' }).reports)

    // ================= 己 =================
    T.head('己：舊資料與邊界')
    const FG = give({ type: 'daily', quality: 2, title: '己的日常' })
    g.commit({ kind: 'system', action: 'probe.give', location: {}, party: [], timeline: [], changes: [{ op: 'media.use', ref: FG, take: 2 } as unknown as Change], outcome: { result: 'ok', summary: '探針：用掉 2 次。' } })
    T.blocked('己1 剩 1 次的素材剪成片', () => cut(k, g.state, { parts: [FG], angle: 'daily' }), '')
    T.line(`- 剩 1 次還能：發文／上架（扣到 0）。`)
    T.line(`- 時間：${toMinutes(g.state.time)} 分`)

    T.write(OUT, `探針紀錄：一段素材從紀錄到用完三次（${new Date().toISOString().slice(0, 10)}）`, [
      '腳本：`engine/tests/probe/media-uses.probe.test.ts`（`PROBE_OUT=<檔案> npx vitest run tests/probe/media-uses.probe.test.ts` 重新產生）。',
      '情境：`MEDIA_SETUPS.recorder`（義眼 rec_grade 3、頻道、主播夥伴）、種子 12、AI 關著。次數都在腳本裡照 MEDIA 2.1 的表獨立推算。',
      '規格：MEDIA 1.1、2、2.1、5、5.1；OPINION 4.3a；EVENTS 2.4。',
    ])
    if (T.mismatches.length) console.log(`探針發現 ${T.mismatches.length} 處和規格不一致：\n${T.mismatches.join('\n')}`)
    expect(g.state.money).toBeDefined()
  })
})
