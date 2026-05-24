// app/room/[roomId]/page.tsx
"use client";

import React, { useEffect, useState, useRef } from "react";
import { 
  Room, 
  createLocalTracks, 
  RoomEvent, 
  Participant,
  Track
} from "livekit-client";

export default function RoomPage({ params }: { params: { roomId: string } }) {
  const [room, setRoom] = useState<Room | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(true);
  const [participants, setParticipants] = useState<Participant[]>([]);
  
  // HTML Video Refs
  const videoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());

  useEffect(() => {
    const joinRoom = async () => {
      try {
        // Fetch token from API
        const res = await fetch("/api/token", {
          method: "POST",
          body: JSON.stringify({
            roomName: params.roomId,
            userName: "User-" + Math.floor(Math.random() * 10000)
          })
        });
        
        if (!res.ok) throw new Error("Failed to get token");
        
        const { token } = await res.json();

        // Create Local Tracks
        const localTracks = await createLocalTracks({
          audio: true,
          video: { resolution: { width: 640, height: 480 } }
        });

        // Create and connect room
        const newRoom = new Room({
          audio: true,
          video: true,
          adaptiveStream: true,
          dynacast: true
        });

        // Event: Participant Connected
        newRoom.on(RoomEvent.ParticipantConnected, (p: Participant) => {
          console.log("Participant joined:", p.identity);
          updateParticipants(newRoom);
        });

        // Event: Participant Disconnected
        newRoom.on(RoomEvent.ParticipantDisconnected, (p: Participant) => {
          console.log("Participant left:", p.identity);
          // Clean up video refs
          remoteVideoRefs.current.delete(p.sid);
          updateParticipants(newRoom);
        });

        // Event: Track Subscribed (remote track received)
        newRoom.on(RoomEvent.TrackSubscribed, (publication, track, participant) => {
          console.log("Track received from", participant.identity, "- Kind:", track.kind);
          
          if (track.kind === Track.Kind.Video) {
            const videoElement = remoteVideoRefs.current.get(participant.sid);
            if (videoElement && track.mediaStreamTrack) {
              const mediaStream = new MediaStream([track.mediaStreamTrack]);
              videoElement.srcObject = mediaStream;
              videoElement.play().catch(err => console.error("Play error:", err));
            }
          }
          
          updateParticipants(newRoom);
        });

        // Event: Track Unsubscribed (remote track removed)
        newRoom.on(RoomEvent.TrackUnsubscribed, (publication, track, participant) => {
          console.log("Track removed from", participant.identity);
          updateParticipants(newRoom);
        });

        // Event: Local Track Published
        newRoom.on(RoomEvent.LocalTrackPublished, (publication, participant) => {
          console.log("Local track published:", publication.kind);
        });

        // Connect to LiveKit
        await newRoom.connect(
          process.env.NEXT_PUBLIC_LIVEKIT_URL || "",
          token,
          { 
            autoSubscribe: true,
            dynacast: true
          }
        );

        // Publish local tracks
        for (const track of localTracks) {
          if (track.kind === Track.Kind.Audio) {
            await newRoom.localParticipant.publishTrack(track);
          } else if (track.kind === Track.Kind.Video) {
            await newRoom.localParticipant.publishTrack(track);
          }
        }

        setRoom(newRoom);
        setIsConnecting(false);

        // Attach local video
        if (videoRef.current) {
          const videoTrack = localTracks.find(t => t.kind === Track.Kind.Video);
          if (videoTrack?.mediaStreamTrack) {
            const mediaStream = new MediaStream([videoTrack.mediaStreamTrack]);
            videoRef.current.srcObject = mediaStream;
            videoRef.current.play().catch(err => console.error("Play error:", err));
          }
        }

      } catch (error) {
        console.error("Connection failed:", error);
        setIsConnecting(false);
      }
    };

    if (params.roomId) {
      joinRoom();
    }

    // Cleanup on unmount
    return () => {
      if (room) {
        room.disconnect();
      }
    };
  }, [params.roomId]);

  // Helper function to update participants list
  const updateParticipants = (currentRoom: Room) => {
    const participantsList: Participant[] = [];
    currentRoom.participants.forEach((participant) => {
      participantsList.push(participant);
    });
    setParticipants(participantsList);
  };

  // Toggle Audio
  const toggleMute = () => {
    if (room?.localParticipant) {
      const newMutedState = !isMuted;
      room.localParticipant.setAudioEnabled(newMutedState);
      setIsMuted(newMutedState);
    }
  };

  // Toggle Video
  const toggleVideo = () => {
    if (room?.localParticipant) {
      const newVideoState = !isVideoEnabled;
      room.localParticipant.setVideoEnabled(newVideoState);
      setIsVideoEnabled(newVideoState);
    }
  };

  // End Call
  const endCall = () => {
    if (room) {
      room.disconnect();
    }
    window.location.href = "/";
  };

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col items-center justify-center text-white">
      
      {/* Header */}
      <div className="absolute top-5 left-5 z-10">
        <h1 className="text-xl font-bold">Room: {params.roomId}</h1>
        <p className="text-sm text-gray-400">
          {isConnecting ? "Connecting..." : "Connected"}
        </p>
        <p className="text-xs text-gray-500 mt-1">
          Participants: {participants.length + 1}
        </p>
      </div>

      {/* Main Video Grid */}
      <div className="relative w-full max-w-6xl h-[80vh] bg-black border border-gray-700 rounded-xl overflow-hidden">
        <div className="grid grid-cols-2 gap-2 w-full h-full p-2">
          
          {/* Self View */}
          <div className="relative bg-gray-800 border border-gray-700 rounded-lg overflow-hidden">
            <video 
              ref={videoRef} 
              autoPlay 
              muted 
              playsInline 
              className="w-full h-full object-cover bg-black" 
            />
            <div className="absolute bottom-3 left-3 bg-black/70 px-3 py-2 rounded text-sm font-semibold">
              📹 You
            </div>
            <div className="absolute top-3 right-3 bg-black/70 px-2 py-1 rounded text-xs">
              {isMuted ? "🔇 Muted" : "🔊 Unmuted"}
            </div>
          </div>

          {/* Remote Participants Grid */}
          {participants.length > 0 ? (
            participants.map((participant) => (
              <div 
                key={participant.sid}
                className="relative bg-gray-800 border border-gray-700 rounded-lg overflow-hidden"
              >
                <video 
                  ref={(el) => {
                    if (el) {
                      remoteVideoRefs.current.set(participant.sid, el);
                    }
                  }}
                  autoPlay 
                  playsInline 
                  className="w-full h-full object-cover bg-black" 
                />
                <div className="absolute bottom-3 left-3 bg-black/70 px-3 py-2 rounded text-sm font-semibold">
                  👤 {participant.name || "Guest"}
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-2 flex flex-col items-center justify-center text-gray-400 space-y-2">
              <div className="text-lg animate-pulse">⏳ Waiting for others to join...</div>
              <div className="text-xs">Share the room ID to invite participants</div>
            </div>
          )}
        </div>
      </div>

      {/* Control Panel */}
      <div className="mt-8 flex gap-4 items-center">
        {/* Mute Button */}
        <button 
          onClick={toggleMute}
          className={`px-6 py-3 rounded-full font-bold transition-all transform hover:scale-105 flex items-center gap-2 ${
            isMuted 
              ? 'bg-red-600 hover:bg-red-700' 
              : 'bg-green-600 hover:bg-green-700'
          }`}
        >
          {isMuted ? "🔇 Unmute" : "🔊 Mute"}
        </button>

        {/* Video Toggle Button */}
        <button 
          onClick={toggleVideo}
          className={`px-6 py-3 rounded-full font-bold transition-all transform hover:scale-105 flex items-center gap-2 ${
            isVideoEnabled
              ? 'bg-blue-600 hover:bg-blue-700'
              : 'bg-gray-600 hover:bg-gray-700'
          }`}
        >
          {isVideoEnabled ? "📹 Stop Video" : "📹 Start Video"}
        </button>
        
        {/* End Call Button */}
        <button 
          onClick={endCall}
          className="bg-red-700 hover:bg-red-800 px-6 py-3 rounded-full font-bold transition-all transform hover:scale-105 flex items-center gap-2"
        >
          ☎️ End Call
        </button>
      </div>

      {/* Error/Status Message */}
      {isConnecting && (
        <div className="mt-6 text-gray-400 animate-pulse">
          Establishing connection...
        </div>
      )}
    </div>
  );
}
