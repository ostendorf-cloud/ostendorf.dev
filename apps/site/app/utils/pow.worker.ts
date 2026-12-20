// SPDX-License-Identifier: Apache-2.0

// The Web Worker that solves the proof of work off the main thread. It is a same-origin file of the
// build, so the policy `worker-src 'self'` allows it. It has no network, cookie or storage access
// to use: it answers the one message it gets with a number, or with null.
//
// Nothing imports this file. pow.ts starts it through `new Worker(new URL(...))`, the form that the
// bundler follows.

import { solve } from '../../shared/pow'

/** What pow.ts posts to the worker. */
export interface PowWorkerRequest {
  challenge: string
  salt: string
  maxNumber: number
}

/** What the worker answers. The number is null when none solves the challenge. */
export interface PowWorkerResponse {
  number: number | null
}

self.onmessage = (event: MessageEvent<PowWorkerRequest>) => {
  const { challenge, salt, maxNumber } = event.data
  solve(challenge, salt, maxNumber).then(
    (number) => self.postMessage({ number } satisfies PowWorkerResponse),
    () => self.postMessage({ number: null } satisfies PowWorkerResponse),
  )
}
