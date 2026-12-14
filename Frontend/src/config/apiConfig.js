const isLocalHost =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

export const LOCAL_BACKEND_URL = isLocalHost
  ? import.meta.env.VITE_LOCAL_BACKEND_URL || "http://localhost:5000"
  : "";

export const LOCAL_API_URL = isLocalHost
  ? import.meta.env.VITE_LOCAL_API_URL || `${LOCAL_BACKEND_URL}/api/v1`
  : "";

export const LOCAL_SOCKET_URL = isLocalHost
  ? import.meta.env.VITE_LOCAL_SOCKET_URL || LOCAL_BACKEND_URL
  : "";

export const PRIMARY_BACKEND_URL = isLocalHost
  ? LOCAL_BACKEND_URL
  : import.meta.env.VITE_BACKEND_URL || "https://velora-backend-6yng.onrender.com";

export const PRIMARY_API_URL = isLocalHost
  ? LOCAL_API_URL
  : import.meta.env.VITE_API_URL || `${PRIMARY_BACKEND_URL}/api/v1`;

export const PRIMARY_SOCKET_URL = isLocalHost
  ? LOCAL_SOCKET_URL
  : import.meta.env.VITE_SOCKET_URL || PRIMARY_BACKEND_URL;
