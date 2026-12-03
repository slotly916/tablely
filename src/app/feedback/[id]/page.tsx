"use client";

import { useState, useEffect } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase";
import AppShell from "@/components/AppShell";
import { Btn, Field, Icon } from "@/components/DashboardUi";

const Star = ({ on }: { on: boolean }) => (
  <svg width="28" height="28" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 2.8l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.7l-5.9 3.1 1.2-6.5L2.5 9.7l6.6-.9z"/>
  </svg>
);

export default function FeedbackPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const reservationId = params.id as string;
  const initialRating = Math.min(5, Math.max(1, parseInt(searchParams.get("rating") || "3") || 3));

  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState("");
  const [restaurantName, setRestaurantName] = useState("");
  const [guestName, setGuestName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");

  async function loadData() {
    const supabase = createClient();
    setLoadError("");

    // Laeuft ueber eine DB-Funktion: Gaeste duerfen die Tabelle reservations
    // nicht direkt lesen. Die ID im Link ist nicht erratbar.
    const { data: rows, error: infoErr } = await supabase.rpc("feedback_info", { p_reservation_id: reservationId });
    if (infoErr) {
      console.error("Reservierung laden fehlgeschlagen:", infoErr);
      // 22P02 = keine gueltige UUID im Link
      setLoadError(infoErr.code === "22P02"
        ? "Dieser Feedback-Link ist leider nicht mehr gültig."
        : "Deine Reservierung konnte gerade nicht geladen werden. Bitte versuche es in einem Moment nochmal.");
      setLoading(false);
      return;
    }
    const info = (rows as { guest_name: string; restaurant_name: string; already_submitted: boolean }[] | null)?.[0];
    if (!info) {
      setLoadError("Dieser Feedback-Link ist leider nicht mehr gültig.");
      setLoading(false);
      return;
    }
    if (info.already_submitted) {
      setLoadError("Für diesen Besuch hast du schon eine Bewertung abgegeben. Danke dafür.");
      setLoading(false);
      return;
    }
    setGuestName(info.guest_name);
    setRestaurantName(info.restaurant_name);
    setLoading(false);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, [reservationId]);

  async function submitFeedback() {
    setSubmitting(true);
    setSubmitError("");
    const supabase = createClient();
    const { data: saved, error } = await supabase.rpc("submit_feedback", {
      p_reservation_id: reservationId,
      p_rating: rating,
      p_comment: comment || "",
    });
    if (!error && saved === false) {
      setSubmitError("Für diesen Besuch wurde schon eine Bewertung abgegeben.");
      setSubmitting(false);
      return;
    }
    if (error) {
      console.error("Feedback speichern fehlgeschlagen:", error);
      setSubmitError("Dein Feedback konnte nicht gesendet werden. Bitte versuche es nochmal, dein Text bleibt erhalten.");
      setSubmitting(false);
      return;
    }
    setSuccess(true);
    setSubmitting(false);
  }

  if (loading) {
    return (
      <AppShell width="sm">
        <div className="app-card" aria-busy="true">
          <div className="sk" style={{ height: 22, width: "60%", marginBottom: 12 }} />
          <div className="sk" style={{ height: 14, width: "85%", marginBottom: 24 }} />
          <div className="sk" style={{ height: 44, width: "100%" }} />
        </div>
      </AppShell>
    );
  }

  if (loadError) {
    return (
      <AppShell width="sm">
        <div className="app-card center" role="alert">
          <span className="warn-mark"><Icon name="warning" size={22} /></span>
          <h1 className="app-title">Feedback nicht möglich</h1>
          <p className="app-sub">{loadError}</p>
          <div style={{ marginTop: 20 }}>
            <Btn variant="primary" onClick={() => { setLoading(true); loadData(); }}>Erneut versuchen</Btn>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell width="sm">
      <div className="app-card">
        {!success ? (
          <>
            <div className="app-head center">
              <h1 className="app-title">Danke für dein Feedback</h1>
              <p className="app-sub">Hallo {guestName}, was hätte {restaurantName || "das Restaurant"} besser machen können?</p>
            </div>

            <div className="note" style={{ padding: "16px", marginBottom: 18 }}>
              <div className="field-hint center" style={{ marginBottom: 8 }}>Deine Bewertung</div>
              <div className="stars" role="radiogroup" aria-label="Bewertung">
                {[1,2,3,4,5].map(n => (
                  <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} von 5 Sternen`} className={`star${n <= rating ? " on" : ""}`} onClick={() => setRating(n)}>
                    <Star on={n <= rating} />
                  </button>
                ))}
              </div>
            </div>

            <div className="form">
              <Field label="Was können wir besser machen?" htmlFor="fb-comment" hint="Dein Text geht nur an das Restaurant, nicht an die Öffentlichkeit.">
                <textarea id="fb-comment" className="inp" value={comment} onChange={e => setComment(e.target.value)} placeholder="Erzähl ehrlich, was nicht gepasst hat." rows={5} />
              </Field>
              {submitError && <div className="note error" role="alert">{submitError}</div>}
              <Btn variant="primary" size="lg" block onClick={submitFeedback} busy={submitting} busyLabel="Wird gesendet">Feedback senden</Btn>
            </div>
          </>
        ) : (
          <div className="center" role="status">
            <span className="ok-mark"><Icon name="check" size={24} /></span>
            <h2 className="app-title">Vielen Dank</h2>
            <p className="app-sub">Dein Feedback ist bei {restaurantName || "dem Restaurant"} angekommen. Beim nächsten Besuch soll es besser laufen.</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
