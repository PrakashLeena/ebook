import mongoose from "mongoose";

/**
 * Mark a query-filter object as intentionally containing operators, so `sanitizeFilter`
 * (see connect.ts) leaves it alone: `{ streams: trusted({ $in: list }) }`.
 * Only ever wrap values built by our own code — never raw user input.
 */
export function trusted<T extends object>(filter: T): T {
  // mongoose.trusted exists at runtime but is missing from Mongoose 9's type definitions.
  return (mongoose as unknown as { trusted: <U>(obj: U) => U }).trusted(filter);
}
