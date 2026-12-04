import { it, expect } from 'vitest'
import { sanitizeRules } from '/home/user/CyberpunkPink/engine/src'
it('x', () => { console.log(JSON.stringify(sanitizeRules({ contentOff: ['tendency:性別流動', 'intimate_body', 'tendency:fluid'] }).contentOff)) })
