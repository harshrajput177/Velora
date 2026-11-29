import React, { useState } from "react";
import {
  FiShield,
  FiCheckCircle,
  FiX,
  FiUploadCloud,
  FiCamera,
  FiAlertCircle,
  FiLock,
  FiCreditCard
} from "react-icons/fi";
import confetti from "canvas-confetti";
import { useAuth } from "../../context/AuthContext";
import "./KycVerificationModal.css";

const KycVerificationModal = ({ show, onHide, onVerified }) => {
  const { user, profile, updateProfile } = useAuth();

  const [docType, setDocType] = useState("AADHAAR"); // "AADHAAR" | "PAN" | "DRIVING_LICENSE"
  const [idNumber, setIdNumber] = useState("");
  const [fullName, setFullName] = useState(
    profile ? `${profile.firstName} ${profile.lastName || ""}`.trim() : ""
  );
  const [dob, setDob] = useState("1998-06-15");
  const [frontImage, setFrontImage] = useState(null);
  const [selfieImage, setSelfieImage] = useState(null);
  const [step, setStep] = useState(1); // 1: Form, 2: Upload, 3: Verifying, 4: Success
  const [errorMsg, setErrorMsg] = useState("");

  if (!show) return null;

  // Masking helper
  const maskIdNumber = (num, type) => {
    const clean = num.replace(/\s+/g, "").toUpperCase();
    if (type === "AADHAAR") {
      const last4 = clean.slice(-4) || "8921";
      return `XXXX-XXXX-${last4}`;
    }
    const last4 = clean.slice(-4) || "492F";
    return `XXXXXX${last4}`;
  };

  const calculateAge = (birthDateString) => {
    const today = new Date();
    const birthDate = new Date(birthDateString);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age;
  };

  const handleNextToUpload = (e) => {
    e.preventDefault();
    setErrorMsg("");

    if (!idNumber.trim()) {
      setErrorMsg("Please enter your Government ID document number.");
      return;
    }

    if (docType === "AADHAAR") {
      const digitsOnly = idNumber.replace(/\D/g, "");
      if (digitsOnly.length !== 12) {
        setErrorMsg("Aadhaar Card number must be exactly 12 digits.");
        return;
      }
    } else if (docType === "PAN") {
      const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i;
      if (!panRegex.test(idNumber.trim())) {
        setErrorMsg("Invalid PAN format. Example: ABCDE1234F");
        return;
      }
    }

    const age = calculateAge(dob);
    if (age < 18) {
      setErrorMsg("Strict 18+ policy: You must be at least 18 years old to verify on Velora.");
      return;
    }

    setStep(2);
  };

  const handleSimulateUpload = (side) => {
    if (side === "front") {
      setFrontImage(
        "https://images.unsplash.com/photo-1589829545856-d10d557cf95f?w=400&auto=format&fit=crop&q=80"
      );
    } else if (side === "selfie") {
      setSelfieImage(
        profile?.photos?.[0] ||
          "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&auto=format&fit=crop&q=80"
      );
    }
  };

  const handleStartVerification = () => {
    setErrorMsg("");
    setStep(3); // Analyzing

    setTimeout(() => {
      // Complete verification
      const masked = maskIdNumber(idNumber, docType);
      const kycRecord = {
        verified: true,
        docType,
        idNumberMasked: masked,
        fullName,
        verifiedAge: calculateAge(dob),
        verifiedAt: new Date().toISOString(),
        status: "APPROVED"
      };

      try {
        localStorage.setItem("velora_user_kyc", JSON.stringify(kycRecord));
      } catch (e) {
        /* ignore */
      }

      setStep(4);
      try {
        confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } });
      } catch (e) {
        /* ignore */
      }

      if (onVerified) onVerified(kycRecord);
    }, 1800);
  };

  return (
    <div className="vkyc-overlay" onClick={onHide}>
      <div className="vkyc-modal" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onHide} className="vkyc-close-btn" aria-label="Close">
          <FiX size={18} />
        </button>

        {/* STEP 1: FORM DETAILS */}
        {step === 1 && (
          <div>
            <div className="vkyc-header">
              <div className="vkyc-icon-badge">
                <FiShield size={24} />
              </div>
              <h3 className="vkyc-title">18+ Identity Verification</h3>
              <p className="vkyc-sub">
                Velora requires verified Government ID (Aadhaar or PAN) to maintain complete safety, trust, and legal compliance for all meetups.
              </p>
            </div>

            {errorMsg && (
              <div className="vkyc-error-box">
                <FiAlertCircle size={15} />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleNextToUpload}>
              {/* Document Type Selector */}
              <div className="vkyc-field">
                <label className="vkyc-label">Select Government ID Document</label>
                <div className="vkyc-doc-toggle">
                  <button
                    type="button"
                    className={`vkyc-doc-btn ${docType === "AADHAAR" ? "is-selected" : ""}`}
                    onClick={() => {
                      setDocType("AADHAAR");
                      setIdNumber("");
                    }}
                  >
                    <FiCreditCard size={15} />
                    <span>Aadhaar Card (UIDAI)</span>
                  </button>
                  <button
                    type="button"
                    className={`vkyc-doc-btn ${docType === "PAN" ? "is-selected" : ""}`}
                    onClick={() => {
                      setDocType("PAN");
                      setIdNumber("");
                    }}
                  >
                    <FiLock size={15} />
                    <span>PAN Card</span>
                  </button>
                </div>
              </div>

              {/* ID Number */}
              <div className="vkyc-field">
                <label className="vkyc-label">
                  {docType === "AADHAAR" ? "12-Digit Aadhaar Number" : "10-Digit PAN Number"}
                </label>
                <input
                  type="text"
                  value={idNumber}
                  onChange={(e) => setIdNumber(e.target.value)}
                  placeholder={docType === "AADHAAR" ? "e.g. 5421 8932 4921" : "e.g. ABCDE1234F"}
                  className="vkyc-input"
                  maxLength={docType === "AADHAAR" ? 14 : 10}
                  required
                />
                <span className="vkyc-hint">
                  🔒 Data Privacy Guarantee: Number is masked (XXXX-XXXX-1234) in compliance with DPDP Act 2023.
                </span>
              </div>

              {/* Full Legal Name */}
              <div className="vkyc-field">
                <label className="vkyc-label">Full Legal Name (As on Government ID)</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Kabir Malhotra"
                  className="vkyc-input"
                  required
                />
              </div>

              {/* Date of Birth */}
              <div className="vkyc-field">
                <label className="vkyc-label">Date of Birth (Must be 18+)</label>
                <input
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  max="2008-01-01"
                  className="vkyc-input"
                  required
                />
              </div>

              <button type="submit" className="vkyc-submit-btn">
                Continue to ID Photo Upload &rarr;
              </button>
            </form>
          </div>
        )}

        {/* STEP 2: PHOTO & SELFIE UPLOAD */}
        {step === 2 && (
          <div>
            <div className="vkyc-header">
              <div className="vkyc-icon-badge">
                <FiCamera size={24} />
              </div>
              <h3 className="vkyc-title">Upload {docType} &amp; Face Selfie</h3>
              <p className="vkyc-sub">
                Capture or upload clear photos of your {docType === "AADHAAR" ? "Aadhaar Card" : "PAN Card"} and a quick selfie to verify 18+ identity.
              </p>
            </div>

            <div className="vkyc-upload-grid">
              {/* Document Front Photo */}
              <div className="vkyc-upload-box" onClick={() => handleSimulateUpload("front")}>
                {frontImage ? (
                  <div className="vkyc-preview-wrap">
                    <img src={frontImage} alt="ID Front" className="vkyc-preview-img" />
                    <span className="vkyc-uploaded-tag">
                      <FiCheckCircle size={13} /> {docType} Uploaded
                    </span>
                  </div>
                ) : (
                  <div className="vkyc-upload-placeholder">
                    <FiUploadCloud size={28} className="text-danger" />
                    <span className="vkyc-upload-title">Front Side of {docType}</span>
                    <span className="vkyc-upload-sub">Tap to upload or take photo</span>
                  </div>
                )}
              </div>

              {/* Live Selfie */}
              <div className="vkyc-upload-box" onClick={() => handleSimulateUpload("selfie")}>
                {selfieImage ? (
                  <div className="vkyc-preview-wrap">
                    <img src={selfieImage} alt="Live Selfie" className="vkyc-preview-img" />
                    <span className="vkyc-uploaded-tag">
                      <FiCheckCircle size={13} /> Selfie Verified
                    </span>
                  </div>
                ) : (
                  <div className="vkyc-upload-placeholder">
                    <FiCamera size={28} className="text-danger" />
                    <span className="vkyc-upload-title">Quick Face Selfie</span>
                    <span className="vkyc-upload-sub">Match face with ID document</span>
                  </div>
                )}
              </div>
            </div>

            <div className="vkyc-actions-row">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="vkyc-back-btn"
              >
                &larr; Back
              </button>
              <button
                type="button"
                onClick={handleStartVerification}
                className="vkyc-submit-btn flex-1"
              >
                Verify &amp; Activate 18+ Badge
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: ANALYZING SIMULATION */}
        {step === 3 && (
          <div className="vkyc-verifying-state">
            <div className="vkyc-spinner-wrap">
              <div className="vkyc-spinner" />
              <FiShield size={28} className="vkyc-spinner-icon" />
            </div>
            <h4 className="vkyc-title mt-3">Verifying Government ID...</h4>
            <div className="vkyc-verify-steps">
              <div className="vkyc-check-step">
                <FiCheckCircle size={15} className="text-success" />
                <span>Checking 18+ Age Requirement (DOB: {dob})</span>
              </div>
              <div className="vkyc-check-step">
                <FiCheckCircle size={15} className="text-success" />
                <span>Validating {docType} document authenticity</span>
              </div>
              <div className="vkyc-check-step">
                <FiCheckCircle size={15} className="text-success" />
                <span>Encrypting and masking personal identification data</span>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: SUCCESS */}
        {step === 4 && (
          <div className="vkyc-success-state">
            <div className="vkyc-success-icon">
              <FiCheckCircle size={36} />
            </div>
            <h3 className="vkyc-title">KYC Identity Verified!</h3>
            <p className="vkyc-sub">
              Congratulations <strong>{fullName}</strong>. Your <strong>{docType}</strong> has been verified. You now hold the official <strong>18+ Govt ID Verified Member</strong> trust badge across Velora.
            </p>

            <div className="vkyc-verified-badge-card">
              <FiShield size={20} className="text-success" />
              <div>
                <strong>18+ Government ID Verified</strong>
                <span>{maskIdNumber(idNumber, docType)} • Safe Community Outings</span>
              </div>
            </div>

            <button type="button" onClick={onHide} className="vkyc-submit-btn w-100">
              Done &amp; Return to Profile
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default KycVerificationModal;
