import React, { useState, useRef, useEffect } from "react";
import {
  FiX,
  FiImage,
  FiType,
  FiSend,
  FiCamera,
  FiRefreshCw,
  FiStar,
  FiGlobe,
  FiChevronDown,
  FiCheck,
  FiUsers
} from "react-icons/fi";
import { createStoryApi } from "../../services/apiService";
import { uploadImageToCloudinary } from "../../services/uploadService";
import { MAX_UPLOAD_BYTES, STORY_MAX_SECONDS, trimmedVideoUrl } from "../../utils/media";
import VideoTrimmer from "./VideoTrimmer";
import StoryAudienceSheet from "./StoryAudienceSheet";

const AUDIENCE_KEY = "velora_story_selected_people";
const loadSavedPeople = () => {
  try {
    const list = JSON.parse(localStorage.getItem(AUDIENCE_KEY) || "[]");
    return Array.isArray(list) ? list.filter((p) => p && p.userId) : [];
  } catch {
    return [];
  }
};
import { useAuth } from "../../context/AuthContext";
import { checkProfanity } from "../../utils/profanityFilter";
import { toast } from "../../utils/toast";
import "./CreateStoryModal.css";

const STORY_GRADIENTS = [
  { id: "ig-sunset", label: "Sunset", value: "linear-gradient(135deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)" },
  { id: "rose-purple", label: "Velora", value: "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)" },
  { id: "midnight", label: "Midnight", value: "linear-gradient(135deg, #0f172a 0%, #312e81 50%, #1e1b4b 100%)" },
  { id: "emerald", label: "Ocean", value: "linear-gradient(135deg, #059669 0%, #0d9488 50%, #0284c7 100%)" },
  { id: "peach", label: "Peach", value: "linear-gradient(135deg, #fb7185 0%, #fdba74 100%)" },
  { id: "noir", label: "Noir", value: "linear-gradient(135deg, #18181b 0%, #3f3f46 100%)" }
];

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80";

/** Reads a video file's length in seconds (0 if the browser can't tell). */
const readVideoSeconds = (file) =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(v.duration) ? v.duration : 0);
    };
    v.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    v.src = url;
  });

export default function CreateStoryModal({ onClose, onCreated }) {
  const { user, profile } = useAuth();
  const [mode, setMode] = useState("image"); // "image" | "text"
  const [mediaUrl, setMediaUrl] = useState("");
  const [text, setText] = useState("");
  const [bgGradient, setBgGradient] = useState(STORY_GRADIENTS[0].value);
  const [mediaKind, setMediaKind] = useState("image"); // "image" | "video"
  const [localVideo, setLocalVideo] = useState(""); // blob: URL for preview + trimming
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [audience, setAudience] = useState("everyone"); // "everyone" | "connects" | "selected"
  const [selectedPeople, setSelectedPeople] = useState(loadSavedPeople);
  const [showAudience, setShowAudience] = useState(false);
  const previewVideoRef = useRef(null);
  const localVideoRef = useRef("");
  localVideoRef.current = localVideo;

  // free the local preview when the sheet closes
  useEffect(() => () => {
    if (localVideoRef.current) URL.revokeObjectURL(localVideoRef.current);
  }, []);
  const [showCaptionInput, setShowCaptionInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fileInputRef = useRef(null);
  const textAreaRef = useRef(null);
  const captionInputRef = useRef(null);

  const myAvatar = profile?.photos?.[0] || user?.photos?.[0] || DEFAULT_AVATAR;

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (mode === "text") {
      setTimeout(() => textAreaRef.current?.focus(), 60);
    }
  }, [mode]);

  useEffect(() => {
    if (showCaptionInput) {
      setTimeout(() => captionInputRef.current?.focus(), 60);
    }
  }, [showCaptionInput]);

  const processFile = async (file) => {
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    if (!file.type.startsWith("image/") && !isVideo) {
      toast.error("Choose a photo or a video.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("Photos and videos must be 10 MB or smaller.");
      return;
    }

    if (isVideo) {
      const seconds = await readVideoSeconds(file);
      if (localVideo) URL.revokeObjectURL(localVideo);
      setLocalVideo(URL.createObjectURL(file));
      setVideoSeconds(seconds);
      setTrim({ start: 0, end: Math.min(seconds || STORY_MAX_SECONDS, STORY_MAX_SECONDS) });
      setMediaKind("video");
      setMode("image");
    } else if (localVideo) {
      URL.revokeObjectURL(localVideo);
      setLocalVideo("");
    }

    try {
      setUploading(true);
      // uploadImageToCloudinary resolves to { url, publicId }, not a string
      const uploaded = await uploadImageToCloudinary(file, "stories");
      setMediaUrl(uploaded?.url || "");
      setMediaKind(isVideo ? "video" : "image");
      setMode("image");
    } catch (err) {
      toast.error(err.message || "Upload failed. Please try again.");
      if (isVideo) {
        setLocalVideo((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return "";
        });
        setMediaUrl("");
      }
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e) => {
    processFile(e.target.files?.[0]);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processFile(file);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    const cleanText = text.trim();

    if (mode === "image" && !mediaUrl.trim() && !cleanText) {
      toast.error("Choose a photo or video, or switch to Aa text.");
      return;
    }
    if (mode === "text" && !cleanText) {
      toast.error("Type something for your story.");
      return;
    }

    if (cleanText) {
      const check = checkProfanity(cleanText);
      if (check.hasProfanity) {
        toast.error("Please keep your story respectful and clean.");
        return;
      }
    }

    try {
      setSubmitting(true);
      await createStoryApi({
        type: mode === "image" && mediaUrl.trim() ? mediaKind : "text",
        mediaUrl:
          mode !== "image"
            ? ""
            : mediaKind === "video" && videoSeconds > 0 &&
              (trim.start > 0.05 || trim.end < videoSeconds - 0.05)
            ? trimmedVideoUrl(mediaUrl.trim(), trim.start, trim.end)
            : mediaUrl.trim(),
        text: cleanText,
        bgGradient,
        textColor: "#ffffff",
        audience,
        allowedViewers: audience === "selected" ? selectedPeople.map((p) => p.userId) : []
      });
      toast.success(
        audience === "selected"
          ? `Shared with ${selectedPeople.length} selected ${selectedPeople.length === 1 ? "person" : "people"}`
          : audience === "connects"
          ? "Shared with your connects"
          : "Shared to your story!"
      );
      onCreated?.();
      onClose?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || "Could not post story.");
    } finally {
      setSubmitting(false);
    }
  };

  const canShare =
    !uploading &&
    !submitting &&
    (audience !== "selected" || selectedPeople.length > 0) &&
    ((mode === "image" && (mediaUrl.trim() || text.trim())) ||
      (mode === "text" && text.trim()));

  return (
    <div
      className="ig-csm-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Create Story"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime"
        hidden
        onChange={handleFileChange}
      />

      <div
        className="ig-csm-stage"
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        style={{
          background:
            mode === "text"
              ? bgGradient
              : mediaUrl
              ? "#09090d"
              : "radial-gradient(circle at 30% 20%, #272030 0%, #121218 65%, #09090d 100%)"
        }}
      >
        {/* Top Floating Controls */}
        <div className="ig-csm-top-bar">
          <button
            type="button"
            className="ig-csm-circle-btn"
            onClick={onClose}
            aria-label="Close"
            title="Close"
          >
            <FiX size={20} />
          </button>

          <div className="ig-csm-top-tools">
            {mode === "image" && (mediaUrl || localVideo) && (
              <>
                <button
                  type="button"
                  className={`ig-csm-tool-pill ${showCaptionInput ? "active" : ""}`}
                  onClick={() => setShowCaptionInput((v) => !v)}
                  title="Add text caption"
                >
                  <FiType size={15} />
                  <span>Aa</span>
                </button>
                <button
                  type="button"
                  className="ig-csm-circle-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  title="Change photo or video"
                >
                  <FiRefreshCw size={16} className={uploading ? "ig-spin" : ""} />
                </button>
              </>
            )}

          </div>
        </div>

        {/* Center Interactive Canvas */}
        <div className="ig-csm-canvas">
          {mode === "image" ? (
            mediaUrl || localVideo ? (
              <>
                {mediaKind === "video" ? (
                  <video
                    ref={previewVideoRef}
                    src={localVideo || mediaUrl}
                    className="ig-csm-full-media"
                    autoPlay
                    muted
                    playsInline
                    onLoadedMetadata={(e) => {
                      e.currentTarget.currentTime = trim.start;
                    }}
                    onTimeUpdate={(e) => {
                      const v = e.currentTarget;
                      if (v.currentTime >= trim.end || v.currentTime < trim.start - 0.3) {
                        v.currentTime = trim.start;
                        v.play().catch(() => {});
                      }
                    }}
                    onEnded={(e) => {
                      e.currentTarget.currentTime = trim.start;
                      e.currentTarget.play().catch(() => {});
                    }}
                    onClick={() => setShowCaptionInput(true)}
                  />
                ) : (
                  <img
                    src={mediaUrl}
                    alt="Story preview"
                    className="ig-csm-full-media"
                    onClick={() => setShowCaptionInput(true)}
                  />
                )}

                {/* Direct On-Photo Caption Editor / Display */}
                {(showCaptionInput || text.trim()) && (
                  <div className="ig-csm-photo-caption-box">
                    {showCaptionInput ? (
                      <div className="ig-csm-caption-editor">
                        <input
                          ref={captionInputRef}
                          type="text"
                          maxLength={220}
                          placeholder="Write a caption..."
                          value={text}
                          onChange={(e) => setText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              setShowCaptionInput(false);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="ig-csm-caption-done"
                          onClick={() => setShowCaptionInput(false)}
                          aria-label="Done"
                        >
                          <FiCheck size={15} />
                        </button>
                      </div>
                    ) : (
                      <p
                        className="ig-csm-caption-pill"
                        onClick={() => setShowCaptionInput(true)}
                      >
                        {text}
                      </p>
                    )}
                  </div>
                )}
              </>
            ) : (
              /* Inviting Instagram Empty Photo Picker */
              <div
                className={`ig-csm-dropzone ${isDragging ? "dragging" : ""}`}
                onClick={() => !uploading && fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    fileInputRef.current?.click();
                  }
                }}
              >
                <div className="ig-csm-camera-orb">
                  <FiCamera size={30} />
                </div>
                <h3>{uploading ? "Uploading…" : "Add to your story"}</h3>
                <p>Tap to choose a photo or video, or drag it here. Up to 10 MB.</p>
              </div>
            )
          ) : (
            /* Instagram "Aa" Create Mode — Direct Centered Typing */
            <div className="ig-csm-text-canvas">
              <textarea
                ref={textAreaRef}
                className="ig-csm-direct-textarea"
                placeholder="Type something..."
                maxLength={300}
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </div>
          )}
        </div>

        {/* Bottom Floating Controls & Share Bar */}
        <div className="ig-csm-bottom-area">
          {mode === "image" && mediaKind === "video" && localVideo && videoSeconds > 0 && (
            <VideoTrimmer
              src={localVideo}
              duration={videoSeconds}
              value={trim}
              maxSeconds={STORY_MAX_SECONDS}
              onChange={(next) => {
                setTrim(next);
                const v = previewVideoRef.current;
                if (v && Math.abs(v.currentTime - next.start) > 0.2 && (v.currentTime < next.start || v.currentTime > next.end)) {
                  v.currentTime = next.start;
                }
              }}
            />
          )}
          {mode === "image" && mediaKind === "video" && uploading && (
            <p className="ig-csm-upload-note">Uploading video… you can pick the part to share meanwhile.</p>
          )}
          {/* Gradient Swatches in Text Mode */}
          {mode === "text" && (
            <div className="ig-csm-swatch-row">
              {STORY_GRADIENTS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`ig-csm-swatch ${bgGradient === g.value ? "selected" : ""}`}
                  style={{ background: g.value }}
                  onClick={() => setBgGradient(g.value)}
                  aria-label={`Select ${g.label} background`}
                  title={g.label}
                />
              ))}
            </div>
          )}

          <button
            type="button"
            className={`ig-csm-audience ${audience !== "everyone" ? `is-${audience}` : ""}`}
            onClick={() => setShowAudience(true)}
            aria-label="Choose who can see this story"
          >
            {audience === "selected" ? (
              <FiStar size={14} />
            ) : audience === "connects" ? (
              <FiUsers size={14} />
            ) : (
              <FiGlobe size={14} />
            )}
            <span>
              {audience === "selected"
                ? `Selected people · ${selectedPeople.length}`
                : audience === "connects"
                ? "Connects only"
                : "Everyone can see"}
            </span>
            <FiChevronDown size={14} />
          </button>

          <div className="ig-csm-footer-bar">
            {/* Mode Switcher Pill */}
            <div className="ig-csm-mode-switch" role="tablist" aria-label="Story type">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "image"}
                className={`ig-csm-mode-btn ${mode === "image" ? "active" : ""}`}
                onClick={() => setMode("image")}
              >
                <FiImage size={15} />
                <span>Photo</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "text"}
                className={`ig-csm-mode-btn ${mode === "text" ? "active" : ""}`}
                onClick={() => setMode("text")}
              >
                <FiType size={15} />
                <span>Aa</span>
              </button>
            </div>

            {/* Instagram "Your story" Share Pill */}
            <button
              type="button"
              className="ig-csm-share-btn"
              disabled={!canShare}
              onClick={handleSubmit}
            >
              <img src={myAvatar} alt="" className="ig-csm-share-avatar" />
              <span>
                {submitting
                  ? "Sharing…"
                  : audience === "selected"
                  ? "Selected people"
                  : audience === "connects"
                  ? "Connects"
                  : "Your story"}
              </span>
              <FiSend size={14} />
            </button>
          </div>
        </div>

        {showAudience && (
          <StoryAudienceSheet
            audience={audience}
            selected={selectedPeople}
            onClose={() => setShowAudience(false)}
            onDone={(mode, people) => {
              setAudience(mode);
              setSelectedPeople(people);
              try {
                localStorage.setItem(AUDIENCE_KEY, JSON.stringify(people));
              } catch {
                /* remembering the list is optional */
              }
              setShowAudience(false);
            }}
          />
        )}
      </div>
    </div>
  );
}
