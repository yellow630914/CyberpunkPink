// 0an（0s 測試 session 的重要發現 1；dev/work/0s-f1-schema.md；dev/adr/0086；PROMPTS 2.13「結構化輸出的 schema」）。
// 真打 Anthropic 時多數任務的 output schema 被 400 拒絕（object 沒寫 additionalProperties: false）。這張是共用的檢查：
// 走過每一個註冊的任務實際會送出的 schema（固定的那一份，與照樣本輸入算出來的那一份），遞迴驗證合不合結構化輸出的規定；
// 新任務寫錯 schema，這裡（與 TaskRegistry.register、FakeProvider 的 strictSchema）在一般測試就紅。

import { describe, expect, it } from 'vitest'
import type { AiEvent, AiRequest, Provider, TaskDef } from '../../src'
import {
  AiError, FakeProvider, OUTPUT_SCHEMA_MAX_OPTIONAL, OUTPUT_SCHEMA_MAX_UNIONS, STRING_LIST, TaskRegistry, connectionTest,
  formOutputSchema, intentOutputSchema, objectSchema, outputSchemaProblems, taskSchemaOf, textOutputSchema,
} from '../../src'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'
import * as PROMPTS from '../../data/prompts'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, unknown>
const SAMPLES = (PROMPTS as unknown as { PROMPT_SAMPLES: Record<string, Array<{ id: string; input: unknown; adult?: boolean }>> }).PROMPT_SAMPLES
const game = () => makeGame({ fake: new FakeProvider(), features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS } as never).game

/** 一份 schema 裡每一個 object 節點（含根）。 */
function objects(node: unknown, at = '(root)', out: Array<[string, Rec]> = []): Array<[string, Rec]> {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return out
  const n = node as Rec
  if (n.type === 'object' || 'properties' in n) out.push([at, n])
  if (n.properties && typeof n.properties === 'object') for (const [k, v] of Object.entries(n.properties as Rec)) objects(v, `${at}.${k}`, out)
  if (n.items) objects(n.items, `${at}[]`, out)
  if (Array.isArray(n.anyOf)) n.anyOf.forEach((s, i) => objects(s, `${at}.anyOf[${i}]`, out))
  return out
}
const hasKey = (node: unknown, key: string): boolean =>
  !!node && typeof node === 'object' && (Object.hasOwn(node as object, key) || Object.values(node as Rec).some((v) => hasKey(v, key)))

describe('0an：outputSchemaProblems（結構化輸出的規定）（不變式 2819）', () => {
  it('0s 抓到的那一種：object 沒寫 additionalProperties: false（根、巢狀、陣列的元素都要）', () => {
    expect(outputSchemaProblems({ type: 'object', properties: { a: { type: 'string' } } })).toEqual(['(root)：object 要寫 additionalProperties: false'])
    const nested = { type: 'object', additionalProperties: false, properties: { moves: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string' } } } } } }
    expect(outputSchemaProblems(nested)).toEqual(['(root).moves[]：object 要寫 additionalProperties: false'])
  })

  it('additionalProperties 是 schema 物件（動態鍵）也不行；object 要列 properties', () => {
    const p = outputSchemaProblems({ type: 'object', additionalProperties: { type: 'string' } })
    expect(p).toContain('(root)：object 要寫 additionalProperties: false')
    expect(p).toContain('(root)：object 要在 properties 列出每一個鍵')
  })

  it('不支援的關鍵字：maxItems、minimum、maxLength、oneOf、pattern、$ref；minItems 只收 0、1', () => {
    const base = (prop: Rec) => objectSchema({ x: prop })
    expect(outputSchemaProblems(base({ type: 'array', items: { type: 'string' }, maxItems: 12 }))[0]).toMatch(/\(root\)\.x\.maxItems：結構化輸出不支援/)
    expect(outputSchemaProblems(base({ type: 'integer', minimum: 0 }))[0]).toMatch(/minimum/)
    expect(outputSchemaProblems(base({ type: 'string', maxLength: 40 }))[0]).toMatch(/maxLength/)
    expect(outputSchemaProblems(base({ oneOf: [{ type: 'string' }] })).join()).toMatch(/oneOf/)
    expect(outputSchemaProblems(base({ type: 'string', pattern: '^a' }))[0]).toMatch(/pattern/)
    expect(outputSchemaProblems(base({ $ref: '#/$defs/a' })).join()).toMatch(/\$ref/)
    expect(outputSchemaProblems(base({ type: 'array', items: { type: 'string' }, minItems: 2 }))).toEqual(['(root).x.minItems：只支援 0 或 1'])
    expect(outputSchemaProblems(base({ type: 'array', items: { type: 'string' }, minItems: 1 }))).toEqual([])
  })

  it('required 只能寫 properties 有的鍵；根要是 object；enum 只放原始值；anyOf 不和 type 同層；array 要有 items', () => {
    expect(outputSchemaProblems({ type: 'object', properties: {}, required: ['a'], additionalProperties: false })).toEqual(['(root).required：a 不在 properties 裡'])
    expect(outputSchemaProblems({ type: 'array', items: { type: 'string' } })[0]).toMatch(/根要是 type: object/)
    expect(outputSchemaProblems(objectSchema({ x: { enum: [{ a: 1 }] } }))[0]).toMatch(/enum/)
    expect(outputSchemaProblems(objectSchema({ x: { type: 'string', anyOf: [{ type: 'string' }] } }))[0]).toMatch(/anyOf 不能和 type/)
    expect(outputSchemaProblems(objectSchema({ x: { type: 'array' } }))[0]).toMatch(/array 要在 items/)
    expect(outputSchemaProblems(objectSchema({ x: { type: 'string', format: 'regex' } }))[0]).toMatch(/format/)
    expect(outputSchemaProblems(objectSchema({ x: {} }))[0]).toMatch(/要寫 type/)
  })

  it(`選填的欄位最多 ${OUTPUT_SCHEMA_MAX_OPTIONAL} 個、聯集最多 ${OUTPUT_SCHEMA_MAX_UNIONS} 個（整份合計）`, () => {
    const many = (n: number, s: Rec) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, s]))
    expect(outputSchemaProblems(objectSchema(many(OUTPUT_SCHEMA_MAX_OPTIONAL, { type: 'string' }), []))).toEqual([])
    expect(outputSchemaProblems(objectSchema(many(OUTPUT_SCHEMA_MAX_OPTIONAL + 1, { type: 'string' }), [])).join()).toMatch(/選填的欄位/)
    const union = { anyOf: [{ type: 'string' }, { type: 'null' }] }
    expect(outputSchemaProblems(objectSchema(many(OUTPUT_SCHEMA_MAX_UNIONS, union)))).toEqual([])
    expect(outputSchemaProblems(objectSchema(many(OUTPUT_SCHEMA_MAX_UNIONS + 1, union))).join()).toMatch(/聯集/)
  })

  it('合格的寫法：objectSchema、STRING_LIST、巢狀、anyOf、enum、const、format、description', () => {
    const ok = objectSchema({
      a: STRING_LIST, b: { type: 'integer', description: '說明' }, c: objectSchema({ d: { enum: ['x', 'y'] } }, []),
      e: { anyOf: [{ type: 'string' }, { type: 'null' }] }, f: { const: 1 }, g: { type: 'string', format: 'date-time' }, h: { type: ['string', 'null'] },
    }, ['a'])
    expect(outputSchemaProblems(ok)).toEqual([])
  })
})

describe('0an：每一個任務實際送出的 schema（不變式 2819、2821）', () => {
  const g = game()
  const ids = g.tasks.ids()
  const defs = ids.map((id) => g.tasks.get(id)! as TaskDef<unknown, unknown>)

  it('固定的 schema（不是函式的）每一份都合規定；每一個 object 都寫 additionalProperties: false', () => {
    const fixed = defs.filter((d) => d.schema && typeof d.schema !== 'function')
    expect(fixed.map((d) => d.id)).toEqual(expect.arrayContaining(['judge', 'relate', 'scene_gate', 'scene_turn', 'scene_talk', 'sex_record', 'sink', 'tendency', 'design_part', 'prompt_review']))
    for (const d of fixed) {
      const s = (d.schema as { schema: Rec }).schema
      expect(outputSchemaProblems(s), d.id).toEqual([])
      for (const [at, o] of objects(s)) expect(o.additionalProperties, `${d.id} ${at}`).toBe(false)
    }
  })

  it('照樣本輸入算出來的 schema（文字槽、判讀、填表……每一個有樣本的任務）：preview 的請求帶的那一份合規定', () => {
    const seen: string[] = []
    for (const [task, list] of Object.entries(SAMPLES)) {
      if (!ids.includes(task)) continue
      for (const s of list) {
        const req = g.prompts.preview(task, structuredClone(s.input), s.adult === true ? { adult: true } : {}).request
        if (!req.schema) continue
        seen.push(task)
        expect(outputSchemaProblems(req.schema.schema), `${task}/${s.id}`).toEqual([])
        for (const [at, o] of objects(req.schema.schema)) expect(o.additionalProperties, `${task}/${s.id} ${at}`).toBe(false)
      }
    }
    expect([...new Set(seen)]).toEqual(expect.arrayContaining(['judge', 'text', 'intent', 'scene_turn']))
  })

  it('output 是 json 的任務都有 schema，只有 reward 沒有（效果的欄位隨種類變，格式寫在 output 那一句）', () => {
    const none = defs.filter((d) => d.output === 'json' && !d.schema).map((d) => d.id)
    expect(none).toEqual(['reward'])
    expect(g.tasks.get('reward')!.prompt?.output).toMatch(/只回一個 JSON 物件/)
  })

  it('enum 只出現在固定的封閉值（judge 的 degree、prompt_review 的 kind、分鏡的 rating）；場景的性質、行動、沉溺的種類都不放 enum（內容篩選與快取）', () => {
    const withEnum = defs.filter((d) => d.schema && typeof d.schema !== 'function' && hasKey((d.schema as { schema: Rec }).schema, 'enum')).map((d) => d.id).sort()
    expect(withEnum).toEqual(['judge', 'prompt_review', 'storyboard'].sort())
  })

  it('函式的 schema 給壞掉的輸入也回一份合規定的（不丟錯）', () => {
    for (const d of defs.filter((x) => typeof x.schema === 'function')) {
      for (const bad of [{}, { limits: null, fields: 'x' }]) {
        const s = taskSchemaOf(d, bad)
        expect(s, d.id).toBeDefined()
        expect(outputSchemaProblems(s!.schema), d.id).toEqual([])
      }
    }
  })
})

describe('0an：動態鍵的任務照輸入算 schema（不變式 2820）', () => {
  it('textOutputSchema：鍵照 limits、全部必填；寫了 lines 的是一串字串', () => {
    const s = textOutputSchema({ title: { max: 20 }, lines: { max: 30, lines: [2, 3] } })
    expect(s).toEqual({ type: 'object', properties: { title: { type: 'string' }, lines: STRING_LIST }, required: ['title', 'lines'], additionalProperties: false })
    expect(outputSchemaProblems(textOutputSchema(undefined))).toEqual([])
  })

  it('intentOutputSchema：picks 的鍵照 fields、全部必填，每一欄一串字串；選項 id 不放 enum', () => {
    const s = intentOutputSchema({ mood: { name: '氣氛', min: 1, max: 1, from: [{ id: 'calm', name: '平靜' }] } })
    expect(s).toEqual(objectSchema({ picks: objectSchema({ mood: STRING_LIST }) }))
    expect(hasKey(s, 'enum')).toBe(false)
  })

  it('formOutputSchema：pick 一串字串、int 整數、text 字串或一串字串、rows 一串物件；optional 的 text 不必填（列裡也是）', () => {
    const s = formOutputSchema({
      who: { type: 'pick', name: '誰', from: [{ id: 'a', name: 'A' }], min: 1, max: 2 },
      n: { type: 'int', name: '數', min: 0, max: 9 },
      note: { type: 'text', name: '備註', max: 20, optional: true },
      lines: { type: 'text', name: '台詞', max: 20, lines: [1, 2] },
      rows: { type: 'rows', name: '列', min: 1, max: 3, of: { t: { type: 'text', name: '字', max: 10 }, o: { type: 'text', name: '可選', max: 10, optional: true } } },
    }) as Rec
    expect(outputSchemaProblems(s)).toEqual([])
    expect(s.required).toEqual(['who', 'n', 'lines', 'rows'])
    const props = s.properties as Rec
    expect(props.who).toEqual(STRING_LIST)
    expect(props.n).toEqual({ type: 'integer' })
    expect(props.note).toEqual({ type: 'string' })
    expect(props.lines).toEqual(STRING_LIST)
    expect(props.rows).toEqual({ type: 'array', items: objectSchema({ t: { type: 'string' }, o: { type: 'string' } }, ['t']) })
  })
})

describe('0an：寫壞的 schema 在一般測試就紅（不變式 2823、2824）', () => {
  it('TaskRegistry.register：固定的 schema 不合規定就丟錯，訊息點名任務與位置', () => {
    const judge = game().tasks.get('judge')!
    const r = new TaskRegistry({ emit: () => {} } as never)
    expect(() => r.register({ ...judge, id: 'bad_one', schema: { name: 'submit_bad', schema: { type: 'object', properties: { a: { type: 'string' } } } } }))
      .toThrow(/bad_one.*submit_bad.*additionalProperties: false/)
    expect(() => r.register({ ...judge, id: 'good_one', schema: { name: 'submit_good', schema: objectSchema({ a: { type: 'string' } }) } })).not.toThrow()
  })

  it('FakeProvider（strictSchema 預設開）：請求帶壞掉的 schema 丟 bad_request（照真的服務商），不用掉劇本；關掉或不支援結構化輸出時照常回', async () => {
    const req = (schema: Rec): AiRequest => ({ task: 't', system: 's', messages: [{ role: 'user', content: 'u' }], schema: { name: 'x', schema }, meta: { attempt: 1 } })
    const bad = { type: 'object', properties: { a: { type: 'string' } } }
    const drain = async (p: Provider, r: AiRequest): Promise<AiEvent[]> => { const out: AiEvent[] = []; for await (const e of p.request(r, new AbortController().signal)) out.push(e); return out }
    const f = new FakeProvider({ script: [{ json: { a: 'x' } }] })
    const err = await drain(f, req(bad)).then(() => null, (e: unknown) => e)
    expect(err).toBeInstanceOf(AiError)
    expect((err as AiError).kind).toBe('bad_request')
    expect(f.requests).toHaveLength(1)
    const ok = await drain(f, req(objectSchema({ a: { type: 'string' } })))
    expect(ok.filter((e) => e.type === 'text').map((e) => (e as { text: string }).text).join('')).toBe('{"a":"x"}')
    await expect(drain(new FakeProvider({ strictSchema: false, script: [{ json: {} }] }), req(bad))).resolves.toBeDefined()
    await expect(drain(new FakeProvider({ supports: { structured: false }, script: [{ json: {} }] }), req(bad))).resolves.toBeDefined()
  })

  it('連線測試：服務商被拒絕之後當場改「只回 JSON」重送（supports.structured 變 false），結構化輸出那一項算 bad_request 失敗', async () => {
    let structured = true
    const p: Provider = {
      source: { name: 'x', provider: 'fake', model: 'm' },
      get supports() { return { structured, tools: false } },
      async *request(r) {
        if (r.schema) structured = false // 介面的服務商：400 → 記成不支援 → 只回 JSON 重送成功
        yield { type: 'text', text: r.schema ? '{"ok":true}' : '好' }
        yield { type: 'done', stop: 'end' }
      },
    }
    let t = 0
    const rep = await connectionTest(p, { now: () => (t += 1) })
    expect(rep.text.ok).toBe(true)
    expect(rep.structured).toMatchObject({ ok: false, error: { kind: 'bad_request' } })
  })
})
