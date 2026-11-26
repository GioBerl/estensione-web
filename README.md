# Evidenziatore Web Personalizzato

Estensione per Chrome e browser Chromium (Manifest V3) che permette di evidenziare testo sulle pagine web, aggiungere note e collegare una definizione a tutte le occorrenze dello stesso termine.

## Funzionalità

- Evidenziazione del testo con cinque colori.
- Sottolineato e barrato.
- Note collegate alle evidenziazioni.
- Copia rapida del testo selezionato.
- **Definizioni universali**: una nota può essere mostrata su tutte le occorrenze dello stesso termine nella pagina.
- Note fluttuanti, ridimensionabili e trascinabili.
- Esportazione e importazione delle evidenziazioni in JSON.
- Ripristino automatico delle evidenziazioni quando si riapre una pagina.
- Supporto ai contenuti caricati dinamicamente (SPA, scroll infinito).

## Installazione

1. Scarica o clona il repository.
2. Apri `chrome://extensions` nel browser.
3. Attiva la **Modalità sviluppatore**.
4. Clicca su **Carica estensione non pacchettizzata** e seleziona questa cartella.
5. Ricarica la pagina su cui vuoi usare l'estensione.

## Uso

1. Seleziona del testo con il mouse.
2. Scegli un colore, oppure applica sottolineato o barrato.
3. Clicca su un testo evidenziato per aprire il menu azioni:
   - **Copia**
   - **Nota**
   - **Universale**
   - **Sottolinea / Barrato**
   - **Elimina**

## Definizioni universali

1. Evidenzia un termine, ad esempio `PSC`.
2. Aggiungi una nota, ad esempio `piano di sicurezza e coordinamento`.
3. Clicca sull'evidenziazione e scegli **Universale**.

Tutte le altre occorrenze del termine nella pagina vengono evidenziate in grigio e ricevono una piccola bolla `?`. Per leggere la definizione, **clicca sull'occorrenza o sulla bolla**: il popup resta aperto finché non clicchi fuori, sul pulsante `✕`, sulla stessa occorrenza o premi `Esc`.

La ricerca:

- ignora maiuscole e minuscole (`PSC`, `Psc`, `psc`);
- considera parole intere (`PSC` non trova `PSCX` o `XPSC`);
- salta l'evidenziazione originale e i testi già evidenziati;
- in caso di termini sovrapposti dà priorità al termine più lungo.

La definizione è salvata insieme all'evidenziazione originale. Se elimini l'evidenziazione o svuoti la nota, la modalità universale viene disattivata. Le occorrenze sono limitate a 500 per termine, per evitare di appesantire pagine molto grandi.

## Dati

Le evidenziazioni e le note sono salvate localmente tramite `chrome.storage.local`. Non vengono inviati dati a server esterni. Usa **Esporta File** nel popup per creare un backup JSON e **Carica File** per importarlo su un altro profilo o browser.

Nel repository è incluso il file `evidenziate_backup_2026-11-26.json`, importabile dal popup con **Carica File**.

## Struttura

- `manifest.json` — configurazione Manifest V3.
- `content.js` — logica di evidenziazione, note, definizioni universali.
- `content.css` — stili dell'interfaccia in pagina.
- `popup.html` / `popup.js` — elenco, ricerca, esportazione e importazione.
- `icon*.png` — icone dell'estensione.
