import { expect, test } from 'vitest'
import { googlePhoto } from '../../src/lib/photo'

test("Google's own profile pictures are shown", () =>
  expect(googlePhoto('https://lh3.googleusercontent.com/a/abc=s96-c')).toBe('https://lh3.googleusercontent.com/a/abc=s96-c'))
test.each(['https://elsewhere.example/a.gif', 'https://googleusercontent.com.example/a', 'http://lh3.googleusercontent.com/a',
  'https://example.com/https://lh3.googleusercontent.com/a', 'https://a@b.lh3.googleusercontent.com/', 'data:image/png;base64,AA', '', null, undefined])(
  '%s is not', (url) => expect(googlePhoto(url)).toBe(''))
