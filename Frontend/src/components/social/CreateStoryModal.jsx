import React, { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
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
import { canMakeClip, makeStoryClip, preferMp4Delivery } from "../../utils/videoClip";

// Bigger phone videos are cut to the chosen 15 s and shrunk before upload.
const MAX_SOURCE_VIDEO_BYTES = 500 * 1024 * 1024;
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
import { PLACEHOLDER_AVATAR, initialsAvatar } from "../../utils/avatar";

const STORY_GRADIENTS = [
  { id: "ig-sunset", label: "Sunset", value: "linear-gradient(135deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)" },
  { id: "rose-purple", label: "Velora", value: "linear-gradient(135deg, #e11d48 0%, #9333ea 100%)" },
  { id: "midnight", label: "Midnight", value: "linear-gradient(135deg, #0f172a 0%, #312e81 50%, #1e1b4b 100%)" },
  { id: "emerald", label: "Ocean", value: "linear-gradient(135deg, #059669 0%, #0d9488 50%, #0284c7 100%)" },
  { id: "peach", label: "Peach", value: "linear-gradient(135deg, #fb7185 0%, #fdba74 100%)" },
  { id: "noir", label: "Noir", value: "linear-gradient(135deg, #18181b 0%, #3f3f46 100%)" }
];

const DEFAULT_AVATAR =
  PLACEHOLDER_AVATAR;

/** Probes whether an unknown/extensionless File is actually a valid image in the browser. */
const canDecodeAsImage = (file) =>
  new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      resolve(true);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(false);
    };
    img.src = objUrl;
  });

/** Compresses an image file to a JPEG Data URI (used for oversized photos & upload fallback). */
const compressImageToDataUri = (file, maxDim = 1440, quality = 0.84) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas not supported"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/jpeg", quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      reject(new Error("Could not read image"));
    };
    img.src = objUrl;
  });

const dataUriToFile = async (dataUri, name = "story.jpg") => {
  const res = await fetch(dataUri);
  const blob = await res.blob();
  return new File([blob], name, { type: "image/jpeg" });
};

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
  const [localImage, setLocalImage] = useState(""); // blob: URL for instant photo preview
  const [localVideo, setLocalVideo] = useState(""); // blob: URL for preview + trimming
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [trim, setTrim] = useState({ start: 0, end: 0 });
  const [audience, setAudience] = useState("everyone"); // "everyone" | "connects" | "selected"
  const [selectedPeople, setSelectedPeople] = useState(loadSavedPeople);
  const [showAudience, setShowAudience] = useState(false);
  const previewVideoRef = useRef(null);
  const localImageRef = useRef("");
  localImageRef.current = localImage;
  const localVideoRef = useRef("");
  localVideoRef.current = localVideo;

  // free the local preview when the sheet closes
  useEffect(() => () => {
    if (localImageRef.current) URL.revokeObjectURL(localImageRef.current);
    if (localVideoRef.current) URL.revokeObjectURL(localVideoRef.current);
  }, []);
  const [showCaptionInput, setShowCaptionInput] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [pendingVideo, setPendingVideo] = useState(null); // big video, prepared on Share
  const [preparing, setPreparing] = useState(null); // 0..1 while shrinking the clip

  const fileInputRef = useRef(null);
  const textAreaRef = useRef(null);
  const captionInputRef = useRef(null);

  const myAvatar = profile?.photos?.[0] || user?.photos?.[0] || initialsAvatar(user?.firstName || profile?.firstName);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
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
    setErrorMsg("");
    const lowerName = String(file.name || "").toLowerCase();
    let isVideo =
      file.type.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(lowerName);
    let isImage =
      file.type.startsWith("image/") ||
      /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|jfif)$/i.test(lowerName);

    // Windows/downloads sometimes lack a file extension & MIME type (e.g. hash filenames)
    if (!isImage && !isVideo) {
      if (await canDecodeAsImage(file)) {
        isImage = true;
      } else if (await readVideoSeconds(file)) {
        isVideo = true;
      }
    }

    if (!isImage && !isVideo) {
      const msg = "Choose a valid photo or video file.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    if (isVideo && file.size > MAX_SOURCE_VIDEO_BYTES) {
      const msg = "This video is too large. Choose one under 500 MB.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setPendingVideo(null);
    if (isVideo) {
      if (localImage) {
        URL.revokeObjectURL(localImage);
        setLocalImage("");
      }
      const seconds = await readVideoSeconds(file);
      if (!seconds) {
        toast.error("This video couldn't be opened. Try an MP4 video.");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
      // Too big to send as is, and this browser can't shrink it
      if (file.size > MAX_UPLOAD_BYTES && !canMakeClip()) {
        toast.error("This browser can't shorten videos. Choose a video under 10 MB, or try Chrome.");
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
      if (localVideo) URL.revokeObjectURL(localVideo);
      setLocalVideo(URL.createObjectURL(file));
      setVideoSeconds(seconds);
      setTrim({ start: 0, end: Math.min(seconds || STORY_MAX_SECONDS, STORY_MAX_SECONDS) });
      setMediaKind("video");
      setMode("image");
      setMediaUrl("");

      // Big video: keep it here; the chosen part is cut and shrunk on Share.
      if (file.size > MAX_UPLOAD_BYTES) {
        setPendingVideo(file);
        if (fileInputRef.current) fileInputRef.current.value = "";
        return;
      }
    } else {
      if (localVideo) {
        URL.revokeObjectURL(localVideo);
        setLocalVideo("");
      }
      if (localImage) URL.revokeObjectURL(localImage);
      setLocalImage(URL.createObjectURL(file));
      setMediaKind("image");
      setMode("image");
    }

    try {
      setUploading(true);
      let fileToUpload = file;
      let compressedDataUri = "";

      // Normalize extensionless / unknown-MIME or oversized (> 8 MB) photos to a clean JPEG file
      if (!isVideo && (file.size > 8 * 1024 * 1024 || !file.type.startsWith("image/"))) {
        compressedDataUri = await compressImageToDataUri(file, 1440, 0.86);
        fileToUpload = await dataUriToFile(compressedDataUri, "story.jpg");
      }

      // uploadImageToCloudinary resolves to { url, publicId }, not a string
      const uploaded = await uploadImageToCloudinary(fileToUpload, "stories");
      setMediaUrl(uploaded?.url || "");
      setMediaKind(isVideo ? "video" : "image");
      setMode("image");
    } catch (err) {
      // For photos, fall back to compressed Data URI so Story can still be posted seamlessly
      if (!isVideo) {
        try {
          const fallbackUri = await compressImageToDataUri(file, 1080, 0.78);
          setMediaUrl(fallbackUri);
          setMediaKind("image");
          setMode("image");
          return;
        } catch {
          /* fall through to error toast */
        }
      }
      const msg = err.message || "Upload failed. Please try again.";
      setErrorMsg(msg);
      toast.error(msg);
      setLocalImage((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
      });
      if (isVideo) {
        setLocalVideo((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return "";
        });
      }
      setMediaUrl("");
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
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processFile(file);
    } else {
      const msg = "Please drop a photo or video file from your device.";
      setErrorMsg(msg);
      toast.error(msg);
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    setErrorMsg("");
    const cleanText = text.trim();

    if (mode === "image" && !mediaUrl.trim() && !pendingVideo && !cleanText) {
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

      // Big video: cut the chosen part, shrink it, then upload just that clip.
      let finalUrl = mediaUrl.trim();
      let alreadyTrimmed = false;
      if (mode === "image" && pendingVideo) {
        setPreparing(0);
        const clip = await makeStoryClip(pendingVideo, trim.start, trim.end, {
          onProgress: (p) => setPreparing(p)
        });
        if (clip.size > MAX_UPLOAD_BYTES) {
          throw new Error("This part is still over 10 MB. Pick a shorter part and try again.");
        }
        setPreparing(1);
        const uploaded = await uploadImageToCloudinary(clip, "stories");
        finalUrl = preferMp4Delivery(uploaded?.url || "");
        if (!finalUrl) throw new Error("Upload failed. Please try again.");
        alreadyTrimmed = true;
      }

      const createdStory = await createStoryApi({
        type: mode === "image" && finalUrl ? mediaKind : "text",
        mediaUrl:
          mode !== "image"
            ? ""
            : !alreadyTrimmed && mediaKind === "video" && videoSeconds > 0 &&
              (trim.start > 0.05 || trim.end < videoSeconds - 0.05)
            ? trimmedVideoUrl(finalUrl, trim.start, trim.end)
            : finalUrl,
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
      onCreated?.(createdStory);
      onClose?.();
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || "Could not post story.";
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
      setPreparing(null);
    }
  };

  const canShare =
    !uploading &&
    !submitting &&
    (audience !== "selected" || selectedPeople.length > 0) &&
    ((mode === "image" && (mediaUrl.trim() || pendingVideo || text.trim())) ||
      (mode === "text" && text.trim()));

  return createPortal(
    <div
      className="ig-csm-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDrop={handleDrop}
      role="dialog"
      aria-modal="true"
      aria-label="Create Story"
    >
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
              : mediaUrl || localImage || localVideo
              ? "#09090d"
              : "radial-gradient(circle at 30% 20%, #272030 0%, #121218 65%, #09090d 100%)"
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.jfif,.heic,.heif,video/mp4,video/webm,video/quicktime"
          hidden
          onClick={(e) => e.stopPropagation()}
          onChange={handleFileChange}
        />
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
            {mode === "image" && (mediaUrl || localImage || localVideo) && (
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
            mediaUrl || localImage || localVideo ? (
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
                    src={mediaUrl || localImage}
                    alt="Story preview"
                    className="ig-csm-full-media"
                    onClick={() => setShowCaptionInput(true)}
                  />
                )}
                {uploading && (
                  <div className="ig-csm-uploading-pill">Uploading…</div>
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
                <p>Tap to choose a photo or video, or drag it here. For long videos you pick 15 seconds.</p>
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
          {mode === "image" && pendingVideo && preparing !== null && (
            <div className="ig-csm-prep" role="status" aria-live="polite">
              <span className="ig-csm-prep-bar">
                <span style={{ width: `${Math.round((preparing || 0) * 100)}%` }} />
              </span>
              {preparing < 1 ? "Preparing your video… keep this screen open" : "Uploading…"}
            </div>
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

          {errorMsg && (
            <div className="ig-csm-error-banner" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="ig-csm-footer-bar">
            {/* Mode Switcher Pill */}
            <div className="ig-csm-mode-switch" role="tablist" aria-label="Story type">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "image"}
                className={`ig-csm-mode-btn ${mode === "image" ? "active" : ""}`}
                onClick={() => {
                  if (mode === "image" && !mediaUrl && !localImage && !localVideo && !uploading) {
                    fileInputRef.current?.click();
                  } else {
                    setMode("image");
                  }
                }}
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
                {uploading
                  ? "Uploading photo…"
                  : preparing !== null && preparing < 1
                  ? `Preparing ${Math.round(preparing * 100)}%`
                  : preparing === 1 && submitting
                  ? "Uploading…"
                  : submitting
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
    </div>,
    document.body
  );
}
