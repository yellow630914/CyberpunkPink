// 白箱 S6：ComfyUI 的流程匯入、節點檢查、錯誤翻譯與 MOSS 版面（ui/src/ai/image/comfy*.ts、mossLayout.ts；規格 docs/systems/PROMPTS.md 10.4）。
// 玩家貼進來的工作流程、伺服器回的錯誤什麼形狀都有：少欄位、接到不在的節點、連成一圈，都要說得出話、不丟例外。只看形狀，不看內容。
import { describe, expect, it } from 'vitest'
import type { ImageSource } from '@engine/src'
import { importComfyWorkflow, placeholderize } from '../../src/ai/image/comfyImport'
import { checkGraph, comboOptions, describeCheck, explainComfyError, explainExecutionError, parseObjectInfo } from '../../src/ai/image/comfyInfo'
import { activeComfyProfile, addComfyProfile, buildComfyGraph, comfyOptionsOf, duplicateComfyProfile, patchComfyProfile, removeComfyProfile, renameComfyProfile, selectComfyProfile } from '../../src/ai/image/comfyProfile'
import { parseLayout, sanitizeItem } from '../../src/ai/image/mossLayout'
import { addImageSource, extraParamsOf, parseExtraText, patchImageSource } from '../../src/ai/image/sources'
import * as H from './S6-helper'

type G = Record<string, { class_type: string; inputs: H.Rec; _meta?: H.Rec }>
const n = (class_type: string, inputs: H.Rec = {}, title?: string) => ({ class_type, inputs, ...(title ? { _meta: { title } } : {}) })
const load = (g: G) => importComfyWorkflow(JSON.stringify(g))
const unet = (o: G = {}): G => ({
  1: n('UNETLoader', { unet_name: 'u.safetensors', weight_dtype: 'fp8' }), 2: n('CLIPTextEncode', { text: 'a', clip: ['8', 0] }), 3: n('CLIPTextEncode', { text: '%negative%', clip: ['8', 0] }),
  4: n('KSampler', { model: ['1', 0], positive: ['2', 0], negative: ['3', 0], latent_image: ['5', 0], seed: 1 }), 5: n('EmptyLatentImage', { width: 832, height: 1216 }), 6: n('VAEDecode', { samples: ['4', 0], vae: ['7', 0] }), 7: n('VAELoader', { vae_name: 'v' }), 8: n('CLIPLoader', { clip_name: 'c', type: 'sdxl' }), ...o,
})

describe('PROMPTS 10.4：匯入 ComfyUI 的工作流程', () => {
  it('讀不進來的各說原因：壞的 JSON、不是物件、編輯器格式、沒有節點', () => {
    expect(importComfyWorkflow('{壞').error).toContain('不是合法的 JSON')
    expect(importComfyWorkflow('[]').error).toContain('要是一個物件')
    expect(importComfyWorkflow('{"nodes":[],"links":[]}').error).toContain('編輯器存的格式')
    expect(importComfyWorkflow('{"1":{"class_type":"x"}}').error).toContain('找不到節點')
  })
  it('沒加引號的佔位照樣讀得進來；字串裡的不動', () => {
    const r = importComfyWorkflow('{"4":{"class_type":"KSampler","inputs":{"seed":%seed%,"note":"a \\" %seed%"}}}')
    expect(r.error).toBeNull()
    expect(JSON.parse(r.custom!.workflow)[4].inputs).toEqual({ seed: '%seed%', note: 'a " %seed%' })
  })
  it('沒有取樣器、模型的載入方式不認得、兩個取樣器連成一圈：轉不成設定組，仍可存成自訂', () => {
    for (const g of [{ 1: n('Foo', {}, '我的節點') }, { 4: n('KSampler', { model: ['1', 0] }), 1: n('GGUFLoader') }, { 4: n('KSampler', { model: ['9', 0] }) }, { 4: n('KSampler', { latent_image: ['5', 0] }), 5: n('KSampler', { latent_image: ['4', 0] }) }] as G[]) {
      const r = load(g)
      expect(r.profile).toBeNull()
      expect(r.notes.join('')).toContain('自訂工作流程')
      expect(r.custom!.mode).toBe('custom')
    }
    expect(load({ 1: n('Foo', {}, '我的節點') }).skipped).toEqual([{ id: '1', type: 'Foo', title: '我的節點' }])
  })
  it('UNet 的三種文字編碼器；找不到編碼器或 VAE 各說一句，其他照帶', () => {
    expect(load(unet()).profile).toMatchObject({ mode: 'unet', unet: 'u.safetensors', weightDtype: 'fp8', clip: 'c', clipType: 'sdxl', vae: 'v', width: 832, negative: '' })
    expect(load(unet({ 8: n('DualCLIPLoader', { clip_name1: 'a', clip_name2: 'b', type: 'flux' }) })).profile).toMatchObject({ clip: 'a', clip2: 'b', clipType: 'flux' })
    const none = load(unet({ 1: n('UNETLoader'), 6: n('Nope'), 8: n('LoraLoader', { clip: ['99', 0] }) }))
    expect(none.profile).toMatchObject({ mode: 'unet', unet: '' })
    expect(none.notes.join('')).toMatch(/找不到文字編碼器.*找不到 VAE/)
    expect(load(unet({ 8: n('CLIPLoader') })).profile).toMatchObject({ clip: '' })
    expect(load(unet({ 8: n('DualCLIPLoader'), 7: n('VAELoader') })).profile).toMatchObject({ clip: '', clip2: '', vae: '' })
  })
  it('LoRA、負面從別的節點接過來、缺欄位的都補預設', () => {
    const r = load(unet({ 4: n('KSampler', { model: ['11', 0], negative: ['3', 0], positive: 'x', latent_image: ['99', 0] }), 3: n('CLIPTextEncode', { text: ['12', 0] }), 12: n('PrimitiveString', { value: ' 糊 ' }), 11: n('LoraLoaderModelOnly', { lora_name: 'l', model: ['10', 0] }), 10: n('LoraLoader', { model: ['1', 0] }) }))
    expect(r.profile).toMatchObject({ negative: '糊', loras: [{ name: 'l', strength: 1, on: true }] })
    expect(load(unet({ 3: n('CLIPTextEncode', { text: ['12', 0] }), 12: n('X', { value: 3 }) })).profile!.negative).toBe('')
  })
  it('MOSS：shift 與 Skip Layer Guidance 缺值用預設；不是 MOSS 時這兩個節點列在沒帶進來', () => {
    const g = unet({ 4: n('KSampler', { model: ['20', 0], latent_image: ['5', 0] }), 20: n('ModelSamplingAuraFlow', { model: ['21', 0] }), 21: n('SkipLayerGuidanceDiTSimple', { model: ['1', 0] }) })
    expect(load(g).skipped.map((x) => x.type)).toEqual(expect.arrayContaining(['ModelSamplingAuraFlow', 'SkipLayerGuidanceDiTSimple']))
    const moss = load({ ...g, 5: n('EmptyFlux2LatentImage') })
    expect(moss.profile).toMatchObject({ mode: 'moss', shift: 5, slg: { on: true, layers: '22', start: 0, end: 0.5 } })
    expect(moss.skipped.map((x) => x.type)).not.toContain('ModelSamplingAuraFlow')
    expect(load({ ...g, 4: n('KSampler', { model: ['1', 0], latent_image: ['5', 0] }), 5: n('EmptyFlux2LatentImage') }).profile).toMatchObject({ mode: 'moss', slg: { on: false } })
  })
  it('高解析修復：缺值用預設；用固定尺寸放大的說沒帶進來', () => {
    const second = (up: string, inputs: H.Rec = {}): G => unet({ 30: n(up, { samples: ['4', 0], ...inputs }), 31: n('KSamplerAdvanced', { latent_image: ['30', 0], noise_seed: 3 }) })
    expect(load(second('LatentUpscaleBy')).profile!.hires).toEqual({ on: true, scale: 1.5, steps: 15, denoise: 0.5, method: 'nearest-exact' })
    expect(load(second('LatentUpscaleBy', { scale_by: 2, upscale_method: 'x' })).profile!.hires).toMatchObject({ scale: 2, method: 'x' })
    expect(load(second('LatentUpscale')).notes.join('')).toContain('高解析修復沒有帶進來')
    expect(JSON.parse(placeholderize(second('LatentUpscale') as never, ['4', '31']))[31].inputs.noise_seed).toBe('%seed%')
  })
})

describe('PROMPTS 10.4：送出前的檢查與錯誤的翻譯', () => {
  it('下拉的兩種寫法；選填的欄位也查；上傳的圖不查；太多時收起來', () => {
    expect([comboOptions([['a', 1]]), comboOptions(['COMBO', { options: ['b', 2] }]), comboOptions(['INT', {}]), comboOptions(['COMBO']), comboOptions(null)]).toEqual([['a'], ['b'], null, null, null])
    const info = parseObjectInfo({ A: { input: { required: { x: [['ok']] }, optional: { y: [['ok']], empty: [[]] } } }, LoadImage: { input: { required: { image: [['z']] } } }, 壞: 3 })
    const c = checkGraph({ 1: n('A', { x: 'no', y: 'no', empty: 'q', other: 'q', k: 3 }), 2: n('LoadImage', { image: 'up.png' }), 3: n('B'), 4: n('B') } as never, info)
    expect(c.missing).toEqual(['B'])
    expect(c.badValues.map((b) => b.field)).toEqual(['x', 'y'])
    expect(parseObjectInfo('網頁').nodes).toEqual({})
    const many = Array.from({ length: 7 }, (_, i) => ({ node: String(i), cls: 'CLIPLoader', field: 'type', value: 'moss_image' }))
    const text = describeCheck({ missing: ['ModelSamplingAuraFlow'], badValues: many })!
    expect(text).toContain('另外還有 2 個欄位')
    expect(text).toContain('先更新 ComfyUI')
    expect(describeCheck({ missing: [], badValues: [] })).toBeNull()
  })
  it('每一種節點錯誤都有一句話；欄位缺了也不出現 undefined；太多時收起來', () => {
    const e = (type: string, o: H.Rec = {}) => explainComfyError({ node_errors: { 4: { class_type: 'KSampler', errors: [{ type, ...o }] } } })
    expect(e('value_not_in_list', { details: "ckpt_name: 'x.safetensors' not in ['a']" })).toContain('「ckpt_name」填了「x.safetensors」')
    expect(e('value_not_in_list', { extra_info: { input_name: 'f', received_value: 3 } })).toContain('「f」填了「3」')
    for (const t of ['value_not_in_list', 'required_input_missing', 'return_type_mismatch', 'bad_linked_input', 'value_smaller_than_min', 'value_bigger_than_max', 'exception_during_validation', '沒看過的']) {
      for (const o of [{}, { message: 'm', details: 'd', extra_info: { input_name: 'f' } }]) expect(e(t, o), t).not.toMatch(/undefined|null/)
    }
    expect(explainComfyError({ node_errors: { 1: null, 2: {}, 3: { errors: [3, ...Array.from({ length: 7 }, () => ({}))] } } })).toContain('還有 2 個問題')
  })
  it('整份的錯誤：缺節點、沒有輸出、看不懂、別的類型、只有一句、不是 JSON、空的', () => {
    const e = (error: unknown) => explainComfyError(JSON.stringify({ error }))
    expect(e({ type: 'missing_node_type', message: 'M' })).toContain('沒有這個節點：M')
    expect(e({ type: 'missing_node_type', extra_info: { class_type: 'Foo' } })).toContain('Foo')
    expect(e({ type: 'prompt_no_outputs' })).toContain('沒有輸出節點')
    expect(e({ type: 'invalid_prompt' })).not.toContain('原話')
    expect(e({ type: 'invalid_prompt', message: 'M' })).toContain('原話：M')
    expect(e({ type: '別的' })).toContain('別的')
    expect(e('一句')).toContain('一句')
    expect([explainComfyError('<html>'), explainComfyError(' '), explainComfyError('3'), explainComfyError({})]).toEqual(['<html>', ...Array.from({ length: 3 }, () => 'ComfyUI 拒絕了這份工作流程。')])
    expect([explainExecutionError(null), explainExecutionError({ node_type: 'K', exception_message: 'x' })]).toEqual(['ComfyUI 畫的時候出錯：沒有說明', 'ComfyUI 畫的時候出錯（節點 K）：x'])
    expect(explainExecutionError({ exception_message: 'CUDA out of memory' })).toContain('不夠用')
  })
})

describe('PROMPTS 10.4：設定組的清單與來源的額外參數', () => {
  it('滿了、名字撞到、找不到、只剩一組：回一句原因，清單不動', () => {
    let o = comfyOptionsOf(H.COMFY)
    expect(removeComfyProfile(o, 'a').error).toContain('至少要留一組')
    expect(duplicateComfyProfile(o, '沒有').error).toContain('找不到')
    expect(renameComfyProfile(o, 'a', ' ').error).toContain('要有名字')
    expect(renameComfyProfile(o, 'a', 'a').error).toBeNull()
    expect(renameComfyProfile(o, '沒有', 'c').error).toContain('找不到')
    expect(addComfyProfile(o, { ...activeComfyProfile(o), name: '' }).error).toContain('要有名字')
    o = addComfyProfile(o, activeComfyProfile(o)).options
    expect(o.profiles).toHaveLength(2)
    expect(renameComfyProfile(o, 'a', o.profiles[1]!.name).error).toContain('已經有叫')
    expect(renameComfyProfile(o, 'a', 'z').options.active).toBe(o.active)
    expect(removeComfyProfile(o, o.active).options.active).toBe('a')
    expect(selectComfyProfile(o, '沒有')).toBe(o)
    expect(patchComfyProfile(o, '沒有', { shift: 3 }).profiles).toEqual(o.profiles)
    for (let i = 0; i < 200; i++) { const r = addComfyProfile(o); if (r.error) { expect(r.error).toContain('最多'); return } o = r.options }
    throw new Error('沒有上限')
  })
  it('自訂流程壞掉：送出前就說，一個請求都不送', async () => {
    const f = H.fakeFetch([H.DOWN()])
    const src: ImageSource = { ...H.COMFY, options: { profiles: [{ name: 'a', mode: 'custom', workflow: '{壞' }], active: 'a' } }
    expect((await H.failure(H.draw(H.imageOf(f, src)))).kind).toBe('bad_request')
    expect(f.calls).toHaveLength(0)
    expect(() => buildComfyGraph(activeComfyProfile(comfyOptionsOf(src)), { positive: 'x' } as never)).toThrow('JSON')
  })
  it('額外參數：空的是沒有、不是物件的說原因；來源的名字空的、撞到、找不到各一句', () => {
    expect(parseExtraText(' ')).toEqual({ ok: true, value: null })
    expect(parseExtraText('[1]').ok).toBe(false)
    expect(parseExtraText('{壞').ok).toBe(false)
    expect(extraParamsOf({ options: { extra: [1] } })).toBeNull()
    expect(addImageSource([H.NAI], H.NAI).error).toBeTruthy()
    expect(patchImageSource([H.NAI, H.OAI], 'nai', { name: 'oai' }).error).toBeTruthy()
    expect(patchImageSource([H.NAI], '沒有', {}).error).toBeTruthy()
  })
})

describe('PROMPTS 10.4：MOSS 的版面，AI 回什麼都讀得下去', () => {
  it('沒有 JSON、JSON 壞了、是空物件：整段當描述、沒有框', () => {
    for (const t of ['一個人', '{壞}', '} {', '{}']) expect(parseLayout(t)).toEqual({ caption: t, items: [] })
  })
  it('程式碼框、前後多出來的字、MOSS 自己的寫法、清單的負面都收', () => {
    const r = parseLayout('畫風\n```json\n{"summary":{"caption":"街上"},"negative":["糊",3],"items":[{"prompt":"人","x":[0,0.5],"y":[0,1]}]}\n```\n微調')
    expect(r.caption).toBe('畫風, 街上, 微調')
    expect(r.negative).toBe('糊')
    expect(r.items).toEqual([{ label: 'object', caption: '人', x: [0, 50], y: [0, 100] }])
  })
  it('一個框：四個數、文字範圍、反著寫、太窄；缺描述或範圍壞掉就丟掉那一個', () => {
    expect(sanitizeItem({ caption: 'a', box: [10, 20, 60, 80] })).toMatchObject({ x: [10, 60], y: [20, 80] })
    expect(sanitizeItem({ caption: 'a', x: '65-35%', y: '10～90' })).toMatchObject({ x: [35, 65], y: [10, 90] })
    const thin = sanitizeItem({ caption: 'a', x: [99, 100], y: [0, 1] })!
    expect(thin.x[1]).toBeLessThanOrEqual(100)
    expect(thin.x[1] - thin.x[0]).toBeGreaterThan(1)
    expect(sanitizeItem({ caption: 'a', label: 'text', x: [0, 90], y: [0, 90] })!.label).toBe('object')
    expect(sanitizeItem({ caption: 'a', label: 'text', text: '店名', x: [0, 90], y: [0, 90] })).toMatchObject({ label: 'text', text: '店名' })
    for (const bad of [null, 3, {}, { caption: 'a' }, { caption: 'a', x: [1], y: [0, 90] }, { caption: 'a', x: ['x', 'y'], y: [0, 90] }, { caption: 'a', x: '左邊', y: [0, 90] }]) expect(sanitizeItem(bad)).toBeUndefined()
  })
})
