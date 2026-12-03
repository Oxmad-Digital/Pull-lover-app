import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const requiredVariables = [
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
];

function getConfig() {
  const missing = requiredVariables.filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Configuration R2 manquante : ${missing.join(", ")}`);
  }

  return {
    endpoint: process.env.R2_ENDPOINT,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET_NAME,
  };
}

let client;

function getR2Client() {
  if (!client) {
    const config = getConfig();
    client = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }
  return client;
}

function getR2Bucket() {
  return getConfig().bucket;
}

function r2Url(key) {
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  return `/api/media/${encodedKey}`;
}

export async function uploadToR2({ key, body, contentType, cacheControl }) {
  await getR2Client().send(new PutObjectCommand({
    Bucket: getR2Bucket(),
    Key: key,
    Body: body,
    ContentType: contentType,
    CacheControl: cacheControl || "public, max-age=31536000, immutable",
  }));

  return { key, url: r2Url(key) };
}

export async function getFromR2(key, range) {
  return getR2Client().send(new GetObjectCommand({
    Bucket: getR2Bucket(),
    Key: key,
    ...(range ? { Range: range } : {}),
  }));
}

export async function getSignedR2Url(key) {
  return getSignedUrl(
    getR2Client(),
    new GetObjectCommand({ Bucket: getR2Bucket(), Key: key }),
    { expiresIn: 15 * 60 }
  );
}

export async function deleteFromR2(key) {
  if (!key) return;
  // La préprod lit le bucket de prod (clés UUID : ses uploads n'écrasent rien), mais ne doit
  // jamais y supprimer d'image. R2_ALLOW_DELETE=1 si la Preview a un jour son propre bucket.
  if (process.env.VERCEL_ENV === "preview" && process.env.R2_ALLOW_DELETE !== "1") {
    console.warn(`[r2] Preview : suppression de « ${key} » ignorée.`);
    return;
  }
  await getR2Client().send(new DeleteObjectCommand({
    Bucket: getR2Bucket(),
    Key: key,
  }));
}
