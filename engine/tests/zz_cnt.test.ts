import { it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { createKernel } from '../src'
import { allFeatures } from '../src/features'
it('c', () => { const k = createKernel(allFeatures()); const ids = k.content.kindIds(); writeFileSync('/tmp/claude-0/s/cnt.txt', `${ids.length} ${ids.filter((x: string)=>k.content.isOverridable(x)).length}\n` + ids.join(' ')) })
