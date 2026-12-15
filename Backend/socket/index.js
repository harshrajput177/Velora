const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const Message = require("../models/Message");
const Conversation = require("../models/Conversation");
const Companion = require("../models/Companion");
const User = require("../models/User");
const { isPremiumUser } = require("../utils/premium");
const { ensureCloudinaryUrl } = require("../services/cloudinaryService");
const logger = require("../utils/logger");
const { isBlockedBetween } = require("../utils/social");

let ioInstance = null;
const onlineUsers = new Map(); // userId -> Set<socketId>

const getOnlineUserIds = () => Array.from(onlineUsers.keys());

const initSocket = (httpServer, allowedOrigins) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST"]
    }
  });

  // Authenticate socket via JWT if provided
  ioInstance.use((socket, next) => {
    const token =
      socket.handshake.auth?.token ||
      socket.handshake.headers?.authorization?.replace("Bearer ", "");

    if (token && !token.startsWith("mock-jwt-token-")) {
      try {
        const decoded = jwt.verify(
          token,
          process.env.JWT_SECRET || "velora_jwt_secret_dev_key_2026_super_secure"
        );
        socket.userId = String(decoded.id);
      } catch {
        socket.userId = null;
      }
    }
    next();
  });

  ioInstance.on("connection", (socket) => {
    const userId = socket.userId;

    if (userId) {
      socket.join(`user:${userId}`);
      if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
      onlineUsers.get(userId).add(socket.id);
      ioInstance.emit("users:online", getOnlineUserIds());
    }

    // Only people in a chat may listen to it (live messages, "seen", saves)
    socket.on("conversation:join", async (conversationId) => {
      try {
        if (!userId || !conversationId || !/^[a-f\d]{24}$/i.test(String(conversationId))) return;
        const isMember = await Conversation.exists({ _id: conversationId, participants: userId });
        if (isMember) socket.join(`convo:${conversationId}`);
      } catch (err) {
        logger.error(`Socket conversation:join error: ${err.message}`);
      }
    });

    socket.on("conversation:leave", (conversationId) => {
      if (conversationId) socket.leave(`convo:${conversationId}`);
    });

    socket.on("chat:send", async (data, ack) => {
      try {
        if (!userId) {
          if (typeof ack === "function") ack({ success: false, message: "Authentication required." });
          return;
        }

        const {
          conversationId,
          text = "",
          mediaUrl = "",
          mediaType = "text",
          isEphemeral = false,
          ephemeralDuration = 0
        } = data || {};

        if (!conversationId) {
          if (typeof ack === "function") ack({ success: false, message: "conversationId is required." });
          return;
        }

        const conversation = await Conversation.findById(conversationId);
        if (!conversation) {
          if (typeof ack === "function") ack({ success: false, message: "Conversation not found." });
          return;
        }

        // only participants may post, and never across a block
        const participantIds = conversation.participants.map(String);
        if (!participantIds.includes(String(userId))) {
          if (typeof ack === "function") ack({ success: false, message: "You cannot send messages in this conversation." });
          return;
        }
        const me = await User.findById(userId).select("_id role blockedUsers").lean();
        const others = [
          ...participantIds.filter((id) => id !== String(userId)),
          ...(conversation.companion ? [String(conversation.companion)] : [])
        ];
        if (await isBlockedBetween(me, others)) {
          if (typeof ack === "function") ack({ success: false, message: "You can't message this person." });
          return;
        }
        // same rule as the REST route: reading is free, replying needs Pro
        if (!(await isPremiumUser(me))) {
          if (typeof ack === "function") {
            ack({ success: false, code: "PREMIUM_REQUIRED", message: "Get Pro to reply in chats." });
          }
          return;
        }

        const folder = isEphemeral || mediaType === "moment" ? "moments" : "messages";
        const resolvedMediaUrl = mediaUrl ? await ensureCloudinaryUrl(mediaUrl, folder) : "";
        if (typeof text === "string" && text.trim().length > 2000) {
          if (typeof ack === "function") ack({ success: false, message: "Message cannot exceed 2000 characters." });
          return;
        }
        const cleanText =
          String(text || "").trim() ||
          (resolvedMediaUrl ? (isEphemeral ? "⚡ Sent a Quick Snap" : "📷 Shared a photo") : "");

        if (!cleanText && !resolvedMediaUrl) {
          if (typeof ack === "function") ack({ success: false, message: "Message is empty." });
          return;
        }

        const message = await Message.create({
          conversation: conversationId,
          sender: userId,
          text: cleanText,
          mediaUrl: resolvedMediaUrl,
          mediaType: resolvedMediaUrl && mediaType === "text" ? "image" : mediaType,
          isEphemeral: Boolean(isEphemeral),
          ephemeralDuration: Number(ephemeralDuration) || 0,
          ...(conversation.disappearMode === "permanent" && !isEphemeral ? { expiresAt: null } : {})
        });

        conversation.lastMessage = {
          text: message.text,
          sender: userId,
          createdAt: message.createdAt
        };
        await conversation.save();

        await message.populate("sender", "role firstName lastName photos");

        const payload = message.toObject();
        ioInstance.to(`convo:${conversationId}`).emit("chat:receive", payload);

        // Also notify each participant's user room
        for (const participantId of conversation.participants) {
          ioInstance.to(`user:${participantId.toString()}`).emit("chat:receive", payload);
        }

        if (conversation.companion) {
          const comp = await Companion.findById(conversation.companion).select("user").lean();
          if (comp?.user) {
            ioInstance.to(`user:${comp.user.toString()}`).emit("chat:receive", payload);
          }
        }

        if (typeof ack === "function") ack({ success: true, message: payload });
      } catch (err) {
        logger.error(`Socket chat:send error: ${err.message}`);
        if (typeof ack === "function") ack({ success: false, message: err.message });
      }
    });

    socket.on("disconnect", () => {
      if (userId && onlineUsers.has(userId)) {
        onlineUsers.get(userId).delete(socket.id);
        if (onlineUsers.get(userId).size === 0) {
          onlineUsers.delete(userId);
        }
        ioInstance.emit("users:online", getOnlineUserIds());
      }
    });
  });

  logger.success("Socket.io real-time server initialized");
  return ioInstance;
};

const getIO = () => ioInstance;

const emitEvent = (event, data, room = null) => {
  if (!ioInstance) return;
  if (room) {
    ioInstance.to(room).emit(event, data);
  } else {
    ioInstance.emit(event, data);
  }
};

module.exports = { initSocket, getIO, emitEvent, getOnlineUserIds };
