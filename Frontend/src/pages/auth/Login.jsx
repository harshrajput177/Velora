import "./Auth.css";
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  FiMail,
  FiEye,
  FiEyeOff,
  FiArrowRight,
  FiShield,
  FiHeart,
  FiMapPin,
  FiCheckCircle,
  FiAlertCircle
} from "react-icons/fi";

const Login = () => {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [errorMessage, setErrorMessage] = useState("");

  const { login } = useAuth();
  const navigate = useNavigate();

  const clearError = (key) =>
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));

  const validate = () => {
    const e = {};
    if (!loginId.trim()) e.loginId = "Enter your username or email address.";
    if (!password) e.password = "Enter your password.";
    return e;
  };

  const handleSubmit = async (ev) => {
    ev.preventDefault();
    setErrorMessage("");

    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;

    setLoading(true);
    try {
      await login(loginId.trim(), password);
      navigate("/");
    } catch (err) {
      setErrorMessage(
        err.response?.data?.message ||
          err.message ||
          "We couldn't log you in. Check your email and password and try again."
      );
    } finally {
      setLoading(false);
    }
  };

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

          <Link to="/register" className="auth-seam-tab">Sign up</Link>

          <div className="auth-photo-footer">
            <h2 className="rg-photo-title">Good to see you again.</h2>
            <ul className="rg-perks">
              <li><FiShield size={16} /> <span>Every member is verified 18+</span></li>
              <li><FiMapPin size={16} /> <span>Find people in your city</span></li>
              <li><FiCheckCircle size={16} /> <span>SafeTrack™ keeps you covered</span></li>
            </ul>
            <Link to="/register" className="rg-photo-login">
              New here? Create an account
            </Link>
          </div>
        </div>

        {/* ================= RIGHT FORM COLUMN ================= */}
        <div className="auth-form-col">
          <div className="auth-mobile-tabs d-flex d-md-none">
            <span className="auth-mobile-tab-btn active">Log In</span>
            <Link to="/register" className="auth-mobile-tab-btn">Sign Up</Link>
          </div>

          <h1 className="auth-heading">Welcome back</h1>
          <p className="auth-subheading">Log in to continue to your Velora account.</p>

          {errorMessage && (
            <div className="rg-alert" role="alert">
              <FiAlertCircle size={16} />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {/* EMAIL OR USERNAME */}
            <div className={`auth-field-group rg-field ${errors.loginId ? "has-error" : ""}`}>
              <label className="rg-label" htmlFor="lg-id">Username or email</label>
              <div className="auth-field-wrapper">
                <input
                  id="lg-id"
                  type="text"
                  inputMode="text"
                  autoComplete="username"
                  autoFocus
                  placeholder="username or you@example.com"
                  value={loginId}
                  onChange={(e) => { setLoginId(e.target.value); clearError("loginId"); }}
                  className="auth-input"
                  aria-invalid={!!errors.loginId}
                  aria-describedby={errors.loginId ? "lg-id-error" : undefined}
                />
                <FiMail size={18} className="auth-field-icon" />
              </div>
              {errors.loginId && (
                <p className="rg-error" id="lg-id-error" role="alert">
                  <FiAlertCircle size={13} /> {errors.loginId}
                </p>
              )}
            </div>

            {/* PASSWORD */}
            <div className={`auth-field-group rg-field ${errors.password ? "has-error" : ""}`}>
              <label className="rg-label" htmlFor="lg-password">Password</label>
              <div className="auth-field-wrapper">
                <input
                  id="lg-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
                  className="auth-input"
                  aria-invalid={!!errors.password}
                  aria-describedby={errors.password ? "lg-password-error" : undefined}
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
              {errors.password && (
                <p className="rg-error" id="lg-password-error" role="alert">
                  <FiAlertCircle size={13} /> {errors.password}
                </p>
              )}
            </div>

            {/* REMEMBER ME + FORGOT PASSWORD */}
            <div className="auth-options-row">
              <label className="auth-checkbox-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span>Remember me</span>
              </label>

              <Link to="/contact" className="auth-forgot-link">
                Forgot password?
              </Link>
            </div>

            <button type="submit" className="auth-btn-primary" disabled={loading}>
              {loading ? (
                <>
                  <span className="rg-spinner" aria-hidden="true" />
                  <span>Logging in…</span>
                </>
              ) : (
                <>
                  <span>Log in</span>
                  <FiArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="auth-footer">
            <span>New to Velora?</span>
            <Link to="/register" className="auth-footer-link">Create an account</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;