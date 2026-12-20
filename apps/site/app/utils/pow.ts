// SPDX-License-Identifier: Apache-2.0

import type { components } from '../../shared/api.gen'
import { parseSalt } from '../../shared/pow'
import type { PowWorkerRequest, PowWorkerResponse } from './pow.worker'

// The solver of the contact form: it fetches the challenge on the first focus, solves it in a
// worker, waits out the minimum age of the server and fetches a new one when the solution is about
// to expire. Ported from the archived library govue. It sets no cookie and sends nothing of its own.

export type Challenge = components['schemas']['ContactChallenge']
export type Proof = components['schemas']['ContactProof']

/** Finds the number of a challenge, or null when none solves it. */
export type SolveFunction = (challenge: Challenge, signal?: AbortSignal) => Promise<number | null>

/** Why the solver failed on the side of the visitor, as opposed to a refusal of the server. */
export type ChallengeErrorKind = 'salt' | 'worker' | 'timeout' | 'no_number' | 'aborted'

/** A failure of the proof of work in the browser. It is no failure of the network. */
export class ChallengeError extends Error {
  readonly kind: ChallengeErrorKind

  constructor(kind: ChallengeErrorKind, message: string) {
    super(message)
    this.name = 'ChallengeError'
    this.kind = kind
  }
}

export interface ChallengeSolverOptions {
  /** Fetches a challenge. A failure of the request reaches the caller as it is. */
  fetchChallenge: (signal: AbortSignal) => Promise<Challenge>
  /**
   * How long to wait after a challenge arrived before a solution may go out, in milliseconds. The
   * server refuses a younger solution (3 s), so this is that plus a margin for the round trip.
   */
  minAgeMs?: number
  /** A solution this close to its expiry is not sent. The most is half of the challenge lifetime. */
  headroomMs?: number
  /** How long the worker may take before the attempt fails. */
  solveTimeoutMs?: number
  /** The search. Default: a Web Worker of this origin. A test passes its own. */
  solve?: SolveFunction
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

export interface ChallengeSolver {
  /** Starts fetching and solving, and resolves when a solution is ready or rejects when it fails. */
  prepare: () => Promise<void>
  /** Resolves to a solution that is old enough and not about to expire. Every one is used once. */
  solved: () => Promise<Proof>
  /** Stops the worker and drops every pending attempt. */
  dispose: () => void
}

interface Ready {
  proof: Proof
  receivedAt: number
  expiresAt: number
  headroomMs: number
}

interface Attempt {
  promise: Promise<Ready>
  /** Zero until the challenge arrived. */
  expiresAt: number
  headroomMs: number
  controller: AbortController
}

/** Runs the search in a Web Worker and ends it on an answer, an error, the timeout and the signal. */
export function solveInWorker(
  challenge: Challenge,
  signal?: AbortSignal,
  timeoutMs = 60_000,
): Promise<number | null> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ChallengeError('aborted', 'aborted'))
      return
    }
    let worker: Worker
    try {
      worker = new Worker(new URL('./pow.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      reject(new ChallengeError('worker', 'the worker could not start'))
      return
    }
    const state: { timer?: ReturnType<typeof setTimeout> } = {}
    const finish = (settle: () => void) => {
      clearTimeout(state.timer)
      signal?.removeEventListener('abort', onAbort)
      worker.terminate()
      settle()
    }
    const onAbort = () => finish(() => reject(new ChallengeError('aborted', 'aborted')))
    signal?.addEventListener('abort', onAbort, { once: true })
    state.timer = setTimeout(
      () => finish(() => reject(new ChallengeError('timeout', 'the worker timed out'))),
      timeoutMs,
    )
    worker.onmessage = (event: MessageEvent<PowWorkerResponse>) => finish(() => resolve(event.data.number))
    const failed = () => finish(() => reject(new ChallengeError('worker', 'the worker failed')))
    worker.onerror = failed
    worker.onmessageerror = failed
    worker.postMessage({
      challenge: challenge.challenge,
      salt: challenge.salt,
      maxNumber: challenge.max_number,
    } satisfies PowWorkerRequest)
  })
}

export function createChallengeSolver(options: ChallengeSolverOptions): ChallengeSolver {
  const minAgeMs = options.minAgeMs ?? 3500
  const maxHeadroomMs = options.headroomMs ?? 60_000
  const solveTimeoutMs = options.solveTimeoutMs ?? 60_000
  const solve: SolveFunction =
    options.solve ?? ((challenge, signal) => solveInWorker(challenge, signal, solveTimeoutMs))
  const now = options.now ?? Date.now
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  let current: Attempt | null = null
  let disposed = false

  async function run(attempt: Attempt): Promise<Ready> {
    const { signal } = attempt.controller
    const challenge = await options.fetchChallenge(signal)
    const salt = parseSalt(challenge.salt)
    if (!salt) throw new ChallengeError('salt', 'the salt has an unknown shape')
    const receivedAt = now()
    // The lifetime is the difference of two server times, counted from the arrival on the clock of
    // the visitor. A clock that is hours off cannot make a challenge look valid or expired.
    const lifetimeMs = (salt.expires - salt.issued) * 1000
    const expiresAt = receivedAt + lifetimeMs
    // At most half of the lifetime, so a short lived challenge stays usable.
    const headroomMs = Math.min(maxHeadroomMs, lifetimeMs / 2)
    attempt.expiresAt = expiresAt
    attempt.headroomMs = headroomMs
    const number = await solve(challenge, signal)
    if (number === null || !Number.isInteger(number)) {
      throw new ChallengeError('no_number', 'no number solves the challenge')
    }
    return {
      receivedAt,
      expiresAt,
      headroomMs,
      proof: {
        algorithm: challenge.algorithm,
        challenge: challenge.challenge,
        number,
        salt: challenge.salt,
        signature: challenge.signature,
      },
    }
  }

  function start(): Attempt {
    // At most one attempt is alive: the one it replaces is aborted.
    current?.controller.abort()
    const attempt: Attempt = {
      promise: undefined as unknown as Promise<Ready>,
      expiresAt: 0,
      headroomMs: maxHeadroomMs,
      controller: new AbortController(),
    }
    attempt.promise = disposed ? Promise.reject(new ChallengeError('aborted', 'aborted')) : run(attempt)
    // solved() reports the failure. This only keeps a prepare that nobody awaits from ending as an
    // unhandled rejection.
    attempt.promise.catch(() => undefined)
    current = attempt
    return attempt
  }

  function usable(attempt: Attempt | null): attempt is Attempt {
    return attempt !== null && (attempt.expiresAt === 0 || attempt.expiresAt - now() >= attempt.headroomMs)
  }

  return {
    prepare: async () => {
      const attempt = usable(current) ? current : start()
      await attempt.promise
    },
    solved: async () => {
      let attempt = usable(current) ? current : start()
      let ready: Ready
      try {
        ready = await attempt.promise
      } catch (caught) {
        if (disposed && caught instanceof ChallengeError && caught.kind === 'aborted') throw caught
        // A failed attempt is tried once more, so one lost request does not fail a submission.
        attempt = usable(current) && current !== attempt ? current : start()
        ready = await attempt.promise
      }
      if (ready.expiresAt - now() < ready.headroomMs) {
        attempt = start()
        ready = await attempt.promise
      }
      const wait = ready.receivedAt + minAgeMs - now()
      if (wait > 0) await sleep(wait)
      // One use: the server records a solved challenge and refuses a repeat.
      if (current === attempt) current = null
      return ready.proof
    },
    dispose: () => {
      disposed = true
      current?.controller.abort()
      current = null
    },
  }
}
