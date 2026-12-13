import "./MyProfile.css";
import React, { useState, useRef, useEffect, useCallback } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  FiCheckCircle,
  FiEdit3,
  FiMapPin,
  FiBriefcase,
  FiCamera,
  FiTrash2,
  FiPlus,
  FiX,
  FiCheck,
  FiImage,
  FiStar,
  FiExternalLink,
  FiChevronLeft,
  FiChevronRight,
  FiCreditCard,
  FiLock,
  FiShield,
  FiAlertCircle,
  FiClock,
  FiShare2,
  FiHeart,
  FiMessageCircle,
  FiCalendar,
  FiUsers,
  FiHelpCircle,
  FiSlash,
  FiUserPlus,
  FiLogOut
} from "react-icons/fi";
import {
  fetchMyReviewsApi,
  fetchMyKycStatusApi,
  fetchSubscriptionApi,
  fetchPhotoInteractionsApi
} from "../../services/apiService";
import { uploadImageToCloudinary } from "../../services/uploadService";
import Media from "../../components/media/Media";
import { isVideoUrl, MAX_UPLOAD_BYTES } from "../../utils/media";
import { useSocket } from "../../context/SocketContext";
import { useConnectInbox, loadConnectInbox, formatConnects } from "../../utils/connections";
import SubscriptionModal from "../../components/subscription/SubscriptionModal";
import KycVerificationModal from "../../components/verification/KycVerificationModal";
import PostDetailModal from "../../components/social/PostDetailModal";

const DEFAULT_DP =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500";

const MyProfile = () => {
  const { user, profile, wallet, updateProfileState, logout } = useAuth();
  const connectInbox = useConnectInbox();
  useEffect(() => {
    loadConnectInbox();
  }, []);
  const navigate = useNavigate();
  const location = useLocation();
  const { socket } = useSocket() || {};

  /* ---------------- Profile data ---------------- */
  const [firstName, setFirstName] = useState(profile?.firstName || "");
  const [lastName, setLastName] = useState(profile?.lastName || "");
  const [age, setAge] = useState(profile?.age || 24);
  const [bio, setBio] = useState(profile?.bio || "");
  const [occupation, setOccupation] = useState(profile?.occupation || "");
  const [city, setCity] = useState(profile?.city || "Gurgaon");
  const [area, setArea] = useState(profile?.area || "CyberHub / DLF Phase 2");
  const [hourlyRate, setHourlyRate] = useState(profile?.hourlyRate || 599);
  const [availableNow, setAvailableNow] = useState(profile?.availableNow ?? true);
  const [interests, setInterests] = useState(
    profile?.interests || ["Coffee", "Art", "Dining"]
  );
  const [newInterestInput, setNewInterestInput] = useState("");

  const [photos, setPhotos] = useState(
    profile?.photos && profile.photos.length > 0 ? profile.photos : [DEFAULT_DP]
  );

  // Sync local form fields when profile updates from API / Socket
  useEffect(() => {
    if (!profile) return;
    setFirstName(profile.firstName || "");
    setLastName(profile.lastName || "");
    setAge(profile.age || 24);
    setBio(profile.bio || "");
    setOccupation(profile.occupation || "");
    setCity(profile.city || "Gurgaon");
    setArea(profile.area || "CyberHub / DLF Phase 2");
    setHourlyRate(profile.hourlyRate || 0);
    setAvailableNow(profile.availableNow ?? true);
    if (Array.isArray(profile.interests)) setInterests(profile.interests);
    if (Array.isArray(profile.photos) && profile.photos.length > 0) setPhotos(profile.photos);
  }, [profile]);

  /* ---------------- UI state ---------------- */
  const [tab, setTab] = useState("about"); // about | photos
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [sheet, setSheet] = useState(null); // null | "dp" | "photo"
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [confirmBox, setConfirmBox] = useState(null);
  const [toast, setToast] = useState(null);
  const [showSubModal, setShowSubModal] = useState(false);
  const [showKycModal, setShowKycModal] = useState(false);
  const [kycData, setKycData] = useState(null);
  const [clientReviews, setClientReviews] = useState([]);
  const [subscription, setSubscription] = useState({ planName: "Free Explorer", active: false });
  const [photoInteractions, setPhotoInteractions] = useState({});
  const [postModalIdx, setPostModalIdx] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => {
    if (!user) return;
    fetchMyReviewsApi().then(setClientReviews).catch(() => setClientReviews([]));
    fetchSubscriptionApi().then((sub) => { if (sub) setSubscription(sub); }).catch(() => {});
    fetchPhotoInteractionsApi(user.id || user._id)
      .then((list) => {
        const map = {};
        (list || []).forEach((item) => {
          if (item?.photoUrl) map[item.photoUrl] = item;
        });
        setPhotoInteractions(map);
      })
      .catch(() => {});
    fetchMyKycStatusApi()
      .then((res) => {
        if (res?.verification || res?.kycStatus) {
          setKycData({
            verified: res.kycStatus === "VERIFIED",
            status: res.kycStatus,
            docType: res.verification?.documentType,
            idNumberMasked: res.verification?.documentNumber
          });
        }
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleSubUpdate = (sub) => { if (sub) setSubscription(sub); };
    const handlePhotoUpdated = (data) => {
      if (!data?.photoUrl) return;
      const uid = user?.id || user?._id ? String(user.id || user._id) : null;
      const likes = Array.isArray(data.likes) ? data.likes.map(String) : [];
      setPhotoInteractions((prev) => ({
        ...prev,
        [data.photoUrl]: {
          ...data,
          likedByMe: uid ? likes.includes(uid) : false,
        },
      }));
    };
    socket.on("subscription:updated", handleSubUpdate);
    socket.on("photo:updated", handlePhotoUpdated);
    return () => {
      socket.off("subscription:updated", handleSubUpdate);
      socket.off("photo:updated", handlePhotoUpdated);
    };
  }, [socket, user?.id, user?._id]);

  const currentDp = photos[0] || DEFAULT_DP;
  const displayName = `${profile?.firstName || firstName} ${profile?.lastName || lastName}`.trim();

  /* ---------------- Helpers ---------------- */
  const showToast = (message, type = "success") => {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const commitPhotos = async (next, message) => {
    setPhotos(next);
    try {
      await updateProfileState({ photos: next });
      if (message) showToast(message);
    } catch (err) {
      showToast(err.message || "Could not save photo to database", "error");
    }
  };

  const closeSheet = () => {
    setSheet(null);
  };

  const openSheet = (kind = "photo") => {
    setSheet(kind);
  };

  // Header "+" → New post lands here with the upload sheet already open
  useEffect(() => {
    if (location.state?.create === "post") {
      setTab("photos");
      openSheet("photo");
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  /* ---------------- Photo / DP actions ---------------- */
  const addPhotoValue = (value, kind) => {
    if (kind === "dp") {
      commitPhotos([value, ...photos.slice(1)], "Profile picture updated");
    } else {
      commitPhotos([...photos, value], "Photo added to gallery");
    }
    closeSheet();
  };

  const handleSetAsDp = (idx) => {
    if (idx === 0 || isVideoUrl(photos[idx])) return;
    const selected = photos[idx];
    const rest = photos.filter((_, i) => i !== idx);
    commitPhotos([selected, ...rest], "Profile picture updated");
  };

  const handleDeletePhoto = (idx) => {
    if (photos.length <= 1) {
      showToast("Keep at least one photo as your profile picture", "error");
      return;
    }
    setConfirmBox({
      title: "Delete this photo?",
      message: "It will be removed from your public profile.",
      onConfirm: () => {
        const rest = photos.filter((_, i) => i !== idx);
        const photoIdx = rest.findIndex((u) => !isVideoUrl(u));
        if (photoIdx === -1) {
          showToast("Keep at least one photo as your profile picture", "error");
          return;
        }
        // the profile picture is always the first photo, never a video
        const next = photoIdx === 0 ? rest : [rest[photoIdx], ...rest.filter((_, i) => i !== photoIdx)];
        commitPhotos(next, isVideoUrl(photos[idx]) ? "Video deleted" : "Photo deleted");
      }
    });
  };

  /* ---------------- Upload sheet handlers ---------------- */
  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kind = sheet || "photo";
    const isVideo = file.type.startsWith("video/");
    if (kind === "dp" && isVideo) {
      showToast("Your profile picture has to be a photo", "error");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast("Photos and videos must be 10 MB or smaller", "error");
      e.target.value = "";
      return;
    }
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadImageToCloudinary(file, "profiles");
      addPhotoValue(uploaded.url, kind);
    } catch (err) {
      showToast(err.message || "Failed to upload photo", "error");
    } finally {
      setUploadingPhoto(false);
      e.target.value = "";
    }
  };

  /* ---------------- Interests ---------------- */
  const handleAddInterest = (e) => {
    e.preventDefault();
    const value = newInterestInput.trim();
    if (!value || interests.includes(value)) return;
    setInterests([...interests, value]);
    setNewInterestInput("");
  };

  const handleRemoveInterest = (item) =>
    setInterests(interests.filter((i) => i !== item));

  /* ---------------- Save profile text ---------------- */
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);

    const updatedData = {
      firstName,
      lastName,
      age: Number(age),
      bio,
      occupation,
      city,
      area,
      hourlyRate: Number(hourlyRate),
      availableNow,
      interests,
      photos
    };

    try {
      await updateProfileState(updatedData);
      setEditOpen(false);
      showToast("Profile saved to database");
    } catch (err) {
      showToast(err.message || "Could not save profile", "error");
    } finally {
      setSaving(false);
    }
  };

  /* ---------------- Share profile link ---------------- */
  const handleShareProfile = async () => {
    const companionId = user?.id || profile?.userId || "comp-ananya-01";
    const profileUrl = `${window.location.origin}/companion/${companionId}`;
    const shareData = {
      title: `${displayName} on Velora`,
      text: `Connect with ${displayName} on Velora!`,
      url: profileUrl
    };

    if (navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
        showToast("Profile shared!");
        return;
      } catch (err) {
        if (err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(profileUrl);
      showToast("Profile link copied to clipboard!");
    } catch {
      showToast("Profile link: " + profileUrl);
    }
  };

  /* ---------------- Render ---------------- */
  return (
    <div className="vp-root">
      {/* ===== Header ===== */}
      <section className="vp-card vp-header">
        <div className="vp-cover" />

        <div className="vp-header-body">
          <div className="vp-avatar-wrap">
            <img src={currentDp} alt="Profile" className="vp-avatar" />
            <button
              type="button"
              className="vp-avatar-btn"
              onClick={() => openSheet("dp")}
              aria-label="Change profile picture"
            >
              <FiCamera size={16} />
            </button>
          </div>

          <div className="vp-header-info">
            <div className="vp-name-row">
              <h1 className="vp-name">
                {displayName || "Your name"}
                {(profile?.age || age) ? `, ${profile?.age || age}` : ""}
              </h1>
              <div className="vp-chips-row">
                {user?.identityVerified && (
                  <span className="vp-chip vp-chip-green">
                    <FiCheckCircle size={13} /> KYC verified
                  </span>
                )}
                {availableNow && (
                  <span className="vp-chip vp-chip-live">
                    <span className="vp-dot" /> Available now
                  </span>
                )}
              </div>
            </div>

            <div className="vp-meta">
              <span>
                <FiBriefcase size={14} />
                {profile?.occupation || occupation || "Velora member"}
              </span>
              <span>
                <FiMapPin size={14} />
                {profile?.area || area}, {profile?.city || city}
              </span>
            </div>
          </div>

          <div className="vp-header-actions">
            <button
              type="button"
              className="vp-btn vp-btn-ghost"
              onClick={() => setEditOpen(true)}
            >
              <FiEdit3 size={15} /> Edit profile
            </button>
            <button
              type="button"
              className="vp-btn vp-btn-primary"
              onClick={handleShareProfile}
              title="Share profile link with clients and friends"
            >
              <FiShare2 size={15} /> Share profile
            </button>
          </div>
        </div>

        {/* Stats + wallet */}
        <div className="vp-stats">
          <div className="vp-stat">
            <strong>{photos.length}</strong>
            <span>Photos</span>
          </div>
          <Link to="/connects" className="vp-stat vp-stat-link" title="Your connects and requests">
            <strong>
              {formatConnects(connectInbox.count)}
              {connectInbox.requests.length > 0 && (
                <span className="vp-stat-dot" aria-label={`${connectInbox.requests.length} new requests`} />
              )}
            </strong>
            <span>Connects</span>
          </Link>
          <div className="vp-stat">
            <strong>₹{Number(profile?.hourlyRate || hourlyRate).toLocaleString()}</strong>
            <span>Per hour</span>
          </div>
          <div className="vp-wallet cursor-pointer" onClick={() => setShowSubModal(true)} style={{ cursor: "pointer" }} title="Manage Velora VIP Membership Pass">
            <div className="vp-wallet-icon" style={{ background: "#FFF9E6", color: "#B45309" }}>
              <FiStar size={18} />
            </div>
            <div>
              <span className="vp-wallet-label">Connect Membership</span>
              <strong className="vp-wallet-amount" style={{ fontSize: "0.95rem", color: "#B45309" }}>
                {subscription?.active ? `${subscription.planName} ⭐` : "Upgrade Pass"}
              </strong>
              <span className="vp-wallet-lock" style={{ color: subscription?.active ? "#15803D" : "#6B5B72" }}>
                <FiCheck size={11} /> {subscription?.active ? "Active Membership" : "Tap to activate"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ===== Phone: VIP pass right under the header (laptop keeps the header dropdown) ===== */}
      <div className="vp-hub vp-hub-top d-lg-none">
        <button type="button" className="vp-hub-pass" onClick={() => setShowSubModal(true)}>
          <span className="vp-hub-pass-ic"><FiStar size={18} /></span>
          <span className="vp-hub-pass-txt">
            <strong>{subscription?.active ? `${subscription.planName} member` : "Velora VIP pass"}</strong>
            <small>{subscription?.active ? "Manage your membership" : "Unlock chat with your matches"}</small>
          </span>
          <FiChevronRight size={18} />
        </button>

      </div>

      {/* 18+ Government ID & KYC Status Banner */}
      <div className={`vp-kyc-card ${kycData?.verified ? "is-verified" : "is-pending"}`}>
        <div className="vp-kyc-icon-wrap">
          <FiShield size={22} className={kycData?.verified ? "text-success" : "text-danger"} />
        </div>
        <div className="vp-kyc-body">
          <div className="d-flex align-items-center gap-2">
            <strong className="vp-kyc-title">
              {kycData?.verified
                ? `18+ Govt ID Verified (${kycData.docType || "Aadhaar / PAN"})`
                : "18+ Govt ID Verification (Aadhaar / PAN)"}
            </strong>
            {kycData?.verified && (
              <span className="badge rounded-pill bg-success-subtle text-success border border-success-subtle">
                ✓ Verified Safe
              </span>
            )}
          </div>
          <p className="vp-kyc-sub">
            {kycData?.verified
              ? `ID: ${kycData.idNumberMasked} • Verified legal adult • Safe community member`
              : "Verify your Aadhaar Card or PAN Card to unlock trusted bookings, instant meetups and safety rating."}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowKycModal(true)}
          className={`vp-kyc-action-btn ${kycData?.verified ? "is-reverify" : "is-verify"}`}
        >
          {kycData?.verified ? "View ID Badge" : "Verify Aadhaar / PAN"}
        </button>
      </div>

      {/* ===== Tabs ===== */}
      <nav className="vp-tabs" role="tablist">
        {[
          { id: "about", label: "About", icon: <FiShield size={16} /> },
          { id: "photos", label: "Photos", icon: <FiImage size={16} /> },
          { id: "reviews", label: "Reviews", badge: "5.0 ★", icon: <FiStar size={16} /> }
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`vp-tab ${tab === t.id ? "is-active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.icon}
            <span className="vp-tab-label">{t.label}</span>
            {t.badge && <span className="vp-tab-badge">{t.badge}</span>}
          </button>
        ))}
      </nav>

      {/* ===== About ===== */}
      {tab === "about" && (
        <section className="vp-card vp-pad">
          <h2 className="vp-h2">About me</h2>
          <p className="vp-bio">
            {profile?.bio ||
              bio ||
              "Add a short bio so clients know your vibe, favourite places and style."}
          </p>

          <h3 className="vp-h3">Interests</h3>
          <div className="vp-tags">
            {(profile?.interests || interests).map((item) => (
              <span key={item} className="vp-tag">
                {item}
              </span>
            ))}
          </div>
        </section>
      )}

      {/* ===== Photos ===== */}
      {tab === "photos" && (
        <section className="vp-card vp-pad">
          <div className="vp-section-head">
            <div>
              <h2 className="vp-h2">Photos</h2>
              <p className="vp-sub">
                The first photo is your profile picture.
              </p>
            </div>
            <button
              type="button"
              className="vp-btn vp-btn-primary"
              onClick={() => openSheet("photo")}
            >
              <FiPlus size={16} /> Add post
            </button>
          </div>

          <div className="vp-photo-grid">
            {photos.map((p, idx) => {
              const stats = photoInteractions[p] || { likesCount: 0, likedByMe: false, comments: [] };
              const cLen = Array.isArray(stats.comments) ? stats.comments.length : 0;
              return (
                <figure
                  key={p + idx}
                  className="vp-photo"
                  style={{ cursor: "pointer" }}
                  onClick={() => setPostModalIdx(idx)}
                >
                  <Media src={p} alt={`Post ${idx + 1}`} loading="lazy" />
                  {idx === 0 && (
                    <span className="vp-photo-badge">
                      <FiStar size={12} /> Profile picture
                    </span>
                  )}
                  <figcaption className="vp-photo-bar">
                    <div className="d-flex align-items-center gap-1.5">
                      <button
                        type="button"
                        className="vp-mini"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPostModalIdx(idx);
                        }}
                        title="View Likes & Comments"
                      >
                        <FiHeart size={12} fill={stats.likedByMe ? "currentColor" : "none"} /> {stats.likesCount || 0}
                        <span className="ms-1 d-inline-flex align-items-center gap-1">
                          <FiMessageCircle size={12} /> {cLen}
                        </span>
                      </button>
                      {idx !== 0 && !isVideoUrl(p) && (
                        <button
                          type="button"
                          className="vp-mini"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSetAsDp(idx);
                          }}
                        >
                          <FiCheck size={13} /> Set DP
                        </button>
                      )}
                    </div>
                    {photos.length > 1 && (
                      <button
                        type="button"
                        className="vp-mini vp-mini-icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePhoto(idx);
                        }}
                        aria-label="Delete photo"
                      >
                        <FiTrash2 size={14} />
                      </button>
                    )}
                  </figcaption>
                </figure>
              );
            })}

            <button
              type="button"
              className="vp-add-tile"
              onClick={() => openSheet("photo")}
            >
              <span className="vp-add-circle">
                <FiPlus size={20} />
              </span>
              Add photo
            </button>
          </div>
        </section>
      )}

      {/* ===== Trust & Reviews Tab ===== */}
      {tab === "reviews" && (
        <section className="vp-card vp-pad">
          <div className="vp-section-head">
            <div>
              <div className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-pill bg-danger-subtle text-danger fw-bold small text-uppercase mb-2">
                <FiShield size={12} /> Verified Client Rating
              </div>
              <h2 className="vp-h2">Trust Score &amp; Friend Reviews</h2>
              <p className="vp-sub">
                Ratings given to you by companions after completed meetups. A high trust score gives you priority companion matching.
              </p>
            </div>
          </div>

          {/* Trust Highlights Grid */}
          <div className="row g-3 my-2">
            <div className="col-12 col-md-4">
              <div className="p-3 rounded-4 bg-light border text-center h-100 d-flex flex-column justify-content-center">
                <div className="d-flex align-items-center justify-content-center gap-2 mb-1">
                  <span className="display-6 fw-bold text-dark">5.0</span>
                  <FiStar size={26} className="text-warning fill-warning" />
                </div>
                <span className="small text-muted">Client Etiquette Score</span>
                <span className="badge bg-success-subtle text-success mt-2 align-self-center py-2 px-3">
                  <FiCheckCircle className="me-1" /> 100% Polite &amp; Respectful
                </span>
              </div>
            </div>

            <div className="col-12 col-md-8">
              <div className="p-3 rounded-4 bg-light border h-100">
                <span className="fw-bold small text-dark d-block mb-2">Verified Etiquette Badges Earned:</span>
                <div className="d-flex flex-wrap gap-2">
                  <span className="badge bg-white text-dark border py-2 px-3 rounded-pill fw-semibold">
                    ⏰ 100% Punctual Outings
                  </span>
                  <span className="badge bg-white text-dark border py-2 px-3 rounded-pill fw-semibold">
                    🤝 Gentleman &amp; Courteous
                  </span>
                  <span className="badge bg-white text-dark border py-2 px-3 rounded-pill fw-semibold">
                    🛡️ Zero Conduct Incidents
                  </span>
                  <span className="badge bg-white text-dark border py-2 px-3 rounded-pill fw-semibold">
                    💬 Engaging Conversationalist
                  </span>
                  <span className="badge bg-white text-dark border py-2 px-3 rounded-pill fw-semibold">
                    ✨ Highly Recommended Client Friend
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* List of Reviews Received from Companions */}
          <h3 className="vp-h3 mt-4 mb-3">Feedback from Companions</h3>
          <div className="d-flex flex-column gap-3">
            {clientReviews.length === 0 ? (
              <div className="text-center py-4 text-muted border border-dashed rounded-3">
                No reviews submitted yet. Rate a companion after an outing to see your feedback here!
              </div>
            ) : (
              clientReviews.map((rev) => {
                const compName = rev.companion?.firstName || "Companion";
                const compPhoto = rev.companion?.photos?.[0] || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200";
                const dateStr = rev.createdAt
                  ? new Date(rev.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                  : "";
                return (
                  <div key={rev._id || rev.id} className="p-3 rounded-3 border bg-white shadow-sm">
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                      <div className="d-flex align-items-center gap-2">
                        <img
                          src={compPhoto}
                          alt={compName}
                          className="rounded-circle object-fit-cover"
                          style={{ width: 40, height: 40, border: "1.5px solid #FCD4DD" }}
                        />
                        <div>
                          <strong className="d-block small text-dark">{compName}</strong>
                          <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                            {rev.activity || "Companion Outing"}{dateStr ? ` · ${dateStr}` : ""}
                          </span>
                        </div>
                      </div>
                      <div className="d-flex align-items-center gap-1 text-warning">
                        {[...Array(rev.rating || 5)].map((_, i) => (
                          <FiStar key={i} size={14} className="fill-warning" />
                        ))}
                        <strong className="text-dark ms-1 small">{rev.rating || 5}.0</strong>
                      </div>
                    </div>
                    {rev.tags && rev.tags.length > 0 && (
                      <div className="d-flex flex-wrap gap-1 mb-2">
                        {rev.tags.map((t, i) => (
                          <span key={i} className="badge bg-danger-subtle text-danger fw-semibold" style={{ fontSize: "0.7rem" }}>
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="fst-italic text-secondary small mb-0">“{rev.comment}”</p>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* ===== Phone account menu: after About/Photos/Reviews ===== */}
      <nav className="vp-hub vp-hub-menu d-lg-none" aria-label="Account">
        <ul className="vp-hub-list">
          {[
            { to: "/bookings", icon: FiCalendar, label: "My bookings" },
            { to: "/dates", icon: FiHeart, label: "Dates & requests" },
            { to: "/matches", icon: FiUsers, label: "Matches" },
            { to: "/messages", icon: FiMessageCircle, label: "Messages" },
            {
              to: "/connects",
              icon: FiUserPlus,
              label: "Connects & requests",
              badge: connectInbox.requests.length
            },
            { to: "/safety", icon: FiShield, label: "SafeTrack™ safety hub" },
            ...(user?.role === "COMPANION"
              ? [{ to: "/companion/dashboard", icon: FiBriefcase, label: "Companion dashboard" }]
              : []),
            ...(user?.role === "ADMIN" ? [{ to: "/admin", icon: FiLock, label: "Admin" }] : []),
            { to: "/blocked", icon: FiSlash, label: "Blocked accounts" },
            { to: "/faq", icon: FiHelpCircle, label: "Help & FAQ" }
          ].map(({ to, icon: Icon, label, badge }) => (
            <li key={to}>
              <Link to={to} className="vp-hub-row">
                <span className="vp-hub-ic"><Icon size={18} /></span>
                <span className="vp-hub-label">{label}</span>
                {badge > 0 && <span className="vp-hub-badge">{badge}</span>}
                <FiChevronRight size={17} className="vp-hub-chev" />
              </Link>
            </li>
          ))}
        </ul>

        <button
          type="button"
          className="vp-hub-logout"
          onClick={() => {
            logout();
            navigate("/login");
          }}
        >
          <FiLogOut size={17} /> Log out
        </button>
      </nav>

      {/* ===== Upload sheet (DP / Photo) ===== */}
      {sheet && (
        <div className="vp-overlay" onClick={closeSheet}>
          <div className="vp-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="vp-sheet-handle" />
            <div className="vp-sheet-head">
              <h3>
                {sheet === "dp" ? "Change profile picture" : "New post"}
              </h3>
              <button type="button" className="vp-close" onClick={closeSheet} aria-label="Close">
                <FiX size={18} />
              </button>
            </div>

            {sheet === "dp" && (
              <div className="vp-dp-preview">
                <div className="vp-dp-img-ring">
                  <img src={currentDp} alt="Current" />
                </div>
                <span className="vp-dp-preview-tag">Current photo</span>
              </div>
            )}

            <label className="vp-drop">
              <span className="vp-drop-icon">
                <FiImage size={24} />
              </span>
              <strong>
                {uploadingPhoto
                  ? "Uploading…"
                  : sheet === "dp"
                  ? "Choose a photo from your device"
                  : "Choose a photo or video from your device"}
              </strong>
              <small>
                {uploadingPhoto
                  ? "Please wait a moment"
                  : sheet === "dp"
                  ? "JPG, PNG or WebP, up to 10 MB"
                  : "Photo or video (MP4, MOV, WebM), up to 10 MB"}
              </small>
              <input
                type="file"
                accept={sheet === "dp" ? "image/*" : "image/*,video/mp4,video/webm,video/quicktime"}
                disabled={uploadingPhoto}
                onChange={handleFile}
              />
            </label>
          </div>
        </div>
      )}

      {/* ===== Edit profile drawer ===== */}
      {editOpen && (
        <div className="vp-overlay" onClick={() => setEditOpen(false)}>
          <form
            className="vp-sheet vp-sheet-wide"
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveProfile}
          >
            <div className="vp-sheet-handle" />
            <div className="vp-sheet-head">
              <h3>Edit profile</h3>
              <button type="button" className="vp-close" onClick={() => setEditOpen(false)} aria-label="Close">
                <FiX size={18} />
              </button>
            </div>

            <div className="vp-form-scroll">
              <div className="vp-grid-2">
                <label className="vp-field">
                  <span>First name</span>
                  <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
                </label>
                <label className="vp-field">
                  <span>Last name</span>
                  <input value={lastName} onChange={(e) => setLastName(e.target.value)} />
                </label>
              </div>

              <div className="vp-grid-2 vp-grid-age">
                <label className="vp-field">
                  <span>Age</span>
                  <input type="number" min="18" max="80" required value={age} onChange={(e) => setAge(e.target.value)} />
                </label>
                <label className="vp-field">
                  <span>Headline</span>
                  <input
                    placeholder="e.g. Architect & cafe lover"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                  />
                </label>
              </div>

              <div className="vp-grid-2">
                <label className="vp-field">
                  <span>City</span>
                  <input value={city} onChange={(e) => setCity(e.target.value)} />
                </label>
                <label className="vp-field">
                  <span>Area</span>
                  <input value={area} onChange={(e) => setArea(e.target.value)} />
                </label>
              </div>

              <label className="vp-field">
                <span>Hourly rate (₹)</span>
                <input type="number" min="200" step="50" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} />
              </label>

              <div className="vp-switch-row">
                <div>
                  <strong>Available now</strong>
                  <small>Show up for instant hire</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={availableNow}
                  className={`vp-switch ${availableNow ? "is-on" : ""}`}
                  onClick={() => setAvailableNow(!availableNow)}
                >
                  <span />
                </button>
              </div>

              <label className="vp-field">
                <span>Bio</span>
                <textarea
                  rows={3}
                  placeholder="Tell clients about your vibe, favourite hangouts and style"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                />
              </label>

              <div className="vp-field">
                <span>Interests</span>
                <div className="vp-tags vp-tags-edit">
                  {interests.map((item) => (
                    <span key={item} className="vp-tag">
                      {item}
                      <button type="button" onClick={() => handleRemoveInterest(item)} aria-label={`Remove ${item}`}>
                        <FiX size={13} />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="vp-inline-add">
                  <input
                    placeholder="Add an interest"
                    value={newInterestInput}
                    onChange={(e) => setNewInterestInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleAddInterest(e);
                    }}
                  />
                  <button type="button" className="vp-btn vp-btn-ghost" onClick={handleAddInterest}>
                    <FiPlus size={15} /> Add
                  </button>
                </div>
              </div>
            </div>

            <div className="vp-sheet-foot">
              <button type="button" className="vp-btn vp-btn-ghost" onClick={() => setEditOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="vp-btn vp-btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ===== Confirm dialog ===== */}
      {confirmBox && (
        <div className="vp-overlay vp-overlay-top" onClick={() => setConfirmBox(null)}>
          <div className="vp-confirm" onClick={(e) => e.stopPropagation()}>
            <span className="vp-confirm-icon">
              <FiTrash2 size={20} />
            </span>
            <h3>{confirmBox.title}</h3>
            <p>{confirmBox.message}</p>
            <div className="vp-confirm-actions">
              <button type="button" className="vp-btn vp-btn-ghost" onClick={() => setConfirmBox(null)}>
                Keep it
              </button>
              <button
                type="button"
                className="vp-btn vp-btn-danger"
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
        <div className={`vp-toast ${toast.type === "error" ? "is-error" : ""}`} role="status">
          {toast.type === "error" ? <FiAlertCircle size={16} /> : <FiCheckCircle size={16} />}
          {toast.message}
        </div>
      )}
      <SubscriptionModal show={showSubModal} onHide={() => setShowSubModal(false)} />
      <KycVerificationModal
        show={showKycModal}
        onHide={() => setShowKycModal(false)}
        onVerified={(record) => {
          setKycData(record);
          showToast("🎉 18+ Government ID Verified Successfully!");
        }}
      />
      <PostDetailModal
        show={postModalIdx !== null}
        onClose={() => setPostModalIdx(null)}
        companion={{
          _id: user?.id || user?._id,
          id: user?.id || user?._id,
          firstName: firstName || user?.firstName || "You",
          lastName: lastName || user?.lastName || "",
          photos,
          area,
          city,
          bio,
          idProofVerified: kycData?.verified
        }}
        photos={photos}
        initialIdx={postModalIdx ?? 0}
        interactions={photoInteractions}
        onInteractionUpdate={(updated) => {
          if (!updated?.photoUrl) return;
          setPhotoInteractions((prev) => ({
            ...prev,
            [updated.photoUrl]: updated
          }));
        }}
        onShowToast={showToast}
        isOwner={true}
      />
    </div>
  );
};

export default MyProfile;