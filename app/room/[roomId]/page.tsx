"use client";

import React, { useEffect, useState, useRef, use } from "react";
import { 
  Room, 
  createLocalTracks, 
  RoomEvent, 
  Participant,
  Track
} from "livekit-client";

// Updated type definition for Next.js 15
export default function RoomPage({ params }: { params: Promise<{ roomId: string }> }) {
  // 1. Unwrap the params Promise using React.use()
  const { roomId } = use(params);

  const [room, setRoom] = useState<Room | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [participants, setParticipants] = useState<Participant[]>([]);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  // Helper function to update participants list
  const updateParticipants = (currentRoom: Room) => {
    const participantsList: Participant[] = [];
    currentRoom.remoteParticipants.forEach((participant) => {
      participantsList.push(participant);
    });
    setParticipants(participantsList);
  };

  useEffect(() => {
    const joinRoom = async () => {
      try {
        // Fetch token using the unwrapped roomId
        const res = await fetch("/api/token", {
          method: "POST",
          body: JSON.stringify({
            roomName: roomId,
            userName: "User-" + Math.floor(Math.random() * 10000)
          })
        });
        
        if (!res.ok) throw new Error("Failed to get token");
        const { token } = await res.json();

        const localTracks = await createLocalTracks({
          audio: true,
          video: { resolution: { width: 640, height: 480 } }
        });

        const newRoom = new Room({
          adaptiveStream: true,
          dynacast: true,
        });

        // Event Listeners
        newRoom.on(RoomEvent.ParticipantConnected, () => updateParticipants(newRoom));
        newRoom.on(RoomEvent.ParticipantDisconnected, (p) => {
          remoteVideoRefs.current.delete(p.sid);
          updateParticipants(newRoom);
        });

        newRoom.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
          if (track.kind === Track.Kind.Video) {
            const videoElement = remoteVideoRefs.current.get(participant.sid);
            if (videoElement) {
              track.attach(videoElement);
              videoElement.play().catch(console.error);
            }
          }
          updateParticipants(newRoom);
        });

        await newRoom.connect(process.env.NEXT_PUBLIC_LIVEKIT_URL || "", token, {
          autoSubscribe: true,
        });

        // Publish local tracks
        for (const track of localTracks) {
          await newRoom.localParticipant.publishTrack(track);
        }

        setRoom(newRoom);
        setIsConnecting(false);

        // Attach local video
        if (videoRef.current) {
          const videoTrack = localTracks.find(t => t.kind === Track.Kind.Video);
          if (videoTrack?.mediaStreamTrack) {
            videoRef.current.srcObject = new MediaStream([videoTrack.mediaStreamTrack]);
            videoRef.current.play().catch(console.error);
          }
        }

      } catch (error) {
        console.error("Connection failed:", error);
        setIsConnecting(false);
      }
    };

    if (roomId) {
      joinRoom();
    }

    return () => {
      if (room) room.disconnect();
    };
    // roomId is the stable dependency now
  }, [roomId]); 

  const toggleMute = async () => {
    if (room?.localParticipant) {
      const newState = !isMuted;
      await room.localParticipant.setMicrophoneEnabled(!newState);
      setIsMuted(newState);
    }
  };

  const toggleVideo = async () => {
    if (room?.localParticipant) {
      const newState = !isVideoEnabled;
      await room.localParticipant.setCameraEnabled(newState);
      setIsVideoEnabled(newState);
    }
  };

  const endCall = () => {
    if (room) room.disconnect();
    window.location.href = "/";
  };

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white">
      <div className="absolute top-5 left-5 z-10">
        <h1 className="text-xl font-bold">Room: {roomId}</h1>
        <p className="text-sm text-gray-400">
          {isConnecting ? "Connecting..." : "Connected"}
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Participants: {participants.length + 1}
        </p>
      </div>

      <div className="relative w-full max-w-6xl h-[80vh] bg-black border border-gray-700 rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 gap-2 w-full h-full p-2">
          {/* Self View */}
          <div className="relative bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover bg-black" />
            <div className="absolute bottom-3 left-3 bg-black/70 px-3 py-2 rounded text-sm font-semibold">📹 You</div>
          </div>

          {/* Remote Participants */}
          {participants.map((p) => (
            <div key={p.sid} className="relative bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
              <video 
                ref={(el) => { if (el) remoteVideoRefs.current.set(p.sid, el); }}
                autoPlay playsInline className="w-full h-full object-cover bg-black" 
              />
              <div className="absolute bottom-3 left-3 bg-black/70 px-3 py-2 rounded text-sm font-semibold">
                👤 {p.name || "Guest"}
              </div>
            </div>
          ))}
          
          {participants.length === 0 && (
            <div className="flex flex-col items-center justify-center text-gray-400">
              <div className="animate-pulse">Waiting for others...</div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-8 flex gap-4">
        <button onClick={toggleMute} className={`px-6 py-3 rounded-full font-bold ${isMuted ? 'bg-red-600' : 'bg-green-600'}`}>
          {isMuted ? "🔇 Unmute" : "🔊 Mute"}
        </button>
        <button onClick={toggleVideo} className={`px-6 py-3 rounded-full font-bold ${isVideoEnabled ? 'bg-blue-600' : 'bg-gray-600'}`}>
          {isVideoEnabled ? "📹 Stop Video" : "📹 Start Video"}
        </button>
        <button onClick={endCall} className="bg-red-700 px-6 py-3 rounded-full font-bold">☎️ End Call</button>
      </div>
    </div>
  );
}