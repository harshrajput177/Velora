import React, { useState, useEffect, useRef } from "react";
import { FiPlay, FiPause, FiVolume2 } from "react-icons/fi";
import "./VoiceIntroPlayer.css";

// Global audio dispatcher to stop other active players
let currentActivePlayerId = null;
const playerListeners = new Set();

const notifyOtherPlayers = (activeId) => {
  currentActivePlayerId = activeId;
  playerListeners.forEach((listener) => listener(activeId));
};

const VoiceIntroPlayer = ({
  companion,
  variant = "compact", // "compact" (button pill) | "card" (full VIP player)
  className = ""
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const intervalRef = useRef(null);
  const playerId = useRef(
    "voice-" + (companion.userId || companion.id || Math.random().toString())
  ).current;

  const voiceData = companion.voiceIntro || {
    durationSec: 8,
    text: `Hi! I'm ${companion.firstName || "your companion"}. Excited to meet you for great conversations and fun social outings in Delhi NCR!`,
    pitch: companion.gender === "FEMALE" ? 1.15 : 0.95,
    rate: 0.95,
    accent: companion.gender === "FEMALE" ? "Warm & Charming" : "Confident & Polite",
    language: "English & Hindi"
  };

  const totalDuration = voiceData.durationSec || 8;

  // Listen for other players starting
  useEffect(() => {
    const handleOtherPlay = (activeId) => {
      if (activeId !== playerId && isPlaying) {
        stopAudio();
      }
    };
    playerListeners.add(handleOtherPlay);
    return () => {
      playerListeners.delete(handleOtherPlay);
      stopAudio();
    };
  }, [isPlaying, playerId]);

  const stopAudio = () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsPlaying(false);
    setProgress(0);
  };

  const playAudio = () => {
    stopAudio();
    notifyOtherPlayers(playerId);
    setIsPlaying(true);
    setProgress(0);

    const startTime = Date.now();
    intervalRef.current = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      if (elapsed >= totalDuration) {
        stopAudio();
      } else {
        setProgress(elapsed);
      }
    }, 100);

    // Use Web Speech Synthesis with natural modulation
    if ("speechSynthesis" in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(voiceData.text);
        utterance.pitch = voiceData.pitch || 1.1;
        utterance.rate = voiceData.rate || 0.95;
        utterance.lang = "en-IN";

        // Try to pick a natural voice if available
        const voices = window.speechSynthesis.getVoices();
        const preferredVoice = voices.find(
          (v) =>
            v.lang.includes("IN") ||
            (companion.gender === "FEMALE" && v.name.toLowerCase().includes("female")) ||
            v.name.includes("Google")
        );
        if (preferredVoice) utterance.voice = preferredVoice;

        utterance.onend = () => stopAudio();
        utterance.onerror = () => stopAudio();
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn("Speech synthesis notice:", err);
      }
    }
  };

  const togglePlay = (e) => {
    if (e) e.stopPropagation();
    if (isPlaying) {
      stopAudio();
    } else {
      playAudio();
    }
  };

  /* =====================================================
     COMPACT PILL VARIANT (For ProfileCard & Grid)
     ===================================================== */
  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={togglePlay}
        className={`voice-pill-btn ${isPlaying ? "is-playing" : ""} ${className}`}
        title={`Listen to ${companion.firstName}'s voice`}
        aria-label={`Listen to ${companion.firstName}'s voice note`}
      >
        <span className="voice-icon-box">
          {isPlaying ? <FiPause size={11} /> : <FiPlay size={11} className="play-offset" />}
        </span>
        <span className="voice-label">
          {isPlaying ? "Playing voice..." : "Voice Intro"}
        </span>

        {/* Dancing Waveform Bars */}
        <div className="voice-mini-wave">
          <span className={`wave-bar ${isPlaying ? "wave-1" : ""}`} />
          <span className={`wave-bar ${isPlaying ? "wave-2" : ""}`} />
          <span className={`wave-bar ${isPlaying ? "wave-3" : ""}`} />
          <span className={`wave-bar ${isPlaying ? "wave-4" : ""}`} />
        </div>
      </button>
    );
  }

  /* =====================================================
     FULL VIP PLAYER CARD (For CompanionProfile.jsx)
     ===================================================== */
  return (
    <div className={`voice-card-vip ${isPlaying ? "is-active" : ""} ${className}`}>
      <div className="voice-card-top">
        <button
          type="button"
          onClick={togglePlay}
          className="voice-play-circle"
          aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
        >
          {isPlaying ? <FiPause size={18} /> : <FiPlay size={18} className="ms-1" />}
        </button>

        <div className="voice-card-info">
          <div className="voice-title-row">
            <span className="voice-card-title">
              <FiVolume2 size={14} className="text-danger me-1" />
              Listen to {companion.firstName}&apos;s Real Voice
            </span>
            <span className="voice-duration">
              {isPlaying ? `0:0${Math.floor(progress)}` : `0:0${totalDuration}`}
            </span>
          </div>
          <div className="voice-accent-tags">
            <span className="voice-tag">{voiceData.accent || "Warm & Engaging"}</span>
            <span className="voice-tag">• {voiceData.language || "Hindi & English"}</span>
          </div>
        </div>
      </div>

      {/* Animated Waveform */}
      <div className="voice-waveform-container" onClick={togglePlay}>
        {[...Array(16)].map((_, i) => (
          <span
            key={i}
            className={`wave-bar-lg ${isPlaying ? `wave-lg-${(i % 5) + 1}` : ""}`}
            style={{
              opacity: isPlaying && (i / 16) <= (progress / totalDuration) ? 1 : 0.45
            }}
          />
        ))}
      </div>

      {/* Live Transcript Quote */}
      <div className="voice-transcript-bubble">
        <span className="transcript-quote">&ldquo;{voiceData.text}&rdquo;</span>
      </div>
    </div>
  );
};

export default VoiceIntroPlayer;
