// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest'
import { MAX_NUMBER_LIMIT, parseSalt, solve } from '../shared/pow'
import { ChallengeError, createChallengeSolver, type Challenge } from '../app/utils/pow'

const salt = '00112233445566778899aabb?expires=1790000600&issued=1790000000&'
const challenge = '7aba44f65b07c73ec9341d6a55222cbbb81ba74fe9cdc999c20aec23d242875c'
const signature = '3b1c0f6f4ac8d4e0b1c7d07f4a3f3a0f1a9e4a8d3f5d2c6a9e7b0c1d2e3f4a5b'

describe('solve', () => {
  it('finds the number of a fixed vector', async () => {
    expect(await solve(challenge, salt, 5000)).toBe(4242)
  })

  it('finds nothing when the number is above the limit', async () => {
    expect(await solve(challenge, salt, 4241)).toBeNull()
  })

  it('does not move a digit across the salt boundary', async () => {
    // The hash of the salt without its ampersand and the number 4242 is not the vector's hash.
    const moved = '1f988f10af52f7be98f73e358413139c5942749b3c03556081a3b9a0a2f7797e'
    expect(await solve(moved, salt, 5000)).toBeNull()
    expect(await solve(moved, salt.slice(0, -1), 5000)).toBe(4242)
  })

  it('refuses a challenge or a limit out of range', async () => {
    expect(await solve('ABC', salt, 10)).toBeNull()
    expect(await solve(challenge, salt, -1)).toBeNull()
    expect(await solve(challenge, salt, 1.5)).toBeNull()
    expect(await solve(challenge, salt, MAX_NUMBER_LIMIT + 1)).toBeNull()
  })
})

describe('parseSalt', () => {
  it('reads the one shape of the API', () => {
    expect(parseSalt(salt)).toEqual({ expires: 1790000600, issued: 1790000000 })
  })

  it.each([
    ['a salt without the closing ampersand', salt.slice(0, -1)],
    ['a short prefix', 'abcd?expires=1&issued=0&'],
    ['upper case hex', salt.toUpperCase()],
    ['a leading zero', '00112233445566778899aabb?expires=01&issued=0&'],
    ['extra text', `${salt}x`],
  ])('refuses %s', (_name, text) => {
    expect(parseSalt(text)).toBeNull()
  })
})

describe('createChallengeSolver', () => {
  const fixed: Challenge = { algorithm: 'SHA-256', challenge, max_number: 5000, salt, signature }

  function setup(overrides: { solve?: () => Promise<number | null> } = {}) {
    const clock = { now: 1_000_000 }
    const slept: number[] = []
    let fetched = 0
    const solver = createChallengeSolver({
      fetchChallenge: async () => {
        fetched++
        return fixed
      },
      solve: overrides.solve ?? (async (c) => solve(c.challenge, c.salt, c.max_number)),
      now: () => clock.now,
      sleep: async (ms) => {
        slept.push(ms)
        clock.now += ms
      },
    })
    return { solver, clock, slept, fetched: () => fetched }
  }

  it('returns the proof and waits out the minimum age', async () => {
    const { solver, slept } = setup()
    const proof = await solver.solved()
    expect(proof).toEqual({ algorithm: 'SHA-256', challenge, number: 4242, salt, signature })
    expect(slept).toEqual([3500])
  })

  it('uses one challenge for one proof', async () => {
    const { solver, fetched } = setup()
    await solver.prepare()
    await solver.solved()
    expect(fetched()).toBe(1)
    await solver.solved()
    expect(fetched()).toBe(2)
  })

  it('fetches a new challenge when the proof is about to expire', async () => {
    const { solver, clock, fetched } = setup()
    await solver.prepare()
    // The lifetime is 600 s, the headroom 60 s: 545 s later the challenge is too old.
    clock.now += 545_000
    await solver.solved()
    expect(fetched()).toBe(2)
  })

  it('fails when no number solves the challenge', async () => {
    const { solver } = setup({ solve: async () => null })
    await expect(solver.solved()).rejects.toMatchObject({ kind: 'no_number' })
  })

  it('stops after dispose', async () => {
    const { solver } = setup()
    solver.dispose()
    await expect(solver.solved()).rejects.toBeInstanceOf(ChallengeError)
  })
})
