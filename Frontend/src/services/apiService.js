import api from "../api/axios";

/**
 * Normalize MongoDB companion document so UI components can rely on consistent keys.
 */
export const normalizeCompanion = (c) => {
  if (!c) return null;
  const id = c._id || c.id || c.customId;
  return {
    ...c,
    id,
    userId: c.user?._id || c.user || id,
    _id: c._id || id
  };
};

/* ==================== COMPANIONS ==================== */
export const fetchCompanions = async (params = {}) => {
  const res = await api.get("/companions", { params });
  const list = res?.data?.companions || [];
  return {
    companions: list.map(normalizeCompanion),
    pagination: res?.pagination || null
  };
};

export const fetchAvailableCompanions = async () => {
  const res = await api.get("/companions/available-now");
  const list = res?.data?.companions || [];
  return list.map(normalizeCompanion);
};

export const fetchCompanionMoments = async () => {
  const res = await api.get("/companions/moments");
  return res?.data?.moments || [];
};

export const fetchCompanionById = async (id) => {
  const res = await api.get(`/companions/${id}`);
  return normalizeCompanion(res?.data?.companion);
};

export const updateCompanionById = async (id, data) => {
  const res = await api.patch(`/companions/${id}`, data);
  return normalizeCompanion(res?.data?.companion);
};

export const addCompanionPhotoApi = async (id, photoUrl) => {
  const res = await api.post(`/companions/${id}/photos`, { photoUrl });
  return res?.data;
};

export const deleteCompanionPhotoApi = async (id, index) => {
  const res = await api.delete(`/companions/${id}/photos/${index}`);
  return res?.data;
};

export const fetchPhotoInteractionsApi = async (id) => {
  const res = await api.get(`/companions/${id}/photo-interactions`);
  return res?.data?.interactions || [];
};

export const togglePhotoLikeApi = async (id, photoUrl) => {
  const res = await api.post(`/companions/${id}/photos/like`, { photoUrl });
  return res?.data?.interaction;
};

export const addPhotoCommentApi = async (id, photoUrl, text, replyTo = null) => {
  const payload = replyTo ? { photoUrl, text, replyTo } : { photoUrl, text };
  const res = await api.post(`/companions/${id}/photos/comment`, payload);
  return res?.data;
};

export const toggleCommentLikeApi = async (id, commentId, photoUrl) => {
  const res = await api.post(`/companions/${id}/photos/comment/${commentId}/like`, { photoUrl });
  return res?.data?.interaction;
};

export const deletePhotoCommentApi = async (id, commentId, photoUrl) => {
  const res = await api.delete(`/companions/${id}/photos/comment/${commentId}`, {
    data: { photoUrl },
    params: { photoUrl }
  });
  return res?.data?.interaction;
};

/* ==================== BOOKINGS ==================== */
export const fetchBookingsApi = async (params = {}) => {
  const res = await api.get("/bookings", { params });
  const list = res?.data?.bookings || [];
  return list.map((b) => ({
    ...b,
    id: b.bookingId || b._id,
    _id: b._id,
    companionId: b.companion?._id || b.companion
  }));
};

export const createBookingApi = async (payload) => {
  const res = await api.post("/bookings", payload);
  const b = res?.data?.booking;
  return {
    ...b,
    id: b?.bookingId || b?._id,
    _id: b?._id
  };
};

export const cancelBookingApi = async (bookingMongoId, reason = "Cancelled by user") => {
  const res = await api.patch(`/bookings/${bookingMongoId}/cancel`, { reason });
  return res?.data?.booking;
};

/* ==================== DATE REQUESTS ==================== */
export const fetchMyDatesApi = async () => {
  const res = await api.get("/dates/my");
  return res?.data?.requests || [];
};

export const createDateRequestApi = async (payload) => {
  const res = await api.post("/dates", payload);
  return res?.data?.dateRequest;
};

export const respondDateRequestApi = async (id, status) => {
  const res = await api.patch(`/dates/${id}/respond`, { status });
  return res?.data?.dateRequest;
};

/* ==================== MATCHES / LIKES ==================== */
export const fetchMatchesApi = async () => {
  const res = await api.get("/matches");
  return res?.data?.matches || [];
};

export const createMatchApi = async (companionId) => {
  const res = await api.post("/matches", { companionId });
  return res?.data?.match;
};

export const deleteMatchApi = async (companionId) => {
  return api.delete(`/matches/${companionId}`);
};

/* ==================== MESSAGES & CONVERSATIONS ==================== */
export const fetchConversationsApi = async () => {
  const res = await api.get("/messages/conversations");
  return res?.data?.conversations || [];
};

// `partnerId` can be a companion profile id or a member's user id.
export const openConversationApi = async (partnerId) => {
  const res = await api.post("/messages/conversations", { companionId: partnerId, userId: partnerId });
  return res?.data?.conversation;
};

export const fetchChatAccessApi = async (conversationId) => {
  const res = await api.get(`/messages/conversations/${conversationId}/access`);
  return res?.data || { canReply: false, partnerCanReply: null };
};

export const fetchMessagesApi = async (conversationId, params = {}) => {
  const res = await api.get(`/messages/conversations/${conversationId}/messages`, { params });
  return res?.data?.messages || [];
};

export const fetchConversationThreadApi = async (conversationId, params = {}) => {
  const res = await api.get(`/messages/conversations/${conversationId}/messages`, { params });
  return {
    messages: res?.data?.messages || [],
    disappearMode: res?.data?.disappearMode || "24h"
  };
};

export const updateDisappearModeApi = async (conversationId, mode) => {
  const res = await api.patch(`/messages/conversations/${conversationId}/disappear-mode`, { mode });
  return res?.data;
};

export const consumeImmediateApi = async (conversationId) => {
  const res = await api.post(`/messages/conversations/${conversationId}/consume`);
  return res?.data;
};

export const viewQuickSnapApi = async (conversationId, messageId, consume = false) => {
  const res = await api.post(`/messages/conversations/${conversationId}/messages/${messageId}/view-snap`, { consume });
  return res?.data;
};

export const toggleSaveMessageApi = async (conversationId, messageId) => {
  const res = await api.patch(`/messages/conversations/${conversationId}/messages/${messageId}/save`);
  return res?.data?.message;
};

export const sendMessageApi = async (conversationId, payload) => {
  const res = await api.post(`/messages/conversations/${conversationId}/messages`, payload);
  return res?.data?.message;
};

/* ==================== REVIEWS & RATINGS ==================== */
export const fetchCompanionReviewsApi = async (companionId) => {
  const res = await api.get(`/reviews/companion/${companionId}`);
  return {
    reviews: res?.data?.reviews || [],
    companionRating: res?.data?.companionRating,
    reviewCount: res?.data?.reviewCount
  };
};

export const fetchMyReviewsApi = async () => {
  const res = await api.get("/reviews/my");
  return res?.data?.reviews || [];
};

export const createReviewApi = async (payload) => {
  const res = await api.post("/reviews", payload);
  return res?.data;
};

/* ==================== WALLET & SUBSCRIPTION ==================== */
export const fetchWalletApi = async () => {
  const res = await api.get("/wallet");
  return res?.data;
};

export const fetchSubscriptionApi = async () => {
  const res = await api.get("/wallet/subscription");
  return res?.data?.subscription;
};

export const activateSubscriptionApi = async (plan) => {
  const res = await api.post("/wallet/subscription", plan);
  return res?.data?.subscription;
};

/* ==================== KYC VERIFICATION ==================== */
export const fetchMyKycStatusApi = async () => {
  const res = await api.get("/kyc/my-status");
  return res?.data;
};

export const submitKycApi = async (payload) => {
  const res = await api.post("/kyc/submit", payload);
  return res?.data;
};

/* ==================== STORIES (24H INSTAGRAM-STYLE) ==================== */
export const fetchStoriesApi = async () => {
  const res = await api.get("/stories");
  return res?.data?.groups || [];
};

export const createStoryApi = async (payload) => {
  const res = await api.post("/stories", payload, { timeout: 45000 });
  return res?.data?.story;
};

export const viewStoryApi = async (storyId) => {
  const res = await api.post(`/stories/${storyId}/view`);
  return res?.data;
};

export const toggleStoryLikeApi = async (storyId) => {
  const res = await api.post(`/stories/${storyId}/like`);
  return res?.data;
};

export const sendStoryReplyApi = async (storyId, text) => {
  const res = await api.post(`/stories/${storyId}/reply`, { text });
  return res?.data;
};

export const deleteStoryApi = async (storyId) => {
  const res = await api.delete(`/stories/${storyId}`);
  return res?.data;
};

/* ==================== SOCIAL: SEARCH / EXPLORE / BLOCK ==================== */
export const searchPeopleApi = async (q) => {
  const res = await api.get("/social/search", { params: { q } });
  return res?.data?.people || [];
};

export const fetchExploreApi = async (page = 1, limit = 30) => {
  const res = await api.get("/social/explore", { params: { page, limit } });
  return { posts: res?.data?.posts || [], hasMore: Boolean(res?.data?.hasMore) };
};

export const fetchSocialPrefsApi = async () => {
  const res = await api.get("/social/prefs");
  return res?.data || { blocked: [], interested: [], notInterested: [] };
};

export const setInterestApi = async (targetId, value) => {
  const res = await api.post(`/social/interest/${targetId}`, { value });
  return res?.data;
};

export const blockProfileApi = async (targetId) => {
  const res = await api.post(`/social/block/${targetId}`);
  return res?.data;
};

export const unblockProfileApi = async (targetId) => {
  const res = await api.delete(`/social/block/${targetId}`);
  return res?.data;
};

export const fetchBlockedApi = async () => {
  const res = await api.get("/social/blocked");
  return res?.data?.people || [];
};

export const fetchPublicProfileApi = async (targetId) => {
  const res = await api.get(`/social/profile/${targetId}`);
  return res?.data?.profile || null;
};

/* ==================== CONNECTS ==================== */
export const fetchConnectStatusApi = async (targetId) => {
  const res = await api.get(`/connections/status/${targetId}`);
  return res?.data;
};

// many profiles at once: { [id]: { status, count, connectable, userId } }
export const fetchConnectStatusBatchApi = async (ids) => {
  const res = await api.get("/connections/status", { params: { ids: ids.join(",") } });
  return res?.data?.statuses || {};
};

export const sendConnectRequestApi = async (targetId) => {
  const res = await api.post(`/connections/${targetId}`);
  return res?.data;
};

export const acceptConnectApi = async (targetId) => {
  const res = await api.post(`/connections/${targetId}/accept`);
  return res?.data;
};

export const declineConnectApi = async (targetId) => {
  const res = await api.post(`/connections/${targetId}/decline`);
  return res?.data;
};

export const removeConnectApi = async (targetId) => {
  const res = await api.delete(`/connections/${targetId}`);
  return res?.data;
};

export const fetchConnectRequestsApi = async () => {
  const res = await api.get("/connections/requests");
  return res?.data || { requests: [], accepted: [], count: 0 };
};
