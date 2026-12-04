// 測試基礎建設：世界包（dev/test-harness.md 第 1 節；M7-core-pack 第 8 項）。下游的測試用它做一個合格的世界包，不必每次寫齊 manifest。

import type { ContentEntry } from '../core/content/registry'
import type { PackManifest, PackRole, WorldPack } from '../core/content/pack'
import { WORLDPACK_FORMAT } from '../core/content/pack'

export interface MakePackOpts extends Partial<Omit<PackManifest, 'format' | 'role'>> {
  remove?: Record<string, string[]>
}

/**
 * 一個合格的世界包。id 沒給：玩家的包是 test_pack、內建的是角色名（rules、base）；name 沒給是 id；version 沒給是 1。
 * content 原樣放進去（不複製、不驗證：要測寫錯的筆就直接寫錯的）。
 */
export function makePack(role: PackRole, content: Record<string, unknown[]> = {}, opts: MakePackOpts = {}): WorldPack {
  const id = opts.id ?? (role === 'player' ? 'test_pack' : role)
  const { remove, ...rest } = opts
  return {
    format: WORLDPACK_FORMAT, role, version: 1, ...rest, id, name: opts.name ?? id,
    content: content as Record<string, ContentEntry[]>,
    ...(remove ? { remove } : {}),
  }
}
