// 聲音生成工具（tools/audiogen）的守門測試：提示詞的清單要和遊戲的槽一致；工具寫出的世界包要能被引擎收下。
// 工具本身（送 ComfyUI、ffmpeg 後製）在使用者的機器上跑，這裡不測。
// 跑法：在 ui/ 跑 npx vitest run tests/audio/audiogen.test.ts
import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
// @ts-expect-error 工具是純 JS（.mjs），沒有型別
import { loadSlots, buildPack, uiToApi, findNodes, buildPrompt } from '../../../tools/audiogen/lib.mjs'

const TOOL = new URL('../../../tools/audiogen/', import.meta.url).pathname
type Slot = { id: string; channel: string; engine: string; label: string; synth?: string | null }

beforeEach(() => setActivePinia(createPinia()))

describe('提示詞的清單', () => {
  it('正式世界的每一槽都有一筆提示詞，沒有多的；介面音與音效記著原本的合成音', () => {
    const e = useEngine(); e.pickWorld('formal')
    const slots = e.audio.manifest().slots
    const prompts = loadSlots(TOOL) as Slot[]
    expect(prompts.map((s) => s.id).sort()).toEqual(slots.map((s) => s.id).sort())
    expect(new Set(prompts.map((s) => s.id)).size).toBe(prompts.length)
    for (const s of slots) {
      const p = prompts.find((x) => x.id === s.id)!
      expect(p.engine).toBe(s.channel === 'bgm' ? 'music' : 'sfx')
      if (s.channel === 'ui' || s.channel === 'sfx') expect(p.synth, s.id).toBe(s.asset?.src[0])
    }
  })
})

describe('工作流', () => {
  it('音樂與音效的工作流都轉得成 API 格式，改得到提示詞、種子與長度', () => {
    for (const [kind, file, p] of [
      ['music', 'music-ace-step-1.5.json', { tags: 'test tags', lyrics: '[Instrumental]', bpm: 100, keyscale: 'A minor', timesignature: '3', seconds: 30, seed: 7, prefix: 'x/y' }],
      ['sfx', 'sfx-stable-audio-open.json', { prompt: 'test prompt', negative: 'bad', seconds: 2, seed: 7, prefix: 'x/y' }],
    ] as const) {
      const api = uiToApi(JSON.parse(readFileSync(`${TOOL}workflows/${file}`, 'utf8')))
      const ids = findNodes(api, kind)
      const out = buildPrompt(api, ids, kind, p) as Record<string, { class_type: string; inputs: Record<string, unknown> }>
      const nodes = Object.values(out)
      expect(nodes.some((n) => n.class_type === 'PrimitiveNode' || n.class_type === 'Note' || n.class_type === 'MarkdownNote')).toBe(false)
      for (const n of nodes) for (const v of Object.values(n.inputs)) if (Array.isArray(v) && typeof v[0] === 'string') expect(out[v[0]], `${n.class_type} 接到不存在的節點`).toBeDefined()
      const by = (t: string) => nodes.find((n) => n.class_type === t)!.inputs
      expect(by('KSampler').seed).toBe(7)
      expect(by(kind === 'music' ? 'EmptyAceStep1.5LatentAudio' : 'EmptyLatentAudio').seconds).toBe(p.seconds)
      expect(by('SaveAudioAdvanced').filename_prefix).toBe('x/y')
      if (kind === 'music') expect(by('TextEncodeAceStepAudio1.5')).toMatchObject({ tags: 'test tags', seed: 7, duration: 30, bpm: 100, keyscale: 'A minor', timesignature: '3' })
      else {
        expect(by('ConditioningStableAudio')).toMatchObject({ seconds_start: 0, seconds_total: 2 })
        expect(nodes.filter((n) => n.class_type === 'CLIPTextEncode').map((n) => n.inputs.text).sort()).toEqual(['bad', 'test prompt'])
      }
    }
  })
})

describe('世界包', () => {
  it('工具寫出的包（每一種頻道各一槽）引擎收下、0 個問題；音效在檔之後接回合成音', () => {
    const e = useEngine(); e.pickWorld('formal')
    const record = { slots: {
      bgm_title: { files: ['bgm/bgm_title.ogg', 'bgm/bgm_title.mp3'] },
      sfx_hit: { files: ['sfx/sfx_hit.ogg', 'sfx/sfx_hit.mp3'], gain: 0.8 },
      ui_click: { files: ['ui/ui_click.ogg'] },
      amb_night: { files: ['amb/amb_night.ogg', 'amb/amb_night.mp3'] },
      bgm_d_hive: { files: ['bgm/bgm_d_hive.flac'] },
    } }
    const pack = buildPack(record, loadSlots(TOOL), 1)
    const r = e.previewPacks([pack], 'formal')
    expect(r.error).toBeUndefined()
    const row = r.report!.packs.find((p) => p.id === 'audiogen')!
    expect([row.status, row.applied, row.problems, row.excluded]).toEqual(['ok', 5, [], []])
    e.usePacks([pack])
    const src = (id: string) => e.audio.manifest().slots.find((s) => s.id === id)!.asset
    expect(src('sfx_hit')).toMatchObject({ src: ['sfx/sfx_hit.ogg', 'sfx/sfx_hit.mp3', 'synth:hit'], gain: 0.8 })
    expect(src('bgm_title')).toMatchObject({ src: ['bgm/bgm_title.ogg', 'bgm/bgm_title.mp3'], loop: true })
    expect(src('ui_click')!.src).toEqual(['ui/ui_click.ogg', 'synth:click'])
  })
})
