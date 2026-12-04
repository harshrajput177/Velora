import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import {
  FiX,
  FiCheck,
  FiShield,
  FiZap,
  FiStar,
  FiLock
} from "react-icons/fi";
import confetti from "canvas-confetti";
import { fetchSubscriptionApi, activateSubscriptionApi } from "../../services/apiService";
import "./SubscriptionModal.css";

const PLANS = [
  {
    id: "silver-connect",
    name: "Silver Connect",
    shortName: "Silver",
    price: 299,
    period: "month",
    periodLabel: "/ month",
    badge: "Starter",
    popular: false,
    savings: null,
    perMonthText: "₹299/mo",
    tagline: "Essential companion connects",
    description: "Ideal for occasional companion outings in Delhi NCR.",
    features: [
      "5 Companion Direct Connects / month",
      "Pay Companion in hand at meetup",
      "Standard In-App Messaging",
      "SafeTrack™ GPS Live Protection",
      "Verified 100% Public Venues"
    ]
  },
  {
    id: "vip-gold",
    name: "VIP Gold Pass",
    shortName: "VIP Gold",
    price: 499,
    period: "month",
    periodLabel: "/ month",
    badge: "Most Popular",
    popular: true,
    savings: null,
    perMonthText: "₹499/mo",
    tagline: "Unlimited connects & direct booking",
    description: "Unlimited connects, direct booking & zero platform commissions.",
    features: [
      "Unlimited Direct Connects with Companions",
      "Unlimited Outing & Rental Bookings",
      "100% Direct Cash/UPI in Hand to Companion",
      "₹0 Platform Commission on Outings",
      "Secret Admirer Signals & Mystery Vault",
      "Priority Instant Chat & Audio Calls",
      "SafeTrack™ Automated 30-min Check-in"
    ]
  },
  {
    id: "diamond-club",
    name: "Diamond Elite",
    shortName: "Diamond",
    price: 999,
    period: "3 months",
    periodLabel: "/ 3 months",
    badge: "Save 33%",
    popular: false,
    savings: "Save 33% (₹333/mo)",
    perMonthText: "₹333/mo",
    tagline: "VIP status & personal concierge",
    description: "Exclusive concierge pairing & premium member status.",
    features: [
      "Everything in VIP Gold Pass",
      "Verified VIP Profile Badge",
      "Priority Booking with Top 5.0★ Companions",
      "Direct WhatsApp / Call Verification",
      "Dedicated 24/7 Concierge Support",
      "Early Access to New Companion Photo Drops"
    ]
  }
];

const SubscriptionModal = ({ show, onHide, onSubscribed }) => {
  const [currentSub, setCurrentSub] = useState({ planId: "free", planName: "Free Explorer", active: false });
  const [selectedPlanId, setSelectedPlanId] = useState("vip-gold");
  const [processing, setProcessing] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [showAllPerks, setShowAllPerks] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const touchStartY = useRef(null);

  // Close on Escape and lock background scroll
  useEffect(() => {
    if (!show) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") onHide();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setSuccessMessage("");
    setErrorMessage("");
    fetchSubscriptionApi()
      .then((sub) => {
        if (sub) setCurrentSub(sub);
      })
      .catch(() => {});
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [show, onHide]);

  if (!show) return null;

  const handleSelectPlan = (planId) => {
    if (planId !== selectedPlanId) setShowAllPerks(false);
    setSelectedPlanId(planId);
  };

  // Swipe-down-to-close for the mobile bottom sheet
  const dragProps = {
    onTouchStart: (e) => {
      touchStartY.current = e.touches[0].clientY;
      setDragging(true);
    },
    onTouchMove: (e) => {
      if (touchStartY.current === null) return;
      const dy = e.touches[0].clientY - touchStartY.current;
      setDragY(dy > 0 ? dy : 0);
    },
    onTouchEnd: () => {
      const shouldClose = dragY > 110;
      touchStartY.current = null;
      setDragging(false);
      setDragY(0);
      if (shouldClose && onHide) onHide();
    }
  };

  const handleSubscribe = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setErrorMessage("");

    const chosenPlan = PLANS.find((p) => p.id === selectedPlanId) || PLANS[1];

    try {
      const updated = await activateSubscriptionApi({
        planId: chosenPlan.id,
        planName: chosenPlan.name,
        price: chosenPlan.price,
        period: chosenPlan.period
      });

      setCurrentSub(updated);
      setSuccessMessage(`🎉 ${chosenPlan.name} is now active! You can now connect and book companions with zero platform fees.`);

      try {
        confetti({ particleCount: 140, spread: 80, origin: { y: 0.6 } });
      } catch (err) {
        console.log("Confetti trigger:", err);
      }

      if (onSubscribed) onSubscribed(updated);

      setTimeout(() => {
        if (onHide) onHide();
      }, 1500);
    } catch (err) {
      setErrorMessage(err.message || "Could not activate membership. Please log in and try again.");
    } finally {
      setProcessing(false);
    }
  };

  const selectedPlanObj = PLANS.find((p) => p.id === selectedPlanId) || PLANS[1];

  const onCardKey = (e, planId) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleSelectPlan(planId);
    }
  };

  // Render via React Portal directly into document.body to prevent parent container clipping
  return createPortal(
    <div className="vsub-overlay" onClick={onHide}>
      <div
        className="vsub-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vsub-title-id"
        onClick={(e) => e.stopPropagation()}
        style={
          dragY > 0 || dragging
            ? { transform: `translateY(${dragY}px)`, transition: dragging ? "none" : "transform 0.2s ease", animation: "none" }
            : undefined
        }
      >
        {/* Mobile Drag Pill */}
        <div className="vsub-grab d-md-none" onClick={onHide} {...dragProps}>
          <span className="vsub-mobile-handle" />
        </div>

        {/* Header */}
        <header className="vsub-header" {...dragProps}>
          <div className="vsub-header-content">
            <div className="vsub-badge-pill">
              <FiStar size={11} className="vsub-star-icon" />
              <span>Velora VIP Pass</span>
            </div>
            <h2 id="vsub-title-id" className="vsub-title">Connect &amp; Book Pass</h2>
            <p className="vsub-subtitle">
              One simple membership to connect with verified companions. Pay companions directly in hand!
            </p>
          </div>
          <button
            type="button"
            onClick={onHide}
            className="vsub-close-btn"
            aria-label="Close modal"
          >
            <FiX size={18} />
          </button>
        </header>

        {/* Scrollable Body Content */}
        <div className="vsub-body">
          {successMessage && (
            <div className="vsub-alert-success">
              <FiCheck size={18} />
              <span>{successMessage}</span>
            </div>
          )}

          {/* Pay in-hand highlight */}
          <div className="vsub-quick-trust">
            <div className="vsub-trust-chip">
              <span className="vsub-trust-icon">🤝</span>
              <span className="vsub-trust-txt">
                <strong>Pay In-Hand:</strong>{" "}
                <span className="d-none d-md-inline">Rental fees paid directly to companion (Cash/UPI) at meetup. ₹0 platform booking fees.</span>
                <span className="d-md-none">pay your companion directly at meetup. ₹0 platform fees.</span>
              </span>
            </div>
          </div>

          {/* =========================================================
              MOBILE: stacked radio cards, selected plan expands
              ========================================================= */}
          <div className="vsub-m-section d-md-none">
            <p className="vsub-m-heading">Choose your plan</p>

            <div className="vsub-m-list" role="radiogroup" aria-label="Membership plans">
              {PLANS.map((plan) => {
                const isSelected = selectedPlanId === plan.id;
                const isCurrent = currentSub?.planId === plan.id && currentSub?.status === "ACTIVE";
                const isQuarterly = plan.period === "3 months";
                const monthly = isQuarterly ? Math.round(plan.price / 3) : plan.price;
                const visibleFeats = showAllPerks ? plan.features : plan.features.slice(0, 4);
                const hiddenCount = plan.features.length - 4;

                return (
                  <div
                    key={plan.id}
                    role="radio"
                    aria-checked={isSelected}
                    tabIndex={0}
                    onClick={() => handleSelectPlan(plan.id)}
                    onKeyDown={(e) => onCardKey(e, plan.id)}
                    className={`vsub-m-card ${isSelected ? "is-selected" : ""} ${
                      plan.popular ? "is-popular" : ""
                    }`}
                  >
                    {plan.badge && (
                      <span className={`vsub-m-ribbon ${plan.popular ? "ribbon-popular" : ""} ${
                        plan.savings ? "ribbon-save" : ""
                      }`}>
                        {plan.badge}
                      </span>
                    )}

                    <div className="vsub-m-top">
                      <span className={`vsub-m-radio ${isSelected ? "is-checked" : ""}`} aria-hidden="true">
                        {isSelected && <FiCheck size={13} />}
                      </span>

                      <div className="vsub-m-info">
                        <div className="vsub-m-name-row">
                          <span className="vsub-m-plan-name">{plan.name}</span>
                          {isCurrent && <span className="vsub-m-active-tag">Active</span>}
                        </div>
                        <span className="vsub-m-tagline">{plan.tagline}</span>
                      </div>

                      <div className="vsub-m-price-col">
                        <span className="vsub-m-price">₹{monthly}</span>
                        <span className="vsub-m-per">/ month</span>
                      </div>
                    </div>

                    {isQuarterly && (
                      <p className="vsub-m-billed">
                        Billed ₹{plan.price} every 3 months
                      </p>
                    )}

                    {isSelected && (
                      <div className="vsub-m-feats-wrap">
                        <ul className="vsub-m-feats">
                          {visibleFeats.map((feat, idx) => (
                            <li key={idx}>
                              <span className="vsub-m-feat-icon"><FiCheck size={10} /></span>
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            className="vsub-m-more"
                            onClick={(e) => {
                              e.stopPropagation();
                              setShowAllPerks((v) => !v);
                            }}
                          >
                            {showAllPerks ? "Show fewer benefits" : `+ ${hiddenCount} more benefits`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* =========================================================
              DESKTOP VIEW: Full 3-Column Cards Grid (>=768px)
              ========================================================= */}
          <div className="vsub-plans-grid d-none d-md-grid">
            {PLANS.map((plan) => {
              const isSelected = selectedPlanId === plan.id;
              const isCurrent = currentSub?.planId === plan.id && currentSub?.status === "ACTIVE";

              return (
                <div
                  key={plan.id}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`vsub-plan-card ${isSelected ? "is-selected" : ""} ${
                    plan.popular ? "is-popular" : ""
                  }`}
                  role="button"
                  tabIndex={0}
                >
                  {plan.badge && (
                    <span className={`vsub-plan-badge ${plan.popular ? "badge-popular" : ""}`}>
                      {plan.badge}
                    </span>
                  )}

                  <div className="vsub-plan-head">
                    <h3 className="vsub-plan-name">{plan.name}</h3>
                    <div className="vsub-price-row">
                      <span className="vsub-price-num">₹{plan.price}</span>
                      <span className="vsub-price-period">/ {plan.period}</span>
                    </div>
                    {plan.savings ? (
                      <span className="vsub-savings-chip">{plan.savings}</span>
                    ) : (
                      <p className="vsub-plan-desc">{plan.description}</p>
                    )}
                  </div>

                  <div className="vsub-plan-divider" />

                  <ul className="vsub-features-list">
                    {plan.features.map((feat, idx) => (
                      <li key={idx}>
                        <FiCheck size={14} className="vsub-feat-check" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="vsub-select-btn-wrap">
                    <button
                      type="button"
                      onClick={() => handleSelectPlan(plan.id)}
                      className={`vsub-select-btn ${isSelected ? "btn-is-active" : ""}`}
                    >
                      {isCurrent ? "Current Plan ✓" : isSelected ? "Selected Plan" : "Choose Plan"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Trust Guarantees Row */}
          <div className="vsub-trust-row">
            <div className="vsub-trust-item">
              <FiShield size={14} className="vsub-trust-ico" />
              <span>100% Verified Companions</span>
            </div>
            <div className="vsub-trust-item">
              <FiZap size={14} className="vsub-trust-ico" />
              <span>Zero Booking Commissions</span>
            </div>
            <div className="vsub-trust-item">
              <FiLock size={14} className="vsub-trust-ico" />
              <span>Cancel Anytime with 1-Click</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer className="vsub-footer">
          <div className="vsub-footer-summary d-none d-md-block">
            <span className="vsub-footer-label">Selected Membership:</span>
            <strong className="vsub-footer-val">
              {selectedPlanObj.name} (₹{selectedPlanObj.price} / {selectedPlanObj.period})
            </strong>
          </div>

          {/* Mobile summary line */}
          <div className="vsub-m-summary d-md-none">
            <div className="vsub-m-sum-left">
              <span className="vsub-m-sum-label">Total today</span>
              <span className="vsub-m-sum-total">₹{selectedPlanObj.price}</span>
            </div>
            <div className="vsub-m-sum-right">
              <span className="vsub-m-sum-plan">
                {selectedPlanObj.shortName} · {selectedPlanObj.period === "3 months" ? "Every 3 months" : "Monthly"}
              </span>
              <span className="vsub-m-sum-note">Cancel anytime</span>
            </div>
          </div>

          <div className="vsub-footer-actions">
            <button type="button" onClick={onHide} className="vsub-btn-cancel d-none d-md-inline-flex">
              Close
            </button>
            <button
              type="button"
              disabled={processing}
              onClick={handleSubscribe}
              className="vsub-btn-confirm"
            >
              {processing ? (
                "Activating Pass..."
              ) : (
                <>
                  <FiZap size={16} /> Activate {selectedPlanObj.name} — ₹{selectedPlanObj.price}
                </>
              )}
            </button>
          </div>

          <div className="vsub-footer-security d-md-none">
            <FiLock size={11} /> 100% Secure • Instant Access • Pay companion in-hand
          </div>
        </footer>
      </div>
    </div>,
    document.body
  );
};

export default SubscriptionModal;