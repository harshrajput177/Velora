import axios from "axios";
import { PRIMARY_API_URL, LOCAL_API_URL } from "../config/apiConfig";
import { STORAGE_KEYS } from "../utils/mockStorage";

const api = axios.create({
  baseURL: PRIMARY_API_URL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json"
  }
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const originalRequest = error.config;
    const isNetworkOrServerDown =
      !error.response || error.response.status === 502 || error.response.status === 503 || error.response.status === 504;

    // Automatic fallback: if Render is unreachable/down, try localhost:5000 (and vice-versa)
    if (
      originalRequest &&
      !originalRequest._retriedFallback &&
      isNetworkOrServerDown &&
      LOCAL_API_URL &&
      originalRequest.baseURL !== LOCAL_API_URL
    ) {
      originalRequest._retriedFallback = true;
      originalRequest.baseURL = LOCAL_API_URL;
      try {
        return await api(originalRequest);
      } catch (fallbackErr) {
        const msg =
          fallbackErr.response?.data?.message ||
          fallbackErr.message ||
          "Network Error";
        return Promise.reject(new Error(msg));
      }
    }

    const message =
      error.response?.data?.message || error.message || "Network Error";
    return Promise.reject(new Error(message));
  }
);

export default api;
