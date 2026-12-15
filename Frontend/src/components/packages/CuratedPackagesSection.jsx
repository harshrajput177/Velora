import React, { useState, useEffect } from "react";
import { FiClock, FiMapPin, FiCheckCircle, FiStar, FiZap } from "react-icons/fi";
import { CURATED_PACKAGES } from "../../constants/curatedPackages";
import { fetchCompanions } from "../../services/apiService";
import CompanionBookingModal from "../companion/CompanionBookingModal";
import { useAuth } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import "./CuratedPackagesSection.css";

const CuratedPackagesSection = ({ companion = null }) => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [selectedPackage, setSelectedPackage] = useState(null);
  const [bookCompanion, setBookCompanion] = useState(null);
  const [liveCompanions, setLiveCompanions] = useState([]);

  useEffect(() => {
    if (companion) return;
    fetchCompanions({ limit: 12 })
      .then(({ companions }) => setLiveCompanions(companions))
      .catch(() => setLiveCompanions([]));
  }, [companion]);

  const packagesList = companion
    ? CURATED_PACKAGES.filter((p) =>
        p.recommendedCompanions.includes(companion.customId || companion._id || companion.id)
      ).length > 0
      ? CURATED_PACKAGES.filter((p) =>
          p.recommendedCompanions.includes(companion.customId || companion._id || companion.id)
        )
      : CURATED_PACKAGES.slice(0, 3)
    : CURATED_PACKAGES;

  const handleBookPackage = (pkg) => {
    if (!isAuthenticated) return navigate("/login");

    let compToBook = companion;
    if (!compToBook) {
      const recId = pkg.recommendedCompanions?.[0];
      compToBook =
        liveCompanions.find((c) => (c.customId || c._id || c.id) === recId) ||
        liveCompanions[0];
    }
    if (!compToBook) {
      alert("No verified companions available right now.");
      return;
    }

    // Pre-populate booking modal with package details
    const customCompanionBooking = {
      ...compToBook,
      defaultActivity: pkg.title,
      defaultVenue: pkg.location,
      defaultDuration: pkg.durationHours,
      defaultTotal: pkg.price,
      isPackage: true,
      packageTitle: pkg.title
    };

    setBookCompanion(customCompanionBooking);
  };

  return (
    <section className="curated-section">
      <div className="curated-header">
        <div className="curated-title-group">
          <div className="curated-pill-badge">
            <FiZap size={13} />
            <span>VIP Experiences</span>
          </div>
          <h3 className="curated-title">
            {companion
              ? `Curated Experiences with ${companion.firstName}`
              : "Curated VIP Outing Experiences"}
          </h3>
          <p className="curated-sub">
            All-inclusive, pre-designed dates in Delhi NCR. Zero planning stress, 100% verified.
          </p>
        </div>
      </div>

      <div className="curated-scroll-wrap">
        <div className="curated-grid">
          {packagesList.map((pkg) => (
            <div key={pkg.id} className="curated-card">
              {/* Media image */}
              <div className="curated-media">
                <img src={pkg.image} alt={pkg.title} className="curated-img" loading="lazy" />
                <span
                  className="curated-badge-pill"
                  style={{ background: pkg.badgeColor || "#E11D48" }}
                >
                  {pkg.badge}
                </span>
                <div className="curated-meta-strip">
                  <span>
                    <FiClock size={12} /> {pkg.durationHours} hrs
                  </span>
                  <span>
                    <FiMapPin size={12} /> {pkg.city}
                  </span>
                </div>
              </div>

              {/* Body */}
              <div className="curated-body">
                <div className="curated-rating-row">
                  <span className="curated-rating">
                    <FiStar size={12} className="star-fill" /> {pkg.rating}
                  </span>
                  <span className="curated-reviews-count">({pkg.reviewsCount} booked)</span>
                </div>

                <h4 className="curated-pkg-title">{pkg.title}</h4>
                <p className="curated-desc">{pkg.description}</p>

                {/* Inclusions */}
                <div className="curated-inclusions">
                  {pkg.inclusions.slice(0, 3).map((inc, i) => (
                    <div key={i} className="curated-inc-item">
                      <FiCheckCircle size={12} className="text-success flex-shrink-0" />
                      <span>{inc}</span>
                    </div>
                  ))}
                </div>

                {/* Footer price & book button */}
                <div className="curated-footer">
                  <div className="curated-price-wrap">
                    <span className="curated-price">₹{pkg.price.toLocaleString("en-IN")}</span>
                    <span className="curated-price-label">All-Inclusive</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleBookPackage(pkg)}
                    className="curated-book-btn d-inline-flex align-items-center gap-1"
                  >
                    <FiStar size={14} /> Book Date
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <CompanionBookingModal
        show={!!bookCompanion}
        onHide={() => setBookCompanion(null)}
        companion={bookCompanion}
      />
    </section>
  );
};

export default CuratedPackagesSection;
