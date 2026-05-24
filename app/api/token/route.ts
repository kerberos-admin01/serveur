// app/api/token/route.ts
import { AccessToken } from 'livekit-server-sdk';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  // 1. Get credentials from Env Vars
  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });
  }

  // 2. Get user details from request body
  // In a real app, you would get the userID from your auth session
  const { roomName, userName } = await req.json();

  // 3. Create the token
  const at = new AccessToken(apiKey, apiSecret, {
    identity: userName,
    name: userName,
  });

  at.addGrant({
    // Can only join (create/enter) a specific room
    room: roomName,
    roomJoin: true,
    // Can publish video/audio (allow calling)
    canPublish: true,
    canSubscribe: true,
  });

  const token = at.toJwt();

  return NextResponse.json({ token });
}