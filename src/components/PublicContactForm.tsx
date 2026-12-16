"use client";

import { useState } from "react";
import { CheckCircle2, Mail, Send } from "lucide-react";

type Topic = "rgpd" | "question" | "bug" | "autre";

interface PublicContactFormProps {
  defaultTopic?: Topic;
  heading?: string;
  subtitle?: string;
}

export function PublicContactForm({
  defaultTopic = "question",
  heading = "Formulaire de contact & demandes RGPD",
  subtitle = "Ton message arrive directement dans l'espace d'administration d'Ankora (sans outil tiers).",
}: PublicContactFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState<Topic>(defaultTopic);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, topic, message, website }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Impossible d'envoyer le message pour le moment.");
        return;
      }
      setSent(true);
      setName("");
      setEmail("");
      setMessage("");
    } catch {
      setError("Erreur réseau. Vérifie ta connexion et réessaie.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="contact" className="apple-card scroll-mt-32 space-y-3.5 border-[var(--brand)]/30 p-5">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[var(--brand-soft)] text-[var(--brand-strong)]">
          <Mail className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-[15px] font-bold text-[var(--text-primary)]">{heading}</h2>
          <p className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
            {subtitle}
          </p>
        </div>
      </div>

      {sent ? (
        <div
          role="status"
          className="flex flex-col gap-2 rounded-[14px] border border-[var(--green)]/30 bg-[var(--green-soft)] p-4 text-[13px] text-[var(--green)] sm:flex-row sm:items-center sm:justify-between"
        >
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Message bien reçu ! Ta demande a été transmise à l&apos;éditeur d&apos;Ankora.
          </span>
          <button
            type="button"
            onClick={() => setSent(false)}
            className="self-start rounded-full border border-[var(--green)]/40 px-3 py-1 text-[11.5px] font-semibold sm:self-auto"
          >
            Nouveau message
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Champ piège anti-spam invisible */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="ankora-contact-website">Site web</label>
            <input
              id="ankora-contact-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="ankora-contact-name"
                className="text-[12px] font-semibold text-[var(--text-secondary)]"
              >
                Prénom ou nom
              </label>
              <input
                id="ankora-contact-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Camille"
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ankora-contact-email"
                className="text-[12px] font-semibold text-[var(--text-secondary)]"
              >
                Ton adresse e-mail (pour te répondre)
              </label>
              <input
                id="ankora-contact-email"
                type="email"
                required
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="toi@exemple.be"
                className="apple-input w-full px-3.5 py-2.5 text-[14px]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ankora-contact-topic"
              className="text-[12px] font-semibold text-[var(--text-secondary)]"
            >
              Sujet de la demande
            </label>
            <select
              id="ankora-contact-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value as Topic)}
              className="apple-input w-full px-3.5 py-2.5 text-[14px]"
            >
              <option value="rgpd">Demande RGPD (accès, rectification, effacement)</option>
              <option value="question">Question générale sur Ankora</option>
              <option value="bug">Signaler un bug ou une anomalie</option>
              <option value="autre">Autre demande</option>
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ankora-contact-message"
              className="text-[12px] font-semibold text-[var(--text-secondary)]"
            >
              Ton message
            </label>
            <textarea
              id="ankora-contact-message"
              rows={4}
              required
              minLength={10}
              maxLength={1500}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Décris ta question ou ta demande RGPD (ne partage jamais de mot de passe ni de code bancaire)..."
              className="apple-input w-full resize-none px-3.5 py-2.5 text-[14px]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-[12px] border border-[var(--red)]/30 bg-[var(--red-soft)] px-3 py-2 text-[12px] font-medium text-[var(--red)]"
            >
              {error}
            </p>
          )}

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-[var(--text-muted)]">
              Si tu as déjà un compte, tu peux aussi écrire directement depuis{" "}
              <strong className="text-[var(--text-secondary)]">Profil → Retours</strong>.
            </p>
            <button
              type="submit"
              disabled={busy || name.trim().length < 2 || message.trim().length < 10}
              className="apple-btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-[13px] font-semibold disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {busy ? "Envoi..." : "Envoyer le message"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
