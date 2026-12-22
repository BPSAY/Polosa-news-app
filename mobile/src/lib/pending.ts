// A single pending action queued when a signed-out user taps like/bookmark/comment.
let pending: null | (() => void) = null;
export function setPending(fn: () => void) { pending = fn; }
export function takePending(): (() => void) | null { const p = pending; pending = null; return p; }
export function hasPending(): boolean { return pending !== null; }
