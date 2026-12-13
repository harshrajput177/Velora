"use strict";

require("dotenv").config();

const http = require("http");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");

const connectDB = require("./config/db");
const { initSocket } = require("./socket");
const { generalLimiter } = require("./middleware/rateLimiter.middleware");
const errorHandler = require("./middleware/error.middleware");
const logger = require("./utils/logger");

// ─── Boot Database ────────────────────────────────────────────────────────
connectDB();

// ─── App Setup ────────────────────────────────────────────────────────────
const app = express();
const httpServer = http.createServer(app);

// Render (and most hosts) sit behind one proxy hop. Without this, every visitor
// shares the proxy's IP, so the rate limiter below blocks the whole site at once.
app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 1));
const PORT = process.env.PORT || 5000;

// ─── Security Headers ──────────────────────────────────────────────────────
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
  })
);

// ─── CORS ─────────────────────────────────────────────────────────────────
const envOrigins = (process.env.CLIENT_ORIGIN || "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const defaultOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "https://olx-h0p5.onrender.com"
];

const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins]));

const isOriginAllowed = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (/^https:\/\/[a-z0-9-]+\.onrender\.com$/i.test(origin)) return true;
  if (/^http:\/\/localhost:\d+$/i.test(origin)) return true;
  return false;
};

const corsOriginHandler = (origin, callback) => {
  if (isOriginAllowed(origin)) {
    return callback(null, true);
  }
  logger.warn(`CORS blocked request from origin: ${origin}`);
  callback(new Error("Not allowed by CORS"));
};

initSocket(httpServer, corsOriginHandler);
app.set("io", require("./socket").getIO());

app.use(
  cors({
    origin: corsOriginHandler,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"]
  })
);

// ─── Body Parsers ─────────────────────────────────────────────────────────
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser(process.env.COOKIE_SECRET));

// ─── HTTP Logger ──────────────────────────────────────────────────────────
if (process.env.NODE_ENV !== "test") {
  app.use(
    morgan("combined", {
      stream: { write: (msg) => logger.info(msg.trim()) }
    })
  );
}

// ─── Global Rate Limiter ──────────────────────────────────────────────────
app.use("/api", generalLimiter);

// ─── API Routes ───────────────────────────────────────────────────────────
app.use("/api/v1", require("./routes/index"));

// Legacy bare endpoints (backward compatibility with old server.js)
app.get("/api/nearby-places", async (req, res) => {
  try {
    const { getNearbyPlaces } = require("./services/locationService");
    const { venue, latitude, longitude, radius = 5, userLatitude, userLongitude } = req.query;
    const data = await getNearbyPlaces({
      venue,
      latitude: latitude ? parseFloat(latitude) : null,
      longitude: longitude ? parseFloat(longitude) : null,
      radius: parseInt(radius) || 5,
      userLatitude: userLatitude ? parseFloat(userLatitude) : null,
      userLongitude: userLongitude ? parseFloat(userLongitude) : null
    });
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ─── Health Check ─────────────────────────────────────────────────────────
app.get("/health", (req, res) => {
  const mongoose = require("mongoose");
  res.json({
    success: true,
    service: "Velora API",
    version: "2.0.0",
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    environment: process.env.NODE_ENV
  });
});

// ─── Root ─────────────────────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "🌹 Velora Companion Platform — API Server Running",
    version: "2.0.0",
    docs: "/api/v1",
    health: "/health"
  });
});

// ─── 404 Handler ──────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    statusCode: 404,
    message: `Route '${req.method} ${req.originalUrl}' not found on this server.`
  });
});

// ─── Global Error Handler ─────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start Server ─────────────────────────────────────────────────────────
httpServer.on("error", (err) => {
  if (err.code === "EADDRINUSE") {
    logger.error(`Port ${PORT} is already in use. Stop the existing server before starting a new one.`);
    process.exit(1);
  }
  logger.error(`Server error: ${err.message}`);
  process.exit(1);
});

const server = httpServer.listen(PORT, () => {
  logger.success(`Velora API server listening on port ${PORT} [${process.env.NODE_ENV}]`);
  logger.info(`Health check: http://localhost:${PORT}/health`);
  logger.info(`API base:     http://localhost:${PORT}/api/v1`);
});

// ─── Graceful Shutdown ────────────────────────────────────────────────────
const shutdown = (signal) => {
  logger.warn(`${signal} received — shutting down gracefully...`);
  server.close(async () => {
    const mongoose = require("mongoose");
    await mongoose.connection.close();
    logger.info("MongoDB connection closed. Server shut down.");
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

// Catch unhandled rejections to prevent silent crashes
process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);
});
process.on("uncaughtException", (err) => {
  logger.error(`Uncaught Exception: ${err.message}`);
  process.exit(1);
});

module.exports = app; // exported for testing
