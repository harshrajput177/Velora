import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import {
  FiHeart,
  FiMessageCircle,
  FiShare2,
  FiX,
  FiChevronLeft,
  FiChevronRight,
  FiTrash2,
  FiCheckCircle,
  FiMapPin,
  FiCornerDownRight,
  FiUsers,
  FiArrowLeft
} from "react-icons/fi";
import confetti from "canvas-confetti";
import {
  togglePhotoLikeApi,
  addPhotoCommentApi,
  toggleCommentLikeApi,
  deletePhotoCommentApi
} from "../../services/apiService";
import { checkProfanity } from "../../utils/profanityFilter";
import { useAuth } from "../../context/AuthContext";
import "./PostDetailModal.css";
import Media from "../media/Media";

const QUICK_EMOJIS = ["❤️", "🙌", "🔥", "👏", "😍", "✨", "😊"];

export const formatRelativeTime = (ts) => {
  if (!ts) return "";
  const diffSec = Math.max(1, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d`;
  return `${Math.floor(diffSec / 604800)}w`;
};

const PostDetailModal = ({
  show,
  onClose,
  companion,
  photos = [],
  initialIdx = 0,
  interactions = {},
  onInteractionUpdate,
  onShowToast,
  isOwner = false,
  headerExtra = null
}) => {
  const navigate = useNavigate();
  const { user, profile, isAuthenticated } = useAuth();
  const [idx, setIdx] = useState(initialIdx);
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [showLikersModal, setShowLikersModal] = useState(false);

  const inputRef = useRef(null);
  const lastTapRef = useRef(0);
  const touchXRef = useRef(null);

  useEffect(() => {
    if (show) {
      setIdx(Math.min(Math.max(0, initialIdx), Math.max(0, photos.length - 1)));
      setReplyTo(null);
      setShowLikersModal(false);
    }
  }, [show, initialIdx, photos.length]);

  // Lock background page scroll while modal is open
  useEffect(() => {
    if (!show) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => {
      if (e.key === "Escape") {
        if (showLikersModal) setShowLikersModal(false);
        else onClose?.();
      } else if (e.key === "ArrowRight" && photos.length > 1) {
        setIdx((i) => (i + 1) % photos.length);
      } else if (e.key === "ArrowLeft" && photos.length > 1) {
        setIdx((i) => (i - 1 + photos.length) % photos.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [show, showLikersModal, photos.length, onClose]);

  if (!show || !companion || photos.length === 0) return null;

  const targetCompanionId = companion._id || companion.id || companion.companionId;
  const activePhotoUrl = photos[idx] || photos[0];
  const interaction = interactions[activePhotoUrl] || {
    likesCount: 0,
    likedByMe: false,
    likes: [],
    likedUsers: [],
    comments: []
  };

  const likesCount = interaction.likesCount || 0;
  const likedByMe = Boolean(interaction.likedByMe);
  const likedUsers = Array.isArray(interaction.likedUsers) ? interaction.likedUsers : [];
  const comments = Array.isArray(interaction.comments) ? interaction.comments : [];
  const myUserId = user?.id || user?._id ? String(user.id || user._id) : null;
  const myAvatar = profile?.photos?.[0] || user?.photos?.[0] || "";
  const myInitial = (profile?.firstName || user?.firstName || user?.username || "V").charAt(0).toUpperCase();

  const notify = (msg, type = "success") => {
    if (onShowToast) onShowToast(msg, type);
  };

  const triggerLike = async (onlyIfNotLiked = false) => {
    if (!isAuthenticated) {
      onClose?.();
      return navigate("/login");
    }
    if (onlyIfNotLiked && likedByMe) {
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 750);
      return;
    }
    try {
      const updated = await togglePhotoLikeApi(targetCompanionId, activePhotoUrl);
      if (updated) {
        onInteractionUpdate?.(updated);
        if (updated.likedByMe) {
          setHeartBurst(true);
          setTimeout(() => setHeartBurst(false), 750);
          try {
            confetti({ particleCount: 24, spread: 45, origin: { y: 0.65 } });
          } catch {}
        }
      }
    } catch (err) {
      notify(err?.response?.data?.message || "Could not update like.", "error");
    }
  };

  const handleMediaTap = () => {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      triggerLike(true);
    }
    lastTapRef.current = now;
  };

  const handlePostComment = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      onClose?.();
      return navigate("/login");
    }
    const trimmed = commentText.trim();
    if (!trimmed) return;

    const profanity = checkProfanity(trimmed);
    if (profanity.hasProfanity) {
      notify(profanity.message || "Please keep comments respectful.", "error");
      return;
    }

    setSubmitting(true);
    try {
      const res = await addPhotoCommentApi(targetCompanionId, activePhotoUrl, trimmed, replyTo);
      if (res?.interaction) {
        onInteractionUpdate?.(res.interaction);
      }
      setCommentText("");
      setReplyTo(null);
    } catch (err) {
      notify(err?.response?.data?.message || "Could not post comment.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCommentLike = async (commentId) => {
    if (!isAuthenticated) {
      onClose?.();
      return navigate("/login");
    }
    try {
      const updated = await toggleCommentLikeApi(targetCompanionId, commentId, activePhotoUrl);
      if (updated) onInteractionUpdate?.(updated);
    } catch (err) {
      notify(err?.response?.data?.message || "Could not like comment.", "error");
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!isAuthenticated) return;
    try {
      const updated = await deletePhotoCommentApi(targetCompanionId, commentId, activePhotoUrl);
      if (updated) {
        onInteractionUpdate?.(updated);
        notify("Comment removed");
      }
    } catch (err) {
      notify(err?.response?.data?.message || "Could not delete comment.", "error");
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/companion/${targetCompanionId}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${companion.firstName} on Velora`,
          text: `Check out ${companion.firstName}'s post on Velora`,
          url
        });
      } else {
        await navigator.clipboard.writeText(url);
        notify("Post link copied!");
      }
    } catch {
      /* user dismissed share */
    }
  };

  const firstLikerName = likedUsers[0]?.firstName || likedUsers[0]?.name;

  const renderCommentsList = () => (
    <>
      {companion.bio && (
        <div className="ig-comment-row ig-caption-row">
          <div className="ig-c-avatar">
            <img
              src={companion.photos?.[0] || companion.avatar || activePhotoUrl}
              alt={companion.firstName}
            />
          </div>
          <div className="ig-c-body">
            <p>
              <strong>{companion.firstName}</strong> {companion.bio}
            </p>
            <span className="ig-c-meta">Double-tap photo to like</span>
          </div>
        </div>
      )}

      {comments.length === 0 ? (
        <div className="ig-empty-comments">
          <FiMessageCircle size={26} />
          <strong>No comments yet</strong>
          <span>Be the first to comment on {companion.firstName}&apos;s post.</span>
        </div>
      ) : (
        comments.map((c) => {
          const canDelete = myUserId && (String(c.user) === myUserId || isOwner);
          return (
            <div key={c._id || `${c.user}-${c.createdAt}`} className="ig-comment-row">
              <div className="ig-c-avatar">
                {c.userPhoto ? (
                  <img src={c.userPhoto} alt={c.userName} />
                ) : (
                  <span>{(c.userName || "V").charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div className="ig-c-body">
                {c.replyTo?.userName && (
                  <span className="ig-reply-tag">
                    <FiCornerDownRight size={10} /> @{c.replyTo.userName}
                  </span>
                )}
                <p>
                  <strong>{c.userName}</strong> {c.text}
                </p>
                <div className="ig-c-actions">
                  <span className="ig-c-meta">{formatRelativeTime(c.createdAt)}</span>
                  {c.likesCount > 0 && (
                    <span className="ig-c-meta">
                      {c.likesCount} {c.likesCount === 1 ? "like" : "likes"}
                    </span>
                  )}
                  <button
                    type="button"
                    className="ig-c-btn"
                    onClick={() => {
                      if (!isAuthenticated) {
                        onClose?.();
                        return navigate("/login");
                      }
                      setReplyTo({ commentId: c._id, userName: c.userName });
                      inputRef.current?.focus();
                    }}
                  >
                    Reply
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      className="ig-c-btn ig-c-del"
                      onClick={() => handleDeleteComment(c._id)}
                      aria-label="Delete comment"
                    >
                      <FiTrash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                className={`ig-c-heart ${c.likedByMe ? "is-liked" : ""}`}
                onClick={() => handleToggleCommentLike(c._id)}
                aria-label={c.likedByMe ? "Unlike comment" : "Like comment"}
              >
                <FiHeart size={14} fill={c.likedByMe ? "currentColor" : "none"} />
              </button>
            </div>
          );
        })
      )}
    </>
  );

  const renderActionsAndLikes = () => (
    <div className="ig-actions-block">
      <div className="ig-action-row">
        <div className="ig-action-left">
          <button
            type="button"
            className={`ig-icon-btn ${likedByMe ? "is-liked" : ""}`}
            onClick={() => triggerLike(false)}
            aria-label={likedByMe ? "Unlike photo" : "Like photo"}
          >
            <FiHeart size={23} fill={likedByMe ? "currentColor" : "none"} />
          </button>
          <button
            type="button"
            className="ig-icon-btn"
            onClick={() => {
              if (!isAuthenticated) {
                onClose?.();
                return navigate("/login");
              }
              inputRef.current?.focus();
            }}
            aria-label="Comment"
          >
            <FiMessageCircle size={23} />
          </button>
          <button
            type="button"
            className="ig-icon-btn"
            onClick={handleShare}
            aria-label="Share post"
          >
            <FiShare2 size={21} />
          </button>
        </div>

        <span className="ig-counts-pill">
          {likesCount} {likesCount === 1 ? "like" : "likes"} • {comments.length}{" "}
          {comments.length === 1 ? "comment" : "comments"}
        </span>
      </div>

      <div className="ig-likes-row">
        {likesCount > 0 ? (
          <button
            type="button"
            className="ig-likes-trigger"
            onClick={() => setShowLikersModal(true)}
          >
            {likedUsers.length > 0 && (
              <span className="ig-liker-stack">
                {likedUsers.slice(0, 3).map((lu) => (
                  <span key={lu._id} className="ig-liker-dot">
                    {lu.photo ? (
                      <img src={lu.photo} alt={lu.firstName} />
                    ) : (
                      (lu.firstName || "U").charAt(0).toUpperCase()
                    )}
                  </span>
                ))}
              </span>
            )}
            <span>
              {firstLikerName && likesCount > 1
                ? `Liked by ${firstLikerName} and ${likesCount - 1} ${likesCount - 1 === 1 ? "other" : "others"}`
                : firstLikerName
                ? `Liked by ${firstLikerName}`
                : `${likesCount} ${likesCount === 1 ? "like" : "likes"}`}
            </span>
          </button>
        ) : (
          <span className="ig-first-like">Be the first to like this post</span>
        )}
      </div>
    </div>
  );

  const renderComposer = () => (
    <div className="ig-composer-wrap">
      <div className="ig-emoji-bar">
        {QUICK_EMOJIS.map((em) => (
          <button
            key={em}
            type="button"
            className="ig-emoji-btn"
            onClick={() => {
              if (!isAuthenticated) {
                onClose?.();
                return navigate("/login");
              }
              setCommentText((prev) => (prev ? `${prev} ${em}` : em));
              inputRef.current?.focus();
            }}
          >
            {em}
          </button>
        ))}
      </div>

      {replyTo && (
        <div className="ig-reply-banner">
          <span>
            Replying to <strong>@{replyTo.userName}</strong>
          </span>
          <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
            <FiX size={14} />
          </button>
        </div>
      )}

      <form className="ig-composer" onSubmit={handlePostComment}>
        <div className="ig-my-avatar">
          {myAvatar ? <img src={myAvatar} alt="You" /> : <span>{myInitial}</span>}
        </div>
        <input
          ref={inputRef}
          type="text"
          className="ig-input"
          placeholder={
            isAuthenticated
              ? `Add a comment for ${companion.firstName}...`
              : "Sign in to like or comment..."
          }
          value={commentText}
          maxLength={500}
          onFocus={() => {
            if (!isAuthenticated) {
              onClose?.();
              navigate("/login");
            }
          }}
          onChange={(e) => setCommentText(e.target.value)}
        />
        <button
          type="submit"
          className="ig-post-submit"
          disabled={submitting || !commentText.trim()}
        >
          {submitting ? "..." : "Post"}
        </button>
      </form>
    </div>
  );

  return (
    <div className="ig-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="ig-modal-shell" onClick={(e) => e.stopPropagation()}>
        {/* Mobile Top Navigation Header (authentic IG style) */}
        <header className="ig-mobile-header">
          <button type="button" className="ig-back-btn" onClick={onClose} aria-label="Back">
            <FiArrowLeft size={21} />
          </button>
          <div
            className="ig-author"
            onClick={() => {
              onClose?.();
              navigate(`/companion/${targetCompanionId}`);
            }}
          >
            <div className="ig-avatar-ring">
              <img
                src={companion.photos?.[0] || companion.avatar || activePhotoUrl}
                alt={companion.firstName}
              />
            </div>
            <div>
              <div className="ig-author-name">
                <span>{companion.firstName}</span>
                {companion.idProofVerified && <FiCheckCircle size={13} className="ig-verified" />}
              </div>
              <span className="ig-author-loc">
                <FiMapPin size={10} /> {companion.area || companion.city || "India"}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="ig-profile-pill"
            onClick={() => {
              onClose?.();
              navigate(`/companion/${targetCompanionId}`);
            }}
          >
            Profile
          </button>
          {headerExtra}
        </header>

        {/* Scrollable Body on Mobile / 2-Column Grid on Desktop */}
        <div className="ig-modal-body">
          {/* Photo Stage */}
          <div
            className="ig-media-stage"
            onClick={handleMediaTap}
            onDoubleClick={() => triggerLike(true)}
            onTouchStart={(e) => {
              touchXRef.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchXRef.current === null || photos.length <= 1) return;
              const dx = e.changedTouches[0].clientX - touchXRef.current;
              touchXRef.current = null;
              if (dx < -45) setIdx((i) => (i + 1) % photos.length);
              if (dx > 45) setIdx((i) => (i - 1 + photos.length) % photos.length);
            }}
          >
            <Media mode="full" src={activePhotoUrl} alt={`${companion.firstName} post`} className="ig-media-img" />

            {heartBurst && (
              <div className="ig-heart-burst" aria-hidden="true">
                <FiHeart size={86} fill="currentColor" />
              </div>
            )}

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  className="ig-nav ig-nav-prev"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIdx((i) => (i - 1 + photos.length) % photos.length);
                  }}
                  aria-label="Previous post"
                >
                  <FiChevronLeft size={20} />
                </button>
                <button
                  type="button"
                  className="ig-nav ig-nav-next"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIdx((i) => (i + 1) % photos.length);
                  }}
                  aria-label="Next post"
                >
                  <FiChevronRight size={20} />
                </button>
                <span className="ig-counter">
                  {idx + 1} / {photos.length}
                </span>
                <div className="ig-dots" aria-hidden="true">
                  {photos.map((_, i) => (
                    <span key={i} className={i === idx ? "is-active" : ""} />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Mobile Inline Actions + Caption + Comments inside scroll */}
          <div className="ig-mobile-feed-section">
            {renderActionsAndLikes()}
            <div className="ig-mobile-comments-block">
              {renderCommentsList()}
            </div>
          </div>

          {/* Desktop Right Social Pane */}
          <div className="ig-desktop-social-pane">
            <div className="ig-desktop-header">
              <div
                className="ig-author"
                onClick={() => {
                  onClose?.();
                  navigate(`/companion/${targetCompanionId}`);
                }}
              >
                <div className="ig-avatar-ring">
                  <img
                    src={companion.photos?.[0] || companion.avatar || activePhotoUrl}
                    alt={companion.firstName}
                  />
                </div>
                <div>
                  <div className="ig-author-name">
                    <span>{companion.firstName}</span>
                    {companion.idProofVerified && <FiCheckCircle size={13} className="ig-verified" />}
                  </div>
                  <span className="ig-author-loc">
                    <FiMapPin size={11} /> {companion.area || companion.city || "India"}
                  </span>
                </div>
              </div>
              <div className="ig-head-right">
                <button
                  type="button"
                  className="ig-profile-pill"
                  onClick={() => {
                    onClose?.();
                    navigate(`/companion/${targetCompanionId}`);
                  }}
                >
                  Profile
                </button>
                {headerExtra}
                <button type="button" className="ig-close-btn" onClick={onClose} aria-label="Close">
                  <FiX size={20} />
                </button>
              </div>
            </div>

            <div className="ig-desktop-comments-scroll">{renderCommentsList()}</div>

            <div className="ig-desktop-footer">
              {renderActionsAndLikes()}
              {renderComposer()}
            </div>
          </div>
        </div>

        {/* Mobile Pinned Bottom Composer */}
        <div className="ig-mobile-composer-dock">{renderComposer()}</div>

        {/* Likes List Overlay */}
        {showLikersModal && (
          <div className="ig-likers-backdrop" onClick={() => setShowLikersModal(false)}>
            <div className="ig-likers-card" onClick={(e) => e.stopPropagation()}>
              <div className="ig-likers-head">
                <span>
                  <FiUsers size={15} /> Likes ({likesCount})
                </span>
                <button
                  type="button"
                  className="ig-close-btn"
                  onClick={() => setShowLikersModal(false)}
                >
                  <FiX size={18} />
                </button>
              </div>
              <div className="ig-likers-list">
                {likedUsers.length > 0 ? (
                  likedUsers.map((lu) => (
                    <div key={lu._id} className="ig-liker-row">
                      <div className="ig-c-avatar">
                        {lu.photo ? (
                          <img src={lu.photo} alt={lu.name} />
                        ) : (
                          <span>{(lu.name || "V").charAt(0).toUpperCase()}</span>
                        )}
                      </div>
                      <span className="ig-liker-name">{lu.name}</span>
                      <FiHeart size={14} className="ig-liker-heart" fill="currentColor" />
                    </div>
                  ))
                ) : (
                  <p className="ig-likers-empty">
                    {likesCount} {likesCount === 1 ? "person" : "people"} liked this post.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PostDetailModal;
