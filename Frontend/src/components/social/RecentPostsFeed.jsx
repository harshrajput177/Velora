import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import {
  fetchCompanionMoments,
  togglePhotoLikeApi
} from "../../services/apiService";
import { toast } from "../../utils/toast";
import PostDetailModal from "./PostDetailModal";
import confetti from "canvas-confetti";
import {
  FiHeart,
  FiMessageCircle,
  FiSend,
  FiBookmark,
  FiMoreHorizontal,
  FiMapPin,
  FiArrowRight,
  FiCheckCircle
} from "react-icons/fi";
import "./RecentPostsFeed.css";
import Media from "../media/Media";
<<<<<<< HEAD
import { personalizeInteraction } from "../../utils/photoInteraction";
=======
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07

const timeAgo = (dateStr) => {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short"
  });
};

const MAX_POSTS_DEFAULT = 6;

const RecentPostsFeed = ({ onOpenBookingModal, maxPosts }) => {
  const MAX_POSTS = maxPosts || MAX_POSTS_DEFAULT;
  const { isAuthenticated, user } = useAuth();
  const myId = user?.id || user?._id ? String(user.id || user._id) : null;
  const { socket } = useSocket() || {};
  const navigate = useNavigate();

  const [moments, setMoments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [interactionsMap, setInteractionsMap] = useState({});
  const [expandedCaptions, setExpandedCaptions] = useState({});
  const [activeModal, setActiveModal] = useState(null);
  const [heartBurst, setHeartBurst] = useState(null);
  const lastTapRef = useRef({});

  useEffect(() => {
    fetchCompanionMoments()
      .then((data) => setMoments((data || []).slice(0, MAX_POSTS)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!socket) return;
    // the server sends the interaction itself: { companionId, photoUrl, likes, comments, ... }
    const handler = (data) => {
      const payload = data?.interaction || data;
      if (!payload?.photoUrl) return;
      const key = `${payload.companionId}:${payload.photoUrl}`;
      setInteractionsMap((prev) => ({
        ...prev,
        [key]: { ...(prev[key] || {}), ...personalizeInteraction(payload, myId) }
      }));
    };
    socket.on("photo:updated", handler);
    return () => socket.off("photo:updated", handler);
  }, [socket, myId]);

  const photoOf = (m) => m.photoUrl || m.photo || "";

  const getInteraction = useCallback(
    (m) => {
      const url = m.photoUrl || m.photo;
      const key = `${m.companionId}:${url}`;
      return interactionsMap[key] || m;
    },
    [interactionsMap]
  );

  const handleInteractionUpdate = useCallback((companionId, url, updated) => {
    if (!updated) return;
    setInteractionsMap((prev) => ({
      ...prev,
      [`${companionId}:${url}`]: updated
    }));
  }, []);

  const handleToggleLike = async (m) => {
    if (!isAuthenticated) {
      navigate("/login");
      return;
    }
    const url = photoOf(m);
    try {
      const updated = await togglePhotoLikeApi(m.companionId, url);
      if (updated) {
        const current = getInteraction(m);
        const nowLiked =
          updated.likedByMe !== undefined
            ? updated.likedByMe
            : !current.likedByMe;
        setInteractionsMap((prev) => ({
          ...prev,
          [`${m.companionId}:${url}`]: {
            ...current,
            likesCount:
              updated.likesCount ??
              updated.likes?.length ??
              current.likesCount,
            likedByMe: nowLiked,
            likes: updated.likes || current.likes
          }
        }));
        if (nowLiked && !current.likedByMe) {
          try {
            confetti({ particleCount: 40, spread: 50, origin: { y: 0.7 } });
          } catch {}
        }
      }
    } catch {}
  };

  const handleDoubleTap = (m, idx) => {
    const now = Date.now();
    const key = `${m.companionId}:${photoOf(m)}`;
    if (now - (lastTapRef.current[key] || 0) < 350) {
      if (!getInteraction(m).likedByMe) handleToggleLike(m);
      setHeartBurst(idx);
      setTimeout(() => setHeartBurst(null), 800);
    }
    lastTapRef.current[key] = now;
  };

  const toggleCaption = (idx) => {
    setExpandedCaptions((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const openPostModal = (m) => {
    setActiveModal(m);
  };

  if (loading) {
    return (
      <section className="rpf-section">
        <div className="rpf-header">
          <div className="rpf-header-text">
            <h2 className="rpf-title">Recent Posts</h2>
            <p className="rpf-subtitle">See what companions are sharing</p>
          </div>
        </div>
        <div className="rpf-skeleton-list">
          {[1, 2].map((n) => (
            <div key={n} className="rpf-skeleton-card">
              <div className="rpf-skel rpf-skel-header" />
              <div className="rpf-skel rpf-skel-img" />
              <div className="rpf-skel rpf-skel-actions" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!moments.length) return null;

  const modalCompanion = activeModal
    ? {
        ...(activeModal.companion || {}),
        _id: activeModal.companionId,
        firstName: activeModal.name,
        photos: [photoOf(activeModal)].filter(Boolean),
        bio: activeModal.caption
      }
    : null;

  const modalPhotos = activeModal
    ? [photoOf(activeModal)].filter(Boolean)
    : [];

  return (
    <section className="rpf-section">
      <div className="rpf-header">
        <div className="rpf-header-text">
          <h2 className="rpf-title">
            Recent Posts
            <span className="rpf-live-badge">
              <span className="rpf-live-dot" />
              Live
            </span>
          </h2>
          <p className="rpf-subtitle">
            Latest updates from verified companions in your area
          </p>
        </div>
        <button
          type="button"
          className="rpf-see-all"
          onClick={() => navigate("/discover")}
        >
          See all <FiArrowRight size={14} />
        </button>
      </div>

      <div className="rpf-feed">
        {moments.map((m, idx) => {
          const data = getInteraction(m);
          const liked = data.likedByMe;
          const likesCount = data.likesCount ?? 0;
          const comments = data.comments || m.comments || [];
          const latestComment = comments[comments.length - 1];
          const captionLong = (m.caption || "").length > 100;

          return (
            <article
              key={`${m.companionId}-${m.photoUrl}-${idx}`}
              className="rpf-card"
            >
              {/* Post Header */}
              <div className="rpf-card-header">
                <button
                  type="button"
                  className="rpf-author"
                  onClick={() =>
                    navigate(`/companion/${m.companionId}`)
                  }
                >
                  <div className="rpf-avatar-ring">
                    <img
                      src={
                        m.avatar ||
                        m.photo ||
                        "/default-avatar.png"
                      }
                      alt={m.name}
                      className="rpf-avatar"
                    />
                    {m.isOnline && <span className="rpf-online" />}
                  </div>
                  <div className="rpf-author-info">
                    <div className="rpf-author-name">
                      {m.name}
                      {m.age && (
                        <span className="rpf-author-age">
                          , {m.age}
                        </span>
                      )}
                      <FiCheckCircle
                        size={13}
                        className="rpf-verified"
                      />
                    </div>
                    <div className="rpf-author-meta">
                      {m.location && (
                        <>
                          <FiMapPin size={11} />
                          <span>{m.location}</span>
                          <span className="rpf-dot">&middot;</span>
                        </>
                      )}
                      <span>{timeAgo(m.createdAt)}</span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  className="rpf-more-btn"
                  aria-label="More options"
                >
                  <FiMoreHorizontal size={18} />
                </button>
              </div>

              {/* Photo */}
              <div
                className="rpf-photo-wrap"
                onClick={() => handleDoubleTap(m, idx)}
              >
                <Media
                  mode="controls"
                  src={photoOf(m)}
                  alt={m.caption || `Post by ${m.name}`}
                  className="rpf-photo"
                  loading="lazy"
                />
                {heartBurst === idx && (
                  <div className="rpf-heart-burst">
                    <FiHeart
                      size={72}
                      fill="#fff"
                      stroke="none"
                    />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="rpf-actions">
                <div className="rpf-actions-left">
                  <button
                    type="button"
                    className={`rpf-action-btn ${liked ? "is-liked" : ""}`}
                    onClick={() => handleToggleLike(m)}
                    aria-label={liked ? "Unlike" : "Like"}
                  >
                    <FiHeart
                      size={22}
                      fill={liked ? "currentColor" : "none"}
                    />
                  </button>
                  <button
                    type="button"
                    className="rpf-action-btn"
                    onClick={() => openPostModal(m)}
                    aria-label="Comment"
                  >
                    <FiMessageCircle size={22} />
                  </button>
                  <button
                    type="button"
                    className="rpf-action-btn"
                    aria-label="Share"
                  >
                    <FiSend size={20} />
                  </button>
                </div>
                <button
                  type="button"
                  className="rpf-action-btn"
                  aria-label="Save"
                >
                  <FiBookmark size={22} />
                </button>
              </div>

              {/* Likes */}
              {likesCount > 0 && (
                <div className="rpf-likes">
                  <FiHeart
                    size={13}
                    fill="currentColor"
                    className="rpf-likes-icon"
                  />
                  <span>
                    <strong>{likesCount}</strong>{" "}
                    {likesCount === 1 ? "like" : "likes"}
                  </span>
                </div>
              )}

              {/* Caption */}
              {m.caption && (
                <div className="rpf-caption">
                  <strong
                    className="rpf-caption-name"
                    onClick={() =>
                      navigate(`/companion/${m.companionId}`)
                    }
                  >
                    {m.name}
                  </strong>{" "}
                  {captionLong && !expandedCaptions[idx] ? (
                    <>
                      {m.caption.slice(0, 100)}&hellip;{" "}
                      <button
                        type="button"
                        className="rpf-more-text"
                        onClick={() => toggleCaption(idx)}
                      >
                        more
                      </button>
                    </>
                  ) : (
                    m.caption
                  )}
                </div>
              )}

              {/* Comments Preview */}
              {comments.length > 0 && (
                <div className="rpf-comments-preview">
                  {comments.length > 1 && (
                    <button
                      type="button"
                      className="rpf-view-comments"
                      onClick={() => openPostModal(m)}
                    >
                      View all {comments.length} comments
                    </button>
                  )}
                  {latestComment && (
                    <div className="rpf-comment-line">
                      <strong>
                        {latestComment.userName || "User"}
                      </strong>
                      {latestComment.text}
                    </div>
                  )}
                </div>
              )}

              {/* Timestamp */}
              <div className="rpf-timestamp">
                {timeAgo(m.createdAt)}
              </div>
            </article>
          );
        })}
      </div>

      {/* Post Detail Modal */}
      <PostDetailModal
        show={Boolean(activeModal)}
        onClose={() => setActiveModal(null)}
        companion={modalCompanion}
        photos={modalPhotos}
        initialIdx={0}
        interactions={interactionsMap}
        onInteractionUpdate={handleInteractionUpdate}
        onShowToast={(msg, type) => toast.show?.(msg, type) || toast[type]?.(msg)}
      />
    </section>
  );
};

export default RecentPostsFeed;
