import { expect, test } from 'vitest'
import { creatorLine } from '../../src/lib/creator'

test('a challenge says who created it, by first name and last initial', () => {
  expect(creatorLine('ABCDE', { createdBy: 'luke', creatorName: 'Luke Brown' }, 'me')).toBe('Created by Luke B.')
  expect(creatorLine('ABCDE', { createdBy: 'me', creatorName: 'Test Player' }, 'me')).toBe('Created by you')
})

test("an older challenge takes the name from its creator's own result", () => {
  const results = { ana: { name: 'Ana Diaz' }, luke: { name: 'Luke Brown' } }
  expect(creatorLine('ABCDE', { createdBy: 'luke', results }, 'me')).toBe('Created by Luke B.')
  expect(creatorLine('ABCDE', { createdBy: 'luke', results: { ana: results.ana } }, 'me')).toBe('')
  expect(creatorLine('ABCDE', { results }, '')).toBe('')
  expect(creatorLine('ABCDE', null, 'me')).toBe('')
})

test('a daily has no creator, whoever opened it first', () => {
  expect(creatorLine('9AAAB', { createdBy: 'luke', results: { luke: { name: 'Luke Brown' } } }, 'me')).toBe('')
  expect(creatorLine('9AAAB', { createdBy: 'me' }, 'me')).toBe('')
})
