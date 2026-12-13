import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiX, FiHeart, FiEye, FiTrash2, FiChevronLeft, FiChevronRight,
  FiPause, FiPlay, FiCheckCircle, FiUser, FiSend, FiMessageCircle, FiLock,
  FiVolume2, FiVolumeX, FiStar, FiUsers
} from "react-icons/fi";
import { FaHeart } from "react-icons/fa";
import {
  viewStoryApi, toggleStoryLikeApi, deleteStoryApi, sendStoryReplyApi
} from "../../services/apiService";
import { checkProfanity } from "../../utils/profanityFilter";
import { parseTimeFragment } from "../../utils/media";
import { useAuth } from "../../context/AuthContext";
import { toast } from "../../utils/toast";
import "./StoryViewerModal.css";
import { PLACEHOLDER_AVATAR, initialsAvatar } from "../../utils/avatar";

// Every story frame gets 15 seconds; a video plays for its own length, capped at 15 seconds
const STORY_DURATION_MS = 15 * 1000;
const MAX_REPLY_LENGTH = 300;
const MAX_VIDEO_STORY_MS = 15 * 1000;

const DEFAULT_AVATAR =
  PLACEHOLDER_AVATAR;

const timeAgo = (dateStr) => {
  if (!dateStr) return "Just now";
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h`;
};

const getFirstUnseenIndex = (group) => {
  if (!group?.stories?.length) return 0;
  const idx = group.stories.findIndex((s) => !s.viewedByMe);
  return idx >= 0 ? idx : 0;
};

export default function StoryViewerModal({
  groups,
  initialGroupIndex = 0,
  onClose,
  onRefresh
}) {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  // Snapshot groups order on open so marking a story as "seen" doesn't re-sort
  // and jump the viewer to a different user mid-watch.
  const [viewerGroups, setViewerGroups] = useState(() => groups);
  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(() =>
    getFirstUnseenIndex(groups[initialGroupIndex])
  );
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [showViewers, setShowViewers] = useState(false);
  const [likeOverride, setLikeOverride] = useState({});
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [sheetTab, setSheetTab] = useState("viewers");
  const [videoMs, setVideoMs] = useState(null);
  const [muted, setMuted] = useState(true);
  const videoRef = useRef(null);

  const viewedSetRef = useRef(new Set());

  // Sync story metadata (viewers, likes, deletions) in-place without changing group order
  useEffect(() => {
    setViewerGroups((prev) => {
      const incomingByUser = new Map(groups.map((g) => [String(g.userId), g]));
      return prev
        .map((g) => incomingByUser.get(String(g.userId)))
        .filter(Boolean);
    });
  }, [groups]);

  const currentGroup = viewerGroups[groupIdx];
  const currentStory = currentGroup?.stories?.[storyIdx];

  const goNext = useCallback(() => {
    if (!currentGroup) {
      onClose?.();
      return;
    }
    if (storyIdx < currentGroup.stories.length - 1) {
      setStoryIdx((i) => i + 1);
      setProgress(0);
    } else if (!currentGroup.isMe && groupIdx < viewerGroups.length - 1) {
      // On Instagram, viewing your own story closes after your stories finish;
      // viewing others' stories auto-advances to the next person.
      const nextIdx = groupIdx + 1;
      setGroupIdx(nextIdx);
      setStoryIdx(getFirstUnseenIndex(viewerGroups[nextIdx]));
      setProgress(0);
    } else {
      onClose?.();
    }
  }, [currentGroup, storyIdx, groupIdx, viewerGroups, onClose]);

  const goPrev = useCallback(() => {
    if (storyIdx > 0) {
      setStoryIdx((i) => i - 1);
      setProgress(0);
    } else if (groupIdx > 0 && !currentGroup?.isMe) {
      const prevIdx = groupIdx - 1;
      const prevGroup = viewerGroups[prevIdx];
      // Don't jump backwards into "Your story" if it's at index 0
      if (prevGroup?.isMe) {
        setProgress(0);
        return;
      }
      setGroupIdx(prevIdx);
      setStoryIdx(Math.max(0, (prevGroup?.stories?.length || 1) - 1));
      setProgress(0);
    } else {
      setProgress(0);
    }
  }, [storyIdx, groupIdx, viewerGroups, currentGroup?.isMe]);

  // Keyboard controls
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (showViewers) setShowViewers(false);
        else onClose?.();
      } else if (e.key === "ArrowRight") {
        goNext();
      } else if (e.key === "ArrowLeft") {
        goPrev();
      } else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goNext, goPrev, onClose, showViewers]);

  // Mark story as viewed
  useEffect(() => {
    if (!currentStory?._id || !isAuthenticated) return;
    if (viewedSetRef.current.has(currentStory._id)) return;
    viewedSetRef.current.add(currentStory._id);

    viewStoryApi(currentStory._id)
      .then(() => {
        onRefresh?.();
      })
      .catch(() => {});
  }, [currentStory?._id, isAuthenticated, onRefresh]);

  // a new story starts with an unknown video length
  useEffect(() => {
    setVideoMs(null);
  }, [currentStory?._id]);

  // keep the video in step with pause / the viewers sheet
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused || showViewers) v.pause();
    else v.play().catch(() => {});
  }, [paused, showViewers, currentStory?._id]);

  // Progress bar auto-advance timer (video stories run for the clip's length)
  useEffect(() => {
    if (!currentStory || paused || showViewers) return;
    const isVideo = currentStory.type === "video";
    if (isVideo && !videoMs) return;

    const durationMs = isVideo ? videoMs : STORY_DURATION_MS;
    const tickMs = 50;
    const step = (tickMs / durationMs) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev + step >= 100) {
          clearInterval(timer);
          goNext();
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [currentStory, paused, showViewers, goNext, videoMs]);

  if (!currentGroup || !currentStory) return null;

  const liveLike = likeOverride[currentStory._id] || {
    likedByMe: currentStory.likedByMe,
    likesCount: currentStory.likesCount
  };

  const handleToggleLike = async (e) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      toast.info("Please log in to like stories.");
      return;
    }

    const optimisticLiked = !liveLike.likedByMe;
    const optimisticCount = Math.max(0, liveLike.likesCount + (optimisticLiked ? 1 : -1));
    setLikeOverride((prev) => ({
      ...prev,
      [currentStory._id]: { likedByMe: optimisticLiked, likesCount: optimisticCount }
    }));

    try {
      const res = await toggleStoryLikeApi(currentStory._id);
      setLikeOverride((prev) => ({
        ...prev,
        [currentStory._id]: {
          likedByMe: res.likedByMe,
          likesCount: res.likesCount
        }
      }));
      onRefresh?.();
    } catch {
      setLikeOverride((prev) => ({
        ...prev,
        [currentStory._id]: {
          likedByMe: currentStory.likedByMe,
          likesCount: currentStory.likesCount
        }
      }));
      toast.error("Could not update like.");
    }
  };

  const handleDelete = async (e) => {
    e.stopPropagation();
    setPaused(true);
    try {
      await deleteStoryApi(currentStory._id);
      toast.success("Story deleted.");
      await onRefresh?.();
      if (currentGroup.stories.length <= 1) {
        onClose?.();
      } else {
        setStoryIdx(0);
        setProgress(0);
        setPaused(false);
      }
    } catch (err) {
      setPaused(false);
      toast.error(err?.response?.data?.message || "Could not delete story.");
    }
  };

  const handleCanvasClick = (e) => {
    if (showViewers) {
      setShowViewers(false);
      setPaused(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    if (clickX < rect.width * 0.33) {
      goPrev();
    } else {
      goNext();
    }
  };

  const handleGoProfile = (e) => {
    e.stopPropagation();
    if (!currentGroup.companionId) return;
    onClose?.();
    navigate(`/companion/${currentGroup.companionId}`);
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    const text = replyText.trim();
    if (!text || sendingReply) return;

    if (!isAuthenticated) {
      toast.info("Please log in to send a message.");
      onClose?.();
      navigate("/login");
      return;
    }

    const { hasProfanity, message } = checkProfanity(text);
    if (hasProfanity) {
      toast.error(message);
      return;
    }

    setSendingReply(true);
    try {
      await sendStoryReplyApi(currentStory._id, text);
      toast.success(`Message sent to ${currentGroup.name.split(" ")[0]}`);
      setReplyText("");
      setPaused(false);
    } catch (err) {
      toast.error(err?.message || "Could not send message.");
    } finally {
      setSendingReply(false);
    }
  };

  const openSheet = (tab) => {
    setSheetTab(tab);
    setShowViewers(true);
    setPaused(true);
  };

  const showPrevArrow =
    storyIdx > 0 ||
    (!currentGroup.isMe &&
      groupIdx > 0 &&
      !viewerGroups[groupIdx - 1]?.isMe);

  const showNextArrow =
    storyIdx < currentGroup.stories.length - 1 ||
    (!currentGroup.isMe && groupIdx < viewerGroups.length - 1);

  return (
    <div
      className="ig-svm-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Instagram story viewer"
    >
      {/* Desktop Prev Button */}
      {showPrevArrow && (
        <button
          type="button"
          className="ig-svm-arrow prev"
          onClick={(e) => {
            e.stopPropagation();
            goPrev();
          }}
          aria-label="Previous story"
        >
          <FiChevronLeft />
        </button>
      )}

      <div
        className="ig-svm-stage"
        onClick={handleCanvasClick}
        onMouseDown={() => setPaused(true)}
        onMouseUp={() => setPaused(false)}
        onTouchStart={() => setPaused(true)}
        onTouchEnd={() => setPaused(false)}
        style={{
          background:
            currentStory.type === "text" || !currentStory.mediaUrl
              ? currentStory.bgGradient
              : "#000000"
        }}
      >
        {/* Instagram Top Segmented Progress Bars */}
        <div className="ig-svm-progress-row">
          {currentGroup.stories.map((st, idx) => {
            let widthPct = 0;
            if (idx < storyIdx) widthPct = 100;
            else if (idx === storyIdx) widthPct = progress;
            return (
              <div key={st._id || idx} className="ig-svm-progress-track">
                <div
                  className="ig-svm-progress-fill"
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            );
          })}
        </div>

        {/* Instagram Top Header */}
        <div className="ig-svm-header" onClick={(e) => e.stopPropagation()}>
          <div
            className={`ig-svm-user ${currentGroup.companionId ? "clickable" : ""}`}
            onClick={currentGroup.companionId ? handleGoProfile : undefined}
          >
            <div className="ig-svm-avatar-ring">
              <img
                src={currentGroup.avatar || initialsAvatar(currentGroup.name)}
                alt={currentGroup.name}
                className="ig-svm-avatar"
              />
            </div>
            <div className="ig-svm-user-info">
              <span className="ig-svm-username">
                {currentGroup.isMe ? "Your story" : currentGroup.name}
                {currentGroup.verified && <FiCheckCircle className="ig-svm-verified" />}
              </span>
              <span className="ig-svm-time">{timeAgo(currentStory.createdAt)}</span>
              {currentStory.audience === "selected" && (
                <span className="ig-svm-selected" title="Only selected people can see this">
                  <FiStar size={10} />
                  {currentStory.isOwner && currentStory.selectedCount
                    ? `${currentStory.selectedCount} selected`
                    : "Selected"}
                </span>
              )}
              {currentStory.audience === "connects" && (
                <span className="ig-svm-selected is-connects" title="Only connects can see this">
                  <FiUsers size={10} />
                  Connects
                </span>
              )}
            </div>
          </div>

          <div className="ig-svm-header-actions">
            {currentStory.type === "video" && (
              <button
                type="button"
                className="ig-svm-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setMuted((m) => !m);
                }}
                aria-label={muted ? "Turn sound on" : "Turn sound off"}
                title={muted ? "Sound on" : "Sound off"}
              >
                {muted ? <FiVolumeX size={15} /> : <FiVolume2 size={15} />}
              </button>
            )}
            <button
              type="button"
              className="ig-svm-btn"
              onClick={() => setPaused((p) => !p)}
              title={paused ? "Play" : "Pause"}
            >
              {paused ? <FiPlay /> : <FiPause />}
            </button>
            {currentStory.isOwner && (
              <button
                type="button"
                className="ig-svm-btn danger"
                onClick={handleDelete}
                title="Delete story"
              >
                <FiTrash2 />
              </button>
            )}
            <button
              type="button"
              className="ig-svm-btn"
              onClick={onClose}
              title="Close"
            >
              <FiX />
            </button>
          </div>
        </div>

        {/* Story Main Content Area */}
        <div className="ig-svm-content">
          {(currentStory.type === "image" || currentStory.type === "video") && currentStory.mediaUrl ? (
            <>
              {currentStory.type === "video" ? (
                <video
                  key={currentStory._id}
                  ref={videoRef}
                  src={currentStory.mediaUrl}
                  className="ig-svm-media"
                  autoPlay
                  playsInline
                  muted={muted}
                  preload="auto"
                  onLoadedMetadata={(e) => {
                    // Cloudinary-trimmed clips already have the right length; a #t=start,end
                    // fragment (non-Cloudinary media) is trimmed here instead.
                    const frag = parseTimeFragment(currentStory.mediaUrl);
                    if (frag) e.currentTarget.currentTime = frag.start;
                    const seconds = frag ? frag.end - frag.start : e.currentTarget.duration || 0;
                    const ms = seconds * 1000;
                    setVideoMs(Math.min(ms > 0 && Number.isFinite(ms) ? ms : STORY_DURATION_MS, MAX_VIDEO_STORY_MS));
                  }}
                  onTimeUpdate={(e) => {
                    const frag = parseTimeFragment(currentStory.mediaUrl);
                    if (frag && e.currentTarget.currentTime >= frag.end) e.currentTarget.pause();
                  }}
                  onError={() => setVideoMs(STORY_DURATION_MS)}
                />
              ) : (
                <img
                  src={currentStory.mediaUrl}
                  alt={currentStory.text || `${currentGroup.name}'s story`}
                  className="ig-svm-media"
                />
              )}
              {currentStory.text && (
                <div className="ig-svm-caption-overlay">
                  <p>{currentStory.text}</p>
                </div>
              )}
            </>
          ) : (
            <div className="ig-svm-text-canvas">
              <p>{currentStory.text}</p>
            </div>
          )}
        </div>

        {/* Instagram Bottom Interactive Bar */}
        <div className="ig-svm-footer" onClick={(e) => e.stopPropagation()}>
          {currentStory.isOwner ? (
            /* Story Owner Actions: Stacked Viewer Avatars + "Seen by X" */
            <div className="ig-svm-owner-bar">
              <div className="ig-svm-owner-actions">
              <button
                type="button"
                className="ig-svm-views-trigger"
                onClick={() => openSheet("viewers")}
              >
                {currentStory.viewers?.length > 0 ? (
                  <div className="ig-svm-viewer-stack">
                    {currentStory.viewers.slice(0, 3).map((v, i) => (
                      <img
                        key={`${v.user}-${i}`}
                        src={v.userPhoto || initialsAvatar(v.userName)}
                        alt=""
                      />
                    ))}
                  </div>
                ) : (
                  <FiEye size={17} />
                )}
                <span>Seen by {currentStory.viewsCount}</span>
              </button>
              <button
                type="button"
                className="ig-svm-views-trigger"
                onClick={() => openSheet("messages")}
                aria-label={`${currentStory.repliesCount || 0} messages`}
              >
                <FiMessageCircle size={16} />
                <span>{currentStory.repliesCount || 0}</span>
              </button>
              </div>
              <div className="ig-svm-owner-likes">
                <FaHeart className="ig-heart-active" size={16} />
                <span>{liveLike.likesCount}</span>
              </div>
            </div>
          ) : (
            /* Viewer Reply Input & Like Button (Instagram Style) */
            <div className="ig-svm-reply-bar">
              <form className="ig-svm-input-wrap" onSubmit={handleSendReply}>
                <input
                  type="text"
                  placeholder={`Send message to ${currentGroup.name.split(" ")[0]}...`}
                  value={replyText}
                  maxLength={MAX_REPLY_LENGTH}
                  disabled={sendingReply}
                  onChange={(e) => setReplyText(e.target.value)}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                />
                {replyText.trim() && (
                  <button
                    type="submit"
                    className="ig-svm-send-btn"
                    disabled={sendingReply}
                    aria-label="Send message"
                  >
                    <FiSend size={15} />
                  </button>
                )}
              </form>

              <button
                type="button"
                className={`ig-svm-heart-btn ${liveLike.likedByMe ? "liked" : ""}`}
                onClick={handleToggleLike}
                title="Like story"
              >
                {liveLike.likedByMe ? (
                  <FaHeart className="ig-heart-active" size={24} />
                ) : (
                  <FiHeart size={24} />
                )}
              </button>

              {currentGroup.companionId && (
                <button
                  type="button"
                  className="ig-svm-profile-pill"
                  onClick={handleGoProfile}
                  title="View Profile"
                >
                  <FiUser size={18} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Instagram Bottom Sheet for Story Viewers */}
        {showViewers && currentStory.isOwner && (
          <div className="ig-svm-viewers-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="ig-svm-sheet-drag-handle" />
            <div className="ig-svm-sheet-head">
              <div className="ig-svm-sheet-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={sheetTab === "viewers"}
                  className={sheetTab === "viewers" ? "active" : ""}
                  onClick={() => setSheetTab("viewers")}
                >
                  <FiEye size={14} /> Seen by {currentStory.viewsCount}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={sheetTab === "messages"}
                  className={sheetTab === "messages" ? "active" : ""}
                  onClick={() => setSheetTab("messages")}
                >
                  <FiMessageCircle size={14} /> Messages {currentStory.repliesCount || 0}
                </button>
              </div>
              <button
                type="button"
                className="ig-svm-sheet-close"
                onClick={() => {
                  setShowViewers(false);
                  setPaused(false);
                }}
              >
                <FiX />
              </button>
            </div>
            {sheetTab === "messages" ? (
              <div className="ig-svm-viewers-list">
                {currentStory.replies?.length > 0 ? (
                  currentStory.replies.map((r) => (
                    <div key={r._id} className="ig-svm-reply-row">
<<<<<<< HEAD
                      <img src={r.userPhoto || initialsAvatar(r.userName)} alt={r.userName} />
=======
                      <img src={r.userPhoto || DEFAULT_AVATAR} alt={r.userName} />
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
                      <div className="ig-svm-reply-body">
                        <div className="ig-svm-reply-meta">
                          <strong>{r.userName}</strong>
                          <span>{timeAgo(r.sentAt)}</span>
                        </div>
                        <p>{r.text}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="ig-svm-no-viewers">
                    <p>No messages yet</p>
                    <span>Messages people send on this story will show up here.</span>
                  </div>
                )}
                <div className="ig-svm-readonly-note">
                  <FiLock size={12} />
                  <span>Story messages are read-only. Chatting needs a Velora subscription.</span>
                </div>
              </div>
            ) : (
            <div className="ig-svm-viewers-list">
              {currentStory.viewers?.length > 0 ? (
                currentStory.viewers.map((v, idx) => (
                  <div key={`${v.user}-${idx}`} className="ig-svm-viewer-row">
                    <img
                      src={v.userPhoto || initialsAvatar(v.userName)}
                      alt={v.userName}
                    />
                    <div className="ig-svm-viewer-info">
                      <strong>{v.userName}</strong>
                      <span>{timeAgo(v.viewedAt)} ago</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="ig-svm-no-viewers">
                  <p>No viewers yet</p>
                  <span>Your story will expire after 24 hours.</span>
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </div>

      {/* Desktop Next Button */}
      {showNextArrow && (
        <button
          type="button"
          className="ig-svm-arrow next"
          onClick={(e) => {
            e.stopPropagation();
            goNext();
          }}
          aria-label="Next story"
        >
          <FiChevronRight />
        </button>
      )}
    </div>
  );
}
