import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { aktuelleMarke } from "@/lib/marke";
import LoginForm from "./LoginForm";

export const metadata: Metadata = { title: "Anmelden" };

export default async function MarkeLogin({ searchParams }: { searchParams: Promise<{ fehler?: string; link?: string }> }) {
  if (await aktuelleMarke()) redirect("/marke");
  const { fehler, link } = await searchParams;
  return (
    <section className="mp-login mp-karte" aria-labelledby="login-titel">
      <h1 id="login-titel" className="mp-h1">Anmelden</h1>
      <p>
        Hier siehst du Abverkauf, Bestand und Auszahlung deiner Marke im Testkaufhaus. Gib deine E-Mail-Adresse ein.
        Du bekommst einen Link, ein Passwort brauchst du nicht. Neu hier? Über denselben Link legst du deinen Zugang an.
      </p>
      {link && (
        <p className="mp-hinweis mp-hinweis--warn" role="alert">
          {link === "fehler"
            ? "Die Anmeldung hat gerade nicht geklappt. Fordere hier einen neuen Link an oder versuch es gleich noch einmal."
            : "Dein Link ist abgelaufen oder wurde durch einen neueren ersetzt. Fordere hier einen neuen an, er gilt 14 Tage."}
        </p>
      )}
      {fehler && !link && (
        <p className="mp-hinweis mp-hinweis--warn" role="alert">
          Der Link ist abgelaufen oder wurde schon benutzt. Fordere hier einfach einen neuen an.
        </p>
      )}
      <LoginForm />
    </section>
  );
}
