/**
 * Structured server-side logger for Nexus.
 *
 * Writes JSON lines to stdout so they can be ingested by Logtail, Datadog,
 * or any log-aggregation service.  In development the output is colour-coded
 * for readability.  Drop-in replacement for Sentry breadcrumbs/errors —
 * swap `logError` body for `Sentry.captureException(err, { extra })`.
 */

type LogLevel = 'info' | 'warn' | 'error';

interface LogEntry {
  level: LogLevel;
  message: string;
  context?: string;
  data?: Record<string, unknown>;
  timestamp: string;
  env: string;
}

function write(entry: LogEntry) {
  const line = JSON.stringify(entry);

  if (process.env.NODE_ENV === 'development') {
    const colours: Record<LogLevel, string> = {
      info: '\x1b[36m',   // cyan
      warn: '\x1b[33m',   // yellow
      error: '\x1b[31m',  // red
    };
    const reset = '\x1b[0m';
    const colour = colours[entry.level];
    console.log(`${colour}[${entry.level.toUpperCase()}]${reset} ${entry.context ?? 'app'} — ${entry.message}`);
    if (entry.data) console.log('  ', entry.data);
  } else {
    // Production: structured JSON for log ingestors
    process.stdout.write(line + '\n');
  }
}

export function logInfo(message: string, context?: string, data?: Record<string, unknown>) {
  write({ level: 'info', message, context, data, timestamp: new Date().toISOString(), env: process.env.NODE_ENV ?? 'unknown' });
}

export function logWarn(message: string, context?: string, data?: Record<string, unknown>) {
  write({ level: 'warn', message, context, data, timestamp: new Date().toISOString(), env: process.env.NODE_ENV ?? 'unknown' });
}

/**
 * Log a Server Action failure.
 * Replace the body with `Sentry.captureException(err, { extra: data })` to
 * ship errors to Sentry / Logtail in production.
 */
export function logError(err: unknown, context?: string, data?: Record<string, unknown>) {
  const message = err instanceof Error ? err.message : String(err);
  const stack = err instanceof Error ? err.stack : undefined;
  write({
    level: 'error',
    message,
    context,
    data: { ...data, stack },
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV ?? 'unknown',
  });
}

/**
 * Higher-order wrapper that logs any exception thrown by a Server Action
 * and re-throws it so Next.js can render the nearest error boundary.
 *
 * @example
 * export const updateTaskOrder = withErrorLogging(
 *   async (taskId, …) => { … },
 *   'updateTaskOrder',
 * );
 */
export function withErrorLogging<T extends unknown[], R>(
  fn: (...args: T) => Promise<R>,
  context: string,
): (...args: T) => Promise<R> {
  return async (...args: T) => {
    try {
      return await fn(...args);
    } catch (err) {
      logError(err, context, { args: JSON.stringify(args) });
      throw err;
    }
  };
}
