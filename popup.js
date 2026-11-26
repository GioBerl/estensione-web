document.addEventListener("DOMContentLoaded", () => {
  const pagesCountElem = document.getElementById("pages-count");
  const totalCountElem = document.getElementById("total-count");
  const searchInput = document.getElementById("search-input");
  const searchResultsElem = document.getElementById("search-results");
  const btnExport = document.getElementById("btn-export");
  const inputImport = document.getElementById("input-import");
  const statusElem = document.getElementById("status");

  let allHighlights = [];

  // Stessa normalizzazione usata in content.js: ignora gli hash "anchor"
  // (#sezione) ma conserva gli hash-route delle SPA (#/percorso, #!/percorso)
  // e rimuove il marker di deep-link goto_hl.
  function normalizeUrl(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return String(rawUrl || "").split("#")[0];
    }

    // Ignora sempre il frammento: la pagina è la stessa con o senza #...
    url.hash = "";
    url.searchParams.delete("goto_hl");

    return url.href;
  }

  // Costruisce il link che apre la pagina e fa comparire l'evidenziazione.
  // Per gli hash-route delle SPA il marker va nella query (fuori dall'hash),
  // così il router non lo interpreta come parte del percorso.
  function buildDeepLink(item) {
    try {
      const url = new URL(item.url);
      const isHashRoute = /^#!?(\/|$)/.test(url.hash) && url.hash.length > 1;

      if (isHashRoute) {
        url.searchParams.set("goto_hl", item.id);
      } else {
        url.hash = `goto_hl=${item.id}`;
      }

      return url.href;
    } catch {
      const separator = item.url.includes("#") ? "&" : "#";
      return `${item.url}${separator}goto_hl=${item.id}`;
    }
  }

  function loadData() {
    chrome.storage.local.get(["web_highlights_db"], (result) => {
      const storedList = result.web_highlights_db || [];

      // Migrazione "lazy": allinea gli URL salvati dalle versioni precedenti
      // (che includevano l'anchor) alla nuova forma normalizzata.
      let needsMigration = false;
      const list = storedList.map((item) => {
        const cleanUrl = normalizeUrl(item.url);
        if (cleanUrl !== item.url) needsMigration = true;
        return cleanUrl === item.url ? item : { ...item, url: cleanUrl };
      });
      if (needsMigration) {
        chrome.storage.local.set({ web_highlights_db: list });
      }

      allHighlights = list;
      const uniquePages = new Set(
        allHighlights.map((item) => normalizeUrl(item.url)),
      );

      pagesCountElem.innerText = uniquePages.size;
      totalCountElem.innerText = allHighlights.length;

      performSearch();
    });
  }

  function deleteHighlightFromPopup(id) {
    chrome.storage.local.get(["web_highlights_db"], (result) => {
      let list = result.web_highlights_db || [];
      list = list.filter((item) => item.id !== id);

      chrome.storage.local.set({ web_highlights_db: list }, () => {
        loadData();

        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, {
              action: "RELOAD_HIGHLIGHTS",
            });
          }
        });
      });
    });
  }

  function performSearch() {
    const query = searchInput.value.toLowerCase().trim();
    searchResultsElem.innerHTML = "";

    if (allHighlights.length === 0) {
      searchResultsElem.innerHTML =
        '<div class="no-results">Nessuna evidenziazione salvata.</div>';
      return;
    }

    const timestamp = (item) => {
      const value = Date.parse(item.date || "");
      return Number.isNaN(value) ? 0 : value;
    };

    // Ordina dalla più recente alla più vecchia.
    const sorted = [...allHighlights].sort(
      (a, b) => timestamp(b) - timestamp(a),
    );

    // Con il campo di ricerca vuoto mostriamo solo le ultime 5;
    // durante una ricerca mostriamo tutti i risultati corrispondenti.
    const matches = query
      ? sorted.filter((item) => {
          const textMatch =
            item.text && item.text.toLowerCase().includes(query);
          const commentMatch =
            item.comment && item.comment.toLowerCase().includes(query);
          return textMatch || commentMatch;
        })
      : sorted.slice(0, 5);

    if (matches.length === 0) {
      searchResultsElem.innerHTML =
        '<div class="no-results">Nessun risultato trovato.</div>';
      return;
    }

    if (!query && allHighlights.length > 5) {
      const info = document.createElement("div");
      info.className = "results-info";
      info.innerText = `Ultime 5 di ${allHighlights.length} evidenziazioni`;
      searchResultsElem.appendChild(info);
    }

    matches.forEach((item) => {
      const card = document.createElement("div");
      card.className = "result-card";
      if (item.color && item.color !== "transparent") {
        card.style.borderLeftColor = item.color;
      } else {
        card.style.borderLeftColor = "#888";
      }

      const escapedText = item.text ? escapeHtml(item.text) : "";
      const escapedComment = item.comment ? escapeHtml(item.comment) : "";
      const decorationClass =
        item.decoration === "underline"
          ? " underline"
          : item.decoration === "strikethrough"
            ? " strikethrough"
            : "";

      const isUniversal = Boolean(
        item.universal && item.comment && item.comment.trim(),
      );

      const textHtml = item.text
        ? `<div class="result-text${decorationClass}" title="${escapedText}">${
            isUniversal
              ? '<span class="result-universal" title="Definizione universale">🌐</span>'
              : ""
          }"${escapedText}"</div>`
        : "";

      const commentHtml = item.comment
        ? `<div class="result-comment" title="${escapedComment}">💬 ${escapedComment}</div>`
        : "";

      const displayUrl = escapeHtml(normalizeUrl(item.url));

      card.innerHTML = `
        <div class="result-main">
          ${textHtml}
          ${commentHtml}
          <div class="result-url">🔗 ${displayUrl}</div>
        </div>
        <button class="result-delete-btn" title="Elimina evidenziazione e nota">🗑️</button>
      `;

      const deleteBtn = card.querySelector(".result-delete-btn");
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        deleteHighlightFromPopup(item.id);
      });

      card.addEventListener("click", () => {
        chrome.tabs.create({ url: buildDeepLink(item) });
      });

      searchResultsElem.appendChild(card);
    });
  }

  searchInput.addEventListener("input", performSearch);

  btnExport.addEventListener("click", () => {
    chrome.storage.local.get(["web_highlights_db"], (result) => {
      const list = result.web_highlights_db || [];

      if (list.length === 0) {
        statusElem.innerText = "Nessuna evidenziazione da esportare.";
        statusElem.style.color = "#ffcc80";
        return;
      }

      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(list, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `evidenziate_backup_${new Date().toISOString().slice(0, 10)}.json`,
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      statusElem.innerText = "File salvato sul computer!";
      statusElem.style.color = "#a5d6a7";
    });
  });

  inputImport.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const importedData = JSON.parse(event.target.result);

        if (!Array.isArray(importedData)) {
          throw new Error("Formato file non valido.");
        }

        chrome.storage.local.get(["web_highlights_db"], (result) => {
          const currentList = result.web_highlights_db || [];

          const map = new Map();
          currentList.forEach((item) => map.set(item.id, item));
          importedData.forEach((item) => map.set(item.id, item));

          const mergedList = Array.from(map.values());

          chrome.storage.local.set({ web_highlights_db: mergedList }, () => {
            loadData();
            statusElem.innerText = "Evidenziazioni caricate con successo!";
            statusElem.style.color = "#a5d6a7";

            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, {
                  action: "RELOAD_HIGHLIGHTS",
                });
              }
            });
          });
        });
      } catch (err) {
        statusElem.innerText = "Errore: File JSON non valido.";
        statusElem.style.color = "#ff8a80";
      }
    };

    reader.readAsText(file);
  });

  function escapeHtml(text) {
    if (!text) return "";
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  loadData();
});
