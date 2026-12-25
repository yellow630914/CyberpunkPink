// 0ez（dev/work/0ez-pc-as-other.md）：主角被當成別人（測試 session P5，玩家角度）。
//   在家睡覺的紀錄「你在主角的單位睡了一覺……露本來就沒有什麼傷」：同一份報告前一句稱「你」、後一句稱主角的名字，AI 把露當成另一個人；
//   地點列寫「主角的單位」。修法：結果句的人用核心的 entryWho（主角寫「你」、別人寫名字）；住處的設施名不帶「主角」。
// 規格：docs/systems/PROMPTS.md 6.7 節（視角預設第二人稱，protagonist 寫成「你」）；用字照 gear、scene、curtain、quest 既有的「主角是你」寫法。
// 不變式 (待編號)：報告給玩家與給 AI 的結果句裡，主角是「你」，不出現主角自己的名字或「主角」二字當第三人稱；正式世界的地點名不帶「主角」。
// 用正式包 engine/packs/base/pack.json（睡覺那幾條）與一小包假資料（斷線靜修）；固定種子、AI 關閉。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Report, ReportDraft } from '../../src'
import type { SpecialMapEntry } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits, creationOpening } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { characterFeature } from '../../src/features/character'
import { breathDraft, restFeature, sleepDraft } from '../../src/features/rest'
import { retreatLeaveDraft, retreatOf, retreatStayDraft, sinkFeature, therapyDraft } from '../../src/features/sink'
import { arrive, worldFeature } from '../../src/features/world'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeGame } from '../../src/testkit'

const PC_NAME = '露'
const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const FORMAL = JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function newFormal(): Game {
  return new Game({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    strict: true,
    ai: { ai: 0 },
  } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', origin) as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: PC_NAME, gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function newPlayer(origin: string): Game {
  const g = newFormal()
  const draft = draftFor(g, origin)
  g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}

/** 一份報告給玩家看的所有句子（摘要、每一拍、定案的結果）。 */
const textsOf = (r: Pick<Report, 'outcome' | 'timeline' | 'narration'>): string[] => [r.outcome.summary, ...r.timeline.map((b) => b.text), ...(r.narration?.results ?? [])]
const draftTexts = (d: ReportDraft): string[] => [d.outcome.summary, ...d.timeline.map((b) => b.text), ...(d.narration?.results ?? [])]

/** 主角是「你」：句子裡沒有主角自己的名字，也沒有把主角稱成「主角」。 */
function expectPcIsYou(texts: readonly string[], name: string = PC_NAME): void {
  for (const t of texts) {
    expect(t, `句子裡出現主角的名字：${t}`).not.toContain(name)
    expect(t, `句子裡把主角稱成「主角」：${t}`).not.toMatch(/主角/)
  }
}

describe('0ez 正式世界：在家睡覺，主角是「你」', () => {
  it('建一個叫露的角色（蜂巢出身）回家睡覺：結果句與地點名沒有「主角的」，也沒有把露當另一個人', () => {
    const g = newPlayer('hive')
    const before = g.state.time
    const rs = g.commit(sleepDraft(g.k, g.state))
    expect(g.state.time).not.toEqual(before)
    const rep = rs.find((r) => r.action === 'rest.sleep')!
    expect(rep).toBeTruthy()
    const texts = textsOf(rep)
    expectPcIsYou(texts)
    // 第一句：你在（住處的設施名）睡了一覺；後面的描寫也是「你」，不是另一個人
    expect(rep.outcome.summary).toMatch(/^你在自己的住處「四號塔的單位」睡了一覺（8 小時）。(醒來時是[^。]+。)?你本來就沒有什麼傷，睡得很安穩。$/)
    expect(rep.timeline[0]!.text).toMatch(/^你在自己的住處「四號塔的單位」睡了一覺（8 小時）。(醒來時是[^。]+。)?$/)
    // 0hs 起睡醒時多一句「醒來時是…」（rest/model.ts），描寫那一句在它之後
    expect(rep.timeline.map((t) => t.text)).toContain('你本來就沒有什麼傷，睡得很安穩。')
    // 地點名：站的設施、街區、區的名字（地點列用的就是這些）
    const where = g.state.location
    const block = g.k.content.get<{ id: string; name: string; look?: string; facilities?: Record<string, { name: string }> }>('block', where.block!)!
    const placeLine = [g.k.content.get<{ id: string; name: string }>('district', where.district!)?.name, block.name, block.facilities?.[where.facility!]?.name].join(' · ')
    expect(placeLine).toBe('蜂巢 · 四號塔 · 四號塔的單位')
    expect(placeLine).not.toMatch(/主角|露/)
    expect(block.look ?? '').not.toMatch(/主角/)
  })

  it('給 AI 的報告：protagonist 是露、視角第二人稱；摘要、經過與定案的結果裡主角都是「你」', () => {
    const g = newPlayer('hive')
    const draft = sleepDraft(g.k, g.state)
    const input = narrateInputOf(g.k, g.state, draft, 'daily')
    const report = input.report as Record<string, unknown>
    expect(report.protagonist).toBe(PC_NAME)
    expect(report.pov).toBe('second')
    const prose = [String(report.summary), ...(report.timeline as string[]), ...input.results]
    expectPcIsYou(prose)
    expect(prose.join('')).toContain('你')
    // 給 AI 的地點描述（場景層的街區描述 look）：不是「主角住的塔」
    const place = g.k.prompts.desc.get('block')!.read(g.state, g.state.location.block!, { adult: false } as never)!
    expect(place.name).toBe('四號塔')
    expect(JSON.stringify(place)).not.toMatch(/主角/)
  })

  it('七個出身的家：睡一覺的句子都沒有主角的名字與「主角」', () => {
    for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
      const g = newPlayer(origin)
      const rep = g.commit(sleepDraft(g.k, g.state)).find((r) => r.action === 'rest.sleep')!
      expectPcIsYou(textsOf(rep))
      expect(rep.outcome.summary.startsWith('你在'), origin).toBe(true)
    }
  })

  it('喘口氣也是：傷勢的描寫寫「你」，不寫主角的名字', () => {
    const g = newPlayer('hive')
    g.state.actors.pc!.hp = 5
    const rep = g.commit(breathDraft(g.k, g.state)).find((r) => r.action === 'rest.breath')!
    expectPcIsYou(textsOf(rep))
    expect(rep.outcome.summary).toContain('你的傷勢緩了一些。')
  })

  it('正式世界的區、街區、設施名與街區的 look 不帶「主角」（資料；地點列與給 AI 的所在地讀的就是它們）', () => {
    const bad: string[] = []
    for (const d of FORMAL.content.district ?? []) if (/主角/.test(String(d.name))) bad.push(`district ${d.id} name`)
    for (const b of FORMAL.content.block ?? []) {
      if (/主角/.test(String(b.name))) bad.push(`block ${b.id} name`)
      if (/主角/.test(String(b.look ?? ''))) bad.push(`block ${b.id} look`)
      for (const [fid, f] of Object.entries((b.facilities ?? {}) as Record<string, { name?: string }>)) if (/主角/.test(String(f.name ?? ''))) bad.push(`block ${b.id} ${fid} name`)
    }
    for (const r of FORMAL.content.residence ?? []) if (/主角/.test(String(r.name))) bad.push(`residence ${r.id} name`)
    expect(bad).toEqual([])
  })
})

describe('0ez 同類：別的功能的結果句，主角是「你」', () => {
  const MAP: SpecialMapEntry = {
    id: 'm_street', kind: 'street', size: [6, 3],
    sheets: [{
      id: 'street', name: '街', size: [6, 3], layout: ['##F###', 'E1..2E', '######'],
      cells: [{ id: 'F1', at: [2, 0], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 1], mark: 'E', name: '東口' }],
      spots: [{ id: '!1', at: [1, 1], cover: 'sparse' }, { id: '!2', at: [4, 1], cover: 'dense' }],
    }],
  } as never
  const PACK: ContentPack = {
    id: '0ez',
    content: {
      special_map: [MAP], facility_type: [{ id: 'fac_retreat', name: '傳教所', therapy: { kind: 'retreat' } }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
      block: [{ id: 'b_street', district: 'd_hive', name: '療養街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_retreat', name: '傳教所' } } }],
    } as never,
  }
  const mk = (sink: number) => makeGame({
    features: [characterFeature, worldFeature, restFeature, sinkFeature], content: [PACK], seed: 7,
    pc: { name: PC_NAME, hp: 40, sink }, patch: { time: { day: 3, hour: 10, minute: 0 } } as never,
  }).game
  const draft = (changes: ReportDraft['changes'], action: string): ReportDraft => ({ kind: 'action', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

  it('斷線靜修：開始、待一天、提早離開、結算（含沉溺 100 以上的那一句：同一句裡前面是名字、後面是「你」）', () => {
    const g = mk(30)
    g.commit(arrive(g.k, g.state, 'b_street', 'F1'))
    const begin = therapyDraft(g.k, g.state, { kind: 'retreat' })
    expectPcIsYou(draftTexts(begin))
    expect(begin.outcome.summary.startsWith('你在傳教所'.slice(0, 1))).toBe(true)
    g.commit(begin)
    expect(retreatOf(g.state)).not.toBeNull()
    expectPcIsYou(draftTexts(retreatStayDraft(g.k, g.state)))
    expectPcIsYou(draftTexts(retreatLeaveDraft(g.k, g.state)))
    // 時間到了：結算（沉溺低：腦子清楚了一些）
    const rs = g.commit(draft([{ op: 'time', minutes: 3 * 1440 }], 'event.test'))
    const settled = rs.find((r) => r.action === 'sink.retreat')!
    expect(settled).toBeTruthy()
    expectPcIsYou(textsOf(settled))
    expect(settled.outcome.summary).toMatch(/^你在傳教所斷了線/)
  })

  it('斷線靜修結算時沉溺已經 100 以上：「你在傳教所斷了線……可是你已經不想回去了」不把主角寫成別人', () => {
    const g = mk(98)
    g.commit(arrive(g.k, g.state, 'b_street', 'F1'))
    g.commit(therapyDraft(g.k, g.state, { kind: 'retreat' }))
    g.commit(draft([{ op: 'actor.track', id: 'pc', track: 'sink', delta: 4 }], 'event.test'))
    const rs = g.commit(draft([{ op: 'time', minutes: 3 * 1440 }], 'event.test'))
    const settled = rs.find((r) => r.action === 'sink.retreat')!
    expectPcIsYou(textsOf(settled))
    expect(settled.outcome.summary).toContain('你在傳教所斷了線')
    expect(settled.outcome.summary).toContain('可是你已經不想回去了')
  })

  it('夥伴的句子照舊寫名字（不是主角就不改）：喘口氣時隊上的夥伴', () => {
    const g = makeGame({
      features: [characterFeature, worldFeature, restFeature], seed: 3, pc: { name: PC_NAME, hp: 10 },
      actors: [{ id: 'mate', name: '小麥', role: 'companion', age: 22, gender: 'female', perks: [], hp: 10, load: 0, afterglow: 0, sink: 0, conditions: [], attrs: { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }, skills: {}, ext: {} }],
      patch: { party: ['pc', 'mate'] } as never,
    }).game
    const rep = g.commit(breathDraft(g.k, g.state)).find((r) => r.action === 'rest.breath')!
    const joined = textsOf(rep).join('')
    expect(joined).not.toContain(PC_NAME)
    expect(joined).toContain('你的傷勢緩了一些。')
    expect(joined).toContain('小麥的傷勢緩了一些。')
  })
})

describe('0ez 同類：給 AI 與給玩家的固定句', () => {
  it('開場白的 <story>：玩家寫的背景前面是「你的背景：」，不是「主角的背景：」', () => {
    const g = newFormal()
    const draft = { ...draftFor(g, 'hive'), background: '在塔裡長大，母親是洗衣工。' } as CreationDraft
    g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draft) })
    const story = creationOpening(g.k, g.state, g.state.reports)!.story
    expect(story).toContain('你的背景：在塔裡長大，母親是洗衣工。')
    expect(story.join('\n')).not.toMatch(/主角/)
  })
})
