# Tascabile

Emulatore di Game Boy, Game Boy Color e Game Boy Advance in una pagina statica. Nessun server, nessuna compilazione.

## Pubblicarlo
Copia questa cartella su un hosting HTTPS qualsiasi (GitHub Pages, Netlify, Cloudflare Pages…).
In locale: `python3 -m http.server 8000`, poi apri http://localhost:8000.

## Attivare l'accesso con Google
I dati vanno nella cartella riservata all'app del Google Drive di ciascun utente (`drive.appdata`): l'app non vede altri file.
1. Su https://console.cloud.google.com crea un progetto e abilita **Google Drive API**.
2. Configura la schermata di consenso OAuth: tipo *Esterno*, nome dell'app, email di contatto. Aggiungi l'ambito `https://www.googleapis.com/auth/drive.appdata`.
3. Credenziali > Crea credenziali > **ID client OAuth** > *Applicazione web*. In "Origini JavaScript autorizzate" metti l'indirizzo del sito, senza percorso (es. `https://nome.github.io`) e `http://localhost:8000` per le prove.
4. Incolla l'ID client in `config.js`. Non serve il client secret: non metterlo mai qui.
   In "URI di reindirizzamento autorizzati" metti l'indirizzo completo del sito (es. `https://nome.github.io/tascabile/`) e in `config.js` imposta `silentLogin: true`: l'accesso si rinnova da solo all'apertura. Senza l'URI lascia `false`, altrimenti Google mostra un errore.
5. In modalità *Test* entrano solo gli utenti che elenchi; per aprirlo a tutti, pubblica l'app dalla schermata di consenso.

## Come si comporta la sincronizzazione
- Salvataggi e stati si copiano da soli; le ROM solo se l'utente lo attiva.
- Se una partita è cambiata su due dispositivi, il sito chiede quale tenere. Per lo stato "Automatico" vince il più recente.
- L'accesso Google dura circa un'ora. Con `silentLogin` si rinnova all'apertura, altrimenti compare "Riconnetti". Nel frattempo si salva nel browser.
- Eliminare un gioco lo toglie da questo browser e dal Drive. Un altro dispositivo che ne ha ancora copia la ricaricherà.

## File
`index.html`, `style.css`, `app.js` interfaccia · `emu.js` avvio del core · `sync.js` Google Drive · `core/` mGBA in WebAssembly · `demo-src/` sorgente C del gioco Lucciole (`build.sh`, CC0)

## Licenze
mGBA: MPL 2.0. Frontend RetroArch nel core: GPL 3. Core tratto da `@emulatorjs/core-mgba` 4.2.3; sorgenti: https://github.com/EmulatorJS/mgba, https://github.com/EmulatorJS/RetroArch, https://github.com/EmulatorJS/build.

## Prova Nintendo DS

`prova-ds.html` è una pagina separata per misurare la velocità dei giochi DS sul telefono. Non salva nulla.
Usa il core melonDS (`core/melonds_libretro.*`, dal pacchetto npm `@emulatorjs/core-melonds` 4.2.3, GPL 3: testo in `core/LICENSE-melonDS.txt`, sorgenti in https://github.com/EmulatorJS/melonDS).
`demo/prova.nds` è una ROM originale: sorgenti in `demo-src/ds/`.
