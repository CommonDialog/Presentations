import { swapSchedule } from './rules.js'

export function postsReducer(state, action) {
  switch (action.type) {
    case 'add':
      return [...state, action.post]
    case 'update':
      if (!state.some((p) => p.id === action.id)) throw new Error(`Post ${action.id} not found.`)
      return state.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p))
    case 'swap':
      return swapSchedule(state, action.a, action.b)
    default:
      throw new Error(`Unknown posts action "${action.type}".`)
  }
}
