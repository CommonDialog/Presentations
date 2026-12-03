// Stand-in for the Instagram Graph API. It enforces the same rules the real
// endpoint would reject on, so failures surface exactly where they would in production.
import { log } from './log.js'
import { validatePost } from './rules.js'

export class PublishError extends Error {
  constructor(message) {
    super(message)
    this.name = 'PublishError'
  }
}

export function createMockInstagram({ latencyMs = 500, clock = () => Date.now() } = {}) {
  const wait = () => new Promise((resolve) => setTimeout(resolve, latencyMs))
  return {
    async publish(post) {
      log.info('mock-ig', `publish requested ${post.id} (${post.type})`)
      await wait()
      const errors = validatePost(post, { now: clock() })
      if (errors.length) {
        log.error('mock-ig', `publish rejected ${post.id}`, errors)
        throw new PublishError(errors.join(' '))
      }
      const result = { mediaId: `ig_${Math.random().toString(36).slice(2, 10)}`, publishedAt: clock() }
      log.info('mock-ig', `published ${post.id} as ${result.mediaId}`)
      return result
    },
  }
}
