import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isValidPusherSocketId,
  isWellFormedPusherChannelName,
  parsePresenceBoardChannel,
  PUSHER_MAX_CHANNEL_LENGTH,
  validatePusherAuthParams,
} from './pusher-auth';

/** Matches Prisma `@default(uuid())` board IDs used by seed and runtime creates. */
const BOARD_ID = '550e8400-e29b-41d4-a716-446655440000';
const PRESENCE_CHANNEL = `presence-board-${BOARD_ID}`;
const SOCKET_ID = '1234.5678';

describe('isValidPusherSocketId', () => {
  it('accepts Pusher socket IDs of the form digits.digits', () => {
    assert.equal(isValidPusherSocketId('1.1'), true);
    assert.equal(isValidPusherSocketId(SOCKET_ID), true);
    assert.equal(isValidPusherSocketId('1302.1081607'), true);
  });

  it('rejects malformed socket IDs that make the Pusher SDK throw', () => {
    for (const value of ['', 'bad', '123', '123.', '.456', '123.456.789', '12a.34', '123.456 ', ' 123.456']) {
      assert.equal(isValidPusherSocketId(value), false, value);
    }
  });
});

describe('isWellFormedPusherChannelName', () => {
  it('accepts the presence channel the Kanban board actually subscribes to', () => {
    assert.equal(isWellFormedPusherChannelName(PRESENCE_CHANNEL), true);
  });

  it('accepts every character Pusher allows in channel names', () => {
    assert.equal(isWellFormedPusherChannelName('foo-bar_1234@=,.;'), true);
  });

  it('rejects empty names, reserved characters, and over-long names', () => {
    assert.equal(isWellFormedPusherChannelName(''), false);
    assert.equal(isWellFormedPusherChannelName('presence-board-#internal'), false);
    assert.equal(isWellFormedPusherChannelName('presence board'), false);
    assert.equal(isWellFormedPusherChannelName('presence/board'), false);
    assert.equal(
      isWellFormedPusherChannelName('a'.repeat(PUSHER_MAX_CHANNEL_LENGTH + 1)),
      false,
    );
    assert.equal(
      isWellFormedPusherChannelName('a'.repeat(PUSHER_MAX_CHANNEL_LENGTH)),
      true,
    );
  });
});

describe('parsePresenceBoardChannel', () => {
  it('extracts a UUID board id from presence-board-<id>', () => {
    assert.equal(parsePresenceBoardChannel(PRESENCE_CHANNEL), BOARD_ID);
    assert.equal(
      parsePresenceBoardChannel(`presence-board-${BOARD_ID.toUpperCase()}`),
      BOARD_ID.toUpperCase(),
    );
  });

  it('returns null for channels the app never subscribes to', () => {
    assert.equal(parsePresenceBoardChannel(`private-board-${BOARD_ID}`), null);
    assert.equal(parsePresenceBoardChannel(`board-${BOARD_ID}`), null);
    assert.equal(parsePresenceBoardChannel('presence-board-'), null);
    assert.equal(parsePresenceBoardChannel('presence-board-not-a-uuid'), null);
    assert.equal(parsePresenceBoardChannel(`presence-other-${BOARD_ID}`), null);
  });
});

describe('validatePusherAuthParams', () => {
  it('accepts a well-formed socket and presence-board UUID channel', () => {
    assert.deepEqual(validatePusherAuthParams(SOCKET_ID, PRESENCE_CHANNEL), {
      ok: true,
      socketId: SOCKET_ID,
      channelName: PRESENCE_CHANNEL,
      boardId: BOARD_ID,
    });
  });

  it('returns 400 when socket_id or channel_name is missing', () => {
    assert.equal(validatePusherAuthParams(null, PRESENCE_CHANNEL).ok, false);
    assert.equal(validatePusherAuthParams(SOCKET_ID, null).ok, false);
    assert.equal(validatePusherAuthParams('', PRESENCE_CHANNEL).ok, false);
    assert.equal(validatePusherAuthParams(SOCKET_ID, '').ok, false);

    const missing = validatePusherAuthParams(null, null);
    assert.deepEqual(missing, {
      ok: false,
      status: 400,
      error: 'Missing socket_id or channel_name',
    });
  });

  it('returns 400 for a malformed socket_id', () => {
    const result = validatePusherAuthParams('not-a-socket', PRESENCE_CHANNEL);
    assert.deepEqual(result, {
      ok: false,
      status: 400,
      error: 'Malformed socket_id',
    });
  });

  it('returns 400 for a malformed channel_name', () => {
    const result = validatePusherAuthParams(SOCKET_ID, 'presence-board-#nope');
    assert.deepEqual(result, {
      ok: false,
      status: 400,
      error: 'Malformed channel_name',
    });
  });

  it('returns 403 for a well-formed channel that is not presence-board-<uuid>', () => {
    for (const channel of [
      `private-board-${BOARD_ID}`,
      `private-${BOARD_ID}`,
      `presence-other-${BOARD_ID}`,
      'presence-board-not-a-uuid',
      `board-${BOARD_ID}`,
      'private-encrypted-secret',
    ]) {
      const result = validatePusherAuthParams(SOCKET_ID, channel);
      assert.deepEqual(
        result,
        { ok: false, status: 403, error: 'Channel not allowed' },
        channel,
      );
    }
  });
});
