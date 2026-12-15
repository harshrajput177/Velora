import React, { useState } from "react";
import {
  FiCalendar,
  FiMapPin,
  FiClock,
  FiX,
  FiCheck,
  FiCoffee,
  FiAward,
  FiFilm,
  FiMoon,
  FiShoppingBag,
  FiMusic,
  FiHeart,
  FiMessageCircle
} from "react-icons/fi";
import confetti from "canvas-confetti";
import { createDateRequestApi, openConversationApi } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import "./DateRequestModal.css";

const activities = [
  { id: "coffee", name: "Coffee & Cafe", icon: <FiCoffee size={18} />, desc: "Casual cafe hangout" },
  { id: "dinner", name: "Dinner & Food", icon: <FiAward size={18} />, desc: "Fine dining experience" },
  { id: "movie", name: "Movie Night", icon: <FiFilm size={18} />, desc: "Cinema together" },
  { id: "walk", name: "Night Walk", icon: <FiMoon size={18} />, desc: "Scenic stroll" },
  { id: "shopping", name: "Shopping", icon: <FiShoppingBag size={18} />, desc: "Mall companion" },
  { id: "event", name: "Live Event", icon: <FiMusic size={18} />, desc: "Concerts & shows" }
];

const DateRequestModal = ({ show, onHide, partner, onSuccess }) => {
  const { user } = useAuth();
  const myId = user?.id || user?._id ? String(user.id || user._id) : "";
  const partnerUserId = partner?.userId || partner?.user?._id || partner?.user || "";
  const isOwnProfile = Boolean(myId && partnerUserId && String(partnerUserId) === myId);
  const [activity, setActivity] = useState("coffee");
  const [date, setDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split("T")[0];
  });
  const [time, setTime] = useState("18:30");
  const [venue, setVenue] = useState("Blue Tokai Cafe");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  if (!show || !partner) return null;

  const selectedActivity = activities.find(a => a.id === activity);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isOwnProfile) {
      alert("You cannot send a date request to your own profile.");
      return;
    }
    setLoading(true);

    try {
      const selectedAct = activities.find((a) => a.id === activity)?.name || "Cafe Outing";
      const targetId = partner._id || partner.id || partner.customId;
      const newDate = await createDateRequestApi({
        companionId: targetId,
        date,
        time,
        location: venue,
        message: `${selectedAct}${notes ? ` — ${notes}` : ""}`
      });

      await openConversationApi(targetId).catch(() => {});

      try {
        confetti({ particleCount: 100, spread: 70, origin: { y: 0.5 } });
      } catch (err) {
        console.log(err);
      }

      alert(`✨ Date invitation sent to ${partner.firstName}! Open chat to confirm.`);
      if (onSuccess) onSuccess(newDate);
      onHide();
    } catch (err) {
      alert(err.message || "Could not send date request.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="date-modal-overlay" onClick={onHide}>
      <div className="date-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* HEADER */}
        <div className="date-modal-header">
          <div className="header-content">
            <div className="header-avatar">
              <img src={partner?.photos?.[0] || "https://via.placeholder.com/60"} alt={partner?.firstName} />
            </div>
            <div className="header-info">
              <h2 className="header-title">Plan a date with {partner?.firstName}</h2>
              <p className="header-subtitle">Let&apos;s make it special</p>
            </div>
          </div>
          <button className="close-btn" onClick={onHide} aria-label="Close">
            <FiX size={24} />
          </button>
        </div>

        {/* FORM */}
        <form onSubmit={handleSubmit} className="date-form">
          <div className="form-body">
            {/* ACTIVITY SELECTION */}
            <div className="form-section">
              <label className="section-label">
                <span className="emoji"><FiHeart size={15} /></span>
                Choose an Experience
              </label>
              <div className="activity-grid">
                {activities.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => setActivity(act.id)}
                    className={`activity-card ${activity === act.id ? "active" : ""}`}
                  >
                    <div className="activity-emoji">{act.icon}</div>
                    <div className="activity-name">{act.name}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* DATE & TIME */}
            <div className="form-section">
              <label className="section-label">
                <span className="emoji"><FiCalendar size={15} /></span>
                When &amp; Where
              </label>
              <div className="datetime-grid">
                <div className="input-group">
                  <label className="input-label">Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="input-field"
                    required
                  />
                </div>
                <div className="input-group">
                  <label className="input-label">Time</label>
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="input-field"
                    required
                  />
                </div>
              </div>
            </div>

            {/* VENUE */}
            <div className="form-section">
              <label className="section-label">
                <span className="emoji"><FiMapPin size={15} /></span>
                Public Venue
              </label>
              <input
                type="text"
                placeholder="e.g., Blue Tokai Cafe, CyberHub"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="input-field"
                required
              />
              <p className="input-hint">Always meet at public, busy venues for safety</p>
            </div>

            {/* NOTES */}
            <div className="form-section">
              <label className="section-label">
                <span className="emoji"><FiMessageCircle size={15} /></span>
                Message (Optional)
              </label>
              <textarea
                rows={3}
                placeholder="Share what you're looking forward to..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="input-field textarea"
              />
            </div>

            {/* SAFETY INFO */}
            <div className="safety-box">
              <div className="safety-item">
                <FiCheck size={18} />
                <span>100% public venue verified</span>
              </div>
              <div className="safety-item">
                <FiCheck size={18} />
                <span>SafeTrack GPS enabled automatically</span>
              </div>
            </div>
          </div>

          {/* FOOTER */}
          <div className="form-footer">
            <button type="button" className="btn-cancel" onClick={onHide}>
              Cancel
            </button>
            <button type="submit" disabled={loading} className="btn-submit">
              {loading ? (
                <>
                  <span className="spinner"></span>
                  Sending...
                </>
              ) : (
                <>
                  <span>✈️</span>
                  Send Invitation
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default DateRequestModal;
