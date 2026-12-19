import test from 'node:test'
import assert from 'node:assert/strict'
import { allowedLanguage, attach, interleave, keep, lengthFor, limiter, parseInput, shortlist, toMinutes, visitor } from './engine.js'

test('durations', () => {
  assert.equal(toMinutes('PT30M'), 30)
  assert.equal(toMinutes('PT1H2M40S'), 63)
  assert.equal(toMinutes('P1DT1H'), 1500)
  assert.equal(toMinutes('P0D'), 0) // live streams
  assert.equal(toMinutes(undefined), 0)
})

test('filter drops wrong length, unplayable, shorts, tiny and rejected videos', () => {
  const ok = { id: 'a', title: 'Fine', minutes: 30, views: 5000, playable: true }
  assert.equal(keep(ok, lengthFor(30)), true)
  for (const bad of [{ minutes: 10 }, { minutes: 90 }, { playable: false }, { views: 3 }, { title: 'lol #Shorts' }])
    assert.equal(keep({ ...ok, ...bad }, lengthFor(30)), false)
  assert.equal(keep(ok, lengthFor(30), new Set(['a'])), false)
})

test('only English and Hindi get through', () => {
  for (const [language, title] of [['en-GB', 'Trains'], ['hi', 'हल्का मज़ाक'], [null, 'Café tour 4K ❄️'], ['zxx', 'Snow walk'], [null, '𝗕𝗼𝗹𝗱 title']])
    assert.equal(allowedLanguage({ language, title }), true, title)
  for (const [language, title] of [['fr', 'Le crayon'], ['ta', 'Comedy'], [null, '英雄俱樂部 LOL'], [null, 'Miniature ミニチュア'], ['hil', 'x']])
    assert.equal(allowedLanguage({ language, title }), false, title)
})

test('interleave alternates and removes duplicates', () => {
  const v = (id) => ({ id })
  assert.deepEqual(interleave([[v('a'), v('b')], [v('c'), v('a')]]).map((x) => x.id), ['a', 'c', 'b'])
  assert.deepEqual(interleave([]), [])
})

test('made-up and repeated picks are dropped', () => {
  const picks = attach(
    [{ number: 0, role: 'easy' }, { number: 0, role: 'deeper' }, { number: 99, role: 'easy' }, { number: 1, role: 'nope' }],
    [{ id: 'a' }, { id: 'b' }],
  )
  assert.deepEqual(picks.map((p) => p.id), ['a'])
})

test('input is checked', () => {
  assert.throws(() => parseInput({ mood: '  ', minutes: 30 }))
  assert.throws(() => parseInput({ mood: 'ok', minutes: 4 }))
  assert.throws(() => parseInput({ mood: 'ok', minutes: 30.5 }))
  assert.throws(() => parseInput({ mood: 'ok', minutes: '30' }))
  assert.equal(parseInput({ mood: 'ok', minutes: 47 }).minutes, 47)
  assert.throws(() => parseInput(null))
  assert.equal(parseInput({ mood: 'x'.repeat(900), minutes: 15 }).mood.length, 500)
})

test('every allowed time gives a usable range inside its YouTube bucket', () => {
  for (let m = 5; m <= 240; m++) {
    const { search, min, max } = lengthFor(m)
    assert.ok(min < max, `${m} min`)
    assert.ok(search === 'long' ? min >= 20 : min >= 4 && min < 20, `${m} min`)
  }
})

test('Indian channels first, no Japan or Korea, two per channel', () => {
  const v = (id, channel, country) => ({ id, channel, country })
  const list = [v(1, 'a', 'US'), v(2, 'b', 'JP'), v(3, 'c', 'IN'), v(4, 'c', 'IN'), v(5, 'c', 'IN'), v(6, 'd', 'KR'), v(7, 'e', null)]
  assert.deepEqual(shortlist(list).map((x) => x.id), [3, 4, 1, 7])
  assert.deepEqual(shortlist(list, true).map((x) => x.id), [1, 2, 3, 4, 6, 7])
  const many = Array.from({ length: 30 }, (_, i) => v(i, `in${i}`, 'IN'))
  assert.ok(shortlist([list[0], ...many]).every((x) => x.country === 'IN'))
})

test('limits are per visitor and expire', () => {
  let t = 0
  const limit = limiter(2, 1000, 'slow down', () => t)
  limit('a'); limit('a')
  assert.throws(() => limit('a'), /slow down/)
  limit('b')
  t = 1001
  limit('a')
})

test('visitors cannot fake their address', () => {
  const req = { headers: { 'x-forwarded-for': 'fake, 1.2.3.4' }, socket: { remoteAddress: '10.0.0.1' } }
  assert.equal(visitor(req, 0), '10.0.0.1')
  assert.equal(visitor(req, 1), '1.2.3.4')
})
