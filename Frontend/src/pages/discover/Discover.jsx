import React, { useState, useEffect, useCallback } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import ProfileCard from "../../components/profile/ProfileCard";
import CompanionBookingModal from "../../components/companion/CompanionBookingModal";
import { fetchCompanions, createMatchApi, normalizeCompanion } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import confetti from "canvas-confetti";
import { FiCheckCircle, FiZap, FiGrid, FiList } from "react-icons/fi";
import "./Discover.css";

const Discover = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { socket } = useSocket() || {};
  const [profiles, setProfiles] = useState([]);
  const [gender, setGender] = useState(searchParams.get("gender") || "ALL");
  const [activity, setActivity] = useState(searchParams.get("activity") || "all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [viewMode, setViewMode] = useState("grid"); // "grid" | "list"
  const [bookCompanion, setBookCompanion] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const mode = searchParams.get("mode") || "discover";

  useEffect(() => {
    const urlGender = searchParams.get("gender");
    if (urlGender) setGender(urlGender);
  }, [searchParams]);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const { companions } = await fetchCompanions({
        limit: 50,
        gender: gender !== "ALL" ? gender : undefined
      });
      let filtered = companions;
      if (activity && activity !== "all") {
        filtered = filtered.filter((p) =>
          p.companionActivities?.some((a) => a.toLowerCase().includes(activity.toLowerCase()))
        );
      }
      if (verifiedOnly) {
        filtered = filtered.filter((p) => p.idProofVerified);
      }
      setProfiles(filtered);
    } catch (err) {
      setErrorMsg(err.message || "Failed to fetch companions from server.");
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, [gender, activity, verifiedOnly]);

  useEffect(() => {
    loadProfiles();
  }, [mode, loadProfiles]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdated = (updated) => {
      const normalized = normalizeCompanion(updated);
      if (!normalized) return;
      setProfiles((prev) => {
        const exists = prev.some((p) => p._id === normalized._id || p.id === normalized.id);
        if (exists) {
          return prev.map((p) => (p._id === normalized._id || p.id === normalized.id ? normalized : p));
        }
        return [normalized, ...prev];
      });
    };
    socket.on("companion:updated", handleUpdated);
    return () => socket.off("companion:updated", handleUpdated);
  }, [socket]);

  const handleLike = async (targetUserId) => {
    if (!isAuthenticated) return navigate("/login");
    const companion = profiles.find((c) => (c._id || c.id || c.userId) === targetUserId || c.userId === targetUserId);
    if (!companion) return;
    try {
      await createMatchApi(companion._id || companion.id);
      try {
        confetti({ particleCount: 100, spread: 70 });
      } catch (err) {
        console.log(err);
      }
      alert(`🎉 Mutual Match with ${companion.firstName}! You can chat now in Messages.`);
    } catch (err) {
      alert(err.message || "Could not create match.");
    }
  };

  return (
    <div className="discover-page-container">
      {/* Title & Filter Bar */}
      <div className="discover-header-wrap">
        <div>
          <h2 className="discover-title">
            {mode === "dates" ? "Romantic Dates & Plans" : mode === "companion" ? "Social Companions" : "Discover in Delhi NCR"}
          </h2>
          <p className="discover-sub">Filtered by proximity, real-time availability and 18+ verified reputation</p>
        </div>

        {/* Filter Pills */}
        <div className="discover-filter-bar">
          <select value={gender} onChange={e => setGender(e.target.value)} className="discover-select">
            <option value="ALL">All Genders</option>
            <option value="FEMALE">Girlfriends (GF)</option>
            <option value="MALE">Boyfriends (BF)</option>
          </select>

          <select value={activity} onChange={e => setActivity(e.target.value)} className="discover-select">
            <option value="all">All Occasions</option>
            <option value="coffee">Coffee & Cafe</option>
            <option value="dinner">Fine Dining</option>
            <option value="movie">Movie Night</option>
            <option value="shopping">Shopping</option>
            <option value="walk">Night Walk</option>
            <option value="talk">Conversation</option>
          </select>

          <button
            type="button"
            onClick={() => setVerifiedOnly(!verifiedOnly)}
            className={`btn-filter-pill ${verifiedOnly ? "is-active" : ""}`}
          >
            <FiCheckCircle size={14} /> 18+ Verified Only
          </button>

          <button
            type="button"
            onClick={() => navigate("/available-now")}
            className="btn-filter-pill btn-quick-avail"
            title="View companions available right now"
          >
            <FiZap size={14} /> Available Now
          </button>
        </div>
      </div>

      {/* View Switcher Sub-bar */}
      <div className="discover-subbar">
        <span className="discover-count-text">
          Showing <strong>{profiles.length}</strong> companions
        </span>

        <div className="discover-view-toggle">
          <button
            type="button"
            className={`view-toggle-btn ${viewMode === "grid" ? "is-active" : ""}`}
            onClick={() => setViewMode("grid")}
            title="Compact Grid View (2 per row on mobile)"
          >
            <FiGrid size={15} />
          </button>
          <button
            type="button"
            className={`view-toggle-btn ${viewMode === "list" ? "is-active" : ""}`}
            onClick={() => setViewMode("list")}
            title="Feed Card View"
          >
            <FiList size={16} />
          </button>
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-danger" role="status" />
          <p className="text-muted small mt-2">Finding companions near you...</p>
        </div>
      ) : profiles.length === 0 ? (
        <div className="discover-empty-card">
          <h5>{errorMsg ? "Could not connect to server" : "No companions matched these filters."}</h5>
          <p>{errorMsg || "Try broadening your filter criteria or exploring all occasions."}</p>
          <button
            type="button"
            onClick={() => { setGender("ALL"); setActivity("all"); setVerifiedOnly(false); loadProfiles(); }}
            className="btn-reset-filters"
          >
            {errorMsg ? "Retry" : "Reset Filters"}
          </button>
        </div>
      ) : (
        <div className={viewMode === "grid" ? "row g-2 g-sm-3 g-md-4" : "row g-3 g-md-4"}>
          {profiles.map(p => (
            <div
              key={p.userId || p.id}
              className={viewMode === "grid" ? "col-6 col-sm-6 col-lg-4 col-xl-3" : "col-12 col-sm-6 col-lg-4 col-xl-3"}
            >
              <ProfileCard
                profile={p}
                variant={viewMode === "grid" ? "compact" : "default"}
                onLike={handleLike}
                onOpenDateModal={partner => {
                  if (!isAuthenticated) return navigate("/login");
                }}
                onOpenBookModal={companion => {
                  if (!isAuthenticated) return navigate("/login");
                  setBookCompanion(companion);
                }}
              />
            </div>
          ))}
        </div>
      )}

      <CompanionBookingModal
        show={!!bookCompanion}
        onHide={() => setBookCompanion(null)}
        companion={bookCompanion}
      />
    </div>
  );
};

export default Discover;
