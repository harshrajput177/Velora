import "./Auth.css";
import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import {
  FiMail,
  FiLock,
  FiEye,
  FiEyeOff,
  FiArrowRight,
  FiCheck,
  FiShield,
  FiHeart
} from "react-icons/fi";

const COUPLE_HERO_IMAGE =
  "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=1200&auto=format&fit=crop&q=80";

const Login = () => {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setLoading(true);
    try {
      await login(loginId, password);
      navigate("/");
    } catch (err) {
      setErrorMessage(
        err.response?.data?.message || err.message || "Invalid credentials"
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="velora-auth-root">
            <div className="auth-card-wrapper">
        {/* ================= LEFT PHOTO HERO COLUMN ================= */}
        <div className="auth-photo-col">
          {/* Top Hanging Badge */}
          <div className="auth-crest-badge">
            <div className="auth-crest-heart-wrap">
              <FiHeart size={26} fill="rgba(255,255,255,0.25)" />
            </div>
            <span className="auth-crest-title">Velora</span>
          </div>

          {/* Seam Pill Tab (Desktop) */}
          <Link to="/register" className="auth-seam-tab">
            Sign up
          </Link>

          {/* Bottom Link in Photo (Desktop) */}
          <div className="auth-photo-footer">
            <Link to="/register" className="btn-social-google text-decoration-none">
              <span>Create a New Verified Account</span>
            </Link>
          </div>
        </div>

        {/* ================= RIGHT FORM COLUMN ================= */}
        <div className="auth-form-col">
          {/* Mobile Switch Tabs (Visible on Mobile) */}
          <div className="auth-mobile-tabs d-flex d-md-none">
            <span className="auth-mobile-tab-btn active">Log In</span>
            <Link to="/register" className="auth-mobile-tab-btn">Sign Up</Link>
          </div>

          <h1 className="auth-heading">Welcome to Velora</h1>
          <p className="auth-subheading">
            Sign in to access your luxury adult social companionship concierge
          </p>

          {errorMessage && (
            <div className="alert alert-danger py-2 px-3 small rounded-3 mb-3 d-flex align-items-center gap-2">
              <span>⚠️</span>
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit}>
            {/* EMAIL INPUT WITH ICON ON RIGHT */}
            <div className="auth-field-group">
              <div className="auth-field-wrapper">
                <input
                  type="text"
                  required
                  placeholder="Email Address *"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  className="auth-input"
                  autoComplete="username"
                />
                <FiMail size={18} className="auth-field-icon" />
              </div>
            </div>

            {/* PASSWORD INPUT WITH LOCK / EYE TOGGLE ON RIGHT */}
            <div className="auth-field-group">
              <div className="auth-field-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="Password *"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="auth-input"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  tabIndex={-1}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <FiEyeOff size={18} /> : <FiLock size={18} />}
                </button>
              </div>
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
                Forgot Password
              </Link>
            </div>

            {/* PRIMARY CTA BUTTON (Vibrant Coral/Rose Gradient) */}
            <button
              type="submit"
              className="auth-btn-primary"
              disabled={loading}
            >
              {loading ? (
                "Authenticating..."
              ) : (
                <>
                  <span>Log In</span>
                  <FiArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          {/* BOTTOM FOOTER LINK */}
          <div className="auth-footer">
            <span>New member?</span>
            <Link to="/register" className="auth-footer-link">
              Sign up
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
