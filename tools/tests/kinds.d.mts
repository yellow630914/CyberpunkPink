// tools/tests/kinds.mjs 的型別（給 engine/tests/smoke/tests-index.test.ts 用 TypeScript import）。
export type Kind = 'business' | 'code'
export interface Classified { path: string; pkg: string; kind: Kind; by: string; why: string; tags?: Kind[] }
export interface TestsIndex {
  kinds: Record<Kind, string>
  default: Kind
  rules: { glob: string; kind: Kind; why?: string }[]
  files: Partial<Record<Kind, Record<string, string>>>
  mixed: Record<string, { kind: Kind; tags: Kind[]; why?: string }>
}
export const KINDS: Kind[]
export const DEFAULT_ROOT: string
export const INDEX_PATH: string
export function loadIndex(root?: string): TestsIndex
export function testFiles(root?: string): string[]
export function globToRegExp(glob: string): RegExp
export function ruleKindOf(index: TestsIndex, path: string): { kind: Kind; by: string; why: string }
export function kindOf(index: TestsIndex, path: string): { kind: Kind; by: string; why: string; tags?: Kind[] }
export function classify(root?: string, index?: TestsIndex): Classified[]
export function describeTags(text: string): string[]
export function indexProblems(root?: string): string[]
