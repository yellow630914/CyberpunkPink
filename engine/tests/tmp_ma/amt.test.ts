import { it } from 'vitest'
import { amountProblems } from '../../src/core'
it('x', () => { console.log(JSON.stringify([amountProblems('-1d6'), amountProblems('0-1d6'), amountProblems('1d6+mod(charm)'), amountProblems('1d6+charm_mod')])) })
