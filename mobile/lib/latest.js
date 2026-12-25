/**
 * One job at a time, and a way to call off everything asked for so far.
 *
 * Rescheduling reminders waits for the network. Signing out in that moment
 * must win: a job that was called off may not put the last runner's reminders
 * back on the phone. Pure, so it is tested without a phone.
 */
export function oneAtATime() {
  let round = 0
  let queue = Promise.resolve()
  return {
    /** Everything asked for before this moment is no longer wanted. */
    callOff: () => { round++ },
    /** @param {(wanted: () => boolean) => Promise<any>} job  asks `wanted()` after every wait */
    add(job) {
      const mine = round
      const run = () => job(() => mine === round)
      const result = queue.then(run)
      queue = result.catch(() => {})
      return result
    },
  }
}
