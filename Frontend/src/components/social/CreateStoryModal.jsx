import React, { useState, useRef, useEffect } from "react";
import {
  FiX,
  FiImage,
  FiType,
  FiLink,
  FiSend,
  FiCamera,
  FiRefreshCw,
  FiCheck
} from "react-icons/fi";
import { createStoryApi } from "../../services/apiService";
import { uploadImageToCloudinary } from "../../services/uploadService";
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

export default function CreateStoryModal({ onClose, onCreated }) {
  const { user, profile } = useAuth();
  const [mode, setMode] = useState("image"); // "image" | "text"
  const [mediaUrl, setMediaUrl] = useState("");
  const [text, setText] = useState("");
  const [bgGradient, setBgGradient] = useState(STORY_GRADIENTS[0].value);
  const [showUrlInput, setShowUrlInput] = useState(false);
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
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a valid image file.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error("Image must be under 10 MB.");
      return;
    }

    try {
      setUploading(true);
      const url = await uploadImageToCloudinary(file);
      setMediaUrl(url);
      setMode("image");
      setShowUrlInput(false);
    } catch (err) {
      toast.error(err.message || "Failed to upload photo.");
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
      toast.error("Select a photo or switch to Aa Text mode.");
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
        type: mode === "image" && mediaUrl.trim() ? "image" : "text",
        mediaUrl: mode === "image" ? mediaUrl.trim() : "",
        text: cleanText,
        bgGradient,
        textColor: "#ffffff"
      });
      toast.success("Shared to your story!");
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
        accept="image/*"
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
            {mode === "image" && mediaUrl && (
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
                  title="Change photo"
                >
                  <FiRefreshCw size={16} className={uploading ? "ig-spin" : ""} />
                </button>
              </>
            )}

            {mode === "image" && !mediaUrl && (
              <button
                type="button"
                className={`ig-csm-circle-btn ${showUrlInput ? "active" : ""}`}
                onClick={() => setShowUrlInput((v) => !v)}
                title="Paste image URL"
              >
                <FiLink size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Center Interactive Canvas */}
        <div className="ig-csm-canvas">
          {mode === "image" ? (
            mediaUrl ? (
              <>
                <img
                  src={mediaUrl}
                  alt="Story preview"
                  className="ig-csm-full-media"
                  onClick={() => setShowCaptionInput(true)}
                />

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
                <h3>{uploading ? "Uploading photo..." : "Add to your story"}</h3>
                <p>Tap to choose a photo or drag & drop</p>

                {showUrlInput && (
                  <div
                    className="ig-csm-url-popover"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="url"
                      placeholder="Paste image link (https://...)"
                      value={mediaUrl}
                      onChange={(e) => setMediaUrl(e.target.value)}
                      autoFocus
                    />
                  </div>
                )}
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
              <span>{submitting ? "Sharing..." : "Your story"}</span>
              <FiSend size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
