// pending：M7-image-data（dev/work/M7-image-data.md；dev/work/M7-plan.md 第 35 張；cpp-data）的驗收。
// 現在是紅的：engine/data/image/ 還沒有，engine/data 沒有匯出 IMAGE_DEFAULTS。
// 格式與硬性規則：engine/data/image/README.md（M7-image-fix 定的）。規格：PROMPTS 10.1、10.3、10.8；DATA 第 16 節。
// 做完搬到 engine/tests/data/M7-image-data.test.ts（import 路徑不用改），dev/invariants.md 第 1418 條「哪裡驗」跟著改。
// 跑法：npx vitest run --config vitest.pending.config.ts tests/pending/M7-image-data.test.ts
import { describe, expect, it } from 'vitest'
import { IMAGE_DEFAULTS } from '../../data'
import styles from '../../data/image/styles.json'
import body from '../../data/image/tags/body.json'
import sex from '../../data/image/tags/sex.json'
import priv from '../../data/image/tags/private.json'
import cyber from '../../data/image/tags/cyber.json'
import wear from '../../data/image/tags/wear.json'
import type { Feature, ImagePrompts, ImageSubjectFact, ImageSubjectRef } from '../../src'
import {
  DEFAULT_RULES, Game, IMAGE_H5_RULE, SEX_FACT_KEY, fakeImageFactory, imageSystem, mergeSubject, sanitizeImageDefaults, sheetView, tagExcerpt, tagRuleFor,
} from '../../src'
import { BODY_FIELDS, BODY_FIELD_IDS, PRIVATE_DETAILS, PRIVATE_GROUPS } from '../../src/features/creation'
import { SUBJECT_SEX } from '../../src/features/creation/subject'
import { PART_IDS } from '../../src/features/cyberware/model'
import { NPC_BODY_FIELDS } from '../../src/features/npcs/generate'

const RAW = IMAGE_DEFAULTS as unknown as Record<string, unknown> & { tags: Record<string, unknown>; negative: Record<string, unknown> }
const CLEAN: ImagePrompts = sanitizeImageDefaults(IMAGE_DEFAULTS)
const RULES = { ...DEFAULT_RULES, contentOff: [] }
const PC: ImageSubjectRef = { kind: 'player', id: 'pc' }

/** 一組事實照路由篩過之後，標籤對照摘錄出來的標籤（一條一筆）。 */
function tagsOf(facts: ImageSubjectFact[], o: { adult: boolean; sex?: string } = { adult: false }): string[] {
  const merged = mergeSubject(PC, [{ from: 't', facts, ...(o.sex ? { sex: o.sex } : {}) }])
  if (!merged.ok) return []
  return tagExcerpt(sheetView(merged.sheet, { adult: o.adult, rules: RULES }), CLEAN, RULES).map((e) => e.tags)
}

describe('M7-image-data：IMAGE_DEFAULTS 的形狀', () => {
  it('engine/data 匯出 IMAGE_DEFAULTS；只有認得的欄位，不寫 rules、年齡段、成年體型', () => {
    expect(Object.keys(RAW).sort()).toEqual(['negative', 'sizes', 'style', 'styles', 'tags', 'tweaks'])
    expect(Object.keys(RAW.tags).sort()).toEqual(['facts', 'place', 'places', 'pov'])
  })

  it('引擎清過之後什麼都沒丟（每一格照原樣：寫錯的欄位會被換成程式裡的值）', () => {
    expect(CLEAN.style).toBe(RAW.style)
    expect(CLEAN.styles).toEqual(RAW.styles)
    expect(CLEAN.tags.facts).toEqual(RAW.tags.facts)
    expect(CLEAN.tags.pov).toBe(RAW.tags.pov)
    expect(CLEAN.tags.place).toBe(RAW.tags.place)
    expect(CLEAN.tags.places).toEqual(RAW.tags.places)
    expect(CLEAN.negative).toEqual(RAW.negative)
    expect(CLEAN.tweaks).toEqual(RAW.tweaks)
    expect(CLEAN.sizes).toEqual(RAW.sizes)
  })

  it('標籤對照的檔之間 key 不重複（每個 key 只在一個檔裡）', () => {
    const files = { body, sex, priv, cyber, wear } as Record<string, Record<string, unknown>>
    const all = Object.values(files).flatMap((f) => Object.keys(f))
    expect(new Set(all).size).toBe(all.length)
    expect(Object.keys(CLEAN.tags.facts).sort()).toEqual([...all].sort())
  })
})

describe('M7-image-data：硬性規則（使用者裁決）', () => {
  it('負面提示詞一般與成人各一組、不是空的', () => {
    for (const k of ['general', 'adult'] as const) {
      expect(typeof RAW.negative[k]).toBe('string')
      expect((RAW.negative[k] as string).trim()).not.toBe('')
    }
  })

  it('年齡段與成年體型是空的；H5 那一句照舊接在兩個任務的系統提示最後', () => {
    expect(CLEAN.tags.age).toEqual([])
    expect(CLEAN.tags.body).toBe('')
    for (const task of ['image_prompt', 'storyboard'] as const) expect(imageSystem(task, CLEAN).endsWith(IMAGE_H5_RULE)).toBe(true)
  })
})

describe('M7-image-data：畫風、微調、尺寸', () => {
  it('畫風三到四種、id 不重複、文字不是空的；預設是 neon（賽博龐克、霓虹、深紫黑）', () => {
    expect(styles.styles.length).toBeGreaterThanOrEqual(3)
    expect(styles.styles.length).toBeLessThanOrEqual(4)
    expect(new Set(styles.styles.map((s) => s.id)).size).toBe(styles.styles.length)
    for (const s of styles.styles) {
      expect(s.id).toMatch(/^[a-z0-9_]+$/)
      expect(s.name.trim()).not.toBe('')
      expect(s.text.trim()).not.toBe('')
    }
    expect(CLEAN.style).toBe('neon')
  })

  // 0ek-E（D1、D2）：照 ElondiaRPG 的七個預設；小幅變化與自己寫一句的文字是空的，修正崩壞帶負面；插圖只給小幅變化、修正崩壞、自己寫一句
  it('微調照 ElondiaRPG 的七個：小幅變化、四種表情、修正崩壞、自己寫一句；強度在 0～1；插圖能用的三個標 scene', () => {
    expect(CLEAN.tweaks.map((t) => [t.id, t.name])).toEqual([
      ['variation', '小幅變化'], ['smile', '微笑'], ['shy', '害羞'], ['angry', '生氣'], ['sad', '難過'], ['fix', '修正崩壞'], ['custom', '自己寫一句'],
    ])
    expect(CLEAN.tweaks.find((t) => t.id === 'custom')!.text).toBe('')
    expect(CLEAN.tweaks.find((t) => t.id === 'variation')!.text).toBe('')
    expect(CLEAN.tweaks.find((t) => t.id === 'fix')!.negative).toContain('bad hands')
    expect(CLEAN.tweaks.filter((t) => t.scene === true).map((t) => t.id)).toEqual(['variation', 'fix', 'custom'])
    for (const t of CLEAN.tweaks) {
      expect(t.strength).toBeGreaterThan(0)
      expect(t.strength).toBeLessThanOrEqual(1)
      if (!['custom', 'variation'].includes(t.id)) expect(t.text.trim()).not.toBe('')
    }
  })

  it('尺寸：立繪直的、插圖橫的；每一邊是 8 的倍數、在 512～2048', () => {
    const { portrait, scene } = CLEAN.sizes
    expect(portrait.w).toBeLessThan(portrait.h)
    expect(scene.w).toBeGreaterThan(scene.h)
    for (const n of [portrait.w, portrait.h, scene.w, scene.h]) {
      expect(n % 8).toBe(0)
      expect(n).toBeGreaterThanOrEqual(512)
      expect(n).toBeLessThanOrEqual(2048)
    }
  })
})

describe('M7-image-data：標籤對照', () => {
  it('look.body 十四欄：creation 與 npcs 兩張欄位表的每一個值都對得到標籤', () => {
    const missing: string[] = []
    for (const f of BODY_FIELD_IDS) {
      const values = new Set<string>([...BODY_FIELDS[f], ...(NPC_BODY_FIELDS[f] ?? [])])
      for (const v of values) if (tagsOf([{ key: `look.body.${f}`, value: v }]).length !== 1) missing.push(`${f}=${v}`)
    }
    expect(missing).toEqual([])
  })

  it('五種性別都對得到，而且只在成人路由出現', () => {
    expect(Object.values(SUBJECT_SEX).sort()).toEqual(['TS', '扶他', '女性', '男娘', '男性'].sort())
    for (const v of Object.values(SUBJECT_SEX)) {
      expect(tagRuleFor(CLEAN, SEX_FACT_KEY)?.values?.[v], v).toBeTruthy()
      expect(tagsOf([], { adult: true, sex: v })).toHaveLength(1)
      expect(tagsOf([], { adult: false, sex: v })).toEqual([])
    }
  })

  it('私處：每一組的大小、類型與細節都對得到，而且只在成人路由出現', () => {
    const facts: ImageSubjectFact[] = []
    for (const [g, table] of Object.entries(PRIVATE_GROUPS)) {
      for (const v of table.size) facts.push({ key: `look.private.${g}.size`, value: v, adult: true })
      for (const v of table.shape) facts.push({ key: `look.private.${g}.shape`, value: v, adult: true })
    }
    for (const v of PRIVATE_DETAILS) facts.push({ key: 'look.private.detail', value: v, adult: true })
    const missing = facts.filter((f) => tagsOf([f], { adult: true }).length !== 1).map((f) => `${f.key}=${f.value}`)
    expect(missing).toEqual([])
    expect(tagsOf(facts, { adult: false })).toEqual([])
  })

  it('義體：每個部位都有一條規則；腦、橋不出標籤', () => {
    for (const part of PART_IDS) expect(tagRuleFor(CLEAN, `cyberware.${part}.1`), part).toBeDefined()
    for (const part of ['bridge', 'brain']) expect(tagsOf([{ key: `cyberware.${part}.1`, value: '部位・某件' }])).toEqual([])
    expect(tagsOf([{ key: 'cyberware.arm_l.1', value: '左臂・某件' }])).toHaveLength(1)
  })

  it('look.gender 三個值都有標籤，一般路由也送；獸化的 key 照 README 的格式（cyberware.beast.<部位>.<第幾件>）', () => {
    for (const v of ['female', 'male', 'neutral']) {
      expect(tagRuleFor(CLEAN, 'look.gender')?.values?.[v], v).toBeTruthy()
      expect(tagsOf([{ key: 'look.gender', value: v }], { adult: false }), v).toHaveLength(1)
    }
    // 人數標籤只由 look.gender 帶：女性、男性的 sex 標籤不再帶 1girl、1boy（同一張圖不重複）
    for (const v of ['女性', '男性']) expect(tagRuleFor(CLEAN, SEX_FACT_KEY)?.values?.[v]).not.toMatch(/1girl|1boy/)
    for (const part of PART_IDS) {
      expect(tagRuleFor(CLEAN, `cyberware.beast.${part}.1`), part).toBeDefined()
      expect(tagRuleFor(CLEAN, `cyberware.beast.${part}.2`)).toBe(tagRuleFor(CLEAN, `cyberware.beast.${part}.1`))
    }
    for (const part of ['bridge', 'brain']) expect(tagsOf([{ key: `cyberware.beast.${part}.1`, value: '部位・某件' }])).toEqual([])
    expect(tagsOf([{ key: 'cyberware.beast.ear_throat.1', value: '耳與喉・獸耳' }])).toHaveLength(1)
  })

  it('私密義體（一般與獸化）：成人路由才出標籤', () => {
    const f = (key: string): ImageSubjectFact => ({ key, value: '私密・某件', adult: true })
    for (const key of ['cyberware.intimate.1', 'cyberware.beast.intimate.1']) {
      expect(tagsOf([f(key)], { adult: true }), key).toHaveLength(1)
      expect(tagsOf([f(key)], { adult: false }), key).toEqual([])
    }
  })

  it('穿著、飾品、化身各有一條規則，出得了標籤', () => {
    for (const key of ['gear.worn.upper', 'gear.acc.neck', 'deck.avatar']) expect(tagsOf([{ key, value: '某件' }]), key).toHaveLength(1)
  })
})

describe('M7-image-data：Game 照它當預設', () => {
  it('沒有提示詞組時，立繪的正向以預設畫風結尾（0ek-E：畫風在最後）、負面是一般那一組、尺寸照預設', async () => {
    const answer: Feature = {
      id: 'look_t',
      install(k) {
        k.hooks.on('image.subject', 'look_t', ({ subject }) => (subject.kind === 'player' ? { from: 'look_t', age: 30, facts: [{ key: 'look.body.bust_size', value: '中' }] } : undefined))
      },
    }
    const factory = fakeImageFactory()
    const game = new Game({
      features: [answer], ai: { ai: 0 }, fakeProvider: null, imageDefaults: IMAGE_DEFAULTS,
      imageProviders: { fake: factory }, imageSources: { main: { name: 'main', provider: 'fake' } }, imageSettings: { route: { general: 'main' } },
    })
    game.newGame({ seed: 1 })
    expect(game.images.defaults).toEqual(CLEAN)
    game.images.portrait(PC)
    await game.images.idle()
    const req = factory.made[0]!.requests[0]!.req
    const style = CLEAN.styles.find((s) => s.id === CLEAN.style)!.text
    // 0ek-E（H6，照 ElondiaRPG）：畫風接在最後（AI 全關的規則組才由程式接畫風；AI 開著時畫風在描述模板的 Art style 那一行）
    expect(req.positive.endsWith(style)).toBe(true)
    expect(req.negative).toBe(CLEAN.negative.general)
  })
})
