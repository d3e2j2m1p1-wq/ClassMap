import { getSupabaseClient } from "@/lib/supabase/client";

/**
 * Client for Vetro's existing Supabase Edge Functions backed by Cloudflare R2:
 *   - r2-presign-upload
 *   - r2-presign-download
 *   - r2-delete-file
 */

export async function uploadCoverToR2(
  attachmentId: string,
  file: Blob,
  filename = "cover.jpg"
): Promise<{ r2Key: string; attachmentId: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error("Supabase is not configured.");

  const { data, error } = await supabase.functions.invoke("r2-presign-upload", {
    body: {
      attachmentId,
      filename,
      mimeType: file.type || "image/jpeg",
      sizeBytes: file.size
    }
  });

  if (error || !data?.uploadUrl) {
    throw new Error(error?.message ?? "Failed to presign R2 upload URL.");
  }

  const putRes = await fetch(data.uploadUrl as string, {
    method: "PUT",
    headers: {
      "Content-Type": file.type || "image/jpeg"
    },
    body: file
  });

  if (!putRes.ok) {
    throw new Error(`R2 upload failed with HTTP ${putRes.status}`);
  }

  return {
    r2Key: data.r2Key as string,
    attachmentId: data.attachmentId as string
  };
}

export async function getR2CoverDownloadUrl(
  attachmentId: string
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.functions.invoke("r2-presign-download", {
    body: { attachmentId }
  });

  if (error || !data?.downloadUrl) return null;
  return data.downloadUrl as string;
}

export async function deleteR2Cover(attachmentId: string): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  const { error } = await supabase.functions.invoke("r2-delete-file", {
    body: { attachmentId }
  });
  return !error;
}
