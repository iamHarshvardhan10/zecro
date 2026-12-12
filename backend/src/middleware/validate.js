// Validates req.body (default) against a zod schema and replaces it with the parsed value.
// Validation errors are turned into a 400 by errorHandler.
const validate =
  (schema, source = 'body') =>
  (req, res, next) => {
    const parsed = schema.parse(req[source] ?? {})
    if (source === 'body') req.body = parsed
    else req.validated = { ...req.validated, [source]: parsed }
    next()
  }

export default validate
