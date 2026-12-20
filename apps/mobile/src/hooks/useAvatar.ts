import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { createLogger, formatLogError, resolveProfile } from "@macrohard-todo/core";
import {
  mobileAdapter,
  resolveAttachmentUri,
  setPendingAttachmentMeta,
} from "../adapter/mobileAdapter";
import { useMobileStore } from "../store/useMobileStore";
import { useI18n } from "./useI18n";

const avatarLog = createLogger("mobile.avatar");

export function useAvatar() {
  const { t } = useI18n();
  const db = useMobileStore((s) => s.db);
  const updateProfile = useMobileStore((s) => s.updateProfile);
  const ensureAttachment = useMobileStore((s) => s.ensureAttachment);
  const avatar = resolveProfile(db).avatar;
  const lastSyncAt = db.settings.lastSyncAt;
  const [avatarUri, setAvatarUri] = useState<string | undefined>();
  const loadedRelPathRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const relPath = avatar?.relPath;
    if (!relPath) {
      loadedRelPathRef.current = undefined;
      setAvatarUri(undefined);
      return;
    }
    if (loadedRelPathRef.current === relPath) return;
    setAvatarUri(undefined);
    void (async () => {
      try {
        const ok = await ensureAttachment(relPath);
        if (!ok || !alive) return;
        loadedRelPathRef.current = relPath;
        setAvatarUri(resolveAttachmentUri(relPath));
      } catch (err) {
        avatarLog.warn("Failed to load mobile avatar", {
          relPath,
          error: formatLogError(err),
        });
      }
    })();
    return () => {
      alive = false;
    };
  }, [avatar?.relPath, lastSyncAt, ensureAttachment]);

  const pickAvatar = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(t("avatar.permissionTitle"), t("avatar.permissionBody"));
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.[0]?.uri) return;
      const asset = result.assets[0];
      setPendingAttachmentMeta(asset.uri, asset.fileName, asset.mimeType);
      const info = await mobileAdapter.attachmentAdd(asset.uri);
      updateProfile({
        avatar: {
          relPath: info.relPath,
          mime: asset.mimeType || info.mime,
          name: asset.fileName || info.name,
          size: info.size,
        },
      });
    } catch {
      Alert.alert(t("avatar.failedTitle"), t("avatar.failedBody"));
    }
  }, [t, updateProfile]);

  const clearAvatar = useCallback(() => {
    updateProfile({ avatar: undefined });
  }, [updateProfile]);

  return {
    avatarUri,
    hasCustomAvatar: Boolean(avatar?.relPath),
    pickAvatar,
    clearAvatar,
  };
}
