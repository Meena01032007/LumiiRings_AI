export function validate(schema, payload) {
  const result = schema.safeParse(payload);
  if (!result.success) {
    const issue = result.error.issues?.[0];
    const err = new Error(issue?.message ?? 'Validation failed');
    err.statusCode = 422;
    throw err;
  }
  return result.data;
}
