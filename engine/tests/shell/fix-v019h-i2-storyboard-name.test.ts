// v0.1.9-hotfix I2-4：分鏡照名字認人不分繁簡（輸出語言是簡體時，AI 把名字寫成簡體；比對鍵是注入的 textFold，寫法一樣的優先）。

import { describe, expect, it } from 'vitest'
import type { CastEntry, Feature, ImageSource } from '../../src'
import { DEFAULT_IMAGE_PROMPTS, FakeProvider, Game, MemoryImageStore, checkStoryboard, fakeImageFactory } from '../../src'
import { TEST_SEED, TEST_TEXT_FOLD, makeActor, makeState } from '../../src/testkit'

type Cast = Parameters<typeof checkStoryboard>[1]['cast']
const who = (id: string, name: string): Cast[number] => ({ ref: id, subject: { kind: 'npc', id }, role: 'party', line: '', name } as CastEntry & { line: string; name: string })
const refs = (cast: Cast, said: string[], fold = true): string[] => {
  const got = checkStoryboard({ images: [{ after: 1, scene: 'S', characters: said.map((id) => ({ id, position: 'left', prompt: 'P' })) }] }, {
    paragraphs: ['一段'], cast, count: 1, cap: 'general', ...(fold ? { fold: TEST_TEXT_FOLD } : {}),
  })
  return got.ok ? got.value.images[0]!.characters.map((c) => c.ref) : []
}

describe('不變式 5201：分鏡裡寫名字的人，繁簡寫法不同也認得', () => {
  it('簡體的名字對到繁體的人；沒注入比對鍵時照舊只比原文', () => {
    expect(refs([who('npc_ming', '鳴紅')], ['鸣红'])).toEqual(['npc_ming'])
    expect(refs([who('npc_ming', '鳴紅')], ['鸣红'], false)).toEqual([])
    expect(refs([who('npc_ming', '鳴紅')], ['npc_ming'])).toEqual(['npc_ming'])
  })

  it('寫法一樣的優先；換成比對鍵撞在一起的不猜；認不得的照舊略過', () => {
    const two = [who('npc_a', '阿乾'), who('npc_b', '阿幹')]
    expect(refs(two, ['阿幹'])).toEqual(['npc_b'])
    expect(refs(two, ['阿干'])).toEqual([])
    expect(refs(two, ['路人'])).toEqual([])
  })

  it('整條路：Game 注入的比對鍵帶進分鏡，插圖的請求有那個人的提示詞', async () => {
    const look: Feature = {
      id: 'feat_look',
      install(k) { k.hooks.on('image.subject', 'feat_look', ({ subject }) => ({ from: 'feat_look', name: subject.id === 'npc_ming' ? '鳴紅' : '主角', age: 25, facts: [] })) },
    }
    const main: ImageSource = { name: 'main', provider: 'fake', model: 'fake-main' }
    const factory = fakeImageFactory({})
    const fake = new FakeProvider({ byTask: { storyboard: [{ json: { images: [{ after: 1, rating: 'general', scene: 'BAR', characters: [{ id: '鸣红', position: 'right', prompt: 'MING_LOOK' }] }] } }] } })
    const game = new Game({
      features: [look], strict: true, ai: { ai: 1 }, fakeProvider: fake, textFold: TEST_TEXT_FOLD, idleTimeoutMs: 200,
      imageProviders: { fake: factory }, imageSources: { main }, imageStore: new MemoryImageStore(), imageSettings: { route: { general: 'main' } }, imagePrompts: DEFAULT_IMAGE_PROMPTS,
    })
    game.newGame({ seed: TEST_SEED })
    const s = makeState({ actors: [makeActor({ id: 'npc_ming', name: '鳴紅', role: 'companion' })] })
    Object.assign(game.state, { ...s, reports: game.state.reports, seq: game.state.seq, rules: game.state.rules, run: game.state.run })
    const [r] = game.commit({
      kind: 'action', action: 'test.scene', location: { district: 'test', block: 'empty_room' }, party: [{ id: 'pc', name: '主角' }, { id: 'npc_ming', name: '鳴紅' }], timeline: [], changes: [],
      outcome: { result: 'ok', summary: '測試的一幕。' }, narration: { text: '鳴紅站在吧台邊。' },
    })
    game.images.illustrate(r!.id)
    await game.images.idle()
    expect(factory.made.flatMap((p) => p.requests).map((q) => q.req.positive).join()).toContain('MING_LOOK')
  })
})
