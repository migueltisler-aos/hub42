// Ladezustand für alle Portalseiten: Kopf und Menü bleiben stehen, der Inhalt
// zeigt Platzhalter in der Form einer Portalseite (Titel, Kachelreihe, Karte).
export default function MarkeLaden() {
  return (
    <div className="mp-laden" role="status" aria-live="polite">
      <span className="sr-only">Seite lädt</span>
      <div className="mp-laden__balken mp-laden__balken--titel" />
      <div className="mp-raster" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="mp-kachel">
            <div className="mp-laden__balken mp-laden__balken--klein" />
            <div className="mp-laden__balken mp-laden__balken--zahl" />
          </div>
        ))}
      </div>
      <div className="mp-karte" aria-hidden="true">
        <div className="mp-laden__balken mp-laden__balken--h2" />
        <div className="mp-laden__balken" />
        <div className="mp-laden__balken mp-laden__balken--kurz" />
      </div>
    </div>
  );
}
