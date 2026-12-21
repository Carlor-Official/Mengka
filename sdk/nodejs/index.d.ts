import type { ActionName, ActionParams, ActionMethods, CallOptions, FriendVIPInfo, QQClassicFarmCodeResult, SecurityAccessTokenParams, SecurityAccessTokenResponse } from './contracts.js'
import type { FrameworkEvent, OfficialInteractionEvent, OfficialResponse, Segment } from './events.js'
export type * from './events.js'
export type { ActionName, ActionParams, CallOptions, FriendVIPInfo, QQClassicFarmCodeResult, SecurityAccessTokenParams, SecurityAccessTokenResult, SecurityAccessTokenResponse, LoginVerificationFailure } from './contracts.js'
export type EventPermission = 'group_message' | 'friend_message' | 'group_event' | 'friend_event' | 'bot_online' | 'bot_offline' | 'system_event' | 'official_interaction' | 'official_guild'
export type Suggestions = string | readonly (string | { text: string })[]
export interface ReplyOptions extends CallOptions { suggestPrompt?: Suggestions }
export interface StreamOptions extends ReplyOptions { contentType?: 'text' | 'markdown'; minIntervalMs?: number }
export interface APIBase {
  call(action: 'get_friend_vip_info', params: ActionParams['get_friend_vip_info'], options?: CallOptions): Promise<FriendVIPInfo>;
  call(action: 'get_qq_classic_farm_code', params: ActionParams['get_qq_classic_farm_code'], options?: CallOptions): Promise<QQClassicFarmCodeResult>;
  call(action: 'open_account_security_access', params: SecurityAccessTokenParams, options?: CallOptions): Promise<SecurityAccessTokenResponse>;
  call<K extends ActionName>(action: K, params: ActionParams[K], options?: CallOptions): Promise<unknown>;
  reply(event: FrameworkEvent, content: string | Segment | Segment[] | Record<string, unknown>, options?: ReplyOptions): Promise<unknown>;
  replyStream(event: FrameworkEvent, chunks: Iterable<string> | AsyncIterable<string>, options?: StreamOptions): Promise<unknown>;
}
export interface Connection extends APIBase {
  readonly ready: boolean;
  on(name: 'event', handler: (event: FrameworkEvent) => void | Promise<void>): this;
  on(name: string, handler: (...args: any[]) => void | Promise<void>): this;
  off(name: string, handler: (...args: any[]) => void): this;
  once(name: string, handler: (...args: any[]) => void): this;
}
export interface Identity { name: string; version: string; author: string; permissions?: Partial<Record<EventPermission, boolean>>; handshakeTimeoutMs?: number }
export type API = Connection & ActionMethods & { connect(): Promise<API>; close(): void }
export function createAPI(options: Identity & { url?: string; host?: string; port?: number; token: string }): API;
export type ReverseAPI = Connection & ActionMethods & { listen(): Promise<ReverseAPI>; close(): Promise<void>; address(): unknown }
export function createReverseAPI(options: Identity & { host?: string; port?: number; path?: string; token: string }): ReverseAPI;
export function createHTTPAPI(options: { url: string; token: string }): APIBase & ActionMethods;
export interface NativePlugin {
  api: Connection & ActionMethods;
  call: APIBase['call'];
  reply: APIBase['reply'];
  replyStream: APIBase['replyStream'];
  on(name: 'event', handler: (event: FrameworkEvent) => void | Promise<void>): () => void;
  on(name: string, handler: (...args: any[]) => void | Promise<void>): () => void;
  readonly dataPath: string; readonly instanceId?: string;
  logger: Record<'debug'|'info'|'warn'|'error', (...values: unknown[]) => void>;
  start(): Promise<NativePlugin>; close(): void;
}
export function createNativePlugin(options: { pluginId: string; version: string; actions: ActionName[]; connectionFile?: string; input?: NodeJS.ReadableStream; output?: NodeJS.WritableStream; handshakeTimeoutMs?: number }): NativePlugin;
export class SDKError extends Error { code?: string | number; action?: ActionName; status?: string; response?: Record<string, unknown>; officialResponse?: OfficialResponse; requiredLevel?: number; currentLevel?: number; errCode?: number; uncertain?: boolean; httpStatus?: number }
export const API_ACTIONS: readonly ActionName[];
export const EVENT_PERMISSIONS: readonly EventPermission[];
export interface RouterRecord {
  status: 'claimed' | 'acknowledged' | 'duplicate' | 'timeout' | 'unknown' | 'failed' | 'handler_error'
  time: number
  interactionId?: string
  code?: number
}
export type AckOnce = (code?: 0 | 1 | 2 | 3 | 4 | 5) => Promise<boolean>
export type CommandEvent = Extract<FrameworkEvent, { post_type: 'group_message' | 'friend_message' | 'group_temp_message' }>
export interface CommandOptions {
  scope?: 'group' | 'c2c' | 'temp' | 'channel' | 'direct'
  priority?: number
  cooldownMs?: number
  stop?: boolean
  fallback?: boolean
}
export class PluginRouter {
  constructor(api: Connection | NativePlugin, namespace: string, options?: { ackTimeoutMs?: number; onRecord?: (record: RouterRecord) => void })
  readonly records: readonly RouterRecord[]
  buttonData(action: string): string
  onButton(action: string, handler: (event: OfficialInteractionEvent, ackOnce: AckOnce) => unknown): () => void
  command(pattern: string | RegExp, handler: (event: CommandEvent, match: string[]) => unknown, options?: CommandOptions): () => void
  dispatch(event: FrameworkEvent): Promise<boolean>
  close(): void
}
