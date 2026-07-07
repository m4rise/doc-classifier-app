# ADR-DATA-003: Stable document cursor pagination

## Status

Accepted

## Context

The document list must remain stable when multiple documents share the same
creation date, must never expand beyond the authenticated user scope, and must
return an opaque cursor reusable by future screens.

Offset pagination becomes more expensive with depth and can duplicate or skip
items when documents are inserted between pages. A cursor limited to `createdAt`
is not unique. A cursor limited to `id` does not describe the expected business
order, which lists the newest documents first by default.

Story 4.6 adds search, classification filters, and alternate sorts. Cursors
therefore also need to protect the active sort and filter context.

## Considered Options

### Offset With `skip` And `take`

Simple to expose, but the cost grows with page depth and concurrent inserts can
produce duplicates or omissions.

### Cursor On Identifier Only

The identifier is unique, but it is not enough to express the chronological list
order.

### Owner-Bound Composite Cursor

For the historical default sort, `createdAt DESC, id DESC`, the client receives
a Base64 JSON payload containing exactly `{ id, createdAt }`. The backend adds
the `userId` derived from the JWT and uses Prisma's `(userId, createdAt, id)`
composite key.

### Contextual Cursor

For `classification` and `confidenceScore`, the active sort is not unique and
can contain null values. The cursor keeps the same opaque Base64/JSON encoding,
but adds `sortBy`, `sortOrder`, and `sortValue`. For `createdAt ASC`, or for
any cursor generated while `search` or `classification` filters are active, the
cursor also encodes `sortBy`, `sortOrder`, and the active filter values.

## Decision

- Add an additive unique constraint on `(userId, createdAt, id)`.
- Keep the historical composite Prisma cursor for unfiltered
  `createdAt DESC, id DESC` lists.
- Encode `sortBy`, `sortOrder`, and active filters whenever the request differs
  from the unfiltered default list.
- For `classification` and `confidenceScore`, also encode `sortValue` and use
  `id` as the unique Prisma cursor with `skip: 1` and `limit + 1` lookahead.
- Return `nextCursor` only when an extra lookahead row exists.
- Calculate `total` for the current owner and filter scope, independent of the
  current cursor.
- Reject malformed, stale, other-owner, sort-incompatible, or
  filter-incompatible cursors with HTTP 400.
- Keep Base64 as an opaque encoding, not as encryption or signing. Isolation
  relies on the owner filter and server-side cursor validation.

## Consequences

- Ordering remains deterministic when two documents share the same `createdAt`
  or active sort value because `id` is used as a tie-breaker.
- A cursor from another user cannot become a valid starting point.
- Replaying a cursor with different search/classification parameters is rejected
  instead of silently skipping rows in the new filtered set.
- Listing performs one count query in addition to the page read to honor the
  `total` contract.
- The composite constraint is redundant from the global uniqueness perspective
  of `id`, but gives Prisma an explicit indexed composite identity.
