import React, { createContext, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { STORAGE_KEYS } from "../utils/mockStorage";
import { PRIMARY_SOCKET_URL, LOCAL_SOCKET_URL } from "../config/apiConfig";
import { loadConnectInbox, refreshConnection } from "../utils/connections";
import { toast } from "../utils/toast";

const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
  const { user, isAuthenticated } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState(new Set());
  const [liveNotifications, setLiveNotifications] = useState([]);
  const [socketUrl, setSocketUrl] = useState(PRIMARY_SOCKET_URL);

  useEffect(() => {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);

    const s = io(socketUrl, {
      auth: { token: token || "" },
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnectionAttempts: 3,
      reconnectionDelay: 1500
    });

    s.on("connect", () => {
      setConnected(true);
    });

    s.on("connect_error", () => {
      setConnected(false);
      if (socketUrl === PRIMARY_SOCKET_URL && LOCAL_SOCKET_URL && LOCAL_SOCKET_URL !== PRIMARY_SOCKET_URL) {
        s.disconnect();
        setSocketUrl(LOCAL_SOCKET_URL);
      }
    });

    s.on("disconnect", () => {
      setConnected(false);
    });

    s.on("users:online", (ids = []) => {
      setOnlineUsers(new Set(ids));
    });

    const pushNotification = (title, type) => {
      setLiveNotifications((prev) => [
        {
          id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          time: "Just now",
          type
        },
        ...prev.slice(0, 19)
      ]);
    };

    s.on("booking:created", (b) => {
      pushNotification(`Booking confirmed with ${b?.companionName || "companion"}`, "booking");
    });

    s.on("date:created", () => {
      pushNotification("New date invitation received", "date");
    });

    s.on("review:created", () => {
      pushNotification("New verified review posted", "review");
    });

    s.on("connect:request", ({ from } = {}) => {
      loadConnectInbox();
      if (from?.userId) refreshConnection(from.userId);
      pushNotification(`${from?.name || "Someone"} wants to connect`, "connect");
      toast.info(`${from?.name || "Someone"} wants to connect`);
    });

    s.on("connect:accepted", ({ from } = {}) => {
      loadConnectInbox();
      if (from?.userId) refreshConnection(from.userId);
      if (from?.companionId) refreshConnection(from.companionId);
      pushNotification(`${from?.name || "Someone"} accepted your connect request`, "connect");
      toast.success(`${from?.name || "Someone"} accepted your connect request`);
    });

    s.on("chat:receive", (msg) => {
      if (msg?.sender?._id !== user?.id && msg?.sender !== user?.id) {
        pushNotification(`New message: ${msg?.text?.slice(0, 40) || "Photo"}`, "chat");
      }
    });

    setSocket(s);

    return () => {
      s.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [user?.id, isAuthenticated, socketUrl]);

  return (
    <SocketContext.Provider value={{ socket, connected, onlineUsers, liveNotifications }}>
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
