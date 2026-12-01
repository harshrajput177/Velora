const mongoose = require("mongoose");
const logger = require("../utils/logger");

const MAX_RETRIES = 3;
let retries = 0;
let dbConnected = false;

const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    logger.warn("MONGODB_URI is not defined in .env. Running in offline/mock mode.");
    return;
  }

  const options = {
    serverSelectionTimeoutMS: 8000,
    socketTimeoutMS: 20000,
    connectTimeoutMS: 8000,
    family: 4           // Force IPv4 (avoids DNS timeout on some networks)
  };

  try {
    const conn = await mongoose.connect(uri, options);
    dbConnected = true;
    logger.success(
      `MongoDB connected → Host: ${conn.connection.host} | DB: ${conn.connection.name}`
    );
    retries = 0;

    // Graceful events
    mongoose.connection.on("disconnected", () => {
      dbConnected = false;
      logger.warn("MongoDB disconnected.");
    });
    mongoose.connection.on("reconnected", () => {
      dbConnected = true;
      logger.success("MongoDB reconnected.");
    });
    mongoose.connection.on("error", (err) => {
      logger.error(`MongoDB connection error: ${err.message}`);
    });
  } catch (err) {
    retries += 1;
    logger.warn(`MongoDB connection failed (attempt ${retries}/${MAX_RETRIES}): ${err.message}`);

    if (retries >= MAX_RETRIES) {
      logger.warn("MongoDB unavailable. Server will continue running in offline/mock mode.");
      logger.warn("Auth & DB-dependent routes will return fallback responses.");
      return; // Do NOT exit — keep server alive
    }

    // Exponential backoff: 2s, 4s…
    const delay = Math.pow(2, retries) * 1000;
    logger.warn(`Retrying MongoDB in ${delay / 1000}s...`);
    setTimeout(connectDB, delay);
  }
};

const isDbConnected = () => dbConnected;

module.exports = connectDB;
module.exports.isDbConnected = isDbConnected;
