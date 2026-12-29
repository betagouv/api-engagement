import { decrypt, encrypt } from "@/utils/encryption";

// Le préfixe permet au script de vérifier les valeurs déjà migrées sans les chiffrer deux fois.
export const FEED_PASSWORD_ENCRYPTION_PREFIX = "feed-password:v1:";

export const encryptFeedPassword = (password: string): string => `${FEED_PASSWORD_ENCRYPTION_PREFIX}${encrypt(password)}`;

export const decryptFeedPassword = (value: string): string => {
  if (!value.startsWith(FEED_PASSWORD_ENCRYPTION_PREFIX)) {
    throw new Error("Feed password is not encrypted");
  }
  try {
    return decrypt(value.slice(FEED_PASSWORD_ENCRYPTION_PREFIX.length));
  } catch {
    throw new Error("Feed password could not be decrypted");
  }
};
