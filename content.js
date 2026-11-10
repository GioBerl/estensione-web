(function () {
  "use strict";

  const COLORS = [
    { name: "Giallo", hex: "#ffeb3b" },
    { name: "Verde", hex: "#a5d6a7" },
    { name: "Azzurro", hex: "#90caf9" },
    { name: "Rosa", hex: "#f48fb1" },
    { name: "Arancione", hex: "#ffcc80" },
  ];

  let menuElement = null;
  let actionMenuElement = null;
  let tooltipElement = null;
  let tooltipHideTimeout = null;
  let capturedRange = null;
  let capturedText = "";

  // Normalizza un URL per il confronto tra pagine.
  // - ignora gli hash "anchor" (#sezione), così l'evidenziazione si ritrova
  //   anche aprendo la pagina senza (o con un altro) anchor;
  // - conserva invece gli hash usati come route dalle SPA
  //   (#/percorso, #!/percorso, #!);
  // - rimuove sempre il marker di deep-link goto_hl.
  function normalizeUrl(rawUrl) {
    let url;
    try {
      url = new URL(rawUrl);
    } catch {
      return String(rawUrl || "").split("#")[0];
    }

    // Tutto ciò che segue il cancelletto viene ignorato: anchor normali
    // (#sezione), route SPA (#/percorso, #!/percorso) e marker goto_hl.
    // Così la stessa pagina viene vista allo stesso modo con o senza hash.
    url.hash = "";
    url.searchParams.delete("goto_hl");

    return url.href;
  }

  function getOrCreateTooltip() {
    if (!tooltipElement) {
      tooltipElement = document.createElement("div");
      tooltipElement.id = "custom-highlight-tooltip";

      tooltipElement.addEventListener("mouseenter", () => {
        if (tooltipHideTimeout) {
          clearTimeout(tooltipHideTimeout);
          tooltipHideTimeout = null;
        }
      });

      tooltipElement.addEventListener("mouseleave", () => {
        startTooltipHideTimer();
      });

      document.body.appendChild(tooltipElement);
    }
    return tooltipElement;
  }

  // 1. Selezione testo per nuove evidenziazioni
  document.addEventListener("mouseup", (e) => {
    if (
      (menuElement && menuElement.contains(e.target)) ||
      (actionMenuElement && actionMenuElement.contains(e.target)) ||
      (tooltipElement && tooltipElement.contains(e.target)) ||
      e.target.closest(".custom-floating-note") ||
      document.getElementById("custom-note-modal")
    ) {
      return;
    }

    const selection = window.getSelection();
    const selectedText = selection ? selection.toString().trim() : "";

    if (selectedText.length > 0 && selection.rangeCount > 0) {
      removeActionMenu();
      hideTooltip(true);
      capturedRange = selection.getRangeAt(0).cloneRange();
      capturedText = selectedText;
      showColorMenu(capturedRange);
    } else {
      removeMenu();
    }
  });

  // 2. Click su un'evidenziazione
  document.addEventListener("click", (e) => {
    const mark = e.target.closest("mark.custom-web-highlight");

    if (mark) {
      e.stopPropagation();
      removeMenu();
      hideTooltip(true);
      showActionMenuForMark(mark);
    } else if (actionMenuElement && !actionMenuElement.contains(e.target)) {
      removeActionMenu();
    }
  });

  // 3. Passage mouseover su un'evidenziazione
  document.addEventListener("mouseover", (e) => {
    const mark = e.target.closest("mark.custom-web-highlight");
    if (mark && mark.dataset.comment) {
      if (tooltipHideTimeout) {
        clearTimeout(tooltipHideTimeout);
        tooltipHideTimeout = null;
      }
      showTooltip(mark, mark.dataset.comment);
    }
  });

  document.addEventListener("mouseout", (e) => {
    const mark = e.target.closest("mark.custom-web-highlight");
    if (mark) {
      startTooltipHideTimer();
    }
  });

  function startTooltipHideTimer() {
    if (tooltipHideTimeout) clearTimeout(tooltipHideTimeout);
    tooltipHideTimeout = setTimeout(() => {
      hideTooltip();
    }, 400);
  }

  function showTooltip(mark, text) {
    const tooltip = getOrCreateTooltip();

    tooltip.innerHTML = `
      <div class="tooltip-header-mini">
        <span>💬 Nota salvata</span>
        <button class="tooltip-pin-btn" title="Rendi fluttuante sullo schermo">📌</button>
      </div>
      <div class="highlighter-tooltip-body">${escapeHtml(text)}</div>
    `;

    tooltip.style.display = "block";

    const pinBtn = tooltip.querySelector(".tooltip-pin-btn");
    if (pinBtn) {
      pinBtn.onclick = (e) => {
        e.stopPropagation();
        hideTooltip(true);
        spawnFloatingNote(mark, mark.dataset.highlightId, text);
      };
    }

    const rect = mark.getBoundingClientRect();
    const top = rect.bottom + window.scrollY + 8;
    const left = rect.left + window.scrollX;

    tooltip.style.top = `${top}px`;
    tooltip.style.left = `${Math.max(10, left)}px`;
  }

  function hideTooltip(force = false) {
    if (tooltipElement) {
      if (tooltipHideTimeout) clearTimeout(tooltipHideTimeout);
      tooltipElement.style.display = "none";
    }
  }

  function showColorMenu(range) {
    removeMenu();

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    menuElement = document.createElement("div");
    menuElement.id = "custom-highlighter-menu";

    menuElement.addEventListener("mousedown", (e) => e.preventDefault());

    const stylesRow = document.createElement("div");
    stylesRow.className = "highlighter-menu-row";

    [
      { decoration: "underline", label: "Sottolinea", preview: "U" },
      { decoration: "strikethrough", label: "Barrato", preview: "S" },
    ].forEach(({ decoration, label, preview }) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `highlighter-style-btn highlighter-style-${decoration}`;
      button.dataset.decoration = decoration;
      button.title = label;
      button.innerHTML = `<span class="highlighter-style-preview">${preview}</span><span>${label}</span>`;

      button.addEventListener("click", (e) => {
        e.stopPropagation();
        applyHighlight(
          capturedRange,
          "transparent",
          capturedText,
          decoration,
        );
        removeMenu();
      });

      stylesRow.appendChild(button);
    });

    const colorsRow = document.createElement("div");
    colorsRow.className = "highlighter-menu-row";

    COLORS.forEach((color) => {
      const dot = document.createElement("div");
      dot.className = "highlighter-color-dot";
      dot.style.backgroundColor = color.hex;
      dot.title = color.name;

      dot.addEventListener("click", (e) => {
        e.stopPropagation();
        applyHighlight(capturedRange, color.hex, capturedText, "none");
        removeMenu();
      });

      colorsRow.appendChild(dot);
    });

    const closeBtn = document.createElement("span");
    closeBtn.className = "highlighter-close-btn";
    closeBtn.innerText = "✕";
    closeBtn.onclick = removeMenu;
    colorsRow.appendChild(closeBtn);

    menuElement.appendChild(stylesRow);
    menuElement.appendChild(colorsRow);
    document.body.appendChild(menuElement);

    const top = rect.top + window.scrollY - menuElement.offsetHeight - 8;
    const left =
      rect.left + window.scrollX + rect.width / 2 - menuElement.offsetWidth / 2;

    menuElement.style.top = `${Math.max(10, top)}px`;
    menuElement.style.left = `${Math.max(10, left)}px`;
  }

  function showActionMenuForMark(mark) {
    removeActionMenu();

    const rect = mark.getBoundingClientRect();
    const highlightId = mark.dataset.highlightId;
    const textToCopy = mark.innerText || mark.textContent;
    const currentComment = mark.dataset.comment || "";
    const currentDecoration = mark.dataset.decoration || "none";

    actionMenuElement = document.createElement("div");
    actionMenuElement.id = "custom-highlight-action-menu";

    actionMenuElement.addEventListener("mousedown", (e) => e.preventDefault());

    const copyBtn = document.createElement("button");
    copyBtn.className = "highlighter-action-btn";
    copyBtn.innerHTML = "📋 Copia";
    copyBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      navigator.clipboard.writeText(textToCopy).then(() => {
        copyBtn.innerHTML = "✅ Copiato!";
        setTimeout(() => removeActionMenu(), 1000);
      });
    });

    const noteBtn = document.createElement("button");
    noteBtn.className = "highlighter-action-btn";
    noteBtn.innerHTML = currentComment ? "✏️ Modifica Nota" : "💬 Nota";
    noteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      removeActionMenu();
      openNoteModal(mark, highlightId, currentComment);
    });

    const styleButtons = [
      { decoration: "underline", label: "Sottolinea", icon: "U" },
      { decoration: "strikethrough", label: "Barrato", icon: "S" },
    ].map(({ decoration, label, icon }) => {
      const button = document.createElement("button");
      button.className = `highlighter-action-btn highlighter-style-toggle${
        currentDecoration === decoration ? " active" : ""
      }`;
      button.innerHTML = icon;
      button.title = label;
      button.setAttribute("aria-label", label);
      button.setAttribute(
        "aria-pressed",
        String(currentDecoration === decoration),
      );

      button.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleMarkDecoration(mark, decoration, highlightId);
        removeActionMenu();
      });

      return button;
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.className = "highlighter-action-btn delete-btn";
    deleteBtn.innerHTML = "🗑️ Elimina";
    deleteBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteHighlight(mark, highlightId);
      removeActionMenu();
      closeFloatingNoteById(highlightId);
      hideTooltip(true);
    });

    actionMenuElement.appendChild(copyBtn);
    actionMenuElement.appendChild(noteBtn);
    styleButtons.forEach((button) => actionMenuElement.appendChild(button));
    actionMenuElement.appendChild(deleteBtn);

    document.body.appendChild(actionMenuElement);

    const top = rect.top + window.scrollY - 40;
    const left =
      rect.left +
      window.scrollX +
      rect.width / 2 -
      actionMenuElement.offsetWidth / 2;

    actionMenuElement.style.top = `${Math.max(10, top)}px`;
    actionMenuElement.style.left = `${Math.max(10, left)}px`;
  }

  function spawnFloatingNote(mark, highlightId, text) {
    let noteEl = document.querySelector(
      `.custom-floating-note[data-note-id="${highlightId}"]`,
    );

    if (noteEl) {
      noteEl.style.zIndex = parseInt(noteEl.style.zIndex || 1000001) + 1;
      return;
    }

    noteEl = document.createElement("div");
    noteEl.className = "custom-floating-note";
    noteEl.dataset.noteId = highlightId;

    noteEl.innerHTML = `
      <div class="floating-note-header">
        <span class="floating-note-title">💬 Nota Fluttuante</span>
        <button class="floating-close-btn" title="Chiudi nota">✕</button>
      </div>
      <div class="floating-note-body">${escapeHtml(text)}</div>
      <div class="resizer top"></div>
      <div class="resizer right"></div>
      <div class="resizer bottom"></div>
      <div class="resizer left"></div>
      <div class="resizer top-left"></div>
      <div class="resizer top-right"></div>
      <div class="resizer bottom-left"></div>
      <div class="resizer bottom-right"></div>
    `;

    document.body.appendChild(noteEl);

    const rect = mark.getBoundingClientRect();
    const top = rect.bottom + window.scrollY + 10;
    const left = rect.left + window.scrollX;

    noteEl.style.top = `${Math.max(10, top)}px`;
    noteEl.style.left = `${Math.max(10, left)}px`;

    const header = noteEl.querySelector(".floating-note-header");
    makeElementDraggable(noteEl, header);
    makeElementResizable(noteEl);

    const closeBtn = noteEl.querySelector(".floating-close-btn");
    closeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      noteEl.remove();
    });
  }

  function closeFloatingNoteById(highlightId) {
    const noteEl = document.querySelector(
      `.custom-floating-note[data-note-id="${highlightId}"]`,
    );
    if (noteEl) noteEl.remove();
  }

  function makeElementDraggable(elmnt, handle) {
    let pos1 = 0,
      pos2 = 0,
      pos3 = 0,
      pos4 = 0;

    handle.onmousedown = dragMouseDown;

    function dragMouseDown(e) {
      if (e.target.classList.contains("floating-close-btn")) return;
      e = e || window.event;
      e.preventDefault();

      pos3 = e.clientX;
      pos4 = e.clientY;

      document.onmouseup = closeDragElement;
      document.onmousemove = elementDrag;
    }

    function elementDrag(e) {
      e = e || window.event;
      e.preventDefault();

      pos1 = pos3 - e.clientX;
      pos2 = pos4 - e.clientY;
      pos3 = e.clientX;
      pos4 = e.clientY;

      elmnt.style.top = elmnt.offsetTop - pos2 + "px";
      elmnt.style.left = elmnt.offsetLeft - pos1 + "px";
    }

    function closeDragElement() {
      document.onmouseup = null;
      document.onmousemove = null;
    }
  }

  function makeElementResizable(elmnt) {
    const resizers = elmnt.querySelectorAll(".resizer");
    const minWidth = 200;
    const minHeight = 110;
    let originalWidth = 0;
    let originalHeight = 0;
    let originalX = 0;
    let originalY = 0;
    let originalMouseX = 0;
    let originalMouseY = 0;

    resizers.forEach((currentResizer) => {
      currentResizer.addEventListener("mousedown", function (e) {
        e.preventDefault();
        e.stopPropagation();

        originalWidth = parseFloat(
          getComputedStyle(elmnt, null)
            .getPropertyValue("width")
            .replace("px", ""),
        );
        originalHeight = parseFloat(
          getComputedStyle(elmnt, null)
            .getPropertyValue("height")
            .replace("px", ""),
        );
        originalX = elmnt.offsetLeft;
        originalY = elmnt.offsetTop;
        originalMouseX = e.clientX;
        originalMouseY = e.clientY;

        window.addEventListener("mousemove", resize);
        window.addEventListener("mouseup", stopResize);
      });

      function resize(e) {
        if (currentResizer.classList.contains("bottom-right")) {
          const width = originalWidth + (e.clientX - originalMouseX);
          const height = originalHeight + (e.clientY - originalMouseY);
          if (width > minWidth) elmnt.style.width = width + "px";
          if (height > minHeight) elmnt.style.height = height + "px";
        } else if (currentResizer.classList.contains("bottom-left")) {
          const height = originalHeight + (e.clientY - originalMouseY);
          const width = originalWidth - (e.clientX - originalMouseX);
          if (height > minHeight) elmnt.style.height = height + "px";
          if (width > minWidth) {
            elmnt.style.width = width + "px";
            elmnt.style.left = originalX + (e.clientX - originalMouseX) + "px";
          }
        } else if (currentResizer.classList.contains("top-right")) {
          const width = originalWidth + (e.clientX - originalMouseX);
          const height = originalHeight - (e.clientY - originalMouseY);
          if (width > minWidth) elmnt.style.width = width + "px";
          if (height > minHeight) {
            elmnt.style.height = height + "px";
            elmnt.style.top = originalY + (e.clientY - originalMouseY) + "px";
          }
        } else if (currentResizer.classList.contains("top-left")) {
          const width = originalWidth - (e.clientX - originalMouseX);
          const height = originalHeight - (e.clientY - originalMouseY);
          if (width > minWidth) {
            elmnt.style.width = width + "px";
            elmnt.style.left = originalX + (e.clientX - originalMouseX) + "px";
          }
          if (height > minHeight) {
            elmnt.style.height = height + "px";
            elmnt.style.top = originalY + (e.clientY - originalMouseY) + "px";
          }
        } else if (currentResizer.classList.contains("top")) {
          const height = originalHeight - (e.clientY - originalMouseY);
          if (height > minHeight) {
            elmnt.style.height = height + "px";
            elmnt.style.top = originalY + (e.clientY - originalMouseY) + "px";
          }
        } else if (currentResizer.classList.contains("bottom")) {
          const height = originalHeight + (e.clientY - originalMouseY);
          if (height > minHeight) elmnt.style.height = height + "px";
        } else if (currentResizer.classList.contains("right")) {
          const width = originalWidth + (e.clientX - originalMouseX);
          if (width > minWidth) elmnt.style.width = width + "px";
        } else if (currentResizer.classList.contains("left")) {
          const width = originalWidth - (e.clientX - originalMouseX);
          if (width > minWidth) {
            elmnt.style.width = width + "px";
            elmnt.style.left = originalX + (e.clientX - originalMouseX) + "px";
          }
        }
      }

      function stopResize() {
        window.removeEventListener("mousemove", resize);
        window.removeEventListener("mouseup", stopResize);
      }
    });
  }

  function openNoteModal(mark, highlightId, existingComment) {
    closeNoteModal();

    const overlay = document.createElement("div");
    overlay.id = "custom-note-overlay";

    const modal = document.createElement("div");
    modal.id = "custom-note-modal";

    modal.innerHTML = `
      <h4>💬 Nota sull'evidenziazione</h4>
      <textarea id="custom-note-text" placeholder="Scrivi o incolla qui un commento..."></textarea>
      <div class="note-modal-actions">
        <button class="note-modal-btn cancel" id="custom-note-cancel">Annulla</button>
        <button class="note-modal-btn save" id="custom-note-save">Salva Nota</button>
      </div>
    `;

    document.body.appendChild(overlay);
    document.body.appendChild(modal);

    const textarea = document.getElementById("custom-note-text");

    // Impostare .value conserva esattamente newline, tabulazioni e spazi
    // iniziali della nota.
    textarea.value = existingComment || "";
    textarea.focus();
    textarea.setSelectionRange(textarea.value.length, textarea.value.length);

    document
      .getElementById("custom-note-save")
      .addEventListener("click", () => {
        // Consideriamo vuota solo una nota fatta di soli spazi: non usiamo
        // trim() sul contenuto per non perdere l'indentazione.
        const newComment =
          textarea.value.trim() === "" ? "" : textarea.value;
        mark.dataset.comment = newComment;
        updateHighlightComment(highlightId, newComment);
        closeNoteModal();

        const noteBody = document.querySelector(
          `.custom-floating-note[data-note-id="${highlightId}"] .floating-note-body`,
        );
        if (noteBody) {
          if (newComment) {
            noteBody.textContent = newComment;
          } else {
            closeFloatingNoteById(highlightId);
          }
        }
      });

    document
      .getElementById("custom-note-cancel")
      .addEventListener("click", closeNoteModal);
    overlay.addEventListener("click", closeNoteModal);
  }

  function closeNoteModal() {
    const overlay = document.getElementById("custom-note-overlay");
    const modal = document.getElementById("custom-note-modal");
    if (overlay) overlay.remove();
    if (modal) modal.remove();
  }

  function removeMenu() {
    if (menuElement) {
      menuElement.remove();
      menuElement = null;
    }
  }

  function removeActionMenu() {
    if (actionMenuElement) {
      actionMenuElement.remove();
      actionMenuElement = null;
    }
  }

  function applyHighlightAppearance(mark, item) {
    const color = item.color || COLORS[0].hex;
    const isTransparent = color === "transparent";
    mark.style.backgroundColor = isTransparent ? "transparent" : color;
    mark.dataset.background = isTransparent ? "false" : "true";
    mark.dataset.decoration = item.decoration || "none";
    mark.dataset.comment = item.comment || "";
  }

  function getMarkForNode(node) {
    const element =
      node && node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return element ? element.closest("mark.custom-web-highlight") : null;
  }

  function findMarkContainingRange(range) {
    const startMark = getMarkForNode(range.startContainer);
    const endMark = getMarkForNode(range.endContainer);
    if (
      startMark &&
      startMark === endMark &&
      startMark.contains(range.commonAncestorContainer)
    ) {
      return startMark;
    }
    return null;
  }

  function updateHighlightStyle(highlightId, decoration) {
    chrome.storage.local.get(["web_highlights_db"], (result) => {
      const list = result.web_highlights_db || [];
      const target = list.find((item) => item.id === highlightId);
      if (target) {
        target.decoration = decoration;
        if (decoration === "none" && target.color === "transparent") {
          target.color = COLORS[0].hex;
        }
        chrome.storage.local.set({ web_highlights_db: list });
      }
    });
  }

  function toggleMarkDecoration(mark, decoration, highlightId) {
    const current = mark.dataset.decoration || "none";
    const next = current === decoration ? "none" : decoration;

    // Una decorazione senza sfondo, se disattivata, diventerebbe invisibile.
    if (next === "none" && mark.dataset.background === "false") {
      deleteHighlight(mark, highlightId);
      closeFloatingNoteById(highlightId);
      return next;
    }

    mark.dataset.decoration = next;
    updateHighlightStyle(highlightId, next);
    return next;
  }

  function applyHighlight(range, color, text, decoration = "none") {
    if (!range || !text) return;

    // Se la selezione è dentro un'evidenziazione esistente, una decorazione
    // modifica quel mark invece di crearne uno annidato.
    if (decoration !== "none") {
      const existingMark = findMarkContainingRange(range);
      if (existingMark) {
        toggleMarkDecoration(
          existingMark,
          decoration,
          existingMark.dataset.highlightId,
        );
        window.getSelection().removeAllRanges();
        return;
      }
    }

    const highlightId =
      "hl_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5);

    // Il contesto va letto prima di modificare il DOM con il <mark>.
    const anchor = extractAnchor(range);

    try {
      const mark = document.createElement("mark");
      mark.className = "custom-web-highlight";
      mark.dataset.highlightId = highlightId;
      applyHighlightAppearance(mark, {
        color,
        decoration,
        comment: "",
      });

      if (range.startContainer !== range.endContainer) {
        const fragment = range.extractContents();
        mark.appendChild(fragment);
        range.insertNode(mark);
      } else {
        range.surroundContents(mark);
      }

      window.getSelection().removeAllRanges();

      saveHighlightData({
        id: highlightId,
        url: normalizeUrl(window.location.href),
        text: text,
        color: color,
        decoration: decoration,
        comment: "",
        date: new Date().toISOString(),
        prefix: anchor.prefix,
        suffix: anchor.suffix,
      });
    } catch (err) {
      console.error("[Evidenziatore] Errore durante l'evidenziazione:", err);
    }
  }

  function deleteHighlight(markElement, highlightId) {
    if (!markElement) return;

    const parent = markElement.parentNode;
    while (markElement.firstChild) {
      parent.insertBefore(markElement.firstChild, markElement);
    }
    parent.removeChild(markElement);
    parent.normalize();

    chrome.storage.local.get(["web_highlights_db"], (result) => {
      let list = result.web_highlights_db || [];
      list = list.filter((item) => item.id !== highlightId);
      chrome.storage.local.set({ web_highlights_db: list });
    });
  }

  function updateHighlightComment(highlightId, commentText) {
    chrome.storage.local.get(["web_highlights_db"], (result) => {
      let list = result.web_highlights_db || [];
      const target = list.find((item) => item.id === highlightId);
      if (target) {
        target.comment = commentText;
        chrome.storage.local.set({ web_highlights_db: list });
      }
    });
  }

  function saveHighlightData(item) {
    chrome.storage.local.get(["web_highlights_db"], (result) => {
      const list = result.web_highlights_db || [];
      list.push(item);
      chrome.storage.local.set({ web_highlights_db: list });
    });
  }

  // Un solo ripristino alla volta: gli eventi (avvio, load, hashchange,
  // messaggi dal popup, polling del deep-link) possono sovrapporsi e
  // altrimenti duplicherebbero l'indicizzazione della pagina.
  let restoreTimer = null;
  let restoreInFlight = false;
  let restoreAgain = false;

  function runRestore() {
    if (restoreInFlight) {
      restoreAgain = true;
      return;
    }
    restoreInFlight = true;
    try {
      restoreHighlightsOnPage(() => {
        restoreInFlight = false;
        if (restoreAgain) {
          restoreAgain = false;
          runRestore();
        }
      });
    } catch (error) {
      // Non lasciare il ripristino bloccato per sempre in caso di errore.
      restoreInFlight = false;
      console.warn("[Evidenziatore] Ripristino non riuscito:", error);
    }
  }

  function scheduleRestore() {
    if (restoreTimer !== null) return;
    restoreTimer = window.setTimeout(() => {
      restoreTimer = null;
      runRestore();
    }, 150);
  }

  function restoreHighlightsOnPage(done) {
    const finish = typeof done === "function" ? done : () => {};
    const currentUrl = normalizeUrl(window.location.href);

    chrome.storage.local.get(["web_highlights_db"], (result) => {
      const list = result.web_highlights_db || [];
      const pageHighlights = list.filter(
        (item) => item.url && normalizeUrl(item.url) === currentUrl,
      );

      // Considera solo le evidenziazioni non ancora presenti nel DOM.
      const pending = pageHighlights.filter(
        (item) => !document.querySelector(`[data-highlight-id="${item.id}"]`),
      );

      if (pending.length === 0) {
        finish();
        return;
      }

      const index = buildTextIndex();
      if (index.search.length === 0) {
        finish();
        return;
      }

      applyPendingHighlights(index, pending);
      finish();
    });
  }

  const UI_SELECTOR = [
    "#custom-highlighter-menu",
    "#custom-highlight-action-menu",
    "#custom-highlight-tooltip",
    "#custom-note-overlay",
    "#custom-note-modal",
    ".custom-floating-note",
  ].join(", ");

  const EXCLUDED_TEXT_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "TEXTAREA",
    "INPUT",
    "SELECT",
    "OPTION",
  ]);

  const BLOCK_TAGS = new Set([
    "ADDRESS",
    "ARTICLE",
    "ASIDE",
    "BLOCKQUOTE",
    "DD",
    "DIV",
    "DL",
    "DT",
    "FIELDSET",
    "FIGCAPTION",
    "FIGURE",
    "FOOTER",
    "FORM",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "HEADER",
    "HR",
    "LI",
    "MAIN",
    "NAV",
    "OL",
    "P",
    "PRE",
    "SECTION",
    "TABLE",
    "TBODY",
    "TD",
    "TFOOT",
    "TH",
    "THEAD",
    "TR",
    "UL",
  ]);

  function normalizeSpace(value) {
    return String(value || "")
      .replace(/[\s\u00a0]+/g, " ")
      .trim();
  }

  function getBlockAncestor(node) {
    let element = node.parentElement;
    while (element && element !== document.body) {
      if (BLOCK_TAGS.has(element.tagName)) return element;
      element = element.parentElement;
    }
    return document.body;
  }

  // Equivalente di /[\s\u00a0]/ ma senza regex per singolo carattere.
  function isWhitespaceCode(code) {
    return (
      (code >= 9 && code <= 13) ||
      code === 32 ||
      code === 160 ||
      code === 0x1680 ||
      (code >= 0x2000 && code <= 0x200a) ||
      code === 0x2028 ||
      code === 0x2029 ||
      code === 0x202f ||
      code === 0x205f ||
      code === 0x3000 ||
      code === 0xfeff
    );
  }

  // Testo visibile della pagina (stesse esclusioni usate da buildTextIndex).
  function createTextWalker() {
    return document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) {
            return NodeFilter.FILTER_REJECT;
          }
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (EXCLUDED_TEXT_TAGS.has(parent.tagName)) {
            return NodeFilter.FILTER_REJECT;
          }
          if (parent.closest(UI_SELECTOR)) return NodeFilter.FILTER_REJECT;
          if (parent.isContentEditable) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        },
      },
      false,
    );
  }

  // Ancoraggio dell'evidenziazione: si salvano i caratteri che precedono e
  // seguono il testo (senza spazi) così al ripristino si può distinguere
  // l'occorrenza giusta da altre identiche sparse nella pagina.
  const ANCHOR_CONTEXT_LENGTH = 40;
  const ANCHOR_CONTEXT_WINDOW = 1000;

  function stripSpaces(value) {
    return String(value || "").replace(/[\s\u00a0]+/g, "");
  }

  function collectTextBackward(node, offset, maxChars) {
    if (!node) return "";

    if (node.nodeType !== Node.TEXT_NODE) {
      const range = document.createRange();
      try {
        range.setStart(document.body, 0);
        range.setEnd(node, offset);
      } catch {
        return "";
      }
      return stripSpaces(range.toString()).slice(-maxChars);
    }

    const walker = createTextWalker();
    walker.currentNode = node;

    let text = stripSpaces(node.nodeValue.slice(0, offset));
    while (text.length < maxChars) {
      const previous = walker.previousNode();
      if (!previous) break;
      text = stripSpaces(previous.nodeValue) + text;
    }
    return text.slice(-maxChars);
  }

  function collectTextForward(node, offset, maxChars) {
    if (!node) return "";

    if (node.nodeType !== Node.TEXT_NODE) {
      const range = document.createRange();
      try {
        range.setStart(node, offset);
        range.setEnd(document.body, document.body.childNodes.length);
      } catch {
        return "";
      }
      return stripSpaces(range.toString()).slice(0, maxChars);
    }

    const walker = createTextWalker();
    walker.currentNode = node;

    let text = stripSpaces(node.nodeValue.slice(offset));
    while (text.length < maxChars) {
      const next = walker.nextNode();
      if (!next) break;
      text += stripSpaces(next.nodeValue);
    }
    return text.slice(0, maxChars);
  }

  function extractAnchor(range) {
    return {
      prefix: collectTextBackward(
        range.startContainer,
        range.startOffset,
        ANCHOR_CONTEXT_LENGTH,
      ),
      suffix: collectTextForward(
        range.endContainer,
        range.endOffset,
        ANCHOR_CONTEXT_LENGTH,
      ),
    };
  }

  // Quanti caratteri del contesto salvato coincidono con il contesto di questa
  // occorrenza (0 = nessuna informazione utile).
  function anchorScore(index, start, length, anchor) {
    const search = index.search;
    const contextBefore = stripSpaces(
      search.slice(Math.max(0, start - ANCHOR_CONTEXT_WINDOW), start),
    );
    const contextAfter = stripSpaces(
      search.slice(
        start + length,
        Math.min(search.length, start + length + ANCHOR_CONTEXT_WINDOW),
      ),
    );

    const prefix = anchor.prefix || "";
    const suffix = anchor.suffix || "";
    let score = 0;

    const prefixLength = Math.min(prefix.length, contextBefore.length);
    for (let i = 0; i < prefixLength; i++) {
      const prefixChar = prefix[prefix.length - 1 - i];
      const contextChar = contextBefore[contextBefore.length - 1 - i];
      if (prefixChar !== contextChar) break;
      score += 1;
    }

    const suffixLength = Math.min(suffix.length, contextAfter.length);
    for (let i = 0; i < suffixLength; i++) {
      if (suffix[i] !== contextAfter[i]) break;
      score += 1;
    }

    return score;
  }

  /**
   * Indice del testo della pagina: concatena i nodi di testo e mantiene
   * l'associazione posizione → nodo/offset in array tipizzati, così una
   * frase può essere ritrovata anche quando attraversa più elementi
   * (es. <strong>...</strong>).
   *
   * La costruzione è lineare nel testo: niente concatenazione carattere per
   * carattere e niente oggetti per carattere, che rendevano l'operazione
   * O(n²) e bloccavano le pagine molto lunghe.
   */
  function buildTextIndex() {
    const walker = createTextWalker();

    const parts = [];
    const compactParts = [];
    const nodes = [];
    const nodeStarts = [];
    const offsets = [];
    const compactMap = [];
    const blockCache = new WeakMap();

    let length = 0;
    let lastBlock = null;
    let lastWasSpace = false;
    let currentNode = null;

    function ensureNodeStart(node, at) {
      if (currentNode === node) return;
      currentNode = node;
      nodes.push(node);
      nodeStarts.push(at);
    }

    function appendRun(node, from, to) {
      ensureNodeStart(node, length);
      const chunk = node.nodeValue.slice(from, to);
      parts.push(chunk);
      compactParts.push(chunk);
      for (let i = from; i < to; i++) {
        offsets.push(i);
        compactMap.push(length + (i - from));
      }
      length += to - from;
      lastWasSpace = false;
    }

    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      let block = blockCache.get(parent);
      if (block === undefined) {
        block = getBlockAncestor(node);
        blockCache.set(parent, block);
      }

      // Separa blocchi diversi per non incollare la fine di un paragrafo
      // all'inizio del successivo.
      if (length > 0 && block !== lastBlock && !lastWasSpace) {
        parts.push(" ");
        offsets.push(offsets[offsets.length - 1]);
        length++;
        lastWasSpace = true;
      }
      lastBlock = block;

      const value = node.nodeValue;
      let runStart = -1;

      for (let i = 0; i < value.length; i++) {
        if (isWhitespaceCode(value.charCodeAt(i))) {
          if (runStart !== -1) {
            appendRun(node, runStart, i);
            runStart = -1;
          }
          // Spazi consecutivi: collassano in uno solo.
          if (lastWasSpace) continue;
          ensureNodeStart(node, length);
          parts.push(" ");
          offsets.push(i);
          length++;
          lastWasSpace = true;
        } else if (runStart === -1) {
          runStart = i;
        }
      }

      if (runStart !== -1) appendRun(node, runStart, value.length);
    }

    return {
      search: parts.join(""),
      compact: compactParts.join(""),
      nodes,
      nodeStarts: Uint32Array.from(nodeStarts),
      offsets: Uint32Array.from(offsets),
      compactMap: Uint32Array.from(compactMap),
    };
  }

  function findMatches(index, needle) {
    if (!needle) return [];

    const matches = [];
    let from = 0;
    while (true) {
      const at = index.search.indexOf(needle, from);
      if (at === -1) break;
      matches.push({ start: at, length: needle.length });
      from = at + Math.max(1, needle.length);
    }
    if (matches.length > 0 || !needle.includes(" ")) return matches;

    const compactNeedle = needle.replace(/ /g, "");
    if (!compactNeedle) return [];

    let compactFrom = 0;
    while (true) {
      const at = index.compact.indexOf(compactNeedle, compactFrom);
      if (at === -1) break;
      const start = index.compactMap[at];
      const end = index.compactMap[at + compactNeedle.length - 1];
      if (start !== undefined && end !== undefined) {
        matches.push({ start, length: end - start + 1 });
      }
      compactFrom = at + Math.max(1, compactNeedle.length);
    }
    return matches;
  }

  // Converte una posizione della stringa normalizzata in nodo di testo +
  // offset. Ritorna null se la mappa non è più valida, cioè se il nodo di
  // testo è stato spezzato da un'evidenziazione applicata nel frattempo.
  function resolveIndexPosition(index, position) {
    const starts = index.nodeStarts;
    if (
      position < 0 ||
      position >= index.search.length ||
      starts.length === 0
    ) {
      return null;
    }

    let low = 0;
    let high = starts.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (starts[mid] <= position) {
        found = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    if (found < 0) return null;

    const node = index.nodes[found];
    if (!node || node.nodeType !== Node.TEXT_NODE) return null;

    const offset = index.offsets[position];
    if (offset >= node.nodeValue.length) return null;

    return { node, offset };
  }

  function positionInsideMark(at) {
    const element =
      at.node.nodeType === Node.ELEMENT_NODE ? at.node : at.node.parentElement;
    return Boolean(element && element.closest("mark.custom-web-highlight"));
  }

  function rangeFromPositions(index, start, length) {
    const startAt = resolveIndexPosition(index, start);
    const endAt = resolveIndexPosition(index, start + length - 1);
    if (!startAt || !endAt) return null;

    const range = document.createRange();
    try {
      range.setStart(startAt.node, startAt.offset);
      range.setEnd(endAt.node, endAt.offset + 1);
    } catch {
      return null;
    }
    return range;
  }

  function applyRange(range, mark) {
    if (range.startContainer === range.endContainer) {
      range.surroundContents(mark);
    } else {
      const fragment = range.extractContents();
      mark.appendChild(fragment);
      range.insertNode(mark);
    }
  }

  // Scorrimento fino all'evidenziazione con re-scansione dinamica del DOM
  function getTargetHighlightId() {
    try {
      const url = new URL(window.location.href);

      const fromSearch = url.searchParams.get("goto_hl");
      if (fromSearch) return fromSearch;

      const hashBody = url.hash.replace(/^#/, "");
      for (const part of hashBody.split(/[&?]/)) {
        if (part.startsWith("goto_hl=")) {
          return decodeURIComponent(part.slice("goto_hl=".length));
        }
      }
    } catch {
      // URL non valido: nessun target
    }
    return null;
  }

  function checkAndScrollToTarget() {
    const targetId = getTargetHighlightId();
    if (!targetId) return;
    let attempts = 0;
    const maxAttempts = 30; // 30 tentativi a 500ms = 15 secondi totali

    const interval = setInterval(() => {
      attempts++;

      // 1. Tenta di trovare il tag dell'evidenziazione nel DOM
      let mark = document.querySelector(`[data-highlight-id="${targetId}"]`);

      // 2. Se non c'è ancora, forza un ripristino per catturare testo caricato in ritardo
      if (!mark) {
        runRestore();
        mark = document.querySelector(`[data-highlight-id="${targetId}"]`);
      }

      // 3. Quando trova l'elemento, esegue lo scroll morbido
      if (mark) {
        clearInterval(interval);

        setTimeout(() => {
          mark.scrollIntoView({ behavior: "smooth", block: "center" });

          mark.style.transition = "transform 0.3s ease, box-shadow 0.3s ease";
          mark.style.transform = "scale(1.15)";
          mark.style.boxShadow = "0 0 16px rgba(255, 235, 59, 0.9)";

          setTimeout(() => {
            mark.style.transform = "none";
            mark.style.boxShadow = "none";
          }, 1200);

          if (mark.dataset.comment) {
            spawnFloatingNote(mark, targetId, mark.dataset.comment);
          }
        }, 300);
      }

      if (attempts >= maxAttempts) {
        clearInterval(interval);
      }
    }, 500);
  }

  function rangeOverlapsClaimed(claimed, start, length) {
    const end = start + length;
    for (let pos = start; pos < end; pos++) {
      if (claimed.has(pos)) return true;
    }
    return false;
  }

  function claimRange(claimed, start, length) {
    const end = start + length;
    for (let pos = start; pos < end; pos++) claimed.add(pos);
  }

  function applyPendingHighlights(index, pending) {
    const claimed = new Set();
    const plan = [];

    // Prima le evidenziazioni con ancoraggio (sanno dove stanno), poi quelle
    // senza contesto salvato che si accontentano della prima occorrenza libera.
    const ordered = [
      ...pending.filter((item) => item.prefix || item.suffix),
      ...pending.filter((item) => !item.prefix && !item.suffix),
    ];

    ordered.forEach((item) => {
      const needle = normalizeSpace(item.text);
      if (!needle) return;

      const matches = findMatches(index, needle);
      if (matches.length === 0) return;

      const anchor = {
        prefix: typeof item.prefix === "string" ? item.prefix : "",
        suffix: typeof item.suffix === "string" ? item.suffix : "",
      };
      const maxScore = anchor.prefix.length + anchor.suffix.length;

      let best = null;
      let bestScore = -1;

      for (const match of matches) {
        const startAt = resolveIndexPosition(index, match.start);
        if (!startAt || positionInsideMark(startAt)) continue;
        if (rangeOverlapsClaimed(claimed, match.start, match.length)) continue;

        // Senza contesto salvato (evidenziazioni delle versioni precedenti)
        // resta il vecchio criterio: prima occorrenza libera.
        const score =
          maxScore > 0
            ? anchorScore(index, match.start, match.length, anchor)
            : 0;

        if (score > bestScore) {
          bestScore = score;
          best = match;
        }
        if (maxScore > 0 && bestScore >= maxScore) break;
      }

      if (!best) return;

      claimRange(claimed, best.start, best.length);
      plan.push({ item, start: best.start, length: best.length });
    });

    if (plan.length === 0) return;

    // Applica dal fondo della pagina verso l'inizio: avvolgere un testo in
    // <mark> spezza i nodi di testo, ma solo dopo la posizione corrente.
    // Così tutte le posizioni ancora da applicare restano valide e basta un
    // unico indice per l'intera passata.
    plan.sort((a, b) => b.start - a.start);

    plan.forEach(({ item, start, length }) => {
      const range = rangeFromPositions(index, start, length);
      if (!range) return;

      const mark = document.createElement("mark");
      mark.className = "custom-web-highlight";
      mark.dataset.highlightId = item.id;
      applyHighlightAppearance(mark, {
        color: item.color,
        decoration: item.decoration || "none",
        comment: item.comment || "",
      });

      try {
        applyRange(range, mark);
      } catch (error) {
        console.warn("[Evidenziatore] Ripristino non riuscito:", error);
      }
    });
  }

  function escapeHtml(text) {
    if (!text) return "";
    return text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  chrome.runtime.onMessage.addListener((request) => {
    if (request.action === "RELOAD_HIGHLIGHTS") {
      scheduleRestore();
    }
  });

  // Avvio iniziale e al caricamento completo di immagini/script.
  // Il ripristino è debounced, così eventi ravvicinati non duplicano il lavoro.
  scheduleRestore();
  checkAndScrollToTarget();

  window.addEventListener("load", () => {
    scheduleRestore();
    checkAndScrollToTarget();
  });

  // Cambio di hash senza ricaricamento (anchor o route SPA): riallinea
  // le evidenziazioni al nuovo URL normalizzato.
  window.addEventListener("hashchange", () => {
    scheduleRestore();
    checkAndScrollToTarget();
  });
})();
