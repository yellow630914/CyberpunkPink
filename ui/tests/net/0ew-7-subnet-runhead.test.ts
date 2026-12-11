// 0ew-7 第二部分：子網頁要不要放副本抬頭（ui/src/lib/subnetRun.ts）。純函式，不渲染。
import { describe, expect, it } from 'vitest'
import { showRunHeadOnNet, type NetHeadView } from '../../src/lib/subnetRun'
import { leaveTo, netBattleLeaveTo } from '../../src/lib/netrunView'
import { returnTo } from '../../src/lib/opinionView'

const cv = (step: string, chosen: string | null): NetHeadView => ({
  step,
  faces: ['meat', 'net', 'opinion'].map((f) => ({ face: f, chosen: f === chosen })),
})

describe('0ew-7：副本抬頭放在子網頁的條件', () => {
  it('3124 委託的內海面（行程 face.net、副本在、這一段選內海）才放', () => {
    expect(showRunHeadOnNet('face.net', cv('play', 'net'))).toBe(true)
  })
  it('3124 自己潛進去的（行程 netrun、dive）不放，即使副本還在', () => {
    expect(showRunHeadOnNet('netrun', cv('play', 'net'))).toBe(false)
    expect(showRunHeadOnNet('dive', cv('play', 'net'))).toBe(false)
    expect(showRunHeadOnNet(null, cv('play', 'net'))).toBe(false)
    expect(showRunHeadOnNet(undefined, cv('play', 'net'))).toBe(false)
  })
  it('3124 沒有副本、做完了、這一段選的不是內海面都不放', () => {
    expect(showRunHeadOnNet('face.net', null)).toBe(false)
    expect(showRunHeadOnNet('face.net', undefined)).toBe(false)
    expect(showRunHeadOnNet('face.net', cv('done', 'net'))).toBe(false)
    expect(showRunHeadOnNet('face.net', cv('play', 'meat'))).toBe(false)
    expect(showRunHeadOnNet('face.net', cv('play', null))).toBe(false)
  })
  it('3124 離開的路：內海那一層做完、內海戰鬥打完（行程沒了）都回主畫面；輿論頁回主畫面', () => {
    expect(leaveTo('face.net')).toBe('/')
    expect(leaveTo(null)).toBe('/')
    expect(netBattleLeaveTo('/subnet', { run: false, commission: true, jobs: false })).toBe('/')
    expect(netBattleLeaveTo('/subnet', { run: true, commission: true, jobs: false })).toBe('/subnet')
    expect(returnTo('/commission', true)).toBe('/commission')
    expect(returnTo('', true)).toBe('/')
    expect(returnTo('/opinion', true)).toBe('/')
  })
})
