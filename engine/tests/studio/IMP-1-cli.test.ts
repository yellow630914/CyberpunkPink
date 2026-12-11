// IMP-1-cli 的驗收（dev/work/IMP-1-cli.md；dev/work/import-plan.md 3.3、3.5、第 5 節第 1 步）。
// 命令列的世界包檢查：純函式（src/studio/world/cli.ts 的 runPackCheck）、命令列的外殼（scripts/check-pack.ts 的 runCli）、真正的入口（scripts/run-check-pack.mjs）。
// 不變式 2030～2037、2048、2049、2090～2092（IMP-8-check-pack）。只查格式與引用，不查內容（最高準則）：報告裡沒有任何對內容文字的判斷；唯一的年齡規則是既有的「內容資料 age 不能低於 18」，這裡不新增。
// 小的包用測試自帶的最小資料（複製 engine/data 現有的一筆、換 id）；自證用 engine/data 的暫定基本世界。

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { PackCheckReport, PackInput } from '../../src'
import { FILL_PACK_ID, PACK_CHECK_FORMAT, parsePackJson, runPackCheck } from '../../src'
import { allFeatures } from '../../src/features'
import { BASE_PACK, RULES_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { USAGE, runCli } from '../../scripts/check-pack'

type Rec = Record<string, any>
const ENGINE = fileURLToPath(new URL('../..', import.meta.url))
const FORMAL = join(ENGINE, 'packs/base/pack.json')
/** 只有 manifest 的空殼（原本的 packs/base/pack.json；UI-formal-load 換成正式世界後，「規則包指名的 id 基本世界沒帶」改用這份記憶體裡的空殼驗）。 */
const SHELL_TEXT = JSON.stringify({ format: 'cpp-worldpack', id: 'base', name: '基本世界', version: 1, role: 'base', content: {} })
const SHELL = 'packs/base/shell.json'
const formalInput = (): PackInput => ({ path: FORMAL, text: readFileSync(FORMAL, 'utf8') })

const env = { tables: FIELD_TABLES, features: allFeatures(), legacyBase: BASE_PACK }
const RULES: PackInput = { path: '@rules', value: RULES_PACK }
const BASE: PackInput = { path: '@base', value: BASE_PACK }
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const file = (path: string, v: unknown): PackInput => ({ path, text: JSON.stringify(v) })
const manifest = (id: string, content: Rec = {}, extra: Rec = {}): Rec => ({ format: 'cpp-worldpack', id, name: `包 ${id}`, version: 1, role: 'player', content, ...extra })
const clone = (kind: string, id: string, pack: Rec = BASE_PACK as Rec, extra: Rec = {}): Rec => ({ ...json(pack.content[kind][0]), id, ...extra })
/** 玩家的包：新增一個派系與一個引用它的人物、一個物品。 */
const small = (id: string, extra: Rec = {}): Rec => manifest(id, { faction: [clone('faction', `${id}_f`)], npc: [clone('npc', `npc_${id}_n`, BASE_PACK as Rec, { kind: 'citizen', faction: `${id}_f` })], item: [clone('item', `${id}_i`)] }, extra)
const run = (inputs: PackInput[], mode: 'base' | 'player', stack: PackInput[], fillLegacy = false): PackCheckReport => runPackCheck(env, inputs, mode, { stack, fillLegacy })
/** 暫定基本世界拿掉幾個沒有別的種類引用的種類（lore_entry、arena_foe、mech_frame）。 */
const withoutKinds = (...kinds: string[]): PackInput => ({ path: '@base', value: { ...BASE_PACK, content: Object.fromEntries(Object.entries(BASE_PACK.content).filter(([k]) => !kinds.includes(k))) } })
const msgs = (r: PackCheckReport): string[] => r.errors.map((e) => e.msg)
/**
 * 0ew-3 起載入時多兩句「入口在守衛視線裡」（fixer/reach.ts 的 sightWarnings；SITES 12.5 節、COMMISSIONS 第 9 節）：
 * 暫定世界（engine/data 的 BASE_PACK，--fill-legacy 補進來的就是它）有兩張圖的入口進圖那一格真的在守衛看得到的地方——
 * map_office_small 的二樓窗（E1）落地那一格就在主管室門口（G1）旁邊、map_club 的正門（E4）裡面就站著正門的守衛（G2）。
 * 改資料屬於 0ew-4；改完之後這兩句會消失，這裡跟著改回 0 個警告。
 */
const SIGHT_WARNINGS_0EW4 = ['special_map/map_office_small：圖頁 office 的入口 E1 在 G1 的視線裡', 'special_map/map_club：圖頁 dance 的入口 E4 在 G2 的視線裡']

describe('不變式 2030：自證——暫定基本世界疊在規則包上，0 個錯', () => {
  it('base 模式：0 錯；警告只有入口在守衛視線裡那兩句（0ew-4 改資料後是 0）；筆數每個種類都對得上 BASE_PACK；載入報告兩包都 ok、沒有被剔除的', () => {
    const r = run([BASE], 'base', [RULES])
    expect(r.errors).toEqual([])
    expect(r.warnings.map((w) => w.msg)).toEqual(SIGHT_WARNINGS_0EW4)
    expect(r).toMatchObject({ format: PACK_CHECK_FORMAT, mode: 'base', ok: true, errorCount: 0, warningCount: SIGHT_WARNINGS_0EW4.length, stackedOn: ['rules'], filled: [] })
    const want = Object.fromEntries(Object.entries(BASE_PACK.content).filter(([, l]) => l.length > 0).map(([k, l]) => [k, l.length]).sort())
    expect(r.counts.packs.base!.kinds).toEqual(want)
    expect(r.counts.total.entries).toBe(Object.values(want).reduce<number>((a, b) => a + (b as number), 0))
    expect(r.inputs).toHaveLength(1)
    expect(r.inputs[0]).toMatchObject({ path: '@base', id: 'base', role: 'base', wrapped: false, usable: true, dropped: 0 })
    expect(r.load!.packs.map((p) => [p.id, p.status, p.excluded.length])).toEqual([['rules', 'ok', 0], ['base', 'ok', 0]])
    expect(r.load!.rounds).toBe(1)
  })

  it('報告是純 JSON（轉一圈不變）、沒有 undefined', () => {
    const r = run([BASE], 'base', [RULES])
    expect(json(r)).toEqual(r)
  })
})

describe('不變式 2031：兩種模式——當 base 放進 builtin；包成 player 疊上去', () => {
  it('base 模式：role 是 player 的檔案當成 base（notes 說明），內容原樣；放進 builtin（stackedOn 只有規則包與暫定基本世界），載入報告那一包的 role 是 base', () => {
    const base = manifest('mybase', { lore_entry: [clone('lore_entry', 'mb_lore')] }, { role: 'player' })
    const before = JSON.stringify(base)
    // 規則包引用基本世界的 skill，所以疊在 [規則包, 少了 lore_entry 的暫定基本世界] 上、輸入只放這個種類
    const r = run([file('mybase.json', base)], 'base', [RULES, withoutKinds('lore_entry')])
    expect(r.errors).toEqual([])
    expect(r.inputs[0]).toMatchObject({ role: 'player', appliedRole: 'base', appliedId: 'mybase', wrapped: true, entries: 1 })
    expect(r.notes.join()).toContain('role player 當成 base')
    expect(r.load!.packs.find((p) => p.id === 'mybase')).toMatchObject({ role: 'base', status: 'ok', applied: 1 })
    expect(JSON.stringify(base)).toBe(before)
  })

  it('player 模式：role base 的檔案包成 player（id 是 base 的改成 chk_base、needs.packs 補 [rules]），疊在規則包與暫定基本世界上；載入報告那一包是 player、ok', () => {
    const base = manifest('base', { lore_entry: [clone('lore_entry', 'pm_lore')] }, { role: 'base' })
    const r = run([file('x.json', base)], 'player', [RULES, BASE])
    expect(r.errors).toEqual([])
    expect(r.stackedOn).toEqual(['rules', 'base'])
    expect(r.inputs[0]).toMatchObject({ id: 'base', role: 'base', appliedId: 'chk_base', appliedRole: 'player', wrapped: true, entries: 1 })
    expect(r.notes[0]).toMatch(/role base 包成 player.*id base.*chk_base.*needs\.packs 補上 \[rules\]/)
    expect(r.load!.packs.map((p) => [p.id, p.role, p.status])).toEqual([['rules', 'rules', 'ok'], ['base', 'base', 'ok'], ['chk_base', 'player', 'ok']])
    expect(r.load!.applied).toEqual([{ id: 'chk_base', version: 1 }])
  })

  it('player 模式：本來就是合格的玩家的包，原樣用（沒改、沒 wrapped）；needs.packs 自己寫了就不補', () => {
    const r = run([file('a.json', small('pa')), file('b.json', small('pb', { needs: { packs: ['rules'] } }))], 'player', [RULES, BASE])
    expect(r.errors).toEqual([])
    expect(r.inputs.map((i) => [i.wrapped, i.entries])).toEqual([[true, 3], [false, 3]])
    expect(r.notes).toHaveLength(1)
    expect(r.notes[0]).toContain('needs.packs 補上 [rules]')
    expect(r.counts.total).toEqual({ entries: 6, kinds: { faction: 2, item: 2, npc: 2 } })
  })

  it('player 模式的規則包要先在：沒有規則包時不補 needs（不會硬湊出一個永遠載不進來的包）', () => {
    const r = run([file('a.json', small('pa'))], 'player', [BASE])
    expect(r.notes.join()).not.toContain('needs.packs')
  })
})

describe('不變式 2032：有錯會抓到（欄位表、引用、年齡、manifest、不是 JSON、讀不到），報告指得出是哪一個檔案哪一筆', () => {
  it('欄位表：缺必填欄位的一筆，error 帶包、種類、id、欄位；base 與 player 模式都擋', () => {
    const bad = (id: string): Rec => manifest(id, { faction: [{ id: `${id}_f`, short: '缺名字' }] })
    for (const mode of ['base', 'player'] as const) {
      const r = run([file('bad.json', bad('badp'))], mode, mode === 'base' ? [RULES, BASE] : [RULES, BASE], false)
      // base 模式下 faction 與暫定基本世界的 faction 同種類：載入就整批丟，不在這裡比；只看欄位表那一關有報出來
      const schema = r.errors.filter((e) => e.source === 'schema')
      expect(schema.length).toBeGreaterThan(0)
      expect(schema[0]).toMatchObject({ level: 'error', pack: 'badp', kind: 'faction', id: 'badp_f', file: 'bad.json' })
      expect(r.ok).toBe(false)
    }
  })

  it('引用斷（player 模式）：逐筆剔除，報在那一筆；其他筆照常套上（partial）', () => {
    const p = small('pr')
    ;(p.content.npc[0] as Rec).faction = 'no_such_faction'
    const r = run([file('p.json', p)], 'player', [RULES, BASE])
    expect(r.ok).toBe(false)
    const hit = r.errors.find((e) => e.kind === 'npc' && e.id === 'npc_pr_n')
    expect(hit).toBeTruthy()
    expect(hit!.msg).toContain('no_such_faction')
    expect(r.load!.packs.find((x) => x.id === 'pr')).toMatchObject({ status: 'partial' })
    expect(r.load!.packs.find((x) => x.id === 'pr')!.excluded.map((x) => `${x.kind}/${x.id}`)).toEqual(['npc/npc_pr_n'])
  })

  it('引用斷（base 模式）：builtin 出錯整批擋；引擎的訊息只留前 5 條，報告列全部，一條一個 error，歸到引用別人的那一筆最後寫它的包', () => {
    // 輸入把整個 npc 種類換掉：暫定資料裡引用舊 npc 的（origin 等）全斷
    const r = run([file('p.json', manifest('baddie', { npc: [clone('npc', 'npc_bd_n', BASE_PACK as Rec, { kind: 'citizen' })] }, { role: 'base' }))], 'base', [RULES], true)
    expect(r.ok).toBe(false)
    expect(r.errors.every((e) => e.source === 'load' && e.msg.includes('引用了不存在的 npc/'))).toBe(true)
    expect(r.errors.length).toBeGreaterThan(5)
    expect(r.errors[0]).toMatchObject({ kind: expect.any(String), id: expect.any(String), pack: FILL_PACK_ID })
    expect(r.load).toBeNull()
  })

  it('引用都在、卡在功能的 ready（base 模式）：列出 ready 的問題，歸到那一筆與寫它的包', () => {
    const npcs = [...json((BASE_PACK as Rec).content.npc), clone('npc', 'npc_bd_n', BASE_PACK as Rec, { kind: 'citizen', faction: 'no_such_faction' })]
    const r = run([file('p.json', manifest('baddie', { npc: npcs }, { role: 'base' }))], 'base', [RULES], true)
    expect(r.ok).toBe(false)
    const hit = r.errors.find((e) => e.msg.includes('no_such_faction'))
    expect(hit).toMatchObject({ source: 'load', kind: 'npc', id: 'npc_bd_n', pack: 'baddie', file: 'p.json' })
    expect(r.load).toBeNull()
  })

  it('年齡：內容資料 age 低於 18 是 error（既有的 H5，不新增）；沒有 age 的人物不被要求補、也不被改', () => {
    const young = small('ya')
    ;(young.content.npc[0] as Rec).age = 17
    const r = run([file('young.json', young)], 'player', [RULES, BASE])
    expect(r.errors.filter((e) => e.source === 'age' || /18/.test(e.msg)).length).toBeGreaterThan(0)
    expect(r.errors.find((e) => e.source === 'age')).toMatchObject({ kind: 'npc', id: 'npc_ya_n', pack: 'ya' })
    const noAge = small('na')
    delete (noAge.content.npc[0] as Rec).age
    const ok = run([file('noage.json', noAge)], 'player', [RULES, BASE])
    expect(ok.errors).toEqual([])
    expect(ok.warnings.filter((w) => /age|年齡/.test(w.msg))).toEqual([])
    expect(noAge.content.npc[0].age).toBeUndefined()
  })

  it('manifest 錯、形狀錯：列出來並說在哪一個檔案；形狀錯的那一筆略過、算進 dropped', () => {
    const r = run([file('m.json', { ...small('mm'), version: 0 })], 'player', [RULES, BASE])
    expect(r.ok).toBe(false)
    expect(r.errors[0]).toMatchObject({ source: 'import', file: 'm.json' })
    expect(r.inputs[0]!.usable).toBe(false)
    expect(r.load).toBeNull()
    expect(r.notes.join()).toContain('沒有跑欄位表與試載入')
    const shape = small('sh')
    shape.content.item.push({ name: '沒有 id' }, 'oops')
    const r2 = run([file('s.json', shape)], 'player', [RULES, BASE])
    expect(r2.errors.filter((e) => e.source === 'import').map((e) => e.path)).toEqual(['content.item[1]', 'content.item[2]'].map((x) => (x === 'content.item[1]' ? 'content.item[1].id' : x)))
    expect(r2.inputs[0]).toMatchObject({ dropped: 2, entries: 3 })
  })

  it('不是 JSON、讀不到檔、不是物件：各一條 file 或 import 錯，退出碼會是 1', () => {
    const r = run([{ path: 'broken.json', text: '{ nope' }, { path: 'gone.json', readError: 'ENOENT: no such file' }, file('arr.json', [1])], 'base', [RULES])
    expect(r.errors.map((e) => [e.source, e.file])).toEqual([['file', 'broken.json'], ['file', 'gone.json'], ['import', 'arr.json']])
    expect(r.errors[0]!.msg).toContain('不是合格的 JSON')
    expect(r.errors[1]!.msg).toContain('ENOENT')
    expect(r.ok).toBe(false)
  })

  it('base 模式的內建規矩：role 要是 rules 或 base、不能 remove', () => {
    const r = run([file('r.json', manifest('weird', {}, { role: 'wizard' })), file('rm.json', manifest('rmr', {}, { role: 'base', remove: { item: ['x'] } }))], 'base', [RULES])
    expect(msgs(r).join('\n')).toMatch(/role 要是 rules、base、player 之一/)
    expect(msgs(r).join('\n')).toContain('內建的包不能 remove')
  })

  it('stack 裡的包也要合格（role、manifest）：不合格的報成錯並指出是哪個路徑', () => {
    const r = run([file('a.json', small('sa'))], 'player', [RULES, file('stack.json', manifest('stk'))])
    expect(r.errors[0]).toMatchObject({ source: 'import', file: 'stack.json' })
    expect(r.errors[0]!.msg).toContain('role 要是 rules 或 base')
  })

  it('沒有給任何包是一條錯', () => {
    const r = run([], 'base', [RULES])
    expect(r.ok).toBe(false)
    expect(r.errors[0]).toMatchObject({ source: 'file' })
  })
})

describe('不變式 2033：多個包照順序疊（後面的看得到前面的；拿掉前面才有的）', () => {
  const rule = (id: string): Rec => clone('shop_type', id, RULES_PACK as Rec)

  it('B 拿掉 A 新增的一筆：[A, B] 套得上；[B, A] 時 B 的 remove 沒有這一筆，報在 B 的那個動作', () => {
    const a = manifest('oa', { shop_type: [rule('oa_shop')] })
    const b = manifest('ob', {}, { remove: { shop_type: ['oa_shop'] } })
    const good = run([file('a.json', a), file('b.json', b)], 'player', [RULES, BASE])
    expect(good.errors).toEqual([])
    expect(good.load!.packs.slice(-2).map((p) => [p.id, p.status, p.applied])).toEqual([['oa', 'ok', 1], ['ob', 'ok', 1]])
    const bad = run([file('b.json', b), file('a.json', a)], 'player', [RULES, BASE])
    expect(bad.ok).toBe(false)
    expect(bad.errors.find((e) => e.pack === 'ob' && e.op === 'remove')).toMatchObject({ kind: 'shop_type', id: 'oa_shop', file: 'b.json' })
  })

  it('base 模式也照順序：兩個包都是內建的，載入報告的順序就是給的順序；id 重複擋下', () => {
    const mk = (id: string, kind: string): Rec => manifest(id, { [kind]: [clone(kind, `${id}_x`)] }, { role: 'base' })
    const stack = [RULES, withoutKinds('lore_entry', 'arena_foe')]
    const r = run([file('1.json', mk('first', 'lore_entry')), file('2.json', mk('second', 'arena_foe'))], 'base', stack)
    expect(r.errors).toEqual([])
    expect(r.load!.packs.map((p) => p.id)).toEqual(['rules', 'base', 'first', 'second'])
    const dup = run([file('1.json', mk('first', 'lore_entry')), file('1b.json', mk('first', 'arena_foe'))], 'base', stack)
    expect(dup.ok).toBe(false)
    expect(dup.errors[0]).toMatchObject({ source: 'pack', file: '1b.json' })
  })
})

describe('不變式 2034：正式基本世界（engine/packs/base/pack.json）', () => {
  const formal = (): Rec => JSON.parse(readFileSync(FORMAL, 'utf8'))

  it('檔案在、manifest 合格、role base、id base；有內容；匯入器的 parsePackJson 讀得進來（只差 role）', () => {
    expect(existsSync(FORMAL)).toBe(true)
    const p = formal()
    expect(p).toMatchObject({ format: 'cpp-worldpack', id: 'base', role: 'base', version: 1 })
    expect(Object.keys(p.content).length).toBeGreaterThan(40)
    const r = parsePackJson(JSON.stringify({ ...p, role: 'player', id: 'x_base' }))
    expect(r.ok).toBe(true)
  })

  it('嚴格（不補暫定資料）：疊在規則包上載入 0 錯；有載入報告、兩包都在；規則包指名的 14 個 id 都有', () => {
    const r = run([formalInput()], 'base', [RULES], false)
    expect(r.errors).toEqual([])
    expect(r.ok).toBe(true)
    expect(r.filled).toEqual([])
    expect(r.stackedOn).toEqual(['rules'])
    expect(r.load).not.toBeNull()
    expect(r.load!.packs.map((p) => p.id)).toEqual(['rules', 'base'])
    expect(r.notes.join('\n')).not.toMatch(/不自給自足/)
    const content = formal().content as Rec
    for (const [kind, want] of Object.entries(RULE_NEEDS)) for (const id of want) expect(content[kind].some((e: Rec) => e.id === id)).toBe(true)
  })

  it('--fill-legacy 對正式包是空操作：正式包每個暫定種類都有，不補', () => {
    const r = run([formalInput()], 'base', [RULES], true)
    expect(r.errors).toEqual([])
  })

  it('player 模式（疊在規則包與暫定基本世界上）：過', () => {
    const r = run([formalInput()], 'player', [RULES, BASE])
    expect(r.errors).toEqual([])
    expect(r.inputs[0]).toMatchObject({ appliedId: 'chk_base', appliedRole: 'player' })
  })

  it('空殼（只有 manifest）：--fill-legacy 過、補的是暫定基本世界的每個種類；不補是規則包引用的 27 條斷引用（以前鎖著 packs/base/pack.json 的那條，改用記憶體裡的空殼）', () => {
    const shell = { path: SHELL, text: SHELL_TEXT }
    const f = run([shell], 'base', [RULES], true)
    expect(f.errors).toEqual([])
    expect(f.stackedOn).toEqual(['rules', FILL_PACK_ID])
    expect(f.filled).toEqual(Object.entries(BASE_PACK.content).filter(([, l]) => l.length > 0).map(([k]) => k).sort())
    expect(f.counts.total.entries).toBe(0)
    const r = run([shell], 'base', [RULES], false)
    expect(r.ok).toBe(false)
    expect(r.errors.length).toBe(27)
    expect(r.errors.every((e) => e.source === 'load' && e.pack === 'rules' && e.file === '@rules' && /^規則包的 \S+\/\S+.*要(勢力|物品|敵人)（(faction|item|enemy)） \S+，這個基本世界（含前面疊的包）裡沒有它。正式基本世界一定要帶它，或用自己的包蓋掉這條規則。$/.test(e.msg))).toBe(true)
    expect(r.load).toBeNull()
    expect(r.notes.join('\n')).toMatch(/規則包不自給自足.*共 27 條.*faction 4 個.*item 7 個.*enemy 3 個.*正式基本世界一定要帶這些 id，或用自己的包蓋掉那幾條規則/)
    expect(r.notes.join('\n')).toMatch(/--fill-legacy.*轉換期的權宜做法/)
  })

  it('補缺只補輸入沒有寫的種類：輸入寫了 lore_entry 就不補 lore_entry（一筆都不混）；player 模式給 fillLegacy 不補、說明原因', () => {
    const own = manifest('mine', { lore_entry: [clone('lore_entry', 'only_one')] }, { role: 'base' })
    const r = run([file('own.json', own)], 'base', [RULES], true)
    expect(r.errors).toEqual([])
    expect(r.filled).not.toContain('lore_entry')
    expect(r.filled).toContain('perk')
    const p = run([file('own.json', small('pp'))], 'player', [RULES, BASE], true)
    expect(p.filled).toEqual([])
    expect(p.notes.join()).toContain('只在 base 模式有用')
  })
})

describe('不變式 2035：不審核——只查格式與引用，報告不對內容文字下判斷', () => {
  it('同一個結構、任意的文字內容（空白、很長、特殊符號、不同語言）：結果完全一樣；報告裡沒有任何一條是針對文字內容的', () => {
    const texts = ['', '   ', 'x'.repeat(20000), '<<{{ %s }}>> \\u0000 `rm -rf`', 'Ünïcödé 日本語 العربية', '任何玩家自己寫的東西，原樣收。']
    const reports = texts.map((t) => run([file('t.json', manifest('tx', { npc: [clone('npc', 'npc_tx', BASE_PACK as Rec, { kind: 'citizen', note: t })] }))], 'player', [RULES, BASE]))
    for (const r of reports) {
      expect(r.errors.map((e) => e.source)).toEqual(reports[0]!.errors.map((e) => e.source))
      expect(r.counts).toEqual(reports[0]!.counts)
    }
    // 沒有任何一條訊息帶「不合規」「違規」「審核」「過濾」之類的判斷字樣
    for (const r of reports) expect(JSON.stringify([r.errors, r.warnings, r.notes])).not.toMatch(/不合規|違規|審核|過濾|敏感|不當/)
  })

  it('輸入的值不被改（凍結的輸入跑得過）；跑兩次報告一樣；暫定資料不被動到', () => {
    const deep = <T,>(v: T): T => { if (v && typeof v === 'object') { for (const x of Object.values(v as Rec)) deep(x); Object.freeze(v) } return v }
    const before = JSON.stringify(BASE_PACK)
    const pack = deep(small('fz'))
    const a = run([{ path: 'fz.json', value: pack }], 'player', [RULES, BASE])
    const b = run([{ path: 'fz.json', value: pack }], 'player', [RULES, BASE])
    expect(a.errors).toEqual([])
    expect(b).toEqual(a)
    expect(JSON.stringify(BASE_PACK)).toBe(before)
  })
})

describe('不變式 2036：命令列的外殼（參數、退出碼、輸出、--out、相對路徑）', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cpp-check-pack-'))
  const put = (name: string, v: unknown): string => {
    writeFileSync(join(dir, name), typeof v === 'string' ? v : JSON.stringify(v))
    return name
  }

  it('參數不對是 2、stdout 空、stderr 有說明；--help 是 0 並印用法', () => {
    expect(runCli([], dir)).toMatchObject({ code: 2, stdout: '' })
    expect(runCli([], dir).stderr).toContain('用法')
    expect(runCli(['--nope', 'x.json'], dir)).toMatchObject({ code: 2 })
    expect(runCli(['--mode', 'both', 'x.json'], dir)).toMatchObject({ code: 2 })
    expect(runCli(['--mode'], dir)).toMatchObject({ code: 2 })
    expect(runCli(['--stack'], dir)).toMatchObject({ code: 2 })
    expect(runCli(['--out'], dir)).toMatchObject({ code: 2 })
    expect(runCli(['--help'], dir)).toEqual({ code: 0, stdout: USAGE, stderr: '' })
  })

  it('檔案讀不到：報告裡一條 file 錯，退出碼 1（不是 2）', () => {
    const r = runCli(['nope.json'], dir)
    expect(r.code).toBe(1)
    const rep = JSON.parse(r.stdout) as PackCheckReport
    expect(rep.errors[0]).toMatchObject({ source: 'file', file: 'nope.json' })
  })

  it('相對路徑照 cwd 算；合格的包退出碼 0；--compact 一行；--mode=player 與 --stack 寫法', () => {
    put('ok.json', small('cl'))
    const r = runCli(['--mode=player', '--compact', 'ok.json'], dir)
    expect(r.code).toBe(0)
    expect(r.stdout.trim().split('\n')).toHaveLength(1)
    expect(JSON.parse(r.stdout)).toMatchObject({ ok: true, mode: 'player', stackedOn: ['rules', 'base'] })
    const s = runCli(['--mode', 'player', '--stack', '@rules', '--stack=@base', 'ok.json'], dir)
    expect(s.code).toBe(0)
    expect(JSON.parse(s.stdout).stackedOn).toEqual(['rules', 'base'])
    expect(r.stdout).not.toBe(s.stdout.trim())
  })

  it('有錯退出碼 1；--out 同時寫檔（內容和 stdout 一樣）；寫不進去的 --out 說在 stderr、不改退出碼', () => {
    const bad = small('bd')
    ;(bad.content.npc[0] as Rec).faction = 'nope_faction'
    put('bad.json', bad)
    const r = runCli(['--mode', 'player', '--out', 'out/report.json', 'bad.json'], dir)
    expect(r.code).toBe(1)
    expect(r.stderr).toContain('寫不進')
    const r2 = runCli(['--mode', 'player', '--out', 'report.json', 'bad.json'], dir)
    expect(r2.code).toBe(1)
    expect(readFileSync(join(dir, 'report.json'), 'utf8')).toBe(r2.stdout)
    expect((JSON.parse(r2.stdout) as PackCheckReport).errorCount).toBeGreaterThan(0)
  })

  it('不是 JSON 的檔案：退出碼 1、報告指出是哪個檔案', () => {
    put('junk.json', '{ nope')
    const r = runCli(['junk.json'], dir)
    expect(r.code).toBe(1)
    expect(JSON.parse(r.stdout).errors[0]).toMatchObject({ source: 'file', file: 'junk.json' })
    rmSync(dir, { recursive: true, force: true })
  })
})

describe('不變式 2037：真正的入口 npm run check-pack（scripts/run-check-pack.mjs）', () => {
  const node = (args: string[], cwd = ENGINE) => spawnSync(process.execPath, [join(ENGINE, 'scripts/run-check-pack.mjs'), ...args], { cwd, encoding: 'utf8', env: { ...process.env, INIT_CWD: cwd }, timeout: 60_000 })

  it('自證：@base 退出碼 0、stdout 是一份 JSON 報告；正式包 packs/base/pack.json 不補也是 0、報告印在 stdout（每次啟動要幾秒：vite 轉整個引擎，所以只跑兩次；退出碼 2 與 stderr 在 2036 直接叫 runCli 驗）', () => {
    const ok = node(['--compact', '@base'])
    expect(ok.status).toBe(0)
    expect(JSON.parse(ok.stdout)).toMatchObject({ format: PACK_CHECK_FORMAT, ok: true, errorCount: 0 })
    const formal = node(['--compact', 'packs/base/pack.json'])
    expect(formal.status).toBe(0)
    expect(JSON.parse(formal.stdout)).toMatchObject({ ok: true, mode: 'base', errorCount: 0 })
  }, 60_000)

  it('package.json 有 check-pack 這個 script，指到 scripts/run-check-pack.mjs', () => {
    const pkg = JSON.parse(readFileSync(join(ENGINE, 'package.json'), 'utf8'))
    expect(pkg.scripts['check-pack']).toBe('node scripts/run-check-pack.mjs')
    expect(existsSync(join(ENGINE, 'scripts/run-check-pack.mjs'))).toBe(true)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
// IMP-8-check-pack（dev/work/IMP-8-check-pack.md；import-plan I7 (b)）：規則包不自給自足，規則包指名的內容不在這個基本世界裡時，報告直接講清楚。

const RULE_NEEDS: Record<string, string[]> = {
  faction: ['bare', 'doujin', 'honey', 'nectar'],
  item: ['it_smoke_1', 'it_smoke_2', 'it_coolant_2', 'it_wake_up', 'it_bridge_lock', 'it_script_eraser_3', 'it_script_eraser_4'],
  enemy: ['en_deep_drift', 'en_deep_vortex', 'en_deep_whalefall'],
}
const NEEDED = Object.values(RULE_NEEDS).flat()
/** 暫定基本世界拿掉某一種的某一筆。 */
const baseWithout = (kind: string, id: string): PackInput => ({ path: '@base', value: { ...BASE_PACK, content: { ...BASE_PACK.content, [kind]: (BASE_PACK.content as Rec)[kind].filter((e: Rec) => e.id !== id) } } })
const shellInput = (): PackInput => ({ path: SHELL, text: SHELL_TEXT })

describe('不變式 2048：規則包指名的內容不在基本世界裡——哪條規則（種類＋id＋欄位）要哪個 id，並提示怎麼辦', () => {
  it('空殼：14 個 id 一個不漏地被點名；每條錯帶規則的種類、id、欄位（path）與「要 X Y」；正式基本世界一定要帶它或蓋掉那條規則', () => {
    const r = run([shellInput()], 'base', [RULES])
    const text = msgs(r).join('\n')
    for (const id of NEEDED) expect(text).toContain(` ${id}，`)
    expect(NEEDED).toHaveLength(14)
    const sample = r.errors.find((e) => e.kind === 'deep_rule' && e.path === 'bosses.whale')!
    expect(sample).toMatchObject({ source: 'load', pack: 'rules', id: 'default' })
    expect(sample.msg).toBe('規則包的 deep_rule/default（欄位 bosses.whale）要敵人（enemy） en_deep_whalefall，這個基本世界（含前面疊的包）裡沒有它。正式基本世界一定要帶它，或用自己的包蓋掉這條規則。')
    expect(r.errors.find((e) => e.kind === 'facility_type' && e.id === 'mission')!.msg).toContain('（欄位 therapy.favor）要勢力（faction） bare')
    expect(r.errors.find((e) => e.kind === 'bodywork_rule')!.msg).toContain('（欄位 faction）要勢力（faction） nectar')
  })

  it('基本世界少一筆：只點名那一個 id（物品、敵人）；少的是勢力時別的種類（人物、敵人）也引用它，照原訊息報，不假裝是規則包的問題', () => {
    const item = run([baseWithout('item', 'it_smoke_1')], 'base', [RULES])
    expect(item.errors.length).toBeGreaterThan(0)
    expect(item.errors.every((e) => e.pack === 'rules' && / it_smoke_1，/.test(e.msg))).toBe(true)
    expect(item.notes.join()).toMatch(/item 1 個（it_smoke_1）/)
    const enemy = run([baseWithout('enemy', 'en_deep_drift')], 'base', [RULES])
    expect(enemy.errors.some((e) => e.kind === 'deep_rule' && e.path === 'dream_foe' && /要敵人（enemy） en_deep_drift/.test(e.msg))).toBe(true)
    const faction = run([baseWithout('faction', 'nectar')], 'base', [RULES])
    expect(faction.ok).toBe(false)
    expect(msgs(faction).some((m) => m.includes('引用了不存在的 faction/nectar'))).toBe(true)
  })

  it('提示不分種類：「查不到」「不在內容裡」「引用了不存在的」都有對應提示；--fill-legacy 的提示說它是轉換期的權宜做法', () => {
    for (const input of [shellInput(), baseWithout('item', 'it_smoke_1'), baseWithout('faction', 'nectar')]) {
      const r = run([input], 'base', [RULES])
      expect(r.notes.join('\n'), input.path).toMatch(/--fill-legacy.*轉換期的權宜做法.*最後的整合不補/)
    }
    const hinted = run([shellInput()], 'base', [RULES]).notes.join('\n')
    expect(hinted).toContain('規則包單獨載入不是支援的用法')
  })

  it('補了或本來就齊就沒有這些提示；正式基本世界帶齊 14 個 id（暫定基本世界）0 錯、沒有提示', () => {
    for (const r of [run([shellInput()], 'base', [RULES], true), run([BASE], 'base', [RULES])]) {
      expect(r.errors).toEqual([])
      expect(r.notes.join('\n')).not.toMatch(/不自給自足|--fill-legacy 可以|可以加 --fill-legacy/)
    }
    const ids = (kind: string): string[] => (BASE_PACK.content as Rec)[kind].map((e: Rec) => e.id)
    for (const [kind, want] of Object.entries(RULE_NEEDS)) for (const id of want) expect(ids(kind)).toContain(id)
  })
})

describe('不變式 2049：base 模式檢查正式基本世界時，規則包永遠疊在下面一起看', () => {
  it('命令列預設的 stack 就是規則包（base 模式）；報告的 stackedOn 是 [rules]', () => {
    const r = runCli(['--compact', '--fill-legacy', FORMAL], ENGINE)
    const rep = JSON.parse(r.stdout) as PackCheckReport
    expect(rep.stackedOn[0]).toBe('rules')
    expect(rep.stack.map((p) => p.path)).toEqual(['@rules'])
    const strict = JSON.parse(runCli(['--compact', FORMAL], ENGINE).stdout) as PackCheckReport
    expect(strict.stackedOn).toEqual(['rules'])
    expect(strict.errorCount).toBe(0)
    expect(r.code).toBe(0)
  })

  it('疊在前面的內建的包裡沒有規則包時 notes 講清楚「規則包要疊在下面一起看」；有規則包就不說', () => {
    const none = run([BASE], 'base', [])
    expect(none.notes.join('\n')).toMatch(/沒有規則包.*規則包要疊在下面一起看/)
    expect(run([BASE], 'base', [RULES]).notes.join('\n')).not.toMatch(/沒有規則包/)
    expect(run([file('pp.json', small('pp'))], 'player', [RULES, BASE]).notes.join('\n')).not.toMatch(/沒有規則包/)
  })
})

describe('不變式 2090：規則以外的斷引用照原訊息報，不改寫；提示只認引用斷了', () => {
  it('輸入的包自己引用不存在的東西：訊息是引擎原樣的「引用了不存在的」，不說成規則包的問題；有 --fill-legacy 提示、沒有「規則包不自給自足」', () => {
    const bad = manifest('mine', { npc: [clone('npc', 'npc_dangling', BASE_PACK as Rec, { kind: 'citizen', faction: 'no_such_faction' })] }, { role: 'base' })
    const r = run([file('bad.json', bad)], 'base', [RULES, BASE], false)
    expect(r.ok).toBe(false)
    expect(msgs(r).some((m) => /npc_dangling/.test(m))).toBe(true)
    expect(r.errors.every((e) => !/^規則包的/.test(e.msg))).toBe(true)
    expect(r.notes.join('\n')).not.toContain('規則包不自給自足')
    expect(r.notes.join('\n')).toMatch(/--fill-legacy.*轉換期的權宜做法/)
  })

  it('不是引用斷了的錯（格式錯、重複 id）不加這兩條提示', () => {
    const dup = run([file('1.json', manifest('first', {}, { role: 'base' })), file('1b.json', manifest('first', {}, { role: 'base' }))], 'base', [RULES, BASE])
    expect(dup.ok).toBe(false)
    expect(dup.notes.join('\n')).not.toMatch(/--fill-legacy|不自給自足/)
  })
})

describe('不變式 2091：不審核——這些提示與訊息只講規則的引用，不評斷內容', () => {
  it('空殼、少一筆、引用斷了的報告：訊息與 notes 沒有任何針對內容文字的詞', () => {
    for (const r of [run([shellInput()], 'base', [RULES]), run([baseWithout('item', 'it_smoke_1')], 'base', [RULES]), run([baseWithout('faction', 'nectar')], 'base', [RULES])]) {
      expect(JSON.stringify([r.errors, r.warnings, r.notes])).not.toMatch(/不合規|違規|審核|過濾|敏感|不當/)
    }
  })
})
