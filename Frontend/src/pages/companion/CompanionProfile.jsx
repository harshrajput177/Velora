import "./CompanionProfile.css";
import Media from "../../components/media/Media";
import ProfileActionsMenu from "../../components/social/ProfileActionsMenu";
import { firstPhoto } from "../../utils/media";
import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  FiArrowLeft,
  FiCheckCircle,
  FiCheck,
  FiMapPin,
  FiStar,
  FiShield,
  FiHeart,
  FiZap,
  FiMessageCircle,
  FiUpload,
  FiImage,
  FiTrash2,
  FiPlus,
  FiShare2,
  FiX,
  FiMaximize2,
  FiLink,
  FiChevronLeft,
  FiChevronRight,
  FiUser,
  FiAlertCircle,
  FiSend,
  FiGrid,
  FiList,
  FiAward
} from "react-icons/fi";
import {
  fetchCompanionById,
  addCompanionPhotoApi,
  deleteCompanionPhotoApi,
  fetchPhotoInteractionsApi,
  togglePhotoLikeApi,
  addPhotoCommentApi,
  toggleCommentLikeApi,
  deletePhotoCommentApi,
  openConversationApi,
  normalizeCompanion,
  fetchSubscriptionApi
} from "../../services/apiService";
import { uploadImageToCloudinary } from "../../services/uploadService";
import { calculateCompatibility } from "../../utils/compatibility";
import { checkProfanity } from "../../utils/profanityFilter";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";

import CompanionBookingModal from "../../components/companion/CompanionBookingModal";
import SubscriptionModal from "../../components/subscription/SubscriptionModal";
import ConnectButton, { ConnectCount } from "../../components/connect/ConnectButton";
<<<<<<< HEAD
=======
import { useConnection } from "../../utils/connections";
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
import PostDetailModal from "../../components/social/PostDetailModal";
import { personalizeInteraction } from "../../utils/photoInteraction";
import { PLACEHOLDER_AVATAR, initialsAvatar } from "../../utils/avatar";

const FALLBACK_PHOTO =
  PLACEHOLDER_AVATAR;

/** Connect count + button under the photos. Hidden for profiles that can't take requests. */
const ConnectRow = ({ targetId, name, isOwner, className = "" }) => {
  const conn = useConnection(targetId);
  if (conn.loading || conn.error || (!conn.connectable && !conn.count)) return null;
  return (
    <div className={`cp-card cp-connect-row ${className}`}>
      <ConnectCount targetId={targetId} />
      {isOwner ? (
        <span className="cp-connect-note">Only the number is public</span>
      ) : (
        <ConnectButton targetId={targetId} name={name} size="sm" />
      )}
    </div>
  );
};

const CompanionProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { socket } = useSocket() || {};

  const [companion, setCompanion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  // Booking modal
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);

  // Upload sheet (owner only)
  const [sheet, setSheet] = useState(null); // null | "photo"
  const [source, setSource] = useState("file"); // file | url
  const [urlInput, setUrlInput] = useState("");

  // Feedback
  const [confirmBox, setConfirmBox] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  // Mobile: bio expand + swipe gestures
  const [bioOpen, setBioOpen] = useState(false);
  const touchX = useRef(null);

  // Instagram-style photo likes & comments
  const [photoInteractions, setPhotoInteractions] = useState({});
  const [commentText, setCommentText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);
  const [heroHeartBurst, setHeroHeartBurst] = useState(false);
  const [postsView, setPostsView] = useState("grid"); // "grid" | "feed"
  const [feedDrafts, setFeedDrafts] = useState({});
  const commentInputRef = useRef(null);
  const lastHeroTapRef = useRef(0);

  const compat = useMemo(() => calculateCompatibility(companion), [companion]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchCompanionById(id)
      .then((data) => {
        if (active && data) setCompanion(data);
      })
      .catch(() => {
        if (active) setCompanion(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!companion?._id && !id) return undefined;
    let active = true;
    fetchPhotoInteractionsApi(companion?._id || id)
      .then((list) => {
        if (!active) return;
        const map = {};
        (list || []).forEach((item) => {
          if (item?.photoUrl) map[item.photoUrl] = item;
        });
        setPhotoInteractions(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [companion?._id, id]);

  useEffect(() => {
    if (!socket || !companion) return undefined;
    const handleUpdated = (updated) => {
      const norm = normalizeCompanion(updated);
      if (norm && (norm._id === companion._id || norm.customId === companion.customId)) {
        setCompanion(norm);
      }
    };
    const handlePhotoUpdated = (data) => {
      if (!data?.photoUrl) return;
      if (data.companionId !== companion._id && data.companionId !== companion.id) return;
      const uid = user?.id || user?._id ? String(user.id || user._id) : null;
      const mine = personalizeInteraction(data, uid);
      setPhotoInteractions((prev) => ({
        ...prev,
        [data.photoUrl]: {
          photoUrl: data.photoUrl,
          likesCount: mine.likesCount,
          likedByMe: mine.likedByMe,
          likes: mine.likes,
          likedUsers: Array.isArray(data.likedUsers) ? data.likedUsers : prev[data.photoUrl]?.likedUsers || [],
          comments: Array.isArray(mine.comments) ? mine.comments : [],
        },
      }));
    };
    socket.on("companion:updated", handleUpdated);
    socket.on("photo:updated", handlePhotoUpdated);
    return () => {
      socket.off("companion:updated", handleUpdated);
      socket.off("photo:updated", handlePhotoUpdated);
    };
  }, [socket, companion?._id, companion?.customId, user?.id, user?._id]);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const photos =
    companion?.photos && companion.photos.length > 0
      ? companion.photos
      : [initialsAvatar(companion?.firstName) || FALLBACK_PHOTO];
  const ownerKey = companion ? companion.userId || companion.id : null;

  const isOwner = Boolean(
    user &&
      companion &&
      (user.id === companion.userId ||
        user.id === companion.id ||
        (user.email &&
          companion.email &&
          user.email.toLowerCase() === companion.email.toLowerCase()))
  );

  /* ---------- helpers ---------- */
  const showToast = (message, type = "success") => {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };

  const requireLogin = (fn) => () => {
    if (!isAuthenticated) return navigate("/login");
    fn();
  };

  const activePhotoUrl = photos[activePhotoIdx] || photos[0];
  const activeInteraction = photoInteractions[activePhotoUrl] || {
    likesCount: 0,
    likedByMe: false,
    likedUsers: [],
    comments: [],
  };
  const activeLikesCount = activeInteraction.likesCount || 0;
  const activeLikedByMe = Boolean(activeInteraction.likedByMe);
  const activeLikedUsers = Array.isArray(activeInteraction.likedUsers)
    ? activeInteraction.likedUsers
    : [];
  const activeComments = Array.isArray(activeInteraction.comments)
    ? activeInteraction.comments
    : [];
  const myUserId = user?.id || user?._id ? String(user.id || user._id) : null;

  const handleInteractionUpdate = (updated) => {
    if (!updated?.photoUrl) return;
    setPhotoInteractions((prev) => ({
      ...prev,
      [updated.photoUrl]: updated,
    }));
  };

  const handleTogglePhotoLike = async (targetUrl = activePhotoUrl, onlyIfNotLiked = false) => {
    if (!isAuthenticated) return navigate("/login");
    if (!companion?._id || !targetUrl) return;
    const curLiked = Boolean(photoInteractions[targetUrl]?.likedByMe);
    if (onlyIfNotLiked && curLiked) {
      setHeroHeartBurst(true);
      setTimeout(() => setHeroHeartBurst(false), 750);
      return;
    }
    try {
      const updated = await togglePhotoLikeApi(companion._id, targetUrl);
      if (updated) {
        handleInteractionUpdate(updated);
        if (updated.likedByMe) {
          setHeroHeartBurst(true);
          setTimeout(() => setHeroHeartBurst(false), 750);
        }
      }
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not update like.", "error");
    }
  };

  const handleAddPhotoComment = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) return navigate("/login");
    const trimmed = commentText.trim();
    if (!trimmed || !companion?._id || !activePhotoUrl) return;

    const profanity = checkProfanity(trimmed);
    if (profanity.hasProfanity) {
      showToast(profanity.message || "Please keep comments respectful.", "error");
      return;
    }

    setSubmittingComment(true);
    try {
      const res = await addPhotoCommentApi(companion._id, activePhotoUrl, trimmed, replyTo);
      if (res?.interaction) {
        handleInteractionUpdate(res.interaction);
      }
      setCommentText("");
      setReplyTo(null);
      setShowAllComments(true);
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not post comment.", "error");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleToggleCommentLike = async (commentId) => {
    if (!isAuthenticated) return navigate("/login");
    if (!companion?._id || !activePhotoUrl) return;
    try {
      const updated = await toggleCommentLikeApi(companion._id, commentId, activePhotoUrl);
      if (updated) handleInteractionUpdate(updated);
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not like comment.", "error");
    }
  };

  const handleDeleteComment = async (commentId) => {
    if (!isAuthenticated || !companion?._id || !activePhotoUrl) return;
    try {
      const updated = await deletePhotoCommentApi(companion._id, commentId, activePhotoUrl);
      if (updated) {
        handleInteractionUpdate(updated);
        showToast("Comment removed");
      }
    } catch (err) {
      showToast(err?.response?.data?.message || "Could not delete comment.", "error");
    }
  };

  const formatCommentTime = (ts) => {
    if (!ts) return "";
    const diffSec = Math.max(1, Math.floor((Date.now() - new Date(ts).getTime()) / 1000));
    if (diffSec < 60) return "just now";
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
    return `${Math.floor(diffSec / 86400)}d`;
  };

  const closeSheet = () => {
    setSheet(null);
    setUrlInput("");
    setSource("file");
  };

  const openSheet = (kind = "photo") => {
    setSource("file");
    setUrlInput("");
    setSheet(kind);
  };

  /* ---------- actions ---------- */
  const handleShare = async () => {
    const shareData = {
      title: `Meet ${companion.firstName} on Velora`,
      url: window.location.href
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (e) {
        /* user cancelled */
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast("Profile link copied");
      } catch (e) {
        showToast("Could not copy the link", "error");
      }
    }
  };

  const handleOpenChat = async () => {
    if (!isAuthenticated) return navigate("/login");
    try {
      const convo = await openConversationApi(companion._id || companion.id);
      navigate(`/messages?convo=${convo._id}`);
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || "";
      if (msg.toLowerCase().includes("premium") || err?.response?.status === 403) {
        showToast("Premium membership required to message companions.", "error");
        setShowSubModal(true);
      } else {
        showToast(msg || "Could not open chat", "error");
      }
    }
  };

  const addPhoto = async (value) => {
    try {
      const data = await addCompanionPhotoApi(companion._id || companion.id, value);
      if (data?.companion) {
        setCompanion(normalizeCompanion(data.companion));
      } else if (data?.photos) {
        setCompanion((prev) => ({ ...prev, photos: data.photos }));
      }
      setActivePhotoIdx((data?.photos?.length || 1) - 1);
      closeSheet();
      showToast("Photo added to database");
    } catch (err) {
      showToast(err.message || "Failed to add photo", "error");
    }
  };

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadImageToCloudinary(file, "companions");
      await addPhoto(uploaded.url);
    } catch (err) {
      showToast(err.message || "Upload failed", "error");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  const handleUrlSubmit = (e) => {
    e.preventDefault();
    const value = urlInput.trim();
    if (!value) return;
    addPhoto(value);
  };

  const handleDeletePhoto = (idx) => {
    if (photos.length <= 1) {
      showToast("At least one profile photo is required", "error");
      return;
    }
    setConfirmBox({
      title: "Delete this photo?",
      message: "It will be removed from your public profile.",
      onConfirm: async () => {
        try {
          const data = await deleteCompanionPhotoApi(companion._id || companion.id, idx);
          if (data?.companion) {
            setCompanion(normalizeCompanion(data.companion));
          } else if (data?.photos) {
            setCompanion((prev) => ({ ...prev, photos: data.photos }));
          }
          setActivePhotoIdx(0);
          showToast("Photo deleted");
        } catch (err) {
          showToast(err.message || "Could not delete photo", "error");
        }
      }
    });
  };

  /* ---------- lightbox ---------- */
  const lbNext = useCallback(
    () => setLightboxIdx((i) => (i === null ? i : (i + 1) % photos.length)),
    [photos.length]
  );
  const lbPrev = useCallback(
    () =>
      setLightboxIdx((i) =>
        i === null ? i : (i - 1 + photos.length) % photos.length
      ),
    [photos.length]
  );

  /* ---------- swipe (mobile) ---------- */
  const heroNext = () => setActivePhotoIdx((i) => (i + 1) % photos.length);
  const heroPrev = () => setActivePhotoIdx((i) => (i - 1 + photos.length) % photos.length);
  const swipeHandlers = (onNext, onPrev) => ({
    onTouchStart: (e) => {
      touchX.current = e.touches[0].clientX;
    },
    onTouchEnd: (e) => {
      if (touchX.current === null || photos.length < 2) return;
      const dx = e.changedTouches[0].clientX - touchX.current;
      touchX.current = null;
      if (Math.abs(dx) > 45) (dx < 0 ? onNext : onPrev)();
    }
  });

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") setLightboxIdx(null);
      if (e.key === "ArrowRight") lbNext();
      if (e.key === "ArrowLeft") lbPrev();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [lightboxIdx, lbNext, lbPrev]);

  /* ---------- loading / not found ---------- */
  if (loading) {
    return (
      <div className="cp-root">
        <div className="cp-card cp-notfound">
          <div className="spinner-border text-danger" role="status" />
          <p className="mt-2">Loading live companion profile...</p>
        </div>
      </div>
    );
  }

  if (!companion) {
    return (
      <div className="cp-root">
        <div className="cp-card cp-notfound">
          <span className="cp-empty-icon">
            <FiUser size={26} />
          </span>
          <h2>Profile not found</h2>
          <p>This companion does not exist or the profile has been updated.</p>
          <Link to="/discover" className="cp-btn cp-btn-primary">
            Browse companions
          </Link>
        </div>
      </div>
    );
  }

  const isFemale = companion.gender === "FEMALE";
  const dp = firstPhoto(photos, photos[0]);
  const rate = companion.hourlyRate || 599;
  const rating = companion.rating || 4.9;
  const reviews = companion.reviewCount || 28;
  const cityLabel = `${companion.area ? `${companion.area}, ` : ""}${companion.city || "Delhi NCR"}`;
  const bioText = (companion.bio || "").trim();
  const connectTargetId = String(companion.user?._id || companion.user || companion._id || companion.id);

  // one clean list: interests + activities, without repeats
  const aboutTags = [...(companion.interests || []), ...(companion.companionActivities || [])]
    .map((t) => String(t || "").trim())
    .filter(Boolean)
    .filter((t, i, all) => all.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i)
    .slice(0, 12);

  /* ---------- render ---------- */
  return (
    <div className="cp-root">
      {/* ===== Top bar ===== */}
      <div className="cp-topbar">
        <button type="button" className="cp-btn cp-btn-ghost" onClick={() => navigate(-1)}>
          <FiArrowLeft size={16} /> <span className="cp-back-label">Back</span>
        </button>

        <div className="cp-topbar-right">
          {isOwner && (
            <span className="cp-chip cp-chip-blue">
              <FiUser size={13} /> Owner view
            </span>
          )}
          <button
            type="button"
            className="cp-btn cp-btn-ghost cp-btn-icon-sm"
            onClick={handleShare}
            aria-label="Share profile"
          >
            <FiShare2 size={17} /> <span className="cp-btn-label">Share</span>
          </button>
          {!isOwner && (
            <ProfileActionsMenu
              targetId={String(companion.user?._id || companion.user || companion._id || companion.id)}
              name={companion.firstName || "this profile"}
              onChanged={(action) => {
                if (action === "blocked") navigate("/explore");
              }}
            />
          )}
        </div>
      </div>

      <div className="cp-layout">
        {/* ================= LEFT: media ================= */}
        <div className="cp-left">
          {/* Hero photo */}
          <div className="cp-card cp-hero" {...swipeHandlers(heroNext, heroPrev)}>
            <Media
              mode="play"
              src={photos[activePhotoIdx]}
              alt={companion.firstName}
              className="cp-hero-img"
              onClick={() => {
                const now = Date.now();
                if (now - lastHeroTapRef.current < 280) {
                  handleTogglePhotoLike(photos[activePhotoIdx], true);
                }
                lastHeroTapRef.current = now;
              }}
              onDoubleClick={() => handleTogglePhotoLike(photos[activePhotoIdx], true)}
            />
            {heroHeartBurst && (
              <div className="cp-hero-heart-burst" aria-hidden="true">
                <FiHeart size={82} fill="currentColor" />
              </div>
            )}
            <span className="cp-hero-shade" />

            <div className="cp-hero-tl">
              <span className="cp-chip cp-chip-solid">
                {isFemale ? <FiHeart size={13} /> : <FiUser size={13} />}
                Verified Companion
              </span>
              {companion.isPremium && (
                <span className="cp-chip cp-chip-pro">
                  <FiAward size={13} /> PRO
                </span>
              )}
              {companion.availableNow && (
                <span className="cp-chip cp-chip-live">
                  <span className="cp-dot" /> Available now
                </span>
              )}
            </div>

            <div className="cp-hero-tr">
              <span className="cp-chip cp-chip-glass">
                <FiCheckCircle size={13} /> 18+ ID verified
              </span>
            </div>

            {photos.length > 1 && (
              <>
                <button
                  type="button"
                  className="cp-hero-arrow cp-hero-arrow-l"
                  onClick={() =>
                    setActivePhotoIdx((i) => (i - 1 + photos.length) % photos.length)
                  }
                  aria-label="Previous photo"
                >
                  <FiChevronLeft size={22} />
                </button>
                <button
                  type="button"
                  className="cp-hero-arrow cp-hero-arrow-r"
                  onClick={() => setActivePhotoIdx((i) => (i + 1) % photos.length)}
                  aria-label="Next photo"
                >
                  <FiChevronRight size={22} />
                </button>
              </>
            )}

            {photos.length > 1 && (
              <div className="cp-dots" aria-hidden="true">
                {photos.map((_, i) => (
                  <span key={i} className={i === activePhotoIdx ? "is-active" : ""} />
                ))}
              </div>
            )}

            <div className="cp-hero-bottom">
              <div className="cp-hero-caption">
                <strong>
                  {companion.firstName}, {companion.age}
                </strong>
                <div className="cp-hero-meta">
                  <span>
                    <FiMapPin size={13} /> {cityLabel}
                  </span>
                  <span className="cp-hero-rating">
                    <FiStar size={13} /> {rating} ({reviews})
                  </span>
                </div>
              </div>
              <div className="cp-hero-actions">
                <button
                  type="button"
                  className="cp-glass-btn"
                  onClick={() => setLightboxIdx(activePhotoIdx)}
                >
                  <FiMaximize2 size={15} /> <span className="cp-count-text">{activePhotoIdx + 1} / {photos.length}</span>
                </button>
                {isOwner && photos.length > 1 && (
                  <button
                    type="button"
                    className="cp-glass-btn cp-glass-icon"
                    onClick={() => handleDeletePhoto(activePhotoIdx)}
                    aria-label="Delete this photo"
                  >
                    <FiTrash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Thumbnails */}
          {photos.length > 1 && (
            <div className="cp-thumbs">
              {photos.map((p, idx) => (
                <button
                  key={p + idx}
                  type="button"
                  className={`cp-thumb ${idx === activePhotoIdx ? "is-active" : ""}`}
                  onClick={() => setActivePhotoIdx(idx)}
                  aria-label={`Show photo ${idx + 1}`}
                >
                  <Media src={p} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          )}

<<<<<<< HEAD
          {/* Mobile: connects + actions under the photo */}
          <div className="cp-social-mobile">
            <p className="cp-social-meta">
              <ConnectCount targetId={connectTargetId} hideWhenUnavailable />
              <span>
                <strong>{reviews}</strong> reviews
              </span>
              {companion.distanceKm ? (
                <span>
                  <strong>{companion.distanceKm} km</strong> away
                </span>
              ) : null}
            </p>
            {!isOwner && (
              <div className="cp-social-actions">
                <ConnectButton targetId={connectTargetId} name={companion.firstName || "them"} block />
                <button type="button" className="cp-msg-btn" onClick={requireLogin(handleOpenChat)}>
                  <FiMessageCircle size={16} /> Message
                </button>
              </div>
            )}
          </div>
=======
          {/* Connects: only the count is public, never the list */}
          <ConnectRow
            targetId={String(companion.user?._id || companion.user || companion._id || companion.id)}
            name={companion.firstName || "them"}
            isOwner={isOwner}
            className="d-lg-none"
          />
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07

          {/* Quick stats */}
          <div className="cp-card cp-stats">
            <div className="cp-stat">
              <strong>
                <FiStar size={15} /> {rating}
              </strong>
              <span>Rating</span>
            </div>
            <div className="cp-stat">
              <strong>{reviews}</strong>
              <span>Reviews</span>
            </div>
            <div className="cp-stat">
              <strong>{companion.distanceKm ? `${companion.distanceKm} km` : "Nearby"}</strong>
              <span>Distance</span>
            </div>
            <div className="cp-stat">
              <strong>₹{rate}</strong>
              <span>Per hour</span>
            </div>
          </div>

<<<<<<< HEAD
          {/* About */}
          {(companion.occupation || bioText || aboutTags.length > 0) && (
            <section className="cp-card cp-pad cp-about-card">
              <h2 className="cp-h2">About</h2>
              {companion.occupation && <p className="cp-about-job">{companion.occupation}</p>}
              {bioText && (
                <>
                  <p className={`cp-bio ${!bioOpen && bioText.length > 220 ? "is-clamped" : ""}`}>{bioText}</p>
                  {bioText.length > 220 && (
                    <button type="button" className="cp-readmore" onClick={() => setBioOpen((o) => !o)}>
                      {bioOpen ? "Show less" : "Read more"}
                    </button>
                  )}
                </>
              )}
              {aboutTags.length > 0 && (
                <ul className="cp-about-tags" aria-label="Interests">
                  {aboutTags.map((t) => (
                    <li key={t}>{t}</li>
=======
          {/* About & Interests Card */}
          <section className="cp-card cp-pad cp-about-card">
            <h2 className="cp-h2">
              <FiUser size={18} className="cp-rose" /> About {companion.firstName}
            </h2>
            {companion.occupation && (
              <p className="cp-job">
                <FiBriefcase size={14} /> {companion.occupation}
              </p>
            )}
            <p className={`cp-bio ${!bioOpen && bioText.length > 150 ? "is-clamped" : ""}`}>
              {bioText}
            </p>
            {bioText.length > 150 && (
              <button type="button" className="cp-readmore" onClick={() => setBioOpen((o) => !o)}>
                {bioOpen ? "Show less" : "Read more"}
              </button>
            )}

            {companion.interests && companion.interests.length > 0 && (
              <>
                <h3 className="cp-h3">Interests &amp; Passions</h3>
                <div className="cp-tags">
                  {companion.interests.map((item, i) => (
                    <span key={i} className="cp-tag">
                      {item}
                    </span>
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Compatibility Card */}
          <section className="cp-card cp-pad cp-compat-section">
            <div className="cp-compat-top">
              <div className="cp-ring" style={{ "--p": compat.score }}>
                <div className="cp-ring-inner">
                  <strong>{compat.score}%</strong>
                  <small>match</small>
                </div>
              </div>
              <div>
                <h3 className="cp-compat-title">
                  <FiHeart size={16} /> Compatibility Match
                </h3>
                <p className="cp-compat-desc">{compat.highlightReason}</p>
              </div>
            </div>

            <div className="cp-compat-meters">
              {[
                ["Vibe & lifestyle", Math.round(((compat.breakdown.vibeMatch || 0) / 40) * 100)],
                ["Interests", Math.round(((compat.breakdown.interestMatch || 0) / 40) * 100)],
                ["Availability", Math.round(((compat.breakdown.availabilityMatch || 0) / 20) * 100)]
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="cp-meter-head">
                    <span>{label}</span>
                    <span>{value}%</span>
                  </div>
                  <div className="cp-meter-bar-track">
                    <div className="cp-meter-bar-fill" style={{ width: `${value}%` }} />
                  </div>
                </div>
              ))}
            </div>

            {compat.commonInterests && compat.commonInterests.length > 0 && (
              <div className="cp-compat-shared">
                <small>Shared interests you both enjoy</small>
                <div className="cp-tags">
                  {compat.commonInterests.map((item, i) => (
                    <span key={i} className="cp-tag cp-tag-outline">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Instagram-style Posts Section (replaces old Photo gallery) */}
          <section className="cp-card cp-posts-section" aria-label="User posts">
            <div className="cp-ig-tabs-bar">
              <div className="cp-ig-tabs-left">
                <FiGrid size={17} className="cp-rose" />
                <span className="cp-ig-tab-heading">Posts</span>
                <span className="cp-posts-count">{photos.length}</span>
              </div>

              <div className="cp-ig-tabs-right">
                <div className="cp-ig-view-switch" role="tablist" aria-label="Posts view mode">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={postsView === "grid"}
                    className={`cp-ig-switch-btn ${postsView === "grid" ? "is-active" : ""}`}
                    onClick={() => setPostsView("grid")}
                    title="Instagram Grid View"
                  >
                    <FiGrid size={15} />
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={postsView === "feed"}
                    className={`cp-ig-switch-btn ${postsView === "feed" ? "is-active" : ""}`}
                    onClick={() => setPostsView("feed")}
                    title="Instagram Feed View"
                  >
                    <FiList size={15} />
                  </button>
                </div>

                {isOwner && (
                  <button
                    type="button"
                    className="cp-btn cp-btn-ghost cp-btn-sm-add"
                    onClick={() => openSheet("photo")}
                  >
                    <FiPlus size={15} /> Add post
                  </button>
                )}
              </div>
            </div>

            {postsView === "grid" ? (
              <div className="cp-ig-grid">
                {photos.map((photoUrl, idx) => {
                  const stats = photoInteractions[photoUrl] || { likesCount: 0, likedByMe: false, comments: [] };
                  const cLen = Array.isArray(stats.comments) ? stats.comments.length : 0;
                  return (
                    <button
                      key={photoUrl + idx}
                      type="button"
                      className="cp-ig-tile"
                      onClick={() => {
                        setActivePhotoIdx(idx);
                        setLightboxIdx(idx);
                      }}
                      aria-label={`Open ${companion.firstName}'s post ${idx + 1}`}
                    >
                      <Media src={photoUrl} alt={`${companion.firstName} post ${idx + 1}`} loading="lazy" />
                      <div className="cp-ig-tile-overlay">
                        <span className={stats.likedByMe ? "is-liked" : ""}>
                          <FiHeart size={15} fill={stats.likedByMe ? "currentColor" : "none"} /> {stats.likesCount || 0}
                        </span>
                        <span>
                          <FiMessageCircle size={15} fill="currentColor" /> {cLen}
                        </span>
                      </div>
                      <div className="cp-ig-tile-corner">
                        <span className={stats.likedByMe ? "is-liked" : ""}>
                          <FiHeart size={11} fill={stats.likedByMe ? "currentColor" : "none"} /> {stats.likesCount || 0}
                        </span>
                        <span>
                          <FiMessageCircle size={11} /> {cLen}
                        </span>
                      </div>
                    </button>
                  );
                })}
                {isOwner && (
                  <button
                    type="button"
                    className="cp-ig-tile cp-ig-tile-add"
                    onClick={() => openSheet("photo")}
                  >
                    <span className="cp-add-circle">
                      <FiPlus size={20} />
                    </span>
                    <span>Add post</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="cp-ig-feed-list">
                {photos.map((photoUrl, idx) => {
                  const stats = photoInteractions[photoUrl] || {
                    likesCount: 0,
                    likedByMe: false,
                    likedUsers: [],
                    comments: []
                  };
                  const commentsList = Array.isArray(stats.comments) ? stats.comments : [];
                  const draft = feedDrafts[photoUrl] || "";
                  const firstLiker = stats.likedUsers?.[0]?.firstName || stats.likedUsers?.[0]?.name;

                  return (
                    <article key={photoUrl + idx} className="cp-ig-feed-card">
                      {/* IG Feed Post Header */}
                      <div className="cp-ig-feed-head">
                        <div className="cp-ig-feed-author">
                          <div className="cp-ig-avatar-ring">
                            <img src={dp} alt={companion.firstName} />
                          </div>
                          <div>
                            <div className="cp-ig-feed-name">
                              <span>{companion.firstName}</span>
                              {companion.idProofVerified && <FiCheckCircle size={13} className="cp-rose" />}
                            </div>
                            <span className="cp-ig-feed-loc">
                              <FiMapPin size={10} /> {cityLabel}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="cp-ig-open-link"
                          onClick={() => setLightboxIdx(idx)}
                        >
                          {idx + 1} / {photos.length}
                        </button>
                      </div>

                      {/* IG Feed Photo (Double-Tap to Like) */}
                      <div
                        className="cp-ig-feed-media"
                        onClick={() => {
                          const now = Date.now();
                          if (now - lastHeroTapRef.current < 280) {
                            handleTogglePhotoLike(photoUrl, true);
                          }
                          lastHeroTapRef.current = now;
                        }}
                        onDoubleClick={() => handleTogglePhotoLike(photoUrl, true)}
                      >
                        <Media mode="controls" src={photoUrl} alt={`${companion.firstName} post ${idx + 1}`} loading="lazy" />
                      </div>

                      {/* IG Action Bar */}
                      <div className="cp-ig-feed-actions">
                        <div className="cp-ig-feed-left">
                          <button
                            type="button"
                            className={`cp-ig-act-btn ${stats.likedByMe ? "is-liked" : ""}`}
                            onClick={() => handleTogglePhotoLike(photoUrl)}
                            aria-label="Like post"
                          >
                            <FiHeart size={22} fill={stats.likedByMe ? "currentColor" : "none"} />
                          </button>
                          <button
                            type="button"
                            className="cp-ig-act-btn"
                            onClick={() => setLightboxIdx(idx)}
                            aria-label="Comments"
                          >
                            <FiMessageCircle size={22} />
                          </button>
                          <button
                            type="button"
                            className="cp-ig-act-btn"
                            onClick={handleShare}
                            aria-label="Share"
                          >
                            <FiShare2 size={20} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="cp-ig-open-link"
                          onClick={() => setLightboxIdx(idx)}
                        >
                          Open Post
                        </button>
                      </div>

                      {/* Likes Count Line */}
                      <div className="cp-ig-feed-meta">
                        {stats.likesCount > 0 ? (
                          <button
                            type="button"
                            className="cp-liked-by-row"
                            onClick={() => setLightboxIdx(idx)}
                          >
                            {firstLiker && stats.likesCount > 1
                              ? `Liked by ${firstLiker} and ${stats.likesCount - 1} ${stats.likesCount - 1 === 1 ? "other" : "others"}`
                              : firstLiker
                              ? `Liked by ${firstLiker}`
                              : `${stats.likesCount} ${stats.likesCount === 1 ? "like" : "likes"}`}
                          </button>
                        ) : (
                          <span className="cp-ig-be-first">Be the first to like this post</span>
                        )}

                        {idx === 0 && bioText && (
                          <p className="cp-ig-feed-caption">
                            <strong>{companion.firstName}</strong> {bioText}
                          </p>
                        )}

                        {commentsList.length > 0 && (
                          <div className="cp-ig-feed-comments">
                            {commentsList.length > 2 && (
                              <button
                                type="button"
                                className="cp-comments-toggle"
                                onClick={() => setLightboxIdx(idx)}
                              >
                                View all {commentsList.length} comments
                              </button>
                            )}
                            {commentsList.slice(-2).map((c) => (
                              <p key={c._id || `${c.user}-${c.createdAt}`} className="cp-ig-feed-c-line">
                                <strong>{c.userName}</strong> {c.text}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Inline IG Comment Input */}
                      <form
                        className="cp-ig-feed-composer"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (!isAuthenticated) return navigate("/login");
                          const txt = draft.trim();
                          if (!txt) return;
                          const prof = checkProfanity(txt);
                          if (prof.hasProfanity) {
                            showToast(prof.message || "Please keep comments respectful.", "error");
                            return;
                          }
                          try {
                            const res = await addPhotoCommentApi(companion._id, photoUrl, txt);
                            if (res?.interaction) handleInteractionUpdate(res.interaction);
                            setFeedDrafts((prev) => ({ ...prev, [photoUrl]: "" }));
                          } catch (err) {
                            showToast(err?.response?.data?.message || "Could not post comment.", "error");
                          }
                        }}
                      >
                        <input
                          type="text"
                          placeholder={isAuthenticated ? "Add a comment..." : "Sign in to comment..."}
                          value={draft}
                          maxLength={500}
                          onFocus={() => {
                            if (!isAuthenticated) navigate("/login");
                          }}
                          onChange={(e) =>
                            setFeedDrafts((prev) => ({ ...prev, [photoUrl]: e.target.value }))
                          }
                        />
                        <button type="submit" disabled={!draft.trim()}>
                          Post
                        </button>
                      </form>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* ================= RIGHT: details ================= */}
        <aside className="cp-right">
          <div className="cp-card cp-pad cp-sticky">
            <div className="cp-id-row">
              <div className="cp-id-main">
                <img src={dp} alt="" className="cp-id-avatar" />
                <div>
                  <h1 className="cp-name">
                    {companion.firstName}, {companion.age}
                  </h1>
                  <p className="cp-loc">
                    <FiMapPin size={13} />
                    <span>
                      {cityLabel}
                      {companion.distanceKm ? ` · ${companion.distanceKm} km away` : ""}
                    </span>
                  </p>
                  <ConnectCount targetId={connectTargetId} className="cp-id-connects" />
                </div>
              </div>
              <div className="cp-rating">
                <FiStar size={14} />
                <strong>{rating}</strong>
                <span>({reviews})</span>
              </div>
            </div>

            {!isOwner && (
              <div className="cp-social-actions cp-social-desk">
                <ConnectButton targetId={connectTargetId} name={companion.firstName || "them"} block />
                <button type="button" className="cp-msg-btn" onClick={requireLogin(handleOpenChat)}>
                  <FiMessageCircle size={16} /> Message
                </button>
              </div>
            )}

            {/* Price */}
            <ConnectRow
              targetId={String(companion.user?._id || companion.user || companion._id || companion.id)}
              name={companion.firstName || "them"}
              isOwner={isOwner}
              className="cp-connect-inline d-none d-lg-flex"
            />

            <div className="cp-price">
              <div>
                <span className="cp-price-label">Hourly fee</span>
                <strong className="cp-price-amount">
                  ₹{rate}
                  <small> / hour</small>
                </strong>
              </div>
              <span className="cp-chip cp-chip-white">
                <FiCheck size={12} /> Pay in hand at meetup
              </span>
            </div>

            {/* Actions */}
            {isOwner ? (
              <div className="cp-owner-card">
                <p className="text-muted small mb-2">
                  You&apos;re viewing your own public profile. Other members can book you here.
                </p>
                <button
                  type="button"
                  className="cp-btn cp-btn-primary cp-btn-lg cp-block"
                  onClick={() => navigate("/profile")}
                >
                  Edit Your Profile
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="cp-btn cp-btn-primary cp-btn-lg cp-block cp-cta-inline"
                  onClick={requireLogin(() => setShowBookingModal(true))}
                >
                  <FiZap size={18} /> Plan a Meetup with {companion.firstName}
                </button>

              </>
            )}

            {/* Safety */}
            <div className="cp-safety">
              <div className="cp-safety-head">
                <FiShield size={16} /> Direct connect &amp; safety
              </div>
              <ul>
                <li>
                  <FiCheck size={13} /> Meetings take place only in public venues in Delhi NCR.
                </li>
                <li>
                  <FiCheck size={13} /> Strictly platonic companionship, no intimate contact.
                </li>
                <li>
                  <FiCheck size={13} /> Fee is paid directly to your companion at the meetup.
                </li>
              </ul>
            </div>
          </div>
        </aside>
      </div>

      {/* ===== Mobile booking bar ===== */}
      {!isOwner && (
        <div className="cp-mobilebar">
          <div className="cp-mobilebar-price">
            <span>From</span>
            <strong>
              ₹{rate}
              <small>/hr</small>
            </strong>
          </div>
          <div className="cp-mobilebar-actions">
            <button
              type="button"
              className="cp-btn cp-btn-outline cp-btn-chat"
              onClick={requireLogin(handleOpenChat)}
              aria-label={`Chat with ${companion.firstName}`}
            >
              <FiMessageCircle size={19} />
            </button>
            <button
              type="button"
              className="cp-btn cp-btn-primary"
              onClick={requireLogin(() => setShowBookingModal(true))}
            >
              <FiZap size={16} /> Meetup
            </button>
          </div>
        </div>
      )}

      {/* ===== Instagram-style Post Detail Modal ===== */}
      <PostDetailModal
        show={lightboxIdx !== null}
        onClose={() => setLightboxIdx(null)}
        companion={companion}
        photos={photos}
        initialIdx={lightboxIdx ?? 0}
        interactions={photoInteractions}
        onInteractionUpdate={handleInteractionUpdate}
        onShowToast={showToast}
        isOwner={isOwner}
      />

      {/* ===== Upload photo sheet (owner only) ===== */}
      {sheet && isOwner && (
        <div className="cp-overlay" onClick={closeSheet}>
          <div className="cp-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="cp-sheet-head">
              <h3>Add a photo</h3>
              <button type="button" className="cp-close" onClick={closeSheet} aria-label="Close">
                <FiX size={18} />
              </button>
            </div>

            <div className="cp-seg-control cp-seg-small">
              <button
                type="button"
                className={source === "file" ? "is-active" : ""}
                onClick={() => setSource("file")}
              >
                <FiUpload size={14} /> Upload from device
              </button>
              <button
                type="button"
                className={source === "url" ? "is-active" : ""}
                onClick={() => setSource("url")}
              >
                <FiLink size={14} /> Photo link
              </button>
            </div>

            {source === "file" ? (
              <label className="cp-drop">
                <span className="cp-drop-icon">
                  <FiImage size={24} />
                </span>
                <strong>{uploadingPhoto ? "Uploading to Cloudinary..." : "Choose a photo from your device"}</strong>
                <small>{uploadingPhoto ? "Please wait a moment" : "JPG, PNG or WebP"}</small>
                <input type="file" accept="image/*" disabled={uploadingPhoto} onChange={handleFile} />
              </label>
            ) : (
              <form onSubmit={handleUrlSubmit}>
                <label className="cp-field">
                  <span>Image link (URL)</span>
                  <input
                    type="url"
                    required
                    placeholder="https://…"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                  />
                </label>
                <button type="submit" className="cp-btn cp-btn-primary cp-block">
                  Add photo
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ===== Confirm ===== */}
      {confirmBox && (
        <div className="cp-overlay cp-overlay-top" onClick={() => setConfirmBox(null)}>
          <div className="cp-confirm" onClick={(e) => e.stopPropagation()}>
            <span className="cp-confirm-icon">
              <FiTrash2 size={20} />
            </span>
            <h3>{confirmBox.title}</h3>
            <p>{confirmBox.message}</p>
            <div className="cp-confirm-actions">
              <button type="button" className="cp-btn cp-btn-ghost" onClick={() => setConfirmBox(null)}>
                Keep it
              </button>
              <button
                type="button"
                className="cp-btn cp-btn-danger"
                onClick={() => {
                  confirmBox.onConfirm();
                  setConfirmBox(null);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== Toast ===== */}
      {toast && (
        <div className={`cp-toast ${toast.type === "error" ? "is-error" : ""}`} role="status">
          {toast.type === "error" ? <FiAlertCircle size={16} /> : <FiCheckCircle size={16} />}
          {toast.message}
        </div>
      )}

      {/* ===== Existing modals ===== */}
      <CompanionBookingModal
        show={showBookingModal}
        onHide={() => setShowBookingModal(false)}
        companion={companion}
      />

      <SubscriptionModal
        show={showSubModal}
        onHide={() => setShowSubModal(false)}
        onSubscribed={() => setShowSubModal(false)}
      />
    </div>
  );
};

export default CompanionProfile;