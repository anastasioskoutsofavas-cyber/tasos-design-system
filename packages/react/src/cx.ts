/** A component's own class, then the caller's, if any. */
export const cx = (own: string | undefined, theirs: string | undefined) => (theirs ? `${own} ${theirs}` : own);
