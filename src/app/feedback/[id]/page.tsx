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
  const initialRating = parseInt(searchParams.get("rating") || "3");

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

    const { data: res, error: resErr } = await supabase
      .from("reservations")
      .select("guest_name, restaurant_id")
      .eq("id", reservationId)
      .single();
    // PGRST116 = kein Treffer: der Link ist ungueltig. Alles andere ist eine Stoerung.
    if (resErr && resErr.code !== "PGRST116") {
      console.error("Reservierung laden fehlgeschlagen:", resErr);
      setLoadError("Deine Reservierung konnte gerade nicht geladen werden. Bitte versuche es in einem Moment nochmal.");
      setLoading(false);
      return;
    }
    if (!res) {
      setLoadError("Dieser Feedback-Link ist leider nicht mehr gültig.");
      setLoading(false);
      return;
    }

    setGuestName(res.guest_name);
    const { data: rest, error: restErr } = await supabase
      .from("restaurants")
      .select("name")
      .eq("id", res.restaurant_id)
      .single();
    // Der Restaurantname ist nur Deko — ein Fehler darf das Feedback nicht blockieren.
    if (restErr) console.error("Restaurantname laden fehlgeschlagen:", restErr);
    if (rest) setRestaurantName(rest.name);
    setLoading(false);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadData(); }, [reservationId]);

  async function submitFeedback() {
    setSubmitting(true);
    setSubmitError("");
    const supabase = createClient();
    const { error } = await supabase
      .from("reservations")
      .update({
        feedback_rating: rating,
        feedback_comment: comment || null,
        feedback_submitted_at: new Date().toISOString(),
      })
      .eq("id", reservationId);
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
