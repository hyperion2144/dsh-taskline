/** An error's message for logs: an Error prints its message, anything else String(). */
export const logError = (error) => (error instanceof Error ? error.message : String(error))

