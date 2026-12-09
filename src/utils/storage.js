// 本地持久化存储管理（演出历史、拍立得切册、手机直拍相册、曲目收藏）

const KEYS = {
  HISTORY: 'starlight_live_history_v1',
  CHEKIS: 'starlight_live_chekis_v1',
  PHOTOS: 'starlight_live_photos_v1',
  FAVORITES: 'starlight_live_favs_v1',
  EXTERNAL_VIDEOS: 'starlight_live_ext_videos_v1',
  CUSTOM_IDOL_GROUPS: 'starlight_live_custom_groups_v1',
};

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    // 超过容量时裁剪最旧的一条重试
    if (Array.isArray(value) && value.length > 1) {
      try {
        localStorage.setItem(key, JSON.stringify(value.slice(0, value.length - 1)));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export const storage = {
  getHistory: () => safeRead(KEYS.HISTORY, []),
  addHistory: (entry) => {
    const list = safeRead(KEYS.HISTORY, []);
    const next = [entry, ...list].slice(0, 30);
    safeWrite(KEYS.HISTORY, next);
    return next;
  },

  getChekis: () => safeRead(KEYS.CHEKIS, []),
  addCheki: (item) => {
    const list = safeRead(KEYS.CHEKIS, []);
    const next = [item, ...list].slice(0, 12);
    safeWrite(KEYS.CHEKIS, next);
    return next;
  },
  deleteCheki: (id) => {
    const next = safeRead(KEYS.CHEKIS, []).filter((x) => x.id !== id);
    safeWrite(KEYS.CHEKIS, next);
    return next;
  },

  getPhotos: () => safeRead(KEYS.PHOTOS, []),
  addPhoto: (item) => {
    const list = safeRead(KEYS.PHOTOS, []);
    const next = [item, ...list].slice(0, 12);
    safeWrite(KEYS.PHOTOS, next);
    return next;
  },
  deletePhoto: (id) => {
    const next = safeRead(KEYS.PHOTOS, []).filter((x) => x.id !== id);
    safeWrite(KEYS.PHOTOS, next);
    return next;
  },

  getFavorites: () => safeRead(KEYS.FAVORITES, []),
  toggleFavorite: (songId) => {
    const list = safeRead(KEYS.FAVORITES, []);
    const next = list.includes(songId) ? list.filter((id) => id !== songId) : [...list, songId];
    safeWrite(KEYS.FAVORITES, next);
    return next;
  },

  getExternalVideos: () => safeRead(KEYS.EXTERNAL_VIDEOS, []),
  saveExternalVideo: (item) => {
    const list = safeRead(KEYS.EXTERNAL_VIDEOS, []);
    const filtered = list.filter((x) => x.sourceUrl !== item.sourceUrl);
    const next = [item, ...filtered].slice(0, 30);
    safeWrite(KEYS.EXTERNAL_VIDEOS, next);
    return next;
  },
  deleteExternalVideo: (id) => {
    const next = safeRead(KEYS.EXTERNAL_VIDEOS, []).filter((x) => x.id !== id);
    safeWrite(KEYS.EXTERNAL_VIDEOS, next);
    return next;
  },

  getCustomIdolGroups: () => safeRead(KEYS.CUSTOM_IDOL_GROUPS, []),
  saveCustomIdolGroup: (group) => {
    const list = safeRead(KEYS.CUSTOM_IDOL_GROUPS, []);
    const filtered = list.filter((x) => x.id !== group.id && x.name !== group.name);
    const next = [group, ...filtered].slice(0, 24);
    safeWrite(KEYS.CUSTOM_IDOL_GROUPS, next);
    return next;
  },
  deleteCustomIdolGroup: (id) => {
    const next = safeRead(KEYS.CUSTOM_IDOL_GROUPS, []).filter((x) => x.id !== id);
    safeWrite(KEYS.CUSTOM_IDOL_GROUPS, next);
    return next;
  },
};
