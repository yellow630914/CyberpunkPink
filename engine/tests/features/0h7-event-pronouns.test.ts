// 0h7：事件文字裡的人稱代換（director 的 fillPronouns；EVENTS 2.1 節「文字裡的人稱」）。
// 性別未定的生成角色，事件文字寫 `{他}`（$a）、`{b.他}`（$b），引擎在顯示（eventView）、報告（event.open、event.choose）與給 AI 前，
// 照登場角色實際的性別換成他或她；性別不明換「對方」。不變式 3081、3082。
// 資料那一半：tools/import/tests/test_0h7.py（轉檔器）；這裡的 describe 最後一組讀正式包。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Report } from '../../src'
import { NEUTRAL_PRONOUN, PRONOUN_OF_GENDER, chooseOption, directorFeature, eventRunFeature, eventView, fillNames, fillPronouns } from '../../src/features/director'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

/** 登場的人：gen.occupation 寫性別 id 就生成那個性別的人；寫 'none' 生成沒有性別的人；其餘不答（臨時角色）。 */
const castStub: Feature = {
  id: 'cast_stub',
  install(k) {
    k.hooks.on('director.cast', 'cast_stub', ({ spec }) => {
      const occ = (spec.gen as Rec | undefined)?.occupation
      if (typeof occ !== 'string') return undefined
      const id = `gen_${spec.role}_${occ}`
      const actor = makeActor({ id, name: `${occ}的人`, role: 'npc', ...(occ === 'none' ? { gender: undefined } : { gender: occ as never }) })
      return { actor: id, changes: [{ op: 'actor.add', actor }] }
    })
  },
}

const opt = (id: string, text: string, outcomes: Rec[] = []): Rec => ({ id, text, outcomes: { any: outcomes } })
const EVENTS: Rec[] = [
  {
    id: 'ev_one', scope: 'street', triggers: ['enter_block'], text: '$a 靠在牆上。{他}說{他}在等人，{他}的手在抖。',
    cast: [{ role: 'a', gen: { occupation: 'female' } }], stages: [{ text: '{她}又說了一次。', options: [opt('o1', '問對方', [{ kind: 'rumor', text: '{他}公司的事' }])] }],
  },
  { id: 'ev_two', scope: 'street', triggers: ['enter_block'], text: '$a 和 $b 站在門口。{他}笑了，{b.他}沒笑。', cast: [{ role: 'a', gen: { occupation: 'male' } }, { role: 'b', gen: { occupation: 'female' } }], options: [opt('o1', '走開')] },
  { id: 'ev_none', scope: 'street', triggers: ['enter_block'], text: '$a 靠在牆上。{他}沒說話。', cast: [{ role: 'a', gen: { occupation: 'none' } }], options: [opt('o1', '走開')] },
  { id: 'ev_temp', scope: 'street', triggers: ['enter_block'], text: '{他}沒說話。{c.他}也沒有。', cast: [{ role: 'a', gen: {} }], options: [opt('o1', '走開')] },
]
const PACK: ContentPack = {
  id: 'h7_events',
  content: { event_scope: [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }], event: EVENTS } as unknown as ContentPack['content'],
}
const open = (event: string): { g: ReturnType<typeof makeGame>['game']; opened: Report } => {
  const { game: g } = makeGame({ features: [directorFeature, eventRunFeature, castStub], content: [PACK], seed: 7 })
  const out = g.launch('event', { event }, { by: 'caller', ref: 'x1' })
  const opened = (Array.isArray(out) ? out : ((out as Rec).reports as Report[])).find((r) => r.action === 'event.open')!
  return { g, opened }
}

describe('不變式 3081：事件文字的 {他} 照登場角色的性別換成他或她（0h7）', () => {
  it('fillPronouns：{他}、{她} 都是 $a 的；{b.他} 是 $b 的；性別不明或沒有那個角色換「對方」；沒有代號的原樣', () => {
    const names = { 'a.他': '她', 'b.他': '他' }
    expect(fillPronouns('{他}說{她}的手，{b.他}的手。', names)).toBe('她說她的手，他的手。')
    expect(fillPronouns('{c.他}說、{他}說', { 'a.他': '他' })).toBe(`${NEUTRAL_PRONOUN}說、他說`)
    expect(fillPronouns('{他}說', {})).toBe(`${NEUTRAL_PRONOUN}說`)
    expect(fillPronouns('其他人說他們不知道，{ok}。', names)).toBe('其他人說他們不知道，{ok}。')
  })

  it('fillNames 一併換名字與人稱（同一個字串）', () => {
    expect(fillNames('$a 說{他}來了。', { a: '小林', 'a.他': '她' })).toBe('小林 說她來了。')
    expect(fillNames('$a.faction 的人，{他}來了。', { a: '小林', 'a.faction': '緋櫻重工', 'a.他': '他' })).toBe('緋櫻重工 的人，他來了。')
  })

  it('性別對照：女性、TS、扶他是她，男性、男娘是他', () => {
    expect(PRONOUN_OF_GENDER).toEqual({ female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' })
  })

  it('eventView：女性登場角色的正文（含第一段的字）換成她', () => {
    const { g } = open('ev_one')
    const v = eventView(g.k, g.state)!
    expect(v.text).toBe('female的人 靠在牆上。她說她在等人，她的手在抖。\n她又說了一次。')
    expect(v.text).not.toMatch(/[{}]/)
  })

  it('event.open 的報告（摘要、時間軸）也換好：AI 的 event_open 與日誌讀到的是這份，不再是模板原字', () => {
    const { g, opened } = open('ev_one')
    expect(opened.outcome.summary).toBe(eventView(g.k, g.state)!.text)
    expect(opened.timeline.find((b) => b.tag === 'event.open')!.text).toBe(opened.outcome.summary)
    expect(opened.outcome.summary).not.toMatch(/[{}$]/)
  })

  it('男性是他；兩位登場角色各用各的代號', () => {
    const { g, opened } = open('ev_two')
    expect(opened.outcome.summary).toBe('male的人 和 female的人 站在門口。他笑了，她沒笑。')
    expect(eventView(g.k, g.state)!.text).toBe(opened.outcome.summary)
  })

  it('登場角色沒有性別、或代號對不上（臨時角色、沒有那個角色）：換成「對方」，不把 {他} 留給玩家', () => {
    const none = open('ev_none')
    expect(none.opened.outcome.summary).toBe('none的人 靠在牆上。對方沒說話。')
    expect(eventView(none.g.k, none.g.state)!.text).toBe('none的人 靠在牆上。對方沒說話。')
    const temp = open('ev_temp')
    expect(eventView(temp.g.k, temp.g.state)!.text).toBe('對方沒說話。對方也沒有。')
  })

  it('選項結果效果的 text（傳聞、記憶）也換：報告的「聽到一則傳聞」是她的公司', () => {
    const { g } = open('ev_one')
    const lines = g.commit(chooseOption(g.k, g.state, 'o1')).flatMap((r: Report) => r.narration?.results ?? [])
    expect(lines).toContain('聽到一則傳聞：她公司的事')
  })
})

describe('不變式 3082：正式包的事件文字（0h7）', () => {
  const pack = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: { event: Rec[] } }
  const hasToken = (e: Rec): boolean => /\{(?:[a-d]\.)?他\}/.test(JSON.stringify(e))

  it('用了 {他} 的事件代號都在登場表裡，或是接過來的事件；事件名沒有代號；沒有留下其他寫法的花括號', () => {
    const tokened = pack.content.event.filter(hasToken)
    expect(tokened.length).toBeGreaterThanOrEqual(130)
    for (const e of tokened) {
      // {他} 指 $a、{b.他} 指 $b：用到的代號都要在登場表裡；沒有登場表的只能是別的事件接過來的（沿用上一件的人）
      const used = [...JSON.stringify(e).matchAll(/\{(?:([a-d])\.)?他\}/g)].map((m) => m[1] ?? 'a')
      if (e.cast && !e.chain_only) for (const role of used) expect(e.cast.some((r: Rec) => r.role === role), `${e.id} ${role}`).toBe(true)
      else expect(e.chain_only, e.id).toBe(true)
      if (!e.id.startsWith('wa_kiss_')) expect(e.scope, e.id).not.toBe('rogue_ai')   // v0.1.7 F9：仙女之吻的登場角色是城裡的人
    }
    for (const e of pack.content.event) {
      expect(e.name ?? '', e.id).not.toMatch(/[{}]/)
      const stray = (JSON.stringify(e).match(/\{[^}]*\}/g) ?? []).filter((m) => !/^\{(?:[a-d]\.)?他\}$/.test(m) && !m.includes('"'))
      expect(stray, e.id).toEqual([])
    }
  })

  it('每個用了 {他} 的事件，載入、開起來、換完之後正文沒有剩下的花括號', () => {
    // 正式包的事件格式照驗（載入包的檢查由 check-pack 與資料測試做）；這裡只驗：文字經 fillNames 之後不留 {…}
    for (const e of pack.content.event.filter(hasToken)) {
      const texts: string[] = []
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) n.forEach(walk)
        else if (n && typeof n === 'object') Object.entries(n).forEach(([k, v]) => (k === 'text' && typeof v === 'string' ? texts.push(v) : walk(v)))
      }
      walk(e)
      for (const t of texts) expect(fillNames(t, { a: 'A', 'a.他': '她', 'b.他': '他' }), e.id).not.toMatch(/\{(?:[a-d]\.)?他\}/)
    }
  })
})
