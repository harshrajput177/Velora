import React, { useState, useMemo, useEffect } from "react";
import ProfileCard from "../../components/profile/ProfileCard";
import CompanionBookingModal from "../../components/companion/CompanionBookingModal";
import { fetchAvailableCompanions, createMatchApi, normalizeCompanion } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { useNavigate } from "react-router-dom";
import {
  FiZap,
  FiMapPin,
  FiGrid,
  FiList,
  FiArrowLeft,
  FiCheckCircle,
  FiStar,
  FiClock,
  FiSliders,
  FiHeart,
  FiUser,
} from "react-icons/fi";
import confetti from "canvas-confetti";
import "./AvailableNow.css";

const AvailableNow = () => {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket() || {};
  const myId = user?.id || user?._id;

  // Filters & layout state
  const [allAvailable, setAllAvailable] = useState([]);
  const [loading, setLoading] = useState(true);
  const [genderFilter, setGenderFilter] = useState("ALL"); // "ALL" | "FEMALE" | "MALE"
  const [cityFilter, setCityFilter] = useState("ALL"); // "ALL" | "Gurgaon" | "Delhi" | "Noida"
  const [nearbyOnly, setNearbyOnly] = useState(false); // <= 2.5km
  const [sortBy, setSortBy] = useState("recommended"); // "recommended" | "nearest" | "rating" | "priceAsc"
  const [viewMode, setViewMode] = useState("grid"); // "grid" (2-col compact) | "list" (1-col feed)
  const [bookCompanion, setBookCompanion] = useState(null);
  const [toastMsg, setToastMsg] = useState("");

  useEffect(() => {
    setLoading(true);
    fetchAvailableCompanions()
      .then((list) =>
        setAllAvailable(
          myId ? list.filter((c) => String(c.userId || "") !== String(myId)) : list
        )
      )
      .catch(() => setAllAvailable([]))
      .finally(() => setLoading(false));
  }, [myId]);

  useEffect(() => {
    if (!socket) return undefined;
    const handleUpdated = (updated) => {
      const normalized = normalizeCompanion(updated);
      if (!normalized) return;
      setAllAvailable((prev) => {
        if (!normalized.availableNow) {
          return prev.filter((c) => c._id !== normalized._id && c.id !== normalized.id);
        }
        const exists = prev.some((c) => c._id === normalized._id || c.id === normalized.id);
        if (exists) {
          return prev.map((c) => (c._id === normalized._id || c.id === normalized.id ? normalized : c));
        }
        return [normalized, ...prev];
      });
    };
    socket.on("companion:updated", handleUpdated);
    return () => socket.off("companion:updated", handleUpdated);
  }, [socket]);

  // Filtered & sorted companions
  const displayedCompanions = useMemo(() => {
    let list = [...allAvailable];

    // Gender filter
    if (genderFilter !== "ALL") {
      list = list.filter((c) => c.gender === genderFilter);
    }

    // City filter
    if (cityFilter !== "ALL") {
      list = list.filter(
        (c) => c.city && c.city.toLowerCase() === cityFilter.toLowerCase()
      );
    }

    // Nearby distance filter (<= 2.5 km)
    if (nearbyOnly) {
      list = list.filter((c) => c.distanceKm && c.distanceKm <= 2.5);
    }

    // Sorting
    if (sortBy === "nearest") {
      list.sort((a, b) => (a.distanceKm || 99) - (b.distanceKm || 99));
    } else if (sortBy === "rating") {
      list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (sortBy === "priceAsc") {
      list.sort((a, b) => (a.hourlyRate || 0) - (b.hourlyRate || 0));
    }

    return list;
  }, [allAvailable, genderFilter, cityFilter, nearbyOnly, sortBy]);

  // Counts for tabs & badges
  const femaleCount = useMemo(
    () => allAvailable.filter((c) => c.gender === "FEMALE").length,
    [allAvailable]
  );
  const maleCount = useMemo(
    () => allAvailable.filter((c) => c.gender === "MALE").length,
    [allAvailable]
  );

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 2800);
  };

  const handleLike = async (companionId) => {
    if (!isAuthenticated) return navigate("/login");
    const comp = allAvailable.find((c) => (c._id || c.id || c.userId) === companionId || c.userId === companionId);
    if (!comp) return;
    try {
      await createMatchApi(comp._id || comp.id);
      try {
        confetti({ particleCount: 80, spread: 60, origin: { y: 0.8 } });
      } catch (e) {
        /* ignore */
      }
      showToast(`❤️ Liked ${comp.firstName}! Added to your Matches.`);
    } catch (err) {
      showToast(err.message || "Could not like companion.");
    }
  };

  const handleOpenBookModal = (comp) => {
    if (!isAuthenticated) return navigate("/login");
    setBookCompanion(comp);
  };

  const resetAllFilters = () => {
    setGenderFilter("ALL");
    setCityFilter("ALL");
    setNearbyOnly(false);
    setSortBy("recommended");
  };

  return (
    <div className="avail-page-container">
      {/* Toast Notification */}
      {toastMsg && (
        <div className="avail-toast" role="status" aria-live="polite">
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Top Bar Navigation & Live Status */}
      <div className="avail-topbar">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="avail-back-btn"
          title="Go Back"
          aria-label="Go back"
        >
          <FiArrowLeft size={18} />
          <span className="d-none d-sm-inline">Back</span>
        </button>

        <div className="avail-status-badges">
          <div className="avail-live-chip">
            <span className="avail-pulse-dot" />
            <span className="avail-live-text">LIVE NOW</span>
            <span className="avail-eta-text">• 20–30m Arrival</span>
          </div>

          <div className="avail-counter-chip">
            <strong>{displayedCompanions.length}</strong>
            <span>Active</span>
          </div>
        </div>
      </div>

      {/* Hero Header */}
      <div className="avail-header-wrap">
        <div className="avail-zap-badge">
          <FiZap size={22} />
        </div>
        <div>
          <h1 className="avail-title">Available Right Now</h1>
          <p className="avail-sub">
            Verified companions in Delhi NCR ready to connect in person within
            20–30 minutes
          </p>
        </div>
      </div>

      {/* Gender Switcher Tabs */}
      <div className="avail-tabs-container">
        <div className="avail-gender-tabs">
          <button
            type="button"
            className={`avail-gender-tab ${genderFilter === "ALL" ? "is-active" : ""}`}
            onClick={() => setGenderFilter("ALL")}
          >
            All <span>({allAvailable.length})</span>
          </button>
          <button
            type="button"
            className={`avail-gender-tab ${genderFilter === "FEMALE" ? "is-active" : ""}`}
            onClick={() => setGenderFilter("FEMALE")}
          >
            <FiHeart size={14} /> Women <span>({femaleCount})</span>
          </button>
          <button
            type="button"
            className={`avail-gender-tab ${genderFilter === "MALE" ? "is-active" : ""}`}
            onClick={() => setGenderFilter("MALE")}
          >
            <FiUser size={14} /> Men <span>({maleCount})</span>
          </button>
        </div>
      </div>

      {/* Location Filter Chips Row */}
      <div className="avail-location-row">
        <div className="avail-location-chips">
          <button
            type="button"
            className={`avail-loc-chip ${cityFilter === "ALL" ? "is-selected" : ""}`}
            onClick={() => setCityFilter("ALL")}
          >
            <FiMapPin size={13} /> All Delhi NCR
          </button>
          <button
            type="button"
            className={`avail-loc-chip ${cityFilter === "Gurgaon" ? "is-selected" : ""}`}
            onClick={() => setCityFilter("Gurgaon")}
          >
            Gurgaon
          </button>
          <button
            type="button"
            className={`avail-loc-chip ${cityFilter === "Delhi" ? "is-selected" : ""}`}
            onClick={() => setCityFilter("Delhi")}
          >
            Delhi
          </button>
          <button
            type="button"
            className={`avail-loc-chip ${cityFilter === "Noida" ? "is-selected" : ""}`}
            onClick={() => setCityFilter("Noida")}
          >
            Noida
          </button>
          <button
            type="button"
            className={`avail-loc-chip avail-nearby-chip ${nearbyOnly ? "is-selected" : ""}`}
            onClick={() => setNearbyOnly(!nearbyOnly)}
          >
            <FiClock size={13} /> Nearby (&le; 2.5 km)
          </button>
        </div>
      </div>

      {/* Toolbar: Sort + View Mode Toggle */}
      <div className="avail-toolbar">
        <div className="avail-sort-wrap">
          <FiSliders size={14} className="avail-sort-icon" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="avail-sort-select"
            aria-label="Sort companions"
          >
            <option value="recommended">Recommended</option>
            <option value="nearest">Nearest First</option>
            <option value="rating">Top Rated (4.9+)</option>
            <option value="priceAsc">Price: Low to High</option>
          </select>
        </div>

        <div className="avail-view-toggle">
          <button
            type="button"
            className={`avail-view-btn ${viewMode === "grid" ? "is-active" : ""}`}
            onClick={() => setViewMode("grid")}
            title="Compact Grid View (2 per row on mobile)"
            aria-label="Grid view"
          >
            <FiGrid size={15} />
            <span className="d-none d-md-inline">Grid</span>
          </button>
          <button
            type="button"
            className={`avail-view-btn ${viewMode === "list" ? "is-active" : ""}`}
            onClick={() => setViewMode("list")}
            title="Feed Card View"
            aria-label="List view"
          >
            <FiList size={16} />
            <span className="d-none d-md-inline">Feed</span>
          </button>
        </div>
      </div>

      {/* Companions Grid / List */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-danger" role="status" />
          <p className="text-muted small mt-2">Fetching live available companions...</p>
        </div>
      ) : displayedCompanions.length === 0 ? (
        <div className="avail-empty-box">
          <div className="avail-empty-icon">
            <FiZap size={32} />
          </div>
          <h4 className="avail-empty-title">No companions found right now</h4>
          <p className="avail-empty-desc">
            No companion matches the selected location or gender filter at this
            instant. Broaden your search to see all instant-arrival companions!
          </p>
          <button
            type="button"
            onClick={resetAllFilters}
            className="avail-reset-btn"
          >
            Show All Available ({allAvailable.length})
          </button>
        </div>
      ) : (
        <div
          className={
            viewMode === "grid"
              ? "row g-2 g-sm-3 g-md-4"
              : "row g-3 g-md-4"
          }
        >
          {displayedCompanions.map((c) => (
            <div
              key={c.userId || c.id}
              className={
                viewMode === "grid"
                  ? "col-6 col-sm-6 col-md-4 col-xl-3"
                  : "col-12 col-sm-6 col-lg-4 col-xl-3"
              }
            >
              <ProfileCard
                profile={c}
                variant={viewMode === "grid" ? "compact" : "default"}
                onLike={handleLike}
                onOpenBookModal={handleOpenBookModal}
              />
            </div>
          ))}
        </div>
      )}

      {/* Booking Modal */}
      <CompanionBookingModal
        show={!!bookCompanion}
        onHide={() => setBookCompanion(null)}
        companion={bookCompanion}
      />
    </div>
  );
};

export default AvailableNow;
