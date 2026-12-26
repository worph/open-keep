// Errors whose message (and therefore stack) quotes the rejected input:
// Prisma prints the full `data` argument, JSON.parse a snippet of the body.
const ERRORS_QUOTING_INPUT = new Set(['PrismaClientValidationError', 'SyntaxError'])

/** Logs a server-side error without writing user content to the log. */
export function logError(context: string, error: unknown) {
  if (!(error instanceof Error)) {
    console.error(context, { name: typeof error })
    return
  }

  const { name, code } = error as Error & { code?: unknown }
  const fields = code === undefined ? { name } : { name, code }

  if (ERRORS_QUOTING_INPUT.has(name)) {
    console.error(context, fields)
  } else {
    console.error(context, fields, error.stack)
  }
}
