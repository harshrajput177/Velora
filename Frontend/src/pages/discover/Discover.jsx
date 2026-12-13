import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import ProfileCard from "../../components/profile/ProfileCard";
import CompanionBookingModal from "../../components/companion/CompanionBookingModal";
import { fetchCompanions, createMatchApi, normalizeCompanion } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { toast } from "../../utils/toast";
import confetti from "canvas-confetti";
import { FiCheckCircle, FiZap, FiGrid, FiList, FiSearch, FiX } from "react-icons/fi";
import "./Discover.css";

const Discover = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket() || {};
  const myId = user?.id || user?._id;
  const [profiles, setProfiles] = useState([]);
  const [gender, setGender] = useState(searchParams.get("gender") || "ALL");
  const [activity, setActivity] = useState(searchParams.get("activity") || "all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") || "");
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
      let filtered = myId
        ? companions.filter((p) => String(p.userId || "") !== String(myId))
        : companions;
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
      toast.success(`Mutual Match with ${companion.firstName}! Chat unlocked in Messages.`);
    } catch (err) {
      toast.error(err.message || "Could not create match.");
    }
  };

  const visibleProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter((p) => {
      const hay = [
        p.firstName,
        p.lastName,
        p.city,
        p.area,
        p.bio,
        ...(p.interests || []),
        ...(p.companionActivities || [])
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [profiles, searchQuery]);

  return (
    <div className="discover-page-container">
      {/* Title & Filter Bar */}
      <div className="discover-header-wrap">
        <div>
          <h2 className="discover-title">
            {mode === "dates" ? "Dates & social plans" : mode === "companion" ? "Social companions" : "Find your companion"}
          </h2>
          <p className="discover-sub">Every profile is ID-verified and 18+. Filter by who you want to meet and what you&apos;re planning.</p>
        </div>

        {/* Search + Filter Pills */}
        <div className="discover-controls-col">
          <div className="discover-search-wrap">
            <FiSearch size={16} className="discover-search-icon" />
            <input
              type="text"
              className="discover-search-input"
              placeholder="Search by name, city, or interest..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="discover-search-clear"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
              >
                <FiX size={14} />
              </button>
            )}
          </div>

          <div className="discover-filter-bar">
          <select value={gender} onChange={e => setGender(e.target.value)} className="discover-select">
            <option value="ALL">All Companions</option>
            <option value="FEMALE">Women</option>
            <option value="MALE">Men</option>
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
            title="View members active right now"
          >
            <FiZap size={14} /> Active Now
          </button>
        </div>
        </div>
      </div>

      {/* View Switcher Sub-bar */}
      <div className="discover-subbar">
        <span className="discover-count-text">
          Showing <strong>{visibleProfiles.length}</strong> members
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
        <div className="row g-3 g-md-4">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
            <div key={n} className="col-6 col-md-4 col-xl-3">
              <div className="velora-skel-card">
                <div className="velora-skel" style={{ height: viewMode === "grid" ? 190 : 260, borderRadius: 0 }} />
                <div className="p-3">
                  <div className="velora-skel mb-2" style={{ height: 16, width: "65%" }} />
                  <div className="velora-skel" style={{ height: 12, width: "45%" }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : visibleProfiles.length === 0 ? (
        <div className="discover-empty-card">
          <h5>{errorMsg ? "Could not connect to server" : "No members matched these filters."}</h5>
          <p>{errorMsg || "Try clearing your search or broadening your filter criteria."}</p>
          <button
            type="button"
            onClick={() => { setSearchQuery(""); setGender("ALL"); setActivity("all"); setVerifiedOnly(false); loadProfiles(); }}
            className="btn-reset-filters"
          >
            {errorMsg ? "Retry" : "Reset Filters"}
          </button>
        </div>
      ) : (
        <div className={viewMode === "grid" ? "row g-2 g-sm-3 g-md-4" : "row g-3 g-md-4"}>
          {visibleProfiles.map(p => (
            <div
              key={p.userId || p.id}
<<<<<<< HEAD
              className={viewMode === "grid" ? "col-12 col-sm-6 col-md-4 col-xl-3" : "col-12 col-sm-6 col-md-4 col-xl-3"}
=======
              className={viewMode === "grid" ? "col-6 col-md-4 col-xl-3" : "col-12 col-sm-6 col-md-4 col-xl-3"}
>>>>>>> d223343f75dae98ac2d235333bcf966f94c7ce07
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
