import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

// ============================================================================
// Cliente S3 (compativel com AWS S3 / MinIO).
// Configure no .env.local:
//   S3_ENDPOINT          ex: https://s3.cloudbot-ia.cloud
//   S3_REGION            ex: us-east-1 (qualquer valor serve em MinIO)
//   S3_BUCKET            ex: typebot
//   S3_ACCESS_KEY_ID     access key
//   S3_SECRET_ACCESS_KEY secret key
//   S3_PUBLIC_BASE_URL   (opcional) base publica; default = S3_ENDPOINT
//   S3_PREFIX            (opcional) pasta dentro do bucket, ex: leads-app
//   S3_ACL               (opcional) ex: public-read (deixe vazio em MinIO com policy publica)
// ============================================================================

function getClient() {
  const endpoint = process.env.S3_ENDPOINT;
  if (!endpoint) throw new Error("S3_ENDPOINT nao configurada");
  return new S3Client({
    region: process.env.S3_REGION || "us-east-1",
    endpoint,
    forcePathStyle: true, // necessario para MinIO / endpoints custom
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || "",
    },
  });
}

function sanitize(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // remove acentos
    .replace(/[^a-zA-Z0-9._-]/g, "_");
}

/**
 * Faz upload de um arquivo e retorna a URL publica.
 */
export async function uploadFile(
  buffer: Buffer,
  originalName: string,
  contentType: string
): Promise<string> {
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET nao configurada");

  const prefix = (process.env.S3_PREFIX || "").replace(/^\/+|\/+$/g, "");
  const stamp = Date.now();
  const rand = Math.random().toString(36).slice(2, 8);
  const safe = sanitize(originalName) || "arquivo";
  const key = `${prefix ? prefix + "/" : ""}${stamp}-${rand}-${safe}`;

  const client = getClient();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      ACL: (process.env.S3_ACL as any) || undefined,
    })
  );

  const base = (process.env.S3_PUBLIC_BASE_URL || process.env.S3_ENDPOINT || "").replace(
    /\/+$/,
    ""
  );
  // path-style: <base>/<bucket>/<key>
  return `${base}/${bucket}/${key}`;
}
