// vite.config.ts 用到的兩個 Node 函式的型別（ui 沒裝 @types/node，只為設定檔不值得多一個依賴）。
declare module 'node:os' { export function tmpdir(): string }
declare const process: { env: Record<string, string | undefined> }
declare module 'node:path' { export function join(...parts: string[]): string }
