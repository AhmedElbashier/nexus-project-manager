/**
 * Pusher Presence Channel Authentication endpoint.
 *
 * Pusher calls this URL when a client subscribes to a presence channel
 * (prefix: "presence-"). It verifies the socket and returns an auth signature
 * plus user data that appears in the members list of all other subscribers.
 *
 * In production, replace `getDemoUser()` with Clerk's `auth()` to get the
 * real user ID and metadata.
 *
 * Docs: https://pusher.com/docs/channels/server_api/authenticating-users/
 */

import { NextRequest, NextResponse } from 'next/server';
import { pusherServer } from '@/lib/pusher';
import { db } from '@/lib/db';
import { validatePusherAuthParams } from '@/lib/pusher-auth';

/** Deterministic color per user for presence avatars. */
function hashColor(id: string): string {
  const palette = [
    '#6366f1', // indigo
    '#8b5cf6', // violet
    '#ec4899', // pink
    '#f59e0b', // amber
    '#10b981', // emerald
    '#3b82f6', // blue
    '#ef4444', // red
  ];
  let hash = 0;
  for (const ch of id) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffff;
  return palette[hash % palette.length];
}

async function getDemoUser() {
  // Swap this for: const { userId } = auth(); from @clerk/nextjs/server
  const user = await db.user.findFirst({ select: { id: true, name: true } });
  return user ?? { id: 'demo', name: 'Demo User' };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.text();
    const params = new URLSearchParams(body);
    const socketId = params.get('socket_id');
    const channelName = params.get('channel_name');

    // Reject missing/malformed params (400) and channels other than
    // presence-board-<uuid> (403) before the demo-user DB lookup or signing.
    const parsed = validatePusherAuthParams(socketId, channelName);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }

    const user = await getDemoUser();

    const userData = {
      user_id: user.id,
      user_info: {
        name: user.name ?? 'Anonymous',
        color: hashColor(user.id),
      },
    };

    const authResponse = pusherServer.authorizeChannel(
      parsed.socketId,
      parsed.channelName,
      userData,
    );

    return NextResponse.json(authResponse);
  } catch (err) {
    console.error('[pusher/auth] error:', err);
    return NextResponse.json({ error: 'Auth failed' }, { status: 500 });
  }
}
