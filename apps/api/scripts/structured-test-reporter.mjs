/**
 * Structured NDJSON reporter for Node's built-in test runner (`node --test`).
 * Emits raw `node:test` lifecycle events so `run-tests.mjs` can verify genuine
 * test execution without parsing human-readable TAP/spec text.
 */
export default async function* structuredTestReporter(source) {
  for await (const event of source) {
    if (
      event.type === 'test:pass' ||
      event.type === 'test:fail' ||
      event.type === 'test:summary'
    ) {
      yield `${JSON.stringify({ type: event.type, data: event.data })}\n`;
    }
  }
}
