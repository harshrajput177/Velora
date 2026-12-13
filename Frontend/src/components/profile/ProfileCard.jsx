import React from "react";
import { useNavigate } from "react-router-dom";
import {
  FiCheckCircle,
  FiMapPin,
  FiStar,
  FiHeart,
  FiArrowUpRight,
  FiCamera,
  FiAward
} from "react-icons/fi";
import VoiceIntroPlayer from "../audio/VoiceIntroPlayer";
import { firstPhoto } from "../../utils/media";
import { useAuth } from "../../context/AuthContext";
import "./ProfileCard.css";

const FALLBACK_PHOTO =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600";

const ProfileCard = ({
  profile,
  onLike,
  variant = "default", // "default" | "compact" | "feed"
  className = ""
}) => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const myId = user?.id || user?._id ? String(user.id || user._id) : "";
  const companionUserId = profile.userId || profile.user?._id || profile.user || "";
  const isOwnProfile = Boolean(myId && companionUserId && String(companionUserId) === myId);
  const companionId = profile.userId || profile.id;
  const photoCount = Array.isArray(profile.photos) ? profile.photos.length : 1;
  const primaryPhoto = firstPhoto(profile.photos, FALLBACK_PHOTO);

  const handleCardClick = (e) => {
    if (e.target.closest("button")) return;
    navigate(`/companion/${companionId}`);
  };

  /* =====================================================
     COMPACT CARD VARIANT (2-COLUMN MOBILE & APP GRID)
     ===================================================== */
  if (variant === "compact") {
    return (
      <div
        className={`profile-card profile-card-compact ${className}`}
        onClick={handleCardClick}
      >
        <div className="compact-media">
          <img
            src={primaryPhoto}
            alt={profile.firstName}
            className="compact-img"
            loading="lazy"
          />

          {/* Minimal Top Badges (No Active/Live clutter) */}
          <div className="compact-badges-top">
            {profile.isPremium && (
              <span className="badge-pro badge-pro-compact">
                <FiAward size={10} /> PRO
              </span>
            )}
            {photoCount > 1 && (
              <span className="compact-pill-photos">
                <FiCamera size={10} /> {photoCount}
              </span>
            )}
          </div>

          {/* Frosted Like Button */}
          {!isOwnProfile && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLike && onLike(companionId);
              }}
              className={`compact-like-btn ${profile.hasLiked ? "is-liked" : ""}`}
              title="Like Profile"
              aria-label="Like"
            >
              <FiHeart size={14} fill={profile.hasLiked ? "currentColor" : "none"} />
            </button>
          )}

          {/* Bottom Gradient Overlay */}
          <div className="compact-overlay">
            <div className="compact-name-row">
              <h5 className="compact-name">
                {profile.firstName}, {profile.age}
                <FiCheckCircle size={12} className="inline-verified-icon" />
              </h5>
              {profile.rating && (
                <span className="compact-rating">
                  <FiStar size={10} className="compact-star-icon" /> {profile.rating}
                </span>
              )}
            </div>

            <p className="compact-location">
              <FiMapPin size={10} />
              <span>{profile.area ? profile.area.split("/")[0].trim() : profile.city}</span>
              {profile.distanceKm ? ` • ${profile.distanceKm}km` : ""}
            </p>

            {profile.voiceIntroUrl && (
              <div className="mt-1">
                <VoiceIntroPlayer companion={profile} variant="compact" />
              </div>
            )}
          </div>
        </div>

        {/* Compact Footer */}
        <div className="compact-footer">
          <div className="compact-rate-wrap">
            <span className="compact-rate-val">₹{profile.hourlyRate || 599}</span>
            <span className="compact-rate-unit">/hr</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/companion/${companionId}`);
            }}
            className="compact-book-btn"
          >
            View <FiArrowUpRight size={12} />
          </button>
        </div>
      </div>
    );
  }

  /* =====================================================
     STANDARD / EDITORIAL CARD VARIANT
     ===================================================== */
  const tags = (profile.interests?.length ? profile.interests : profile.companionActivities) || [];

  return (
    <article
      className={`profile-card ${className}`}
      onClick={handleCardClick}
    >
      {/* Portrait Media */}
      <div className="profile-card-media">
        <img
          src={primaryPhoto}
          alt={profile.firstName}
          className="profile-card-img"
          loading="lazy"
        />

        {/* Minimal Top Left: Only PRO or Photo count */}
        <div className="profile-card-badge-left">
          {profile.isPremium && (
            <span className="badge-pill badge-pro">
              <FiAward size={12} /> PRO
            </span>
          )}
          {photoCount > 1 && (
            <span className="badge-pill badge-photos">
              <FiCamera size={11} /> {photoCount}
            </span>
          )}
        </div>

        {/* Top Right: Floating Frosted Like Button */}
        {!isOwnProfile && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLike && onLike(companionId);
            }}
            className={`card-float-like ${profile.hasLiked ? "is-liked" : ""}`}
            title={profile.hasLiked ? "Liked" : "Like profile"}
            aria-label="Like profile"
          >
            <FiHeart size={16} fill={profile.hasLiked ? "currentColor" : "none"} />
          </button>
        )}

        {/* Smooth Bottom Scrim Overlay */}
        <div className="profile-card-overlay">
          <div className="profile-card-name-row">
            <h4 className="profile-card-name">
              <span>{profile.firstName}, {profile.age}</span>
              <FiCheckCircle
                size={15}
                className="inline-verified-icon"
                title="18+ Verified"
              />
            </h4>
            {profile.rating && (
              <span className="profile-card-rating">
                <FiStar size={12} className="star-icon" /> {profile.rating}
              </span>
            )}
          </div>

          <p className="profile-card-location">
            <FiMapPin size={12} />
            <span>
              {profile.area || profile.city}
              {profile.distanceKm ? ` • ${profile.distanceKm} km` : ""}
            </span>
          </p>

          {profile.voiceIntroUrl && (
            <div className="mt-2">
              <VoiceIntroPlayer companion={profile} variant="compact" />
            </div>
          )}
        </div>
      </div>

      {/* Clean Card Body */}
      <div className="profile-card-body">
        <div className="profile-card-content">
          <p className="profile-card-bio">
            {profile.bio ||
              "Friendly, polite and engaging conversationalist. Passionate about great food and wonderful social dates."}
          </p>

          {tags.length > 0 && (
            <div className="profile-card-tags">
              {tags.slice(0, 3).map((item, i) => (
                <span key={i} className="tag-chip">
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Clean Price + Action Footer */}
        <div className="profile-card-footer">
          <div className="rate-price-group">
            <span className="rate-amount">₹{profile.hourlyRate || 599}</span>
            <span className="rate-unit">/ hr</span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/companion/${companionId}`);
            }}
            className="btn-card-view"
          >
            View Profile <FiArrowUpRight size={15} />
          </button>
        </div>
      </div>
    </article>
  );
};

export default ProfileCard;
