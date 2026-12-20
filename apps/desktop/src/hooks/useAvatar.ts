import { useCallback, useEffect, useRef, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import {
  createLogger,
  formatLogError,
  resolveProfile,
  t,
} from "@macrohard-todo/core";
import { api } from "../adapter/api";
import { useStore } from "../store/useStore";

const avatarLog = createLogger("desktop.avatar");

export function useAvatar() {
  const db = useStore((s) => s.db);
  const updateProfile = useStore((s) => s.updateProfile);
  const ensureAttachment = useStore((s) => s.ensureAttachment);
  const avatar = resolveProfile(db).avatar;
  const lastSyncAt = db.settings.lastSyncAt;
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>();
  const loadedKeyRef = useRef<string | undefined>(undefined);
  const failedDecodeKeyRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const relPath = avatar?.relPath;
    if (!relPath) {
      loadedKeyRef.current = undefined;
      failedDecodeKeyRef.current = undefined;
      setAvatarUrl(undefined);
      return;
    }
    const mime = avatar.mime || "image/png";
    const key = `${relPath}|${mime}`;
    if (loadedKeyRef.current === key || failedDecodeKeyRef.current === key) {
      return;
    }
    setAvatarUrl(undefined);
    void (async () => {
      try {
        const ok = await ensureAttachment(relPath);
        if (!ok || !alive) return;
        const base64 = await api.attachmentRead(relPath);
        if (alive) {
          loadedKeyRef.current = key;
          setAvatarUrl(`data:${mime};base64,${base64}`);
        }
      } catch (err) {
        avatarLog.warn("Failed to load desktop avatar", {
          relPath,
          error: formatLogError(err),
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [avatar?.relPath, avatar?.mime, lastSyncAt, ensureAttachment]);

  const onAvatarError = useCallback(() => {
    if (avatar?.relPath) {
      const mime = avatar.mime || "image/png";
      failedDecodeKeyRef.current = `${avatar.relPath}|${mime}`;
      avatarLog.warn("Desktop avatar image failed to decode; falling back to app icon", {
        relPath: avatar.relPath,
        mime,
      });
    }
    loadedKeyRef.current = undefined;
    setAvatarUrl(undefined);
  }, [avatar?.relPath, avatar?.mime]);

  const pickAvatar = async () => {
    try {
      const path = await open({
        multiple: false,
        directory: false,
        filters: [
          {
            name: t("theme.imageFilter"),
            extensions: ["png", "jpg", "jpeg", "webp", "gif", "bmp"],
          },
        ],
      });
      if (typeof path !== "string") return;
      const info = await api.attachmentAdd(path);
      updateProfile({
        avatar: {
          relPath: info.relPath,
          mime: info.mime,
          name: info.name,
          size: info.size,
        },
      });
    } catch {
      /* 取消或读取失败 */
    }
  };

  const clearAvatar = () => {
    updateProfile({ avatar: undefined });
  };

  return {
    avatarUrl,
    hasCustomAvatar: Boolean(avatar?.relPath),
    pickAvatar,
    clearAvatar,
    onAvatarError,
  };
}
