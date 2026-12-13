import "./Auth.css";
import React, { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { uploadImageToCloudinary } from "../../services/uploadService";
import {
  INDIA_STATES,
  INDIA_STATES_AND_CITIES,
  matchIndianState
} from "../../constants/indiaLocations";
import {
  FiUser,
  FiMail,
  FiLock,
  FiEye,
  FiEyeOff,
  FiMapPin,
  FiArrowRight,
  FiArrowLeft,
  FiHeart,
  FiNavigation,
  FiCheck,
  FiCheckCircle,
  FiShield,
  FiAlertCircle,
  FiCamera
} from "react-icons/fi";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const STEPS = ["Account", "About you", "Location"];
const MIN_YEAR = 1945;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-z0-9._]{3,30}$/;

const daysInMonth = (year, month) => new Date(year, month, 0).getDate(); // month: 1-12

const calculateAgeFromDob = (dobStr) => {
  if (!dobStr) return 0;
  const birth = new Date(dobStr);
  if (isNaN(birth.getTime())) return 0;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
};

const getPasswordStrength = (pw) => {
  if (!pw) return { score: 0, label: "" };
  let score = 0;
  if (pw.length >= 6) score++;
  if (pw.length >= 10) score++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["Too short", "Weak", "Okay", "Good", "Strong"];
  return { score, label: pw.length < 6 ? labels[0] : labels[Math.max(score, 1)] };
};

/* Reusable field wrapper: visible label + hint + inline error */
const Field = ({ id, label, optional, hint, error, children }) => (
  <div className={`auth-field-group rg-field ${error ? "has-error" : ""}`}>
    <label className="rg-label" htmlFor={id}>
      {label}
      {optional && <span className="rg-optional">Optional</span>}
    </label>
    {children}
    {error ? (
      <p className="rg-error" id={`${id}-error`} role="alert">
        <FiAlertCircle size={13} /> {error}
      </p>
    ) : (
      hint && <p className="rg-hint">{hint}</p>
    )}
  </div>
);

const Register = () => {
  const currentYear = new Date().getFullYear();
  const maxAllowedYear = currentYear - 18;
  const yearOptions = useMemo(() => {
    const yrs = [];
    for (let y = maxAllowedYear; y >= MIN_YEAR; y--) yrs.push(y);
    return yrs;
  }, [maxAllowedYear]);

  const [step, setStep] = useState(0);

  // Step 1
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2
  const [firstName, setFirstName] = useState("");
  const [gender, setGender] = useState("FEMALE");
  const [photoUrl, setPhotoUrl] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [dobDay, setDobDay] = useState("");
  const [dobMonth, setDobMonth] = useState("");
  const [dobYear, setDobYear] = useState("");

  // Step 3
  const [locationMode, setLocationMode] = useState("manual");
  const [stateName, setStateName] = useState("");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [locationStatus, setLocationStatus] = useState("");
  const [isAdultConfirmed, setIsAdultConfirmed] = useState(false);

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const { register } = useAuth();
  const navigate = useNavigate();

  const dob = useMemo(() => {
    if (!dobDay || !dobMonth || !dobYear) return "";
    return `${dobYear}-${String(dobMonth).padStart(2, "0")}-${String(dobDay).padStart(2, "0")}`;
  }, [dobDay, dobMonth, dobYear]);

  const computedAge = useMemo(() => calculateAgeFromDob(dob), [dob]);
  const phoneDigits = phone.replace(/\D/g, "");
  const strength = useMemo(() => getPasswordStrength(password), [password]);
  const citySuggestions = useMemo(
    () => INDIA_STATES_AND_CITIES[stateName] || [],
    [stateName]
  );
  const dayCount = dobYear && dobMonth ? daysInMonth(Number(dobYear), Number(dobMonth)) : 31;

  const clearError = (key) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  /* ---------- DOB handlers (clamp day when month/year changes) ---------- */
  const handleDobMonth = (val) => {
    setDobMonth(val);
    if (dobDay && dobYear && Number(dobDay) > daysInMonth(Number(dobYear), Number(val))) setDobDay("");
    clearError("dob");
  };
  const handleDobYear = (val) => {
    setDobYear(val);
    if (dobDay && dobMonth && Number(dobDay) > daysInMonth(Number(val), Number(dobMonth))) setDobDay("");
    clearError("dob");
  };

  /* ---------- Location ---------- */
  const handleStateChange = (nextState) => {
    setStateName(nextState);
    setCity("");
    setLocationStatus("");
    clearError("stateName");
  };

  const handleFetchPresentLocation = () => {
    setLocationStatus("");
    if (!navigator.geolocation) {
      setLocationStatus("Your browser doesn't support location. Please choose your State and City.");
      return;
    }
    setFetchingLocation(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1&accept-language=en`,
            { headers: { Accept: "application/json" } }
          );
          if (!res.ok) throw new Error("Location lookup failed");
          const data = await res.json();
          const addr = data.address || {};

          const detectedState = matchIndianState(addr.state || "");
          const detectedCity =
            addr.city || addr.town || addr.municipality || addr.state_district || addr.county || "";
          const detectedArea =
            addr.suburb || addr.neighbourhood || addr.city_district || addr.road || addr.village || "";

          if (detectedState) setStateName(detectedState);
          if (detectedCity) setCity(detectedCity);
          if (detectedArea) setArea(detectedArea);

          setLocationMode("gps");
          setErrors((p) => ({ ...p, stateName: undefined, city: undefined }));
          setLocationStatus("✓ Location found. You can edit any field below.");
        } catch {
          setLocationStatus("We couldn't read your address. Please choose your State and City.");
        } finally {
          setFetchingLocation(false);
        }
      },
      (err) => {
        setFetchingLocation(false);
        setLocationStatus(
          err.code === 1
            ? "Location access was blocked. Please choose your State and City."
            : "We couldn't get your location. Please choose your State and City."
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  /* ---------- Validation per step ---------- */
  const validateStep = (s) => {
    const e = {};
    if (s === 0) {
      if (!EMAIL_RE.test(email.trim())) e.email = "Enter a valid email address, like name@example.com.";
      const cleanU = username.replace(/^@/, "").trim().toLowerCase();
      if (!USERNAME_RE.test(cleanU))
        e.username = "Choose a username (3-30 chars: letters, numbers, . or _).";
      if (phoneDigits && !/^[6-9]\d{9}$/.test(phoneDigits))
        e.phone = "Enter a 10-digit Indian mobile number.";
      if (password.length < 6) e.password = "Use at least 6 characters.";
    }
    if (s === 1) {
      if (firstName.trim().length < 2) e.firstName = "Enter your first name.";
      if (!dobDay || !dobMonth || !dobYear) e.dob = "Select your day, month and year of birth.";
      else if (computedAge < 18) e.dob = "You must be 18 or older to join Velora.";
    }
    if (s === 2) {
      if (!stateName) e.stateName = "Select your State or UT.";
      if (!city.trim()) e.city = "Enter your city.";
      if (!isAdultConfirmed) e.consent = "Please confirm you are 18+ and accept the Terms to continue.";
    }
    return e;
  };

  const goNext = () => {
    const e = validateStep(step);
    setErrors(e);
    if (Object.keys(e).length === 0) {
      setErrorMessage("");
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
    }
  };

  const goBack = () => {
    setErrors({});
    setErrorMessage("");
    setStep((s) => Math.max(s - 1, 0));
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    setErrorMessage("");

    if (step < STEPS.length - 1) {
      goNext();
      return;
    }

    // Re-validate everything before sending
    for (let s = 0; s < STEPS.length; s++) {
      const e = validateStep(s);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(s);
        return;
      }
    }

    setLoading(true);
    try {
      await register({
        email: email.trim(),
        username: username.replace(/^@/, "").trim().toLowerCase(),
        phone: phoneDigits,
        password,
        firstName: firstName.trim(),
        dob,
        age: computedAge,
        gender,
        state: stateName,
        city: city.trim(),
        area: area.trim() || city.trim(),
        photos: photoUrl ? [photoUrl] : undefined,
        isAdultConfirmed
      });
      navigate("/");
    } catch (err) {
      setErrorMessage(
        err.response?.data?.message || err.message || "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const isLast = step === STEPS.length - 1;

  return (
    <div className="velora-auth-root">
      <div className="auth-card-wrapper">
        {/* ================= LEFT PHOTO COLUMN ================= */}
        <div className="auth-photo-col">
          <div className="auth-crest-badge">
            <div className="auth-crest-heart-wrap">
              <FiHeart size={26} fill="rgba(255,255,255,0.25)" />
            </div>
            <span className="auth-crest-title">Velora</span>
          </div>

          <Link to="/login" className="auth-seam-tab">Log in</Link>

          <div className="auth-photo-footer rg-photo-footer">
            <h2 className="rg-photo-title">Good company, anywhere in India.</h2>
            <ul className="rg-perks">
              <li><FiShield size={16} /> <span>Every member is verified 18+</span></li>
              <li><FiMapPin size={16} /> <span>Find people in your city</span></li>
              <li><FiCheckCircle size={16} /> <span>SafeTrack™ keeps you covered</span></li>
            </ul>
            <Link to="/login" className="rg-photo-login">
              Already a member? Log in
            </Link>
          </div>
        </div>

        {/* ================= RIGHT FORM COLUMN ================= */}
        <div className="auth-form-col rg-form-col">
          <div className="auth-mobile-tabs d-flex d-md-none">
            <Link to="/login" className="auth-mobile-tab-btn">Log In</Link>
            <span className="auth-mobile-tab-btn active">Sign Up</span>
          </div>

          <h1 className="auth-heading">Create your account</h1>
          <p className="auth-subheading rg-sub">
            Takes about a minute. Velora is for adults aged 18 and over.
          </p>

          {/* Progress */}
          <ol className="rg-steps" aria-label="Sign up progress">
            {STEPS.map((label, i) => (
              <li
                key={label}
                className={`rg-step ${i === step ? "is-current" : ""} ${i < step ? "is-done" : ""}`}
                aria-current={i === step ? "step" : undefined}
              >
                <span className="rg-step-dot">{i < step ? <FiCheck size={13} /> : i + 1}</span>
                <span className="rg-step-label">{label}</span>
              </li>
            ))}
          </ol>

          {errorMessage && (
            <div className="rg-alert" role="alert">
              <FiAlertCircle size={16} />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* ---------------- STEP 1: ACCOUNT ---------------- */}
            {step === 0 && (
              <div className="rg-panel" key="step-0">
                <Field id="rg-email" label="Email address" error={errors.email}>
                  <div className="auth-field-wrapper">
                    <input
                      id="rg-email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      autoFocus
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
                      className="auth-input"
                      aria-invalid={!!errors.email}
                      aria-describedby={errors.email ? "rg-email-error" : undefined}
                    />
                    <FiMail size={18} className="auth-field-icon" />
                  </div>
                </Field>

                <Field
                  id="rg-username"
                  label="Username"
                  hint="Unique handle like Instagram — you can log in with it too."
                  error={errors.username}
                >
                  <div className="rg-phone-wrap">
                    <span className="rg-phone-prefix">@</span>
                    <input
                      id="rg-username"
                      type="text"
                      autoComplete="username"
                      maxLength={30}
                      placeholder="priya.sharma"
                      value={username}
                      onChange={(e) => {
                        const clean = e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9._]/g, "");
                        setUsername(clean);
                        clearError("username");
                      }}
                      className="auth-input rg-phone-input"
                      aria-invalid={!!errors.username}
                      aria-describedby={errors.username ? "rg-username-error" : undefined}
                    />
                  </div>
                </Field>

                <Field
                  id="rg-phone"
                  label="Mobile number"
                  optional
                  hint="Used for SafeTrack™ SMS alerts."
                  error={errors.phone}
                >
                  <div className="rg-phone-wrap">
                    <span className="rg-phone-prefix">+91</span>
                    <input
                      id="rg-phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      placeholder="98765 43210"
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value.replace(/\D/g, "")); clearError("phone"); }}
                      className="auth-input rg-phone-input"
                      aria-invalid={!!errors.phone}
                      aria-describedby={errors.phone ? "rg-phone-error" : undefined}
                    />
                  </div>
                </Field>

                <Field id="rg-password" label="Password" error={errors.password}>
                  <div className="auth-field-wrapper">
                    <input
                      id="rg-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="At least 6 characters"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                      className="auth-input"
                      aria-invalid={!!errors.password}
                      aria-describedby={errors.password ? "rg-password-error" : undefined}
                    />
                    <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                    >
                      {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                    </button>
                  </div>
                  {password && (
                    <div className="rg-strength" aria-live="polite">
                      <div className="rg-strength-bars">
                        {[1, 2, 3, 4].map((n) => (
                          <span
                            key={n}
                            className={`rg-strength-bar ${strength.score >= n && password.length >= 6 ? `lvl-${strength.score}` : ""}`}
                          />
                        ))}
                      </div>
                      <span className="rg-strength-label">{strength.label}</span>
                    </div>
                  )}
                </Field>
              </div>
            )}

            {/* ---------------- STEP 2: ABOUT YOU ---------------- */}
            {step === 1 && (
              <div className="rg-panel" key="step-1">
                <Field id="rg-firstname" label="First name" error={errors.firstName}>
                  <div className="auth-field-wrapper">
                    <input
                      id="rg-firstname"
                      type="text"
                      autoComplete="given-name"
                      autoFocus
                      placeholder="What should we call you?"
                      value={firstName}
                      onChange={(e) => { setFirstName(e.target.value); clearError("firstName"); }}
                      className="auth-input"
                      aria-invalid={!!errors.firstName}
                      aria-describedby={errors.firstName ? "rg-firstname-error" : undefined}
                    />
                    <FiUser size={18} className="auth-field-icon" />
                  </div>
                </Field>

                <div className="auth-field-group rg-field">
                  <span className="rg-label">Profile photo (optional)</span>
                  <label
                    className="d-flex align-items-center gap-3 p-2 rounded-3 border bg-light"
                    style={{ cursor: uploadingPhoto ? "not-allowed" : "pointer" }}
                  >
                    <img
                      src={
                        photoUrl ||
                        (gender === "MALE"
                          ? "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200"
                          : "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200")
                      }
                      alt="Profile preview"
                      className="rounded-circle object-fit-cover"
                      style={{ width: 48, height: 48, border: "2px solid #E11D48" }}
                    />
                    <div className="flex-grow-1">
                      <strong className="d-block small text-dark">
                        {uploadingPhoto
                          ? "Uploading to Cloudinary..."
                          : photoUrl
                          ? "Photo uploaded ✓ (Tap to change)"
                          : "Upload your profile photo"}
                      </strong>
                      <small className="text-muted">Shown on Home &amp; Discover cards</small>
                    </div>
                    <FiCamera size={18} className="text-danger me-2" />
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingPhoto}
                      style={{ display: "none" }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setUploadingPhoto(true);
                        setErrorMessage("");
                        try {
                          const uploaded = await uploadImageToCloudinary(file, "profiles");
                          setPhotoUrl(uploaded.url);
                        } catch (err) {
                          setErrorMessage(err.message || "Photo upload failed.");
                        } finally {
                          setUploadingPhoto(false);
                          e.target.value = "";
                        }
                      }}
                    />
                  </label>
                </div>

                <div className="auth-field-group rg-field">
                  <span className="rg-label" id="rg-gender-label">I am</span>
                  <div className="rg-seg" role="radiogroup" aria-labelledby="rg-gender-label">
                    {[
                      ["FEMALE", "Woman"],
                      ["MALE", "Man"],
                      ["OTHER", "Other"]
                    ].map(([val, text]) => (
                      <button
                        key={val}
                        type="button"
                        role="radio"
                        aria-checked={gender === val}
                        className={`rg-seg-btn ${gender === val ? "is-active" : ""}`}
                        onClick={() => setGender(val)}
                      >
                        {text}
                      </button>
                    ))}
                  </div>
                </div>

                <Field
                  id="rg-dob-day"
                  label="Date of birth"
                  hint="Required to verify you are 18 or older."
                  error={errors.dob}
                >
                  <div className="rg-dob-row" role="group" aria-label="Date of birth">
                    <select
                      id="rg-dob-day"
                      className="auth-select rg-select"
                      value={dobDay}
                      onChange={(e) => { setDobDay(e.target.value); clearError("dob"); }}
                      aria-label="Day"
                      aria-invalid={!!errors.dob}
                    >
                      <option value="">Day</option>
                      {Array.from({ length: dayCount }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    <select
                      className="auth-select rg-select"
                      value={dobMonth}
                      onChange={(e) => handleDobMonth(e.target.value)}
                      aria-label="Month"
                      aria-invalid={!!errors.dob}
                    >
                      <option value="">Month</option>
                      {MONTHS.map((m, i) => (
                        <option key={m} value={i + 1}>{m}</option>
                      ))}
                    </select>
                    <select
                      className="auth-select rg-select"
                      value={dobYear}
                      onChange={(e) => handleDobYear(e.target.value)}
                      aria-label="Year"
                      aria-invalid={!!errors.dob}
                    >
                      <option value="">Year</option>
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                  {dob && (
                    <span className={`auth-age-pill rg-age ${computedAge >= 18 ? "is-valid" : "is-invalid"}`}>
                      {computedAge >= 18 ? `${computedAge} years old` : "Under 18"}
                    </span>
                  )}
                </Field>
              </div>
            )}

            {/* ---------------- STEP 3: LOCATION ---------------- */}
            {step === 2 && (
              <div className="rg-panel" key="step-2">
                <button
                  type="button"
                  onClick={handleFetchPresentLocation}
                  disabled={fetchingLocation}
                  className={`rg-gps-btn ${locationMode === "gps" ? "is-active" : ""}`}
                >
                  <FiNavigation size={16} className={fetchingLocation ? "auth-spin" : ""} />
                  <span>{fetchingLocation ? "Finding your location…" : "Use my current location"}</span>
                </button>

                {locationStatus && (
                  <div
                    className={`auth-loc-status ${locationStatus.startsWith("✓") ? "is-ok" : "is-warn"}`}
                    role="status"
                  >
                    {locationStatus.startsWith("✓") && <FiCheckCircle size={13} />}
                    <span>{locationStatus}</span>
                  </div>
                )}

                <div className="rg-or"><span>or choose manually</span></div>

                <div className="rg-two-col">
                  <Field id="rg-state" label="State / UT" error={errors.stateName}>
                    <select
                      id="rg-state"
                      value={stateName}
                      onChange={(e) => handleStateChange(e.target.value)}
                      className="auth-select rg-select"
                      aria-invalid={!!errors.stateName}
                    >
                      <option value="">Select State / UT</option>
                      {INDIA_STATES.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </Field>

                  <Field id="rg-city" label="City" error={errors.city}>
                    <input
                      id="rg-city"
                      type="text"
                      list="velora-india-cities"
                      autoComplete="address-level2"
                      placeholder={stateName ? "Type or pick a city" : "Pick a state first"}
                      value={city}
                      onChange={(e) => { setCity(e.target.value); clearError("city"); }}
                      className="auth-input rg-input"
                      aria-invalid={!!errors.city}
                    />
                    <datalist id="velora-india-cities">
                      {citySuggestions.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </Field>
                </div>

                <Field id="rg-area" label="Area / locality" optional>
                  <input
                    id="rg-area"
                    type="text"
                    placeholder="e.g. Indiranagar, Bandra West"
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="auth-input rg-input"
                  />
                </Field>

                <div className={`rg-consent ${errors.consent ? "has-error" : ""}`}>
                  <label className="auth-checkbox-wrap rg-consent-label">
                    <input
                      type="checkbox"
                      checked={isAdultConfirmed}
                      onChange={(e) => { setIsAdultConfirmed(e.target.checked); clearError("consent"); }}
                    />
                    <span>
                      I confirm I am at least 18 years old and agree to Velora's{" "}
                      <Link to="/terms" target="_blank" className="rg-link">Terms</Link> and{" "}
                      <Link to="/privacy" target="_blank" className="rg-link">Privacy Policy</Link>.
                    </span>
                  </label>
                  {errors.consent && (
                    <p className="rg-error" role="alert">
                      <FiAlertCircle size={13} /> {errors.consent}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* ---------------- ACTIONS ---------------- */}
            <div className="rg-actions">
              {step > 0 && (
                <button type="button" className="rg-btn-back" onClick={goBack} disabled={loading}>
                  <FiArrowLeft size={17} />
                  <span>Back</span>
                </button>
              )}
              <button type="submit" className="auth-btn-primary rg-btn-next" disabled={loading}>
                {loading ? (
                  <>
                    <span className="rg-spinner" aria-hidden="true" />
                    <span>Creating account…</span>
                  </>
                ) : (
                  <>
                    <span>{isLast ? "Create account" : "Continue"}</span>
                    {!isLast && <FiArrowRight size={18} />}
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="auth-footer">
            <span>Already have an account?</span>
            <Link to="/login" className="auth-footer-link">Log in</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Register;