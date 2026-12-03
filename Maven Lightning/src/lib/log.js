// Tiny structured logger. Every notice, publish attempt and failure goes through here.
function line(level, scope, message, data) {
  const out = `[${new Date().toISOString()}] [${level}] [${scope}] ${message}`
  const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.info
  if (data === undefined) fn(out)
  else fn(out, data)
}

export const log = {
  info: (scope, message, data) => line('info', scope, message, data),
  warn: (scope, message, data) => line('warn', scope, message, data),
  error: (scope, message, data) => line('error', scope, message, data),
}
