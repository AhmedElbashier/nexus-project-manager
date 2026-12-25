/**
 * Pure request validation for POST /api/pusher/auth.
 *
 * No Pusher SDK or database imports — safe to unit test in isolation.
 *
 * Board IDs are Prisma `@default(uuid())` values (see prisma/schema.prisma).
 * The seed script creates boards the same way, so channel names look like
 * `presence-board-550e8400-e29b-41d4-a716-446655440000`.
 *
 * Pusher channel names: letters, digits, and `_ - = @ , . ;` only.
 * Documented max length is 164 characters (prefixes included). The installed
 * `pusher` package (5.3.2) currently allows up to 200; we use 164 so names
 * Pusher itself would reject never reach signing. UUID board channels are
 * 51 characters, well under either limit.
 *
 * Socket IDs must match `\d+\.\d+`. The Pusher Node SDK throws on any other
 * value (`Invalid socket id`), which the route previously turned into HTTP 500.
 */

/** Pusher socket IDs are two decimal integers separated by a dot. */
const SOCKET_ID_PATTERN = /^\d+\.\d+$/;

/** Characters Pusher allows in channel names. `#` is reserved. */
const CHANNEL_NAME_PATTERN = /^[A-Za-z0-9_\-=@,.;]+$/;

/** Documented Pusher Channels maximum, including `private-` / `presence-`. */
export const PUSHER_MAX_CHANNEL_LENGTH = 164;

/**
 * RFC 4122 UUID string as produced by Prisma `uuid()`.
 * Hex digits and hyphens are valid Pusher channel characters.
 */
const BOARD_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PRESENCE_BOARD_PREFIX = 'presence-board-';

export type PusherAuthParamsOk = {
  ok: true;
  socketId: string;
  channelName: string;
  boardId: string;
};

export type PusherAuthParamsError = {
  ok: false;
  status: 400 | 403;
  error: string;
};

export type PusherAuthParamsResult = PusherAuthParamsOk | PusherAuthParamsError;

export function isValidPusherSocketId(socketId: string): boolean {
  return SOCKET_ID_PATTERN.test(socketId);
}

export function isWellFormedPusherChannelName(channelName: string): boolean {
  return (
    channelName.length > 0 &&
    channelName.length <= PUSHER_MAX_CHANNEL_LENGTH &&
    CHANNEL_NAME_PATTERN.test(channelName)
  );
}

export function parsePresenceBoardChannel(channelName: string): string | null {
  if (!channelName.startsWith(PRESENCE_BOARD_PREFIX)) return null;
  const boardId = channelName.slice(PRESENCE_BOARD_PREFIX.length);
  if (!BOARD_ID_PATTERN.test(boardId)) return null;
  return boardId;
}

/**
 * Validate `socket_id` and `channel_name` from the Pusher auth POST body.
 *
 * - Missing or malformed values → 400
 * - Well-formed channel that is not `presence-board-<uuid>` → 403
 */
export function validatePusherAuthParams(
  socketId: string | null,
  channelName: string | null,
): PusherAuthParamsResult {
  if (!socketId || !channelName) {
    return {
      ok: false,
      status: 400,
      error: 'Missing socket_id or channel_name',
    };
  }

  if (!isValidPusherSocketId(socketId)) {
    return { ok: false, status: 400, error: 'Malformed socket_id' };
  }

  if (!isWellFormedPusherChannelName(channelName)) {
    return { ok: false, status: 400, error: 'Malformed channel_name' };
  }

  const boardId = parsePresenceBoardChannel(channelName);
  if (!boardId) {
    return { ok: false, status: 403, error: 'Channel not allowed' };
  }

  return { ok: true, socketId, channelName, boardId };
}
