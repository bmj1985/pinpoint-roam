import { expect, test } from 'vitest'
import { cleanName, NAME_LENGTH } from '../../src/lib/openChallenges'

test.each([
  ['Tuesday Challenge', 'Tuesday Challenge'],
  ['  Tuesday \n  Challenge ', 'Tuesday Challenge'],
  ['   ', ''],
  [undefined, ''],
  ['x'.repeat(60), 'x'.repeat(NAME_LENGTH)],
  ['a'.repeat(39) + '🎉', 'a'.repeat(39)], // no half emoji
])('%j is saved as %j', (typed, saved) => expect(cleanName(typed)).toBe(saved))
