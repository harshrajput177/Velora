/**
 * Live "photo:updated" events are shared with everyone, so they carry the
 * likes lists but not who "I" am. Work out my own hearts from those lists.
 */
export const personalizeInteraction = (data, myId) => {
  if (!data) return data;
  const me = myId ? String(myId) : null;
  const likes = Array.isArray(data.likes) ? data.likes.map(String) : [];
  const comments = Array.isArray(data.comments)
    ? data.comments.map((c) => {
        const cLikes = Array.isArray(c.likes) ? c.likes.map(String) : [];
        return {
          ...c,
          likes: cLikes,
          likesCount: typeof c.likesCount === "number" ? c.likesCount : cLikes.length,
          likedByMe: me ? cLikes.includes(me) : false
        };
      })
    : data.comments;
  return {
    ...data,
    likes,
    likesCount: typeof data.likesCount === "number" ? data.likesCount : likes.length,
    likedByMe: me ? likes.includes(me) : false,
    comments,
    commentsCount: Array.isArray(comments) ? comments.length : data.commentsCount
  };
};
