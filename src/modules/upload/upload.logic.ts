import { createHash, createHmac, randomUUID } from "node:crypto";

export const UPLOAD_FOLDERS = ["posts", "products", "books", "avatars", "chat", "courses"] as const;

export const ALLOWED_CONTENT_TYPES: Record<string, { ext: string; maxBytes: number }> = {
  "image/jpeg": { ext: "jpg", maxBytes: 10 * 1024 * 1024 },
  "image/png": { ext: "png", maxBytes: 10 * 1024 * 1024 },
  "image/webp": { ext: "webp", maxBytes: 10 * 1024 * 1024 },
  "application/pdf": { ext: "pdf", maxBytes: 50 * 1024 * 1024 },
  "audio/mpeg": { ext: "mp3", maxBytes: 50 * 1024 * 1024 },
  "audio/mp4": { ext: "m4a", maxBytes: 50 * 1024 * 1024 },
  "video/mp4": { ext: "mp4", maxBytes: 200 * 1024 * 1024 },
};

/** Key সবসময় server বানায়: folder/userId/uuid.ext — client path ঠিক করতে পারে না। */
export function buildObjectKey(folder: string, userId: string, contentType: string): string {
  const ext = ALLOWED_CONTENT_TYPES[contentType]?.ext ?? "bin";
  return `${folder}/${userId}/${randomUUID()}.${ext}`;
}

function sha256Hex(data: string): string {
  return createHash("sha256").update(data, "utf8").digest("hex");
}
function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

/** AWS SigV4 presigned PUT URL (15 minute), content-type ও content-length signed। */
export function presignPutUrl(params: {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  key: string;
  contentType: string;
  contentLength: number;
  expiresSeconds?: number;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${params.bucket}.s3.${params.region}.amazonaws.com`;
  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const query = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${params.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(params.expiresSeconds ?? 900),
    "X-Amz-SignedHeaders": "content-length;content-type;host",
  });
  const canonicalUri = "/" + params.key.split("/").map(encodeURIComponent).join("/");
  const canonicalQuery = [...query.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  const canonicalHeaders =
    `content-length:${params.contentLength}\ncontent-type:${params.contentType}\nhost:${host}\n`;
  const canonicalRequest = [
    "PUT", canonicalUri, canonicalQuery, canonicalHeaders,
    "content-length;content-type;host", "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, params.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/** AWS SigV4 presigned DELETE URL (15 minute) — শুধু নিজের file। */
export function presignDeleteUrl(params: {
  bucket: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  key: string;
  expiresSeconds?: number;
  now?: Date;
}): string {
  const now = params.now ?? new Date();
  const amzDate = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${params.bucket}.s3.${params.region}.amazonaws.com`;
  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const query = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${params.accessKeyId}/${credentialScope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(params.expiresSeconds ?? 900),
    "X-Amz-SignedHeaders": "host",
  });
  const canonicalUri = "/" + params.key.split("/").map(encodeURIComponent).join("/");
  const canonicalQuery = [...query.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join("&");
  const canonicalRequest = [
    "DELETE", canonicalUri, canonicalQuery, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD",
  ].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const kDate = hmac(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, params.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");
  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}
