import { writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { it } from 'vitest'
import type { GenSpec } from '../../src'
import { generateSheet, seedRand } from '../../src'
type Size = [number, number]
const subnet = (size: Size, extra: Partial<GenSpec> = {}): GenSpec => ({
  id: 'gen_a', name: '測試圖甲', size, carve: [30, 40], exit: { kind: 'net_gate', name: '閘門' },
  places: [
    { kind: 'net_archive', count: [1, 2], where: 'dead_end', name: '檔案庫' },
    { kind: 'net_rest', count: [1, 1], where: 'mid_path', name: '休息點', apart: 1 },
    { kind: 'net_foe', count: [1, 3], where: 'far_half', name: '遭遇' },
    { kind: 'net_alarm', count: [0, 1], where: 'link', name: '警報', trap: true },
    { kind: 'net_loop', count: [0, 1], where: 'any', name: '迴圈碎片', trap: true },
    { kind: 'net_imprint', count: [0, 2], where: 'any', name: '殘影', hidden: true },
  ],
  ...extra,
})
const maze = (size: Size, extra: Partial<GenSpec> = {}): GenSpec => ({
  id: 'gen_b', name: '測試圖乙', size, carve: [18, 24], exit: { kind: 'net_gate', name: '出口' },
  places: [
    { kind: 'net_archive', count: [1, 2], where: 'dead_end', name: '寶箱' },
    { kind: 'net_puzzle', count: [1, 1], where: 'any', name: '機關' },
    { kind: 'net_foe', count: [2, 2], where: 'far_half', name: '遭遇' },
    { kind: 'net_alarm', count: [0, 1], where: 'any', name: '陷阱', trap: true },
  ],
  ...extra,
})
it('baseline', () => {
  const out: string[] = []
  for (const size of [[9, 7], [11, 9], [13, 9], [15, 11]] as Size[]) for (const mk of [subnet, maze]) for (const extra of [{}, { oneway: 0.5 }, { fragile: 0.5, loops: 3 }, { exit: undefined }, { sight: 2, oneway: 0.3, fragile: 0.3, loops: 2 }] as Partial<GenSpec>[]) {
    for (let i = 0; i < 60; i++) {
      const seed = i * 7919 + 13
      try { out.push(JSON.stringify(generateSheet(mk(size, extra), seedRand(seed, 'base')))) } catch (e) { out.push('ERR ' + (e as Error).message) }
    }
  }
  const text = out.join('\n')
  writeFileSync(process.env.GEN_OUT!, text)
  console.log('lines', out.length, createHash('sha256').update(text).digest('hex'))
})
