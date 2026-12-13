import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  FiStar,
  FiCheckCircle,
  FiShield,
  FiMessageSquare,
  FiPlus
} from "react-icons/fi";
import { fetchCompanionReviewsApi } from "../../services/apiService";
import { useSocket } from "../../context/SocketContext";
import RateMeetupModal from "./RateMeetupModal";
import "./ReviewsList.css";
import { PLACEHOLDER_AVATAR } from "../../utils/avatar";

const ReviewsList = ({ targetUser, canRate = true }) => {
  const { socket } = useSocket() || {};
  const [showRateModal, setShowRateModal] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [apiRating, setApiRating] = useState(null);

  const companionId = targetUser?._id || targetUser?.id || targetUser?.customId;

  const loadReviews = useCallback(async () => {
    if (!companionId) return;
    try {
      const data = await fetchCompanionReviewsApi(companionId);
      setReviews(data.reviews || []);
      if (data.companionRating) setApiRating(data.companionRating);
    } catch {
      setReviews([]);
    }
  }, [companionId]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    if (!socket || !companionId) return undefined;
    const handleNewReview = (payload) => {
      if (payload?.companionId === companionId || payload?.companion?._id === companionId) {
        loadReviews();
      }
    };
    socket.on("review:created", handleNewReview);
    return () => socket.off("review:created", handleNewReview);
  }, [socket, companionId, loadReviews]);

  const stats = useMemo(() => {
    const count = reviews.length;
    const breakdown = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    const tagCounts = {};
    let sum = 0;

    reviews.forEach((r) => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      breakdown[star] += 1;
      sum += Number(r.rating || 5);
      (r.tags || []).forEach((t) => {
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      });
    });

    const average =
      count > 0
        ? (sum / count).toFixed(1)
        : apiRating
        ? Number(apiRating).toFixed(1)
        : "5.0";

    const topTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([tag]) => tag);

    return { count, breakdown, average, topTags };
  }, [reviews, apiRating]);

  const handleReviewAdded = () => {
    loadReviews();
  };

  return (
    <div className="vrev-container">
      {/* Header with Title and "Rate" CTA */}
      <div className="vrev-header-row">
        <div>
          <div className="vrev-badge">
            <FiShield size={12} className="text-danger" />
            <span>Verified Ratings &amp; Trust</span>
          </div>
          <h2 className="vrev-title">Friendship Reviews &amp; Ratings</h2>
          <p className="vrev-subtitle">
            Authentic feedback from verified companion meetups in Delhi NCR.
          </p>
        </div>

        {canRate && (
          <button
            type="button"
            onClick={() => setShowRateModal(true)}
            className="vrev-rate-btn"
          >
            <FiPlus size={15} /> Rate as a Friend
          </button>
        )}
      </div>

      {/* Ratings Summary Card */}
      <div className="vrev-summary-card">
        <div className="vrev-score-side">
          <div className="vrev-big-score">
            <span>{stats.average}</span>
            <FiStar size={24} className="vrev-star-gold" />
          </div>
          <span className="vrev-score-sub">out of 5.0</span>
          <span className="vrev-meetups-count">
            Based on {stats.count} verified outings
          </span>
        </div>

        <div className="vrev-bars-side">
          {[5, 4, 3, 2, 1].map((star) => {
            const count = stats.breakdown[star] || 0;
            const pct = stats.count > 0 ? Math.round((count / stats.count) * 100) : 0;
            return (
              <div key={star} className="vrev-bar-row">
                <span className="vrev-bar-label">{star} ★</span>
                <div className="vrev-bar-track">
                  <div className="vrev-bar-fill" style={{ width: `${pct}%` }} />
                </div>
                <span className="vrev-bar-count">{pct}%</span>
              </div>
            );
          })}
        </div>

        <div className="vrev-badges-side">
          <span className="vrev-badges-title">Top Friend Qualities:</span>
          <div className="vrev-badges-cloud">
            {stats.topTags.map((tag, idx) => (
              <span key={idx} className="vrev-quality-chip">
                <FiCheckCircle size={12} className="text-success" />
                <span>{tag}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Reviews List */}
      <div className="vrev-feed">
        {reviews.length === 0 ? (
          <div className="vrev-empty">
            <FiMessageSquare size={28} className="text-muted mb-2" />
            <p>No reviews yet. Be the first to share your experience with {targetUser?.firstName || "this friend"}!</p>
          </div>
        ) : (
          reviews.map((rev) => {
            const author =
              rev.authorName ||
              (rev.client?.firstName ? `${rev.client.firstName} ${rev.client.lastName || ""}`.trim() : null) ||
              "Velora Member";
            const authorPic =
              rev.authorPhoto ||
              rev.client?.photos?.[0] ||
              PLACEHOLDER_AVATAR;
            const dateStr = rev.createdAt
              ? new Date(rev.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
              : rev.date || "";

            return (
              <article key={rev._id || rev.id} className="vrev-card">
                <div className="vrev-card-head">
                  <img
                    src={authorPic}
                    alt={author}
                    className="vrev-card-avatar"
                  />
                  <div className="vrev-card-meta">
                    <div className="vrev-card-name-row">
                      <strong className="vrev-card-author">{author}</strong>
                      <span className="vrev-verified-tag">
                        <FiCheckCircle size={11} /> Verified Outing
                      </span>
                    </div>
                    <span className="vrev-card-activity">
                      {rev.activity || "Companion Outing"}{dateStr ? ` · ${dateStr}` : ""}
                    </span>
                  </div>

                  <div className="vrev-card-stars">
                    {[...Array(5)].map((_, i) => (
                      <FiStar
                        key={i}
                        size={14}
                        className={i < rev.rating ? "star-active" : "star-inactive"}
                      />
                    ))}
                    <strong className="vrev-card-rating-num">{rev.rating}.0</strong>
                  </div>
                </div>

                {rev.tags && rev.tags.length > 0 && (
                  <div className="vrev-card-tags">
                    {rev.tags.map((t, idx) => (
                      <span key={idx} className="vrev-tag-pill">
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                <p className="vrev-card-comment">“{rev.comment}”</p>
              </article>
            );
          })
        )}
      </div>

      {/* Clean Language & Respect Guarantee Note */}
      <div className="vrev-policy-banner">
        <FiShield size={16} className="text-danger flex-shrink-0" />
        <div>
          <strong>Velora Anti-Abuse &amp; Respect Shield:</strong>
          <p>
            All ratings &amp; comments undergo automated profanity filtration. Vulgar, abusive, or sexual language is strictly prohibited and immediately blocked from being posted.
          </p>
        </div>
      </div>

      {/* Rating Modal */}
      {showRateModal && (
        <RateMeetupModal
          show={showRateModal}
          onHide={() => setShowRateModal(false)}
          targetCompanion={targetUser}
          onReviewSubmitted={handleReviewAdded}
        />
      )}
    </div>
  );
};

export default ReviewsList;
