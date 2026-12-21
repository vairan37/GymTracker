import { NextResponse } from "next/server";
import { copy, del, put } from "@vercel/blob";
import { customExerciseSchema, IMAGE_TYPES, MAX_IMAGE_BYTES, type CustomExerciseInput } from "@/lib/customExercises";
import type { ExerciseImageRef } from "@/lib/server/customExercises";
import type { CopyImage } from "@/lib/server/marketplace";

/**
 * What the creation and edit forms send (multipart): the fields, an
 * `imageAction` ("none" | "url" | "upload" | "keep") and the `image` file
 * when uploading. "keep" only means something when editing.
 */
export type ParsedForm =
  | { ok: true; input: CustomExerciseInput; imageAction: "none" | "url" | "keep"; upload: null }
  | { ok: true; input: CustomExerciseInput; imageAction: "upload"; upload: File }
  | { ok: false; response: NextResponse };

export async function parseCustomExerciseForm(request: Request): Promise<ParsedForm> {
  const form = await request.formData();
  const field = (k: string) => {
    const v = form.get(k);
    return typeof v === "string" ? v : "";
  };
  const parsed = customExerciseSchema.safeParse({
    name: field("name"),
    muscleGroup: field("muscleGroup"),
    equipment: field("equipment"),
    instructions: field("instructions"),
    imageUrl: field("imageUrl"),
  });
  if (!parsed.success) return fail(parsed.error.issues[0].message, 400);
  const input = parsed.data;

  const file = form.get("image");
  const upload = file instanceof File && file.size > 0 ? file : null;
  const action = field("imageAction") || (upload ? "upload" : input.imageUrl ? "url" : "none");

  if (action === "upload") {
    if (!upload) return fail("Choisis un fichier image.", 400);
    if (!(IMAGE_TYPES as readonly string[]).includes(upload.type)) {
      return fail("Format d'image non pris en charge (GIF, PNG, JPEG ou WebP).", 400);
    }
    if (upload.size > MAX_IMAGE_BYTES) return fail("L'image dépasse 4 Mo.", 400);
    return { ok: true, input, imageAction: "upload", upload };
  }
  if (action === "url") {
    if (!input.imageUrl) return fail("Colle l'URL de l'image.", 400);
    return { ok: true, input, imageAction: "url", upload: null };
  }
  if (action === "keep" || action === "none") return { ok: true, input, imageAction: action, upload: null };
  return fail("Choix d'image inconnu.", 400);
}

/**
 * The image the form asks for, uploading the file when there is one.
 * undefined means "keep the current one" (edit only).
 */
export async function resolveImage(
  userId: string,
  form: Extract<ParsedForm, { ok: true }>
): Promise<{ ok: true; image: ExerciseImageRef | null | undefined } | { ok: false; response: NextResponse }> {
  switch (form.imageAction) {
    case "none":
      return { ok: true, image: null };
    case "keep":
      return { ok: true, image: undefined };
    case "url":
      return { ok: true, image: { url: form.input.imageUrl!, kind: "url" } };
    case "upload": {
      if (!process.env.BLOB_READ_WRITE_TOKEN) {
        console.error("custom exercise image upload: BLOB_READ_WRITE_TOKEN is not set");
        return fail("L'envoi d'images n'est pas disponible pour le moment. Colle plutôt une URL.", 503);
      }
      try {
        const blob = await put(`exercises/${userId}/image.${form.upload.type.split("/")[1]}`, form.upload, {
          access: "public",
          addRandomSuffix: true,
          contentType: form.upload.type,
        });
        return { ok: true, image: { url: blob.url, kind: "upload" } };
      } catch (err) {
        console.error("custom exercise image upload failed", err);
        return fail("L'envoi de l'image a échoué. Réessaie, ou colle plutôt une URL.", 502);
      }
    }
  }
}

/**
 * Copies a published exercise's uploaded image into the adding user's folder,
 * so each user owns their files and deleteUpload stays safe. A failure only
 * leaves the copy without image.
 */
export const copyUploadedImage: CopyImage = async (sourceUrl, userId) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return null;
  const ext = new URL(sourceUrl).pathname.split(".").pop()?.toLowerCase();
  const suffix = ext && ["gif", "png", "jpeg", "jpg", "webp"].includes(ext) ? ext : "img";
  try {
    const blob = await copy(sourceUrl, `exercises/${userId}/image.${suffix}`, { access: "public", addRandomSuffix: true });
    return blob.url;
  } catch (err) {
    console.error("marketplace image copy failed", err);
    return null;
  }
};

/** Deletes an uploaded file nothing points to any more; a failure only leaves an orphan. */
export async function deleteUpload(url: string | null) {
  if (!url || !process.env.BLOB_READ_WRITE_TOKEN) return;
  try {
    await del(url);
  } catch (err) {
    console.error("custom exercise image delete failed", err);
  }
}

export function similarError(similarTo: string) {
  return NextResponse.json(
    { error: `Un exercice au nom trop proche existe déjà : « ${similarTo} ». Choisis un autre nom ou utilise celui-ci.`, similarTo },
    { status: 409 }
  );
}

function fail(error: string, status: number) {
  return { ok: false as const, response: NextResponse.json({ error }, { status }) };
}
