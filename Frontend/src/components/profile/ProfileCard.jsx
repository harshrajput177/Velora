import React from "react";
import { useNavigate } from "react-router-dom";
import { FiCheckCircle, FiMapPin, FiStar, FiHeart, FiZap } from "react-icons/fi";
import VoiceIntroPlayer from "../audio/VoiceIntroPlayer";
import "./ProfileCard.css";

const ProfileCard = ({
  profile,
  onLike,
  onOpenDateModal,
  onOpenBookModal,
  variant = "default", // "default" | "compact" | "feed"
  className = "",
}) => {
  const navigate = useNavigate();
  const isFemale = profile.gender === "FEMALE";
  const companionId = profile.userId || profile.id;

  const handleCardClick = (e) => {
    // Avoid triggering card click if clicking an action button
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
            src={profile.photos?.[0] || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600"}
            alt={profile.firstName}
            className="compact-img"
            loading="lazy"
          />

          {/* Top Badges */}
          <div className="compact-badges-top">
            {profile.availableNow && (
              <span className="compact-pill-live">
                <span className="pulse-dot-mini" /> 20m
              </span>
            )}
            <span className="compact-pill-gender">
              {isFemale ? "💖 GF" : "👔 BF"}
            </span>
          </div>

          {/* Like Heart Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onLike && onLike(companionId);
            }}
            className={`compact-like-btn ${profile.hasLiked ? "is-liked" : ""}`}
            title="Send a Like"
            aria-label="Like"
          >
            <FiHeart size={14} />
          </button>

          {/* Bottom Gradient Overlay */}
          <div className="compact-overlay">
            <div className="compact-name-row">
              <h5 className="compact-name">
                {profile.firstName}, {profile.age}
              </h5>
              {profile.rating && (
                <span className="compact-rating">
                  <FiStar size={11} className="compact-star-icon" /> {profile.rating}
                </span>
              )}
            </div>

            <p className="compact-location">
              <FiMapPin size={10} />
              <span>{profile.area ? profile.area.split('/')[0].trim() : profile.city}</span>
              {profile.distanceKm ? ` • ${profile.distanceKm}km` : ""}
            </p>

            {/* Quick Voice Note Pill */}
            <div className="mt-1">
              <VoiceIntroPlayer companion={profile} variant="compact" />
            </div>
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
              onOpenBookModal && onOpenBookModal(profile);
            }}
            className="compact-book-btn"
          >
            <FiZap size={12} /> Rent
          </button>
        </div>
      </div>
    );
  }

  /* =====================================================
     STANDARD / FEED CARD VARIANT
     ===================================================== */
  return (
    <div
      className={`profile-card position-relative ${className}`}
      onClick={handleCardClick}
      style={{ cursor: "pointer" }}
    >
      {/* Photo header */}
      <div className="profile-card-media">
        <img
          src={profile.photos?.[0] || "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600"}
          alt={profile.firstName}
          className="profile-card-img"
          loading="lazy"
        />

        {/* Top Badges */}
        <div className="profile-card-badge-left d-flex flex-column gap-1">
          {profile.availableNow && (
            <div className="badge-pill badge-available">
              <span className="pulse-dot" />
              Available Now
            </div>
          )}
          <span className="badge rounded-pill bg-dark bg-opacity-75 text-white" style={{ fontSize: "0.68rem" }}>
            {isFemale ? "💖 Rent GF" : "👔 Rent BF"}
          </span>
        </div>

        <div className="profile-card-badge-right">
          <div className="badge-pill badge-verified">
            <FiCheckCircle size={13} /> 18+ Verified
          </div>
        </div>

        <div className="profile-card-overlay">
          <div className="profile-card-name-row">
            <h4 className="profile-card-name">{profile.firstName}, {profile.age}</h4>
            {profile.rating && (
              <span className="profile-card-rating">
                <FiStar size={13} className="star-icon" /> {profile.rating}
              </span>
            )}
          </div>
          <p className="profile-card-location">
            <FiMapPin size={12} />
            {profile.area || profile.city}
            {profile.distanceKm ? ` • ${profile.distanceKm} km away` : ""}
          </p>

          <div className="mt-2">
            <VoiceIntroPlayer companion={profile} variant="compact" />
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="profile-card-body">
        <div>
          <p className="profile-card-bio">
            {profile.bio || "Friendly, polite and engaging conversationalist. Passionate about great food and wonderful social dates in NCR."}
          </p>

          <div className="profile-card-tags">
            {profile.interests?.slice(0, 3).map((item, i) => (
              <span key={i} className="tag-chip">{item}</span>
            )) || profile.companionActivities?.slice(0, 3).map((act, i) => (
              <span key={i} className="tag-chip">{act}</span>
            ))}
          </div>
        </div>

        <div className="profile-card-footer">
          <div className="profile-card-rate-row">
            <div className="rate-price-group">
              <span className="rate-amount">₹{profile.hourlyRate || 599}</span>
              <span className="rate-unit">/ hr</span>
            </div>
            <span className="rate-trust-badge">
              <FiCheckCircle size={11} className="text-success" /> Pay at meetup
            </span>
          </div>

          <div className="profile-card-actions">
            <div className="profile-card-actions-unified">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onLike && onLike(companionId);
                }}
                className={`btn-card-like ${profile.hasLiked ? "is-liked" : ""}`}
                title={profile.hasLiked ? "Liked" : "Like profile"}
                aria-label="Like"
              >
                <FiHeart size={16} />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenBookModal && onOpenBookModal(profile);
                }}
                className="btn-card-book"
              >
                <FiZap size={14} /> Book Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfileCard;
