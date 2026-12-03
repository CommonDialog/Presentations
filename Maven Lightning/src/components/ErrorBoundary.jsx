import { Component } from 'react'
import { log } from '../lib/log.js'

export class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    log.error('render', error.message, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="crash" role="alert">
          <h2>This view hit an error</h2>
          <p>{this.state.error.message}</p>
          <button className="btn" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
