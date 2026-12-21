export class SDKError extends Error {
  constructor(message, details = {}) { super(message); this.name = 'SDKError'; Object.assign(this, details) }
}
