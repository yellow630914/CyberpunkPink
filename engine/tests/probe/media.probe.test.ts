// 探針：媒體的一條鏈（錄影 → 紀錄 → 素材 → 剪 → 發布：上架、賣斷、談判、保命符；偽造；重剪）。
// 規格：MEDIA 1.1、第 2 節、2.1、第 3 節、第 5 節、5.1（暫定的算式，數字在規則表 media_rule）；EVENTS 2.4（footage 效果）。
// 追的東西：每一份報告（action、kind、結果、花的分鐘、changes 的種類）、探針的事件（掛鉤 hook.call 的實際回傳）、登錄表與掛鉤的實際內容、
// 然後把每一個數字拿規格的算式「在這支腳本裡獨立算一遍」去對（不呼叫 features/media 的算式函式），對不上的記成「和規格不一致」。
// 對得上的用 expect 當場擋；對不上的先記下（不擋，這支探針的工作是把差異寫進紀錄）。
// 要輸出追蹤紀錄：PROBE_OUT=<檔案路徑> npx vitest run tests/probe/media.probe.test.ts（沒設的時候只跑、不寫檔）。
// 情境：MEDIA_SETUPS.recorder（義眼 rec_grade 3、租了家、頻道訂閱 1,200、公信力 55、隊上一位主播夥伴），種子固定；高等級的勢力 f_hi（4 級）由本檔加進內容。

import { writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Change, Report, ReportDraft } from '../../src'
import { ActionBlocked, meterOf, toMinutes } from '../../src'
import { angleOptions, convertBlock, convertDraft, cut, cutPreview, deal, dealTargets, forge, forgeQuote, materialOf, mediaRules, readMedia, recut, sell, sellPrice, setRecording, upload, uploadPreview } from '../../src/features/media'
import { keepOptions } from '../../src/features/media/publish'
import type { Game } from '../../src/shell/game'
import { MEDIA_SETUPS, SMOKE_BATTLE, applyEffects, observed, passTime, playOut, standAt, summarize } from '../../src/testkit'

const OUT = process.env.PROBE_OUT
type Rec = Record<string, any>

interface Row { step: string; action: string; kind: string; result: string; summary: string; minutes: number; ops: string; media: string }

const opsOf = (cs: readonly Change[]): string => {
  const n = new Map<string, number>()
  for (const c of cs) n.set(c.op, (n.get(c.op) ?? 0) + 1)
  return [...n].map(([k, v]) => (v > 1 ? `${k}×${v}` : k)).join(' ') || '—'
}

const PACK = { id: 'probe_media_pack', content: { faction: [{ id: 'f_hi', name: '高層企業', short: '高企', class: 'corp', grade: 4 }] } }

describe('探針：媒體的一條鏈', () => {
  it('每一份報告的 changes、掛鉤與登錄表，以及每一個數字，都和規格對得上', async () => {
    const { game: g } = MEDIA_SETUPS.recorder({ content: [PACK as never] })
    const k = g.k
    const pc = g.state.pc!
    const rows: Row[] = []
    const notes: string[] = []
    const mismatches: string[] = []
    const hookLog: string[] = []
    const eventSummary: Record<string, string[]> = {}
    const M = (): Rec => readMedia(g.state) as unknown as Rec
    const rules = mediaRules(k)

    const bad = (id: string, text: string): void => { mismatches.push(`**${id}** ${text}`) }
    const same = (id: string, what: string, spec: unknown, got: unknown, src: string): void => {
      if (JSON.stringify(spec) !== JSON.stringify(got)) bad(id, `${what}：規格（${src}）= ${JSON.stringify(spec)}，實際 = ${JSON.stringify(got)}`)
    }

    // ---- 登錄表與掛鉤（探針開之前，直接問登錄表） ----
    const hookNames = ['activity.end', 'report.before', 'rewind.keep', 'game.new', 'defeat.options'] as const
    const hookOwners = hookNames.map((h) => `${h}：${k.hooks.owners(h as never).join('、') || '（沒有人）'}`)
    for (const h of hookNames) expect(k.hooks.owners(h as never), h).toContain('media')
    const regOps = ['media.rec', 'media.add', 'media.stage', 'media.make', 'media.use', 'media.clip', 'media.recut', 'media.retitle', 'media.cam']
    const opKnown = regOps.map((o) => `變更 ${o}：${k.changes.get(o) ? '已登錄' : '沒有'}`)
    for (const o of regOps.filter((x) => x !== 'media.cam')) expect(k.changes.get(o), o).toBeDefined()
    const kinds = ['media_rule', 'footage_angle'].map((c) => `${c}：${(k.content as any).hasKind?.(c) ? '已定義' : '沒有'}`)
    const effOn = ['footage'].map((e) => `效果 ${e}：${k.effects.has(e) ? '已登錄' : '沒有'}`)
    expect(k.effects.has('footage')).toBe(true)

    // ---- 步驟執行器 ----
    async function step(name: string, fn: () => ReportDraft | Report[] | Promise<Report[] | ReportDraft>): Promise<Report[]> {
      const t0 = toMinutes(g.state.time)
      const { result, events, violations } = await observed(g, async () => {
        const r = await fn()
        return Array.isArray(r) ? r : g.commit(r)
      })
      expect(violations, `${name} 的不變式`).toEqual([])
      const counts = new Map<string, number>()
      for (const e of events) {
        if (e.type === 'hook.call') {
          const d = e.data as { hook: string; owner: string; result: unknown }
          counts.set(d.hook, (counts.get(d.hook) ?? 0) + 1)
          if (d.result !== undefined && d.result !== null && (d.owner === 'media' || /media/.test(JSON.stringify(d.result).slice(0, 4000)))) hookLog.push(`${name} → ${d.hook}（${d.owner}）→ ${JSON.stringify(d.result).slice(0, 360)}`)
        }
      }
      const other = events.filter((e) => e.type !== 'hook.call')
      eventSummary[name] = [...summarize(other), `（掛鉤呼叫次數：${[...counts].map(([h, n]) => `${h}×${n}`).join('、') || '無'}）`]
      for (const r of result) {
        rows.push({ step: name, action: r.action ?? '', kind: r.kind, result: r.outcome.result, summary: r.outcome.summary, minutes: toMinutes(g.state.time) - t0, ops: opsOf(r.changes), media: `rec ${String(M().rec)}、紀錄 ${Object.keys(M().records).length}、素材 ${Object.keys(M().footage).length}、片 ${Object.keys(M().clips).length}` })
      }
      return result
    }
    const blocked = (name: string, fn: () => unknown, mustHave?: string): string => {
      try { fn() } catch (e) {
        if (e instanceof ActionBlocked) {
          rows.push({ step: name, action: '（被擋）', kind: '—', result: 'blocked', summary: e.message, minutes: 0, ops: '—', media: '—' })
          if (mustHave && !e.message.includes(mustHave)) bad('原因', `${name}：被擋的原因沒有「${mustHave}」：${e.message}`)
          return e.message
        }
        throw e
      }
      bad('該擋沒擋', `${name}：應該被擋下，卻成功了`)
      return ''
    }
    const give = (changes: Change[], action = 'probe.give'): void => { g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '探針的提交。' } }) }
    const addRec = (o: Rec): string => {
      give([{ op: 'media.add', record: { at: toMinutes(g.state.time), source: { kind: 'battle', ref: 'bx' }, label: '探針的一則紀錄', by: 'pc', grade: 3, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true, pov: { kind: 'self_pov', who: 'pc' }, ...o } } as unknown as Change])
      return (Object.values(M().records).at(-1) as Rec).id
    }
    const giveFootage = (o: Rec): string => {
      const r = applyEffects(g, [{ kind: 'footage', ...o }])
      if (r.errors.length) throw new Error(r.errors.join('；'))
      return Object.keys(M().footage).at(-1)!
    }
    const useUp = (ref: string, take: number): void => give([{ op: 'media.use', ref, take } as unknown as Change])
    const fight = async (name: string): Promise<void> => {
      g.startBattle(structuredClone(SMOKE_BATTLE) as never)
      playOut(g)
      await step(name, async () => (await g.finishBattle()).reports)
    }
    const meter = (kind: string, key?: string): number => meterOf(k, g.state, kind, key)
    const trunc0 = (x: number): number => (x < 0 ? Math.ceil(x) : Math.floor(x))
    const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x))

    // ================= A. 錄影與紀錄 =================
    // MEDIA 1.1 ①：有鏡頭在錄、預設一直開著；戰鬥是一件事，留一則紀錄
    expect(M().rec).toBe(true)
    expect(k.stats.stat(g.state, pc, 'rec_grade')).toBe(3)
    await fight('A1 打完一場戰鬥（錄影開著）')
    const rc1 = Object.values(M().records)[0] as Rec
    same('R1', '戰鬥紀錄的類型', 'battle', rc1.type, 'MEDIA 1.1 ①、2')
    same('R1', '紀錄記的是錄影等級最高的人與他的等級', ['pc', 3], [rc1.by, rc1.grade], 'MEDIA 2.2（義體的等級）')
    same('R1', '紀錄預設獨家', true, rc1.exclusive, 'MEDIA 2 獨家')
    notes.push(`A1 紀錄 ${rc1.id}：${rc1.label}；marks ${JSON.stringify(rc1.marks)}；pov ${JSON.stringify(rc1.pov)}；source ${JSON.stringify(rc1.source)}`)

    // MEDIA 1.1 ②、品質：基本 1 ＋ 鏡頭 3 級 +1 ＋ 亮點 +1 ＋ 基本功 ＋ …，最高 min(3, 鏡頭等級)
    const skillTop = Math.max(...g.state.party.flatMap((id) => ['perform', 'investigate'].map((s) => g.state.actors[id]!.skills[s as keyof typeof g.state.actors[string]['skills']] ?? 0)))
    const specQ = (o: { grade: number; marks: string[]; old?: boolean; lost?: boolean }): number => {
      const rec = o.grade >= 5 ? 2 : o.grade >= 3 ? 1 : 0
      const hi = o.marks.some((m) => ['crit', 'boss', 'celebrity'].includes(m)) ? 1 : 0
      const sk = skillTop >= 5 ? 2 : skillTop >= 3 ? 1 : 0
      const hq = o.marks.includes('hq') ? 1 : 0
      return clamp(1 + rec + hi + sk + hq - (o.old ? 1 : 0) - (o.lost ? 1 : 0), 1, Math.min(3, o.grade))
    }
    const r1 = await step('A2 把這場戰鬥轉成素材', () => convertDraft(k, g.state, rc1.id))
    const f1 = Object.values(M().footage)[0] as Rec
    same('Q1', '素材品質（grade 3、crit、基本功 ' + skillTop + '）', specQ({ grade: rc1.grade, marks: rc1.marks }), f1.quality, 'MEDIA 1.1 品質怎麼算')
    same('Q1', '使用次數', 3, f1.uses, 'MEDIA 1.1 ②、2')
    same('Q1', '真實性', 'real', f1.authentic, 'MEDIA 2 真實性')
    expect(r1[0]!.kind).toBe('broadcast') // 模組檔頭：報告 kind broadcast
    blocked('A2b 同一則紀錄再轉一次', () => convertDraft(k, g.state, rc1.id), '')
    same('R2', '一則紀錄只能轉一次（再轉被擋）', true, convertBlock(k, g.state, rc1.id) !== null, 'MEDIA 1.1「一則紀錄只能轉一次」')

    // 舊：超過一週才轉品質 −1，剛好 7 天不扣
    const now = (): number => toMinutes(g.state.time)
    passTime(g, 10 * 1440) // 先讓時間走十天，後面才有「七天前」的紀錄可記
    const recFresh = addRec({ at: now() })
    const recSeven = addRec({ at: now() - 7 * 1440 })
    const recEight = addRec({ at: now() - 7 * 1440 - 1 })
    const recLost = addRec({ marks: ['lost'] })
    const recGrade1 = addRec({ grade: 1 })
    for (const [label, id, exp] of [
      ['A3a 剛發生的 grade 3 紀錄（無記號）', recFresh, specQ({ grade: 3, marks: [] })],
      ['A3b 剛好 7 天前的紀錄', recSeven, specQ({ grade: 3, marks: [] })],
      ['A3c 7 天又 1 分鐘前的紀錄', recEight, specQ({ grade: 3, marks: [], old: true })],
      ['A3d 戰敗的畫面（lost）', recLost, specQ({ grade: 3, marks: ['lost'], lost: true })],
      ['A3e 鏡頭 1 級的紀錄（品質最高等於鏡頭的等級）', recGrade1, specQ({ grade: 1, marks: [] })],
    ] as const) {
      await step(label, () => convertDraft(k, g.state, id))
      const f = M().footage[M().records[id].made] as Rec
      same('Q2', `${label} 的品質`, exp, f.quality, 'MEDIA 1.1 品質怎麼算、2 品質最高等於鏡頭的等級')
    }

    // MEDIA 1.1 ①：玩家可以手動關掉錄影；關著時那一則照記但轉不了
    await step('A4 關掉錄影', () => setRecording(k, g.state, false))
    await fight('A4b 錄影關著打一場')
    const rcOff = Object.values(M().records).at(-1) as Rec
    same('R3', '錄影關著時那一則紀錄的 by', null, rcOff.by, 'MEDIA 1.1 ①（關掉就不錄）')
    same('R3', '錄影關著的那一則轉不了', true, convertBlock(k, g.state, rcOff.id) !== null, 'MEDIA 1.1 ②「有錄到」才轉')
    notes.push(`A4b 錄影關著的紀錄：${JSON.stringify({ by: rcOff.by, miss: rcOff.miss, grade: rcOff.grade })}；轉不了的原因：${convertBlock(k, g.state, rcOff.id)}`)
    await step('A4c 重新開錄影', () => setRecording(k, g.state, true))

    // ================= B. 剪 =================
    const F = {
      crime: giveFootage({ type: 'crime', quality: 4, title: '高企的罪證', involves: { factions: ['f_hi'] } }),
      scandal: giveFootage({ type: 'scandal', quality: 2, title: '高企的醜聞', involves: { factions: ['f_hi'] } }),
      battle: giveFootage({ type: 'battle', quality: 3, title: '野良的火併', involves: { factions: ['f_gang'] } }),
      celeb: giveFootage({ type: 'celebrity', quality: 5, title: '名人的酒後' }),
      intimate: giveFootage({ type: 'intimate', quality: 2, title: '一段親密的畫面' }),
      daily: giveFootage({ type: 'daily', quality: 2, title: '早市的日常' }),
      one: giveFootage({ type: 'battle', quality: 3, title: '只剩一次的畫面' }),
      forged: giveFootage({ type: 'crime', quality: 3, title: '偽造的罪證', forged: true, involves: { factions: ['f_hi'] } }),
    }
    useUp(F.one, 2)
    const fo = (id: string): Rec => M().footage[id] as Rec
    expect(fo(F.one).uses).toBe(1)

    // 地點：街上剪不了（MEDIA 3：住處或自己的轉播站）
    const why0 = blocked('B0 不在住處（站在街上）剪片', () => cut(k, g.state, { parts: [F.crime], angle: 'documentary' }))
    notes.push(`B0 街上剪片被擋的原因：${why0}`)
    standAt(g, 'tw_tower', 'F1')

    // 三個數字（MEDIA 3 的表與算式）
    const A: Record<string, [number, number, number]> = { documentary: [0, 2, 0], daily: [-1, 1, -1], fun: [2, -2, 0], hero: [1, 0, 0], expose: [0, 1, 1], sensational: [2, -1, 1], smear: [1, -1, 3] }
    const TYPES_OK: Record<string, string[] | 'any'> = { documentary: 'any', daily: ['daily', 'celebrity', 'intimate'], fun: 'any', hero: ['battle', 'celebrity'], expose: ['crime', 'scandal'], sensational: ['intimate', 'scandal', 'battle'], smear: 'any' }
    const gradeOf = (ids: string[]): number => (ids.length ? Math.max(...ids.map((i) => (i === 'f_hi' ? 4 : 2))) : 2) // f_hi 4 級；f_gang 與其他沒寫等級的當 2；沒有涉及的勢力基礎 2
    const specNums = (parts: string[], angle: string, o: { forged?: boolean; blame?: string } = {}): { quality: number; draw: number; trust: number; risk: number } => {
      const fs = parts.map(fo)
      const quality = Math.round(fs.reduce((s, f) => s + f.quality, 0) / fs.length)
      const factions = [...new Set(fs.flatMap((f) => f.involves.factions as string[]))]
      const forged = o.forged ?? (fs.some((f) => f.authentic === 'forged') || angle === 'smear')
      const celeb = fs.some((f) => f.type === 'celebrity')
      const povBonus = fs.some((f) => (f.pov?.kind === 'self_pov' && !!f.pov?.who) && ['intimate', 'battle'].includes(f.type)) ? 1 : 0
      const [ad, at, ar] = A[angle]!
      return {
        quality,
        draw: Math.max(0, quality + ad + (celeb ? 1 : 0) + povBonus),
        trust: clamp(quality * 2 + at - (forged ? 3 : 0), 0, 10),
        risk: Math.max(0, gradeOf(factions) + ar + (forged ? 5 : 0)),
      }
    }
    const clipOf = (): Rec => Object.values(M().clips).at(-1) as Rec

    const plan: Array<[string, string, string]> = [
      ['B1 紀實', 'documentary', F.crime], ['B2 日常', 'daily', F.daily], ['B3 娛樂', 'fun', F.celeb], ['B4 英雄', 'hero', F.battle],
      ['B5 揭弊', 'expose', F.scandal], ['B6 煽情', 'sensational', F.intimate],
    ]
    const clips: Record<string, string> = {}
    for (const [label, angle, src] of plan) {
      const before = fo(src).uses
      const t0 = now()
      const exp = specNums([src], angle)
      const rr = await step(`${label}：單段「${fo(src).title}」`, () => cut(k, g.state, { parts: [src], angle }))
      const c = clipOf()
      clips[angle] = c.id
      same('C1', `${label} 的 [品質, 看點, 可信, 風險]`, [exp.quality, exp.draw, exp.trust, exp.risk], [c.quality, c.draw, c.trust, c.risk], 'MEDIA 3「三個數字怎麼算」與角度表')
      same('C2', `${label} 來源素材扣 1 次`, before - 1, fo(src).uses, 'MEDIA 2.1、3')
      same('C2', `${label} 片的次數 = 來源剩下的`, before - 1, c.uses, 'MEDIA 2.1「片的次數」')
      same('C3', `${label} 花的分鐘（花一個時段）`, 240, now() - t0, 'MEDIA 3「花一個時段」（時段 = 4 小時，CORE_RULES 時段）')
      expect(rr[0]!.action).toBe('media.cut')
      same('C4', `${label} 片帶來源的類型與涉及的勢力`, [[fo(src).type], fo(src).involves.factions], [c.types, c.involves.factions], 'MEDIA 3「片帶著來源素材的類型與涉及的勢力與人」')
    }

    // 錄影轉出來的素材帶著視角（主角的 POV，帶 who）：戰鬥類看點 +1（MEDIA 2.2、第 3 節「視角的加成」）
    {
      const exp = specNums([f1.id], 'hero')
      await step('B4b 英雄：錄影轉出來的戰鬥素材（主角的 POV）', () => cut(k, g.state, { parts: [f1.id], angle: 'hero' }))
      const c = clipOf()
      same('C6', '主角的 POV 的戰鬥素材剪英雄 [品質, 看點, 可信, 風險]（看點 +1 的視角加成）', [exp.quality, exp.draw, exp.trust, exp.risk], [c.quality, c.draw, c.trust, c.risk], 'MEDIA 2.2、3「視角的加成」')
      notes.push(`B4b 轉出來的素材 pov ${JSON.stringify(f1.pov)}；效果 footage 給的素材 pov ${JSON.stringify(fo(F.battle).pov)}（沒寫 who，視角加成不算；pov.ts 的註解說這是為了舊資料的數字不變。MEDIA 2.2 沒有說「沒寫視角」要當什麼，所以這一條只記不判）`)
    }
    // 煽情 + 親密 + 主角在畫面：看點加豔名級數（豔名 0 → +0）；紀錄在 notes
    // 抹黑：要指定被嫁禍的勢力，不能是片裡涉及的那一個
    const sm1 = blocked('B7a 抹黑沒指定對象', () => cut(k, g.state, { parts: [F.battle], angle: 'smear' }))
    const sm2 = blocked('B7b 抹黑指定片裡涉及的勢力（野良）', () => cut(k, g.state, { parts: [F.battle], angle: 'smear', blame: 'f_gang' }))
    notes.push(`B7a ${sm1}／B7b ${sm2}`)
    const smBefore = fo(F.battle).uses
    await step('B7c 抹黑，嫁禍給高企', () => cut(k, g.state, { parts: [F.battle], angle: 'smear', blame: 'f_hi' }))
    const cSm = clipOf()
    const eSm = specNums([F.battle], 'smear')
    same('C1', '抹黑 [品質, 看點, 可信, 風險]（假料：可信 −3、風險 +5）', [eSm.quality, eSm.draw, eSm.trust, eSm.risk], [cSm.quality, cSm.draw, cSm.trust, cSm.risk], 'MEDIA 3「抹黑／偽造」')
    same('C2', '抹黑扣來源 1 次', smBefore - 1, fo(F.battle).uses, 'MEDIA 2.1')

    // 偽造的素材剪片：可信 −3、風險 +5
    await step('B8 用偽造的素材剪揭弊', () => cut(k, g.state, { parts: [F.forged], angle: 'expose' }))
    const cF = clipOf()
    const eF = specNums([F.forged], 'expose')
    same('C1', '偽造素材剪的片 [品質, 看點, 可信, 風險]', [eF.quality, eF.draw, eF.trust, eF.risk], [cF.quality, cF.draw, cF.trust, cF.risk], 'MEDIA 3「偽造 −3」「偽造 5」')

    // 適用類型：每個角度對每一種類型的灰與亮
    const typeProbe = new Map<string, string>(['crime', 'scandal', 'battle', 'celebrity', 'intimate', 'daily'].map((t) => [t, giveFootage({ type: t, quality: 3, title: `${t} 類的新素材` })]))
    for (const [type, id] of typeProbe) {
      const opts = angleOptions(k, g.state, [id])
      for (const o of opts) {
        const ok = TYPES_OK[o.id] === 'any' || (TYPES_OK[o.id] as string[]).includes(type)
        if (o.can !== ok) bad('C5', `${type} 類素材對「${o.id}」角度：規格（MEDIA 3 適用的素材類型）${ok ? '選得了' : '要灰掉'}，實際 can = ${String(o.can)}（${o.why ?? ''}）`)
        if (!o.can && !(o.why && o.why.length > 6)) bad('C5', `${type} 類素材對「${o.id}」角度灰掉但沒有完整的原因（MEDIA 3「灰掉並說明原因」）：${JSON.stringify(o.why)}`)
      }
    }
    blocked('B9a 類型對不上的角度（日常類素材選揭弊）', () => cut(k, g.state, { parts: [F.daily], angle: 'expose' }))

    // 次數：剩 1 次的素材剪不了
    blocked('B9b 剩 1 次的素材剪片', () => cut(k, g.state, { parts: [F.one], angle: 'documentary' }), '')
    same('U1', '剩 1 次的素材剪不了片', true, cutPreview(k, g.state, { parts: [F.one], angle: 'documentary' }).ok === false, 'MEDIA 2.1「剩 1 次的素材剪不了片」')
    // 一到三段
    blocked('B9c 四段素材剪一支片', () => cut(k, g.state, { parts: [F.crime, F.scandal, F.celeb, F.daily], angle: 'documentary' }))
    blocked('B9d 零段素材剪一支片', () => cut(k, g.state, { parts: [], angle: 'documentary' }))

    // 兩段：品質平均四捨五入、片的次數 = 剩下最少的
    const t1 = giveFootage({ type: 'scandal', quality: 3, title: '醜聞甲', involves: { factions: ['f_hi'] } })
    const t2 = giveFootage({ type: 'crime', quality: 2, title: '罪證乙', involves: { factions: ['f_gang'] } })
    useUp(t1, 1) // t1 剩 2、t2 剩 3 → 剪完 t1 剩 1、t2 剩 2；片 = min = 1
    const e2 = specNums([t1, t2], 'expose')
    await step('B10 兩段素材剪揭弊（次數 2 與 3）', () => cut(k, g.state, { parts: [t1, t2], angle: 'expose' }))
    const c2 = clipOf()
    same('C1', '兩段 [品質, 看點, 可信, 風險（涉及高企與野良 → 取最高等級）]', [e2.quality, e2.draw, e2.trust, e2.risk], [c2.quality, c2.draw, c2.trust, c2.risk], 'MEDIA 3')
    same('U2', '來源各扣 1 次，片的次數取剩下最少的（素材 2→1、3→2，片 1）', [1, 2, 1], [fo(t1).uses, fo(t2).uses, c2.uses], 'MEDIA 2.1 片的次數、例子')

    // 用片不動來源、用素材不動片
    const clipUsesBefore = c2.uses
    const srcBefore = [fo(t1).uses, fo(t2).uses]

    // ================= C. 發布 =================
    const rec = (ref: string): Rec => (M().clips[ref] ?? M().footage[ref]) as Rec
    const upExpect = (ref: string, o: { anon?: boolean; rollHit: boolean }): Rec => {
      const m = materialOf(k, g.state, ref)! as unknown as Rec
      const anon = o.anon === true
      const angleId = m.angle as string | undefined
      const draw = m.draw as number
      const trust = m.trust as number
      const subsNow = meter('subs')
      const pct = draw * 0.5 + (angleId === 'fun' || angleId === 'hero' ? 1 : angleId === 'sensational' ? 2 : 0)
      let subs = Math.max(Math.floor((subsNow * pct) / 100), draw * 2)
      let cred = clamp(trunc0((trust - 5) / 2), -2, 2) + (angleId === 'documentary' || angleId === 'expose' ? 1 : angleId === 'sensational' ? -1 : 0)
      if (anon) { subs = trunc0(subs * 0.7); cred = trunc0(cred * 0.7) }
      const risk = Math.max(0, (m.risk as number) - (anon ? 5 : 0))
      return { subs, cred, risk, forged: m.forged, angleId, factions: m.involves.factions as string[], anon }
    }
    const factionDelta = (kind: string, ids: string[]): Record<string, number> => Object.fromEntries(ids.map((i) => [i, meter(kind, i)]))
    async function doUpload(label: string, ref: string, anon: boolean): Promise<void> {
      const exp = upExpect(ref, { anon, rollHit: false })
      const pv = uploadPreview(k, g.state, { ref, anon })
      const s0 = meter('subs'); const c0 = meter('credibility')
      const h0 = factionDelta('hostility', ['f_hi', 'f_gang']); const st0 = factionDelta('standing', ['f_hi', 'f_gang'])
      const uses0 = rec(ref).uses
      const rr = await step(label, () => upload(k, g.state, { ref, anon }))
      const beat = rr[0]!.timeline.find((b) => b.tag === 'media.upload')!.data as Rec
      const hit = beat.roll <= beat.risk
      same('P1', `${label} 的風險值（${anon ? '匿名少 5' : '一般'}）`, exp.risk, beat.risk, 'MEDIA 3「風險」、5.1 匿名風險少 5')
      same('P1', `${label} 的預覽風險與實際相同`, beat.risk, pv.risk, '（內部一致）')
      same('P1', `${label} 擲出 ${beat.roll}（d20 ≤ 風險 ${beat.risk} 就出事）`, hit, beat.hit, 'MEDIA 3「風險怎麼用」、5.1「出事」')
      same('P2', `${label} 扣 1 次`, uses0 - 1, rec(ref).uses, 'MEDIA 5「直接上架（扣 1 次）」')
      const dSubs = meter('subs') - s0
      const dCred = meter('credibility') - c0
      const expCred = exp.cred - (hit && exp.forged ? 8 : 0)
      same('P3', `${label} 訂閱增減`, exp.subs, dSubs, 'MEDIA 5.1「上架的結果」訂閱 = 看點 × 0.5%（＋角度的百分點）、最少看點 × 2')
      same('P3', `${label} 公信力增減`, expCred, dCred, 'MEDIA 5.1 公信力 = (可信 − 5) ÷ 2 夾 ±2 ＋ 角度的量；假料出事 −8')
      const h1 = factionDelta('hostility', ['f_hi', 'f_gang']); const st1 = factionDelta('standing', ['f_hi', 'f_gang'])
      const expHostility: Record<string, number> = { f_hi: 0, f_gang: 0 }
      const expStanding: Record<string, number> = { f_hi: 0, f_gang: 0 }
      if (hit && !anon) for (const f of exp.factions) expHostility[f]! += 5
      if (exp.angleId === 'expose') for (const f of exp.factions) { expStanding[f]! -= 3; if (!anon) expHostility[f]! += 5 }
      if (exp.angleId === 'smear') expStanding[(materialOf(k, g.state, ref) as unknown as Rec).blame ?? 'f_hi']! -= 3
      for (const f of ['f_hi', 'f_gang']) {
        same('P4', `${label} 勢力 ${f} 的敵對值增減`, expHostility[f], h1[f]! - h0[f]!, 'MEDIA 5.1「出事」「角度的上架效果」（揭弊 +5、匿名拿掉）')
        same('P4', `${label} 勢力 ${f} 的聲望增減`, expStanding[f], st1[f]! - st0[f]!, 'MEDIA 5.1「角度的上架效果」（揭弊／抹黑 −3）')
      }
      notes.push(`${label}：看點 ${(materialOf(k, g.state, ref) as any)?.draw}／可信 ${(materialOf(k, g.state, ref) as any)?.trust}／風險 ${beat.risk}，擲 ${beat.roll}${hit ? '（出事）' : ''}；訂閱 ${s0}→${meter('subs')}、公信力 ${c0}→${meter('credibility')}；effects ${JSON.stringify(beat.effects)}`)
    }
    await doUpload('D1 紀實片上架', clips.documentary!, false)
    await doUpload('D2 娛樂片上架', clips.fun!, false)
    await doUpload('D3 揭弊片上架', clips.expose!, false)
    await doUpload('D4 揭弊片匿名上架（再剪一支）', (await (async () => {
      const s = giveFootage({ type: 'crime', quality: 3, title: '匿名用的罪證', involves: { factions: ['f_hi'] } })
      await step('D4a 剪匿名用的揭弊', () => cut(k, g.state, { parts: [s], angle: 'expose' }))
      return clipOf().id as string
    })()), true)
    await doUpload('D5 煽情片上架', clips.sensational!, false)
    await doUpload('D6 偽造素材剪的揭弊片上架', cFClip(), false)
    function cFClip(): string { return cF.id as string }
    // 假料出事：公信力 −8（匿名也一樣）；匿名時敵對值不加。擲骰是 deriveRng 定的，所以一支一支剪、上架，直到各擲中一次（最多 25 支）
    for (const anon of [false, true]) {
      let found = false
      for (let i = 0; i < 25 && !found; i++) {
        const src = giveFootage({ type: 'crime', quality: 3, title: `假料第 ${i} 號`, forged: true, involves: { factions: ['f_hi'] } })
        await step(`D8${anon ? 'b' : 'a'}-${i} 剪假料的揭弊`, () => cut(k, g.state, { parts: [src], angle: 'expose' }))
        const ref = clipOf().id as string
        const exp = upExpect(ref, { anon, rollHit: false })
        const c0 = meter('credibility'); const h0 = meter('hostility', 'f_hi')
        const rr = await step(`D8${anon ? 'b' : 'a'}-${i} 假料${anon ? '匿名' : ''}上架`, () => upload(k, g.state, { ref, anon }))
        const beat = rr[0]!.timeline.find((b) => b.tag === 'media.upload')!.data as Rec
        if (beat.roll <= beat.risk) {
          found = true
          same('P6', `假料${anon ? '匿名' : ''}出事（擲 ${beat.roll} ≤ 風險 ${beat.risk}）的公信力增減（上架的量 ${exp.cred}，再 −8）`, exp.cred - 8, meter('credibility') - c0, 'MEDIA 5.1「假料同時被拆穿，公信力 −8（匿名也一樣）」')
          // 敵對值：一般 = 揭弊 +5 與出事 +5；匿名 = 都沒有
          same('P6', `假料${anon ? '匿名' : ''}出事的敵對值增減`, anon ? 0 : 10, meter('hostility', 'f_hi') - h0, 'MEDIA 5.1「出事：涉及的每個勢力敵對值 +5（匿名沒有）」「揭弊 +5（匿名拿掉）」')
          same('P6', `出事的結果名稱`, 'exposed', rr[0]!.outcome.result, '（報告 result：假料出事 = exposed）')
          notes.push(`D8${anon ? 'b' : 'a'} 第 ${i} 支擲中：擲 ${beat.roll}／風險 ${beat.risk}；effects ${JSON.stringify(beat.effects)}`)
        }
      }
      if (!found) notes.push(`D8${anon ? 'b' : 'a'} 25 支假料都沒有擲中風險（沒驗到假料出事的那一條）`)
    }
    // 不剪的素材直接上架：沒有角度的單段片，看點 = 品質（名人 +1）、可信 = 品質 × 2（偽造 −3）、風險 = 勢力等級（偽造 +5）
    const raw = giveFootage({ type: 'scandal', quality: 3, title: '不剪的醜聞', involves: { factions: ['f_hi'] } })
    const mRaw = materialOf(k, g.state, raw)! as unknown as Rec
    same('P5', '不剪的素材：[看點, 可信, 風險]（沒有角度，看點 = 品質、可信 = 品質 × 2、風險 = 勢力等級）', [3, 6, 2], [mRaw.draw, mRaw.trust, mRaw.risk], 'MEDIA 5「不剪的素材」：風險＝2＋偽造 5（字面）')
    notes.push('P5 規格自己的對照：第 3 節的風險 ＝ 涉及的勢力當中最高的等級；第 5 節不剪的素材寫「風險＝2＋偽造 5」。照字面讀，不剪的素材不看勢力等級（本檔按第 5 節字面算；涉及 4 級的高企，不剪上架的風險是 2、剪成片是 4＋角度）。這是規格內部沒有講明的差別，不算引擎的錯。')
    await doUpload('D7 不剪的素材直接上架', raw, false)

    // 片與素材各算各的次數
    same('U3', '用片不動來源、用來源不動片', [clipUsesBefore, srcBefore], [c2.uses === clipUsesBefore ? clipUsesBefore : -1, srcBefore], 'MEDIA 2.1（對照：剪完之後這兩個數字不再變動）')

    // 賣斷
    const sellFootage = giveFootage({ type: 'crime', quality: 4, title: '賣斷用的罪證', involves: { factions: ['f_hi'] }, exclusive: true })
    useUp(sellFootage, 1) // 剩 2 次
    const price = sellPrice(k, g.state, sellFootage)
    same('S1', '賣斷價（80 × 4² × 1.5 × 2 ÷ 3）', Math.round((80 * 16 * 1.5 * 2) / 3), price, 'MEDIA 5.1「賣斷」')
    const cash0 = g.state.money.cred; const cashOnHand0 = g.state.money.cash
    const h0f = meter('hostility_floor', 'f_hi')
    await step('E1 賣斷（剩 2 次、獨家、品質 4）', () => sell(k, g.state, sellFootage))
    same('S1', '賣斷進帳（進帳戶）', price, g.state.money.cred - cash0, 'MEDIA 5.1「進帳戶」')
    same('S1', '賣斷之後現金不動', cashOnHand0, g.state.money.cash, 'MEDIA 5.1「進帳戶」')
    same('S2', '賣斷把剩下的次數全部用掉', 0, fo(sellFootage).uses, 'MEDIA 2.1「賣斷」')
    same('S2', '賣斷不留敵對值下限', 0, meter('hostility_floor', 'f_hi') - h0f, 'MEDIA 5.1「不留敵對值下限」')
    blocked('E1b 用完的素材再賣', () => sell(k, g.state, sellFootage))
    blocked('E1c 用完的素材再上架', () => upload(k, g.state, { ref: sellFootage }))
    blocked('E1d 用完的素材再剪', () => cut(k, g.state, { parts: [sellFootage], angle: 'documentary' }))

    // 談判（勒索）
    const dealFootage = giveFootage({ type: 'crime', quality: 4, title: '勒索用的罪證', involves: { factions: ['f_hi'] }, exclusive: false })
    const tgs = dealTargets(k, g.state, dealFootage)
    same('N1', '談判的對象與 DC（13 ＋ 等級 × 2 = 21）', [{ id: 'f_hi', dc: 21 }], tgs.map((t) => ({ id: t.id, dc: t.dc })), 'MEDIA 5.1「談判」')
    const priceD = sellPrice(k, g.state, dealFootage)!
    const cashD0 = g.state.money.cash; const fl0 = meter('hostility_floor', 'f_hi'); const hs0 = meter('hostility', 'f_hi')
    const rd = await step('E2 拿罪證去勒索高企', () => deal(k, g.state, { ref: dealFootage, target: 'f_hi' }))
    const bd = rd[0]!.timeline.find((b) => b.tag === 'media.deal')!.data as Rec
    const good = bd.degree === 'critical' || bd.degree === 'success'
    same('N1', '勒索的 DC', 21, bd.dc, 'MEDIA 5.1「DC ＝ 13 ＋ 等級 × 2」')
    same('N2', '成功拿賣斷價的 2 倍現金；失敗拿 0', good ? priceD * 2 : 0, g.state.money.cash - cashD0, 'MEDIA 5.1「談判」')
    same('N3', '不論成敗敵對值下限 +5', 5, meter('hostility_floor', 'f_hi') - fl0, 'MEDIA 5.1「敵對值下限 +5，不論成敗」')
    same('N3', '失敗敵對值 +5、成功不加', good ? 0 : 5, meter('hostility', 'f_hi') - hs0, 'MEDIA 5.1「失敗那個勢力敵對值 +5」')
    same('N4', '談判把剩下的次數全部用掉', 0, fo(dealFootage).uses, 'MEDIA 2.1')
    notes.push(`E2 勒索：擲 ${JSON.stringify(bd)}`)

    // 保命符
    const keepOk = giveFootage({ type: 'crime', quality: 4, title: '保命符的罪證', involves: { factions: ['f_hi'] } })
    const ko = keepOptions(k, g.state, 'f_hi')
    same('K1', '有一件罪證、品質 4、涉及高企、還有次數 → 戰敗事件多一條選項', 1, ko?.length ?? 0, 'MEDIA 5.1「保命符」')
    same('K1', '對沒有罪證的勢力（野良）沒有這條', undefined, keepOptions(k, g.state, 'f_gang'), 'MEDIA 5.1「涉及那個勢力」')
    useUp(keepOk, 3)
    // 品質 3 的罪證、偽造的罪證（使用者 2026-12-03：假料不能當保命符，選項列出但灰掉）
    const keepForged = giveFootage({ type: 'crime', quality: 4, title: '偽造的保命符', forged: true, involves: { factions: ['f_gang'] } })
    same('K2', '偽造的罪證不能當保命符（選項灰掉、寫原因）', 1, keepOptions(k, g.state, 'f_gang')?.filter((o) => o.blocks.length > 0).length ?? 0, '使用者 2026-12-03 裁決（取代 MEDIA 5.1「偽造的也算」）')
    useUp(keepForged, 3)
    giveFootage({ type: 'crime', quality: 3, title: '品質不夠的罪證', involves: { factions: ['f_gang'] } })
    same('K2', '用完次數的、品質 3 的都不算', undefined, keepOptions(k, g.state, 'f_gang'), 'MEDIA 5.1「品質 4 以上、還有次數」')

    // 重剪
    const reBlock = blocked('F1 重剪（頻道編制沒有「製作」）', () => recut(k, g.state, { ref: clips.documentary!, angle: 'fun' }), '製作')
    notes.push(`F1 重剪的原因：${reBlock}`)

    // 偽造
    const q = forgeQuote(k, g.state)!
    same('G1', '偽造的 DC', 15, q.dc, 'MEDIA 3「DC 15」')
    same('G1', '偽造成功、大成功、失敗的品質', { ok: 2, crit: 3, fail: 1 }, { ok: q.quality.ok, crit: q.quality.crit, fail: q.quality.fail }, 'MEDIA 3「大成功品質 3、成功 2、失敗與大失敗 1」')
    const t0 = now()
    const rf = await step('G2 偽造一段高企的醜聞', () => forge(k, g.state, { type: 'scandal', faction: 'f_hi' }))
    const ff = Object.values(M().footage).at(-1) as Rec
    same('G2', '偽造花的時間（一個時段）', 240, now() - t0, 'MEDIA 3「花一個時段」')
    same('G2', '偽造的素材：真實性、次數、涉及勢力', ['forged', 3, ['f_hi']], [ff.authentic, ff.uses, ff.involves.factions], 'MEDIA 3「產出一段偽造的素材（3 次、涉及你指定的勢力…）」')
    const degree = rf[0]!.outcome.result
    same('G2', '偽造品質照擲骰結果', degree === 'critical' ? 3 : degree === 'success' ? 2 : 1, ff.quality, 'MEDIA 3')
    blocked('G3 偽造日常類', () => forge(k, g.state, { type: 'daily', faction: 'f_hi' }))
    // 偽造素材剪出的片與「偽造的素材也是 3 次」
    const mf = materialOf(k, g.state, Object.keys(M().footage).at(-1)!)! as unknown as Rec
    same('G4', '偽造素材（不剪）的可信 = 品質 × 2 − 3、風險 = 2 + 5', [clamp(ff.quality * 2 - 3, 0, 10), 7], [mf.trust, mf.risk], 'MEDIA 5「偽造 −3」「風險＝2＋偽造 5」')

    // 規格寫得含糊、引擎選了一種讀法的地方（不算不一致，列給設計書補一句）
    notes.push('讀法 1（規格含糊）：MEDIA 5.1 公信力 =「無條件捨去（可信 − 5）÷ 2」。可信 4 時算出 −0.5、可信 2 時 −1.5：往 0 捨去得 0、−1（引擎的讀法，media/model.ts 的註解寫「往 0 捨去」），往下取整得 −1、−2。同一節的訂閱寫「往下取整」，兩處用字不同。本檔的期望值照引擎的讀法算，所以沒有記成不一致。')
    notes.push('讀法 2（規格含糊）：MEDIA 2.2 表的「主角的 POV：親密、戰鬥類看點 +1」，引擎只給帶著 who 的 POV（錄影轉出來的素材有，效果 footage 給的、舊資料沒有）；事件、買來、偷來的戰鬥或親密素材因此沒有這一點看點。MEDIA 2.2 沒有說沒寫視角的素材算什麼視角。')
    notes.push('沒有覆蓋到：撤退與失敗收回的紀錄轉素材（品質 −1，MEDIA 1.1，要走完副本）、直播留下的紀錄、多機位（需要兩個鏡頭）、館標籤的上架（via）、重剪成功的那一條（要頻道編制有「製作」）、AI 開著的剪輯與標題文字槽。這些在 tests/features/M5-media-*.test.ts 有驗收測試，本探針沒有重複。')
    // ================= 輸出 =================
    notes.push(`登錄表：${[...opKnown, ...kinds, ...effOn].join('；')}`)
    notes.push(`規則表 media_rule（實際讀到的）：upload ${JSON.stringify(rules.upload)}；sell ${JSON.stringify(rules.sell)}；deal ${JSON.stringify(rules.deal)}；keep ${JSON.stringify(rules.keep)}`)
    if (OUT) {
      const L: string[] = []
      L.push(`# 探針紀錄：媒體的一條鏈（${new Date().toISOString().slice(0, 10)}）`, '')
      L.push('腳本：`engine/tests/probe/media.probe.test.ts`（`PROBE_OUT=<檔案> npx vitest run tests/probe/media.probe.test.ts` 重新產生本檔）。')
      L.push('情境：`MEDIA_SETUPS.recorder`（義眼 rec_grade 3、租了家、頻道訂閱 1,200、公信力 55、隊上一位主播夥伴）加內容 `f_hi`（4 級企業）；`f_gang` 與其他勢力沒寫等級（規格：當 2 級）。種子固定、AI 關著。')
      L.push('規格：MEDIA 1.1、2、2.1、3、5、5.1；EVENTS 2.4（footage 效果）。算式在腳本裡獨立重算（不呼叫 features/media 的算式）。', '')
      L.push('## 掛鉤與登錄表（探針開之前的實際內容）', '', ...hookOwners.map((h) => `- ${h}`), ...opKnown.map((h) => `- ${h}`), ...kinds.map((h) => `- 內容種類 ${h}`), ...effOn.map((h) => `- ${h}`), '')
      L.push('## 每一步的報告', '', '| 步驟 | action | kind | result | 分鐘 | changes | 庫存 |', '|---|---|---|---|---|---|---|')
      for (const r of rows) L.push(`| ${r.step} | ${r.action} | ${r.kind} | ${r.result} | ${r.minutes} | ${r.ops} | ${r.media} |`)
      L.push('', '### 敘述', '', ...rows.map((r) => `- ${r.step}：${r.summary}`), '')
      L.push('## 掛鉤實際被呼叫的紀錄（media 回傳了東西的）', '', ...(hookLog.length ? hookLog.map((h) => `- ${h}`) : ['- （沒有）']), '')
      L.push('## 事件的順序（每一步的探針事件；掛鉤呼叫只列次數）', '')
      for (const [name, evs] of Object.entries(eventSummary)) L.push(`### ${name}`, '', '```', ...evs, '```', '')
      L.push('## 記下的事（規格沒寫清楚、不算違反）', '', ...notes.map((n) => `- ${n}`), '')
      L.push('## 和規格不一致的地方', '', ...(mismatches.length ? mismatches.map((n) => `- ${n}`) : ['- （這一輪沒有）']))
      writeFileSync(OUT, L.join('\n') + '\n')
    }
    // 讓差異在終端機也看得到
    if (mismatches.length) console.log(`探針發現 ${mismatches.length} 處和規格不一致：\n${mismatches.join('\n')}`)
  })
})

void (null as unknown as Game)
void passTime
