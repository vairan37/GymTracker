/** What POST /api/exercises/[id]/publish answered, for the publish toggle and the creation form. */
export type PublishReply =
  | { ok: true }
  | { ok: false; reason: "similar"; similarTo: string; error: string }
  | { ok: false; reason: string | null; error: string };

export async function requestPublish(exerciseId: string, force = false): Promise<PublishReply> {
  try {
    const res = await fetch(`/api/exercises/${exerciseId}/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ force }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true };
    if (data.reason === "similar") return { ok: false, reason: "similar", similarTo: data.similarTo, error: data.error };
    return { ok: false, reason: data.reason ?? null, error: data.error ?? "La publication a échoué. Réessaie." };
  } catch {
    return { ok: false, reason: null, error: "La publication a échoué. Réessaie." };
  }
}
