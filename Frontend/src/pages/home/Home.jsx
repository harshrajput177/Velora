import React, { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import ProfileCard from "../../components/profile/ProfileCard";
import DateRequestModal from "../../components/dating/DateRequestModal";
import CompanionBookingModal from "../../components/companion/CompanionBookingModal";
import StoriesBar from "../../components/social/StoriesBar";
import LatestMomentsCarousel from "../../components/social/LatestMomentsCarousel";
import { fetchCompanions, createMatchApi, normalizeCompanion } from "../../services/apiService";
import { useAuth } from "../../context/AuthContext";
import { useSocket } from "../../context/SocketContext";
import { toast } from "../../utils/toast";
import confetti from "canvas-confetti";
import Media from "../../components/media/Media";
import { firstPhoto } from "../../utils/media";
import "./home.css";
import {
  FiShield, FiMapPin, FiLock, FiArrowRight, FiCheckCircle,
  FiSliders, FiRefreshCw, FiPhoneCall, FiHeart, FiStar, FiCheck
} from "react-icons/fi";

const occasions = [
  {
    id: "dinner",
    name: "Fine dining",
    sub: "Cafes & dinner dates",
    img: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "event",
    name: "Wedding plus-one",
    sub: "Parties & receptions",
    img: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "coffee",
    name: "Coffee & talk",
    sub: "Casual chill meetups",
    img: "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "movie",
    name: "Movie night",
    sub: "Cinema & popcorn",
    img: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "shopping",
    name: "Styling & shopping",
    sub: "Mall & outfit advice",
    img: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=400&q=80"
  },
  {
    id: "travel",
    name: "Day trips",
    sub: "Weekend city explore",
    img: "https://images.unsplash.com/photo-1527631746610-bca00a040d60?auto=format&fit=crop&w=400&q=80"
  }
];

const areas = ["Gurgaon", "Delhi", "Noida", "Saket", "Hauz Khas", "Aerocity"];

const steps = [
  ["Pick your vibe", "Browse 100% ID-verified BF & GF profiles with transparent hourly rates and real reviews."],
  ["Book a public spot", "Choose the occasion, date, duration, and a comfortable cafe, mall, or event venue."],
  ["Meet stress-free", "Enjoy great company with automated 30-minute safety check-ins and 24/7 support."]
];

const safety = [
  "Every member is 18+ and government ID verified",
  "100% platonic companionship in public venues only",
  "Live 30-min check-ins with an instant SOS contact link",
  "Zero-tolerance policy: inappropriate conduct means instant removal"
];

// Hero fanned card deck preview (aap apni brand images laga sakte ho)
const signatureExperiences = [
  {
    id: "coffee",
    emoji: "☕",
    title: "Aesthetic Cafe Hopping",
    subtitle: "Unrushed conversations over pour-over coffee & artisanal bakes.",
    duration: "1.5 – 2.5 hrs",
    vibe: "Relaxed & Warm",
    venues: ["Blue Tokai, Saket", "Di Ghent, Gurgaon", "Khan Market"],
    img: "https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "dinner",
    emoji: "🍷",
    title: "Rooftop Fine Dining",
    subtitle: "Impeccably dressed plus-one for candlelit dinners & skyline lounges.",
    duration: "2 – 3 hrs",
    vibe: "Classy & Articulate",
    venues: ["Olive Bar, Mehrauli", "CyberHub Social", "Aerocity"],
    img: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "movie",
    emoji: "🎬",
    title: "IMAX & Dessert Date",
    subtitle: "Blockbuster screenings, popcorn laughs, and late gelato walks.",
    duration: "3 hrs",
    vibe: "Fun & Easygoing",
    venues: ["PVR Director's Cut", "Select Citywalk", "Ambience Mall"],
    img: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "shopping",
    emoji: "🛍️",
    title: "Personal Mall Stylist",
    subtitle: "Honest outfit advice, festive shopping, and coffee breaks.",
    duration: "2 – 4 hrs",
    vibe: "Trendy & Honest",
    venues: ["DLF Emporio", "DLF Mall of India", "Promenade Vasant Kunj"],
    img: "https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=900&q=80"
  },
  {
    id: "event",
    emoji: "🥂",
    title: "Wedding & Party Plus-One",
    subtitle: "Charismatic, well-spoken company for receptions & social galas.",
    duration: "3 – 5 hrs",
    vibe: "Elegant & Social",
    venues: ["Chhatarpur Farms", "Taj Palace", "The Leela Ambience"],
    img: "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=900&q=80"
  }
];

const Home = () => {
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket() || {};
  const navigate = useNavigate();
  const myId = user?.id || user?._id;

  const [companions, setCompanions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [gender, setGender] = useState("ALL");
  const [area, setArea] = useState("ALL");
  const [occasion, setOccasion] = useState("");
  const [onlyLive, setOnlyLive] = useState(false);
  const [sort, setSort] = useState("recommended");
  const [activeExpId, setActiveExpId] = useState("coffee");
  const [datePartner, setDatePartner] = useState(null);
  const [bookCompanion, setBookCompanion] = useState(null);
  const activeExp = signatureExperiences.find((e) => e.id === activeExpId) || signatureExperiences[0];

  const load = async () => {
    try {
      setApiError("");
      const { companions: list } = await fetchCompanions({ limit: 50 });
      setCompanions(myId ? list.filter((c) => String(c.userId || "") !== String(myId)) : list);
    } catch (err) {
      setApiError(err.message || "Unable to fetch companions.");
      setCompanions([]);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [myId]);

  useEffect(() => {
    if (!socket) return undefined;
    const onUpdate = (raw) => {
      const n = normalizeCompanion(raw);
      if (!n || (myId && String(n.userId || "") === String(myId))) return;
      setCompanions((prev) =>
        prev.some((c) => c.id === n.id || c._id === n._id)
          ? prev.map((c) => (c.id === n.id || c._id === n._id ? n : c))
          : [n, ...prev]
      );
    };
    const onDelete = ({ id }) => setCompanions((p) => p.filter((c) => c.id !== id && c._id !== id));
    socket.on("companion:updated", onUpdate);
    socket.on("companion:deleted", onDelete);
    return () => {
      socket.off("companion:updated", onUpdate);
      socket.off("companion:deleted", onDelete);
    };
  }, [socket, myId]);

  const handleLike = async (targetUserId) => {
    if (!isAuthenticated) return navigate("/login");
    const c = companions.find((x) => (x._id || x.id || x.userId) === targetUserId || x.userId === targetUserId);
    if (!c) return;
    try {
      await createMatchApi(c._id || c.id);
      try { confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } }); } catch (e) { /* ignore */ }
      toast.success(`Mutual match with ${c.firstName}! Chat unlocked in Messages.`);
    } catch (err) {
      toast.error(err.message || "Could not save match.");
    }
  };

  const list = useMemo(() => {
    const q = area.toLowerCase();
    const out = companions.filter((c) => {
      if (gender !== "ALL" && c.gender !== gender) return false;
      if (area !== "ALL" && !c.area?.toLowerCase().includes(q) && !c.city?.toLowerCase().includes(q)) return false;
      if (onlyLive && !c.availableNow) return false;
      return true;
    });
    if (sort === "rating") out.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    return out;
  }, [companions, gender, area, onlyLive, sort]);

  const liveCount = companions.filter((c) => c.availableNow).length;

  // Hero cards show real people only: the first three listings with a photo
  const deckCards = useMemo(
    () =>
      companions
        .map((c) => ({ c, img: firstPhoto(c.photos) }))
        .filter((x) => x.img)
        .slice(0, 3)
        .map(({ c, img }) => ({
          key: c.id || c._id,
          id: c.id || c._id,
          name: `${c.firstName || "Member"}${c.age ? `, ${c.age}` : ""}`,
          city: c.area || c.city || "",
          tag: c.occupation || (c.interests || [])[0] || "",
          price: c.hourlyRate ? `₹${Number(c.hourlyRate).toLocaleString("en-IN")}/hr` : "",
          rating: c.rating ? Number(c.rating).toFixed(1) : "",
          verified: Boolean(c.idProofVerified || c.isVerified || c.verified),
          img
        })),
    [companions]
  );
  const toList = () => document.getElementById("vl-list")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const onSearch = (e) => {
    e.preventDefault();
    if (occasion) return navigate(`/discover?activity=${occasion}`);
    toList();
  };
  const gate = (setter) => (p) => (isAuthenticated ? setter(p) : navigate("/login"));
  const reset = () => { setGender("ALL"); setArea("ALL"); setOnlyLive(false); };

  return (
    <div className="vl">
      {/* INSTAGRAM-STYLE 24H STORIES STRIP AT TOP */}
      <StoriesBar />

      {/* HERO: Unique White Editorial Layout + Interactive Fanned Card Deck */}
      <section className="vl-hero">
        <div className="vl-wrap vl-hero-grid">
          <div className="vl-hero-copy">
            <div className="vl-live vl-anim-1">
              <span className="vl-dot vl-dot-pulse" />
              {loading
                ? "Checking live availability…"
                : liveCount > 0
                ? `${liveCount} verified ${liveCount === 1 ? "companion" : "companions"} live in Delhi NCR`
                : "Verified companions across Delhi NCR"}
            </div>

            <h1 className="vl-anim-2">
              Find a verified BF&nbsp;or&nbsp;GF. <br />
              <span>Meet your perfect partner today.</span>
            </h1>

            <p className="vl-sub vl-anim-3">
              Need a partner for a wedding, coffee date, movie night or family function? Choose an ID-verified
              boyfriend or girlfriend, pick a time and meet in a safe public place. 100% platonic, pay at the
              meetup.
            </p>

            {/* Outing ticket: who + occasion + where */}
            <div className="vl-ticket vl-anim-4">
            <div className="vl-role-tabs" role="tablist" aria-label="Quick select companion">
              {[
                ["ALL", "Everyone"],
                ["FEMALE", "Girlfriend"],
                ["MALE", "Boyfriend"]
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={gender === val}
                  className={gender === val ? "on" : ""}
                  onClick={() => setGender(val)}
                >
                  {label}
                </button>
              ))}
            </div>

            <form className="vl-search" onSubmit={onSearch}>
              <label>
                <span>Occasion</span>
                <select value={occasion} onChange={(e) => setOccasion(e.target.value)}>
                  <option value="">Any occasion</option>
                  {occasions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                </select>
              </label>
              <label>
                <span>Location</span>
                <select value={area} onChange={(e) => setArea(e.target.value)}>
                  <option value="ALL">All Delhi NCR</option>
                  {areas.map((a) => <option key={a}>{a}</option>)}
                </select>
              </label>
              <button type="submit" className="vl-btn">
                Find companions <FiArrowRight />
              </button>
            </form>
            </div>

            <ul className="vl-assure vl-anim-5">
              <li><FiShield /> Govt. ID verified</li>
              <li><FiMapPin /> Public venues only</li>
              <li><FiLock /> 100% Platonic & Private</li>
              {!isAuthenticated && (
                <li className="vl-assure-cta">
                  <Link to="/register">Join free</Link>
                </li>
              )}
            </ul>
          </div>

          {/* Right Side: Unique Fanned Companion Card Deck */}
          <div className="vl-deck-wrap vl-anim-media" aria-hidden="true">
            <div className="vl-deck">
              {deckCards.length > 0 ? (
                deckCards.map((card, idx) => (
                  <div
                    key={card.key}
                    className={`vl-deck-card vl-deck-${idx + 1}`}
                    onClick={() => navigate(`/companion/${card.id}`)}
                  >
                    <Media src={card.img} alt={card.name} loading="eager" />
                    <div className="vl-deck-top">
                      {card.verified && <span className="vl-deck-ver"><FiCheck size={11} /> Verified</span>}
                      {card.rating && <span className="vl-deck-rate"><FiStar size={11} /> {card.rating}</span>}
                    </div>
                    <div className="vl-deck-info">
                      <div className="vl-deck-row">
                        <strong>{card.name}</strong>
                        {card.price && <span className="vl-deck-price">{card.price}</span>}
                      </div>
                      <p>{[card.city, card.tag].filter(Boolean).join(" • ")}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="vl-deck-empty">
                  <ul>
                    <li><FiShield size={18} /> Every profile is ID-verified</li>
                    <li><FiMapPin size={18} /> Meet only in public places</li>
                    <li><FiLock size={18} /> 100% platonic, your terms</li>
                  </ul>
                  {!loading && <p>New companions are joining. Check back soon.</p>}
                </div>
              )}
            </div>

            <div className="vl-float-pill">
              <span className="vl-float-heart"><FiHeart /></span>
              <div>
                <strong>Zero Awkwardness</strong>
                <span>Clear rates • Instant booking</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* VISUAL OCCASION CARDS */}
      <section className="vl-wrap vl-occ-sec">
        <div className="vl-sec-inline">
          <h3>Browse by occasion</h3>
          <Link to="/discover">View all <FiArrowRight size={14} /></Link>
        </div>
        <div className="vl-occ-grid" aria-label="Browse by occasion">
          {occasions.map((o) => (
            <button
              key={o.id}
              type="button"
              className="vl-occ-card"
              onClick={() => navigate(`/discover?activity=${o.id}`)}
            >
              <img src={o.img} alt={o.name} loading="lazy" />
              <div className="vl-occ-overlay">
                <strong>{o.name}</strong>
                <span>{o.sub}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* LISTING with Frosted White Sticky Filter Bar */}
      <section id="vl-list" className="vl-sec">
        <div className="vl-bar">
          <div className="vl-wrap vl-bar-in">
            <div className="vl-seg" role="tablist" aria-label="Companion type">
              {[["ALL", "All"], ["FEMALE", "Girlfriends"], ["MALE", "Boyfriends"]].map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={gender === v}
                  className={gender === v ? "on" : ""}
                  onClick={() => setGender(v)}
                >
                  {l}
                </button>
              ))}
            </div>

            <select className="vl-select" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area">
              <option value="ALL">All areas</option>
              {areas.map((a) => <option key={a}>{a}</option>)}
            </select>

            <button
              type="button"
              className={`vl-toggle ${onlyLive ? "on" : ""}`}
              aria-pressed={onlyLive}
              onClick={() => setOnlyLive((v) => !v)}
            >
              <span className="vl-dot" /> Available now
            </button>

            <select className="vl-select vl-sort" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort">
              <option value="recommended">Recommended</option>
              <option value="rating">Top rated</option>
            </select>
          </div>
        </div>

        <div className="vl-wrap">
          <div className="vl-count">
            <div>
              <h2>Verified companions near you</h2>
              <p className="vl-count-sub">Real profiles, transparent hourly pricing, and instant chat on match</p>
            </div>
            <span className="vl-count-pill">
              {loading ? "Loading…" : `${list.length} ${list.length === 1 ? "profile" : "profiles"}`}
            </span>
          </div>

          {loading ? (
            <div className="vl-grid">
              {[1, 2, 3, 4].map((n) => <div key={n} className="vl-skel" />)}
            </div>
          ) : list.length ? (
            <div className="vl-grid">
              {list.map((c) => (
                <ProfileCard
                  key={c._id || c.id}
                  profile={c}
                  variant="default"
                  onLike={handleLike}
                  onOpenDateModal={gate(setDatePartner)}
                  onOpenBookModal={gate(setBookCompanion)}
                />
              ))}
            </div>
          ) : (
            <div className="vl-empty">
              <div className="vl-empty-ic"><FiSliders size={24} /></div>
              <h3>{apiError ? "Could not load companions" : "No companions match these filters"}</h3>
              <p>{apiError || (companions.length ? "Try another area or turn off “Available now”." : "No verified companions have joined yet.")}</p>
              <button
                type="button"
                className="vl-btn"
                onClick={() => (apiError || !companions.length ? (setLoading(true), load()) : reset())}
              >
                <FiRefreshCw size={15} /> {apiError || !companions.length ? "Try again" : "Clear filters"}
              </button>
            </div>
          )}

          <div className="vl-more">
            <Link to="/discover" className="vl-btn-outline">
              Browse all companions <FiArrowRight />
            </Link>
          </div>
        </div>
      </section>

      {/* LATEST MOMENTS HORIZONTAL CAROUSEL */}
      <LatestMomentsCarousel maxPosts={10} />

      {/* SIGNATURE MEETUP VIBES (Unique Interactive Concierge replacing Home Posts) */}
      <section className="vl-wrap vl-sec">
        <div className="vl-exp-shell">
          <div className="vl-exp-left">
            <span className="vl-eyebrow">Curated Experiences</span>
            <h2 className="vl-h2">Pick a mood, we&apos;ll match the vibe</h2>
            <p className="vl-exp-lead">
              Choose the kind of outing you&apos;re in the mood for — from relaxed cafe chats to high-profile plus-one events.
            </p>

            <div className="vl-exp-tabs" role="tablist" aria-label="Curated meetup vibes">
              {signatureExperiences.map((exp) => (
                <button
                  key={exp.id}
                  type="button"
                  role="tab"
                  aria-selected={activeExp.id === exp.id}
                  className={`vl-exp-tab ${activeExp.id === exp.id ? "is-active" : ""}`}
                  onClick={() => setActiveExpId(exp.id)}
                >
                  <span className="vl-exp-em">{exp.emoji}</span>
                  <span className="vl-exp-tab-txt">
                    <strong>{exp.title}</strong>
                    <small>{exp.duration} • {exp.vibe}</small>
                  </span>
                  <FiArrowRight size={15} className="vl-exp-arr" />
                </button>
              ))}
            </div>
          </div>

          <div className="vl-exp-spotlight">
            <img src={activeExp.img} alt={activeExp.title} className="vl-exp-img" />
            <span className="vl-exp-shade" />

            <div className="vl-exp-top-badges">
              <span className="vl-exp-badge-live">
                <span className="vl-dot" /> Popular Tonight
              </span>
              <span className="vl-exp-badge-dur">{activeExp.duration}</span>
            </div>

            <div className="vl-exp-content">
              <h3>{activeExp.emoji} {activeExp.title}</h3>
              <p className="vl-exp-sub">{activeExp.subtitle}</p>

              <div className="vl-exp-venues">
                {activeExp.venues.map((v) => (
                  <span key={v} className="vl-exp-venue">
                    <FiMapPin size={11} /> {v}
                  </span>
                ))}
              </div>

              <button
                type="button"
                className="vl-btn vl-exp-cta"
                onClick={() => navigate(`/discover?activity=${activeExp.id}`)}
              >
                Explore {activeExp.title} <FiArrowRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="vl-sec vl-band">
        <div className="vl-wrap">
          <div className="vl-sec-head">
            <span className="vl-eyebrow">Simple 3-step booking</span>
            <h2 className="vl-h2">How meeting a companion works</h2>
          </div>
          <ol className="vl-steps">
            {steps.map(([t, d], i) => (
              <li key={t}>
                <b>0{i + 1}</b>
                <h4>{t}</h4>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* SAFETY & PLATONIC PROMISE */}
      <section className="vl-wrap vl-sec">
        <div className="vl-safe">
          <div>
            <span className="vl-safe-ic"><FiShield size={22} /></span>
            <h2>Safe, respectful & strictly platonic</h2>
            <p>
              Velora is built for genuine social companionship—no awkward expectations, no hidden charges.
              Our safety team is reachable 24/7 during every booking.
            </p>
            <a href="#vl-list" className="vl-btn vl-btn-dark">
              <FiPhoneCall size={15} /> Find a companion
            </a>
          </div>
          <ul>
            {safety.map((s) => (
              <li key={s}>
                <FiCheckCircle size={18} />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <DateRequestModal show={!!datePartner} onHide={() => setDatePartner(null)} partner={datePartner} />
      <CompanionBookingModal show={!!bookCompanion} onHide={() => setBookCompanion(null)} companion={bookCompanion} />
    </div>
  );
};

export default Home;