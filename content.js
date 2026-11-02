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

  function restoreHighlightsOnPage() {
    const currentUrl = normalizeUrl(window.location.href);

    chrome.storage.local.get(["web_highlights_db"], (result) => {
      const list = result.web_highlights_db || [];
      const pageHighlights = list.filter(
        (item) => item.url && normalizeUrl(item.url) === currentUrl,
      );

      if (pageHighlights.length === 0) return;

      pageHighlights.forEach((hl) => {
        highlightTextInDOM(
          hl.text,
          hl.color,
          hl.id,
          hl.comment || "",
          hl.decoration || "none",
        );
      });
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

  /**
   * Indice del testo della pagina: concatena i nodi di testo e mantiene la
   * mappa carattere → nodo/offset, così una frase può essere ritrovata anche
   * quando attraversa più elementi (es. <strong>...</strong>).
   */
  function buildTextIndex() {
    const walker = document.createTreeWalker(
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

    let search = "";
    const positions = [];
    let lastBlock = null;
    let node;

    while ((node = walker.nextNode())) {
      const block = getBlockAncestor(node);

      // Separa blocchi diversi per non incollare la fine di un paragrafo
      // all'inizio del successivo.
      if (search && block !== lastBlock && search[search.length - 1] !== " ") {
        search += " ";
        positions.push({ node, offset: 0 });
      }

      const value = node.nodeValue;
      for (let i = 0; i < value.length; i++) {
        const char = value[i];
        if (/[\s\u00a0]/.test(char)) {
          if (search && search[search.length - 1] === " ") continue;
          search += " ";
        } else {
          search += char;
        }
        positions.push({ node, offset: i });
      }

      lastBlock = block;
    }

    // Versione senza spazi: fallback per <br>, newline o spazi collassati.
    let compact = "";
    const compactMap = [];
    for (let i = 0; i < search.length; i++) {
      if (search[i] !== " ") {
        compact += search[i];
        compactMap.push(i);
      }
    }

    return { search, positions, compact, compactMap };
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

  function rangeFromMatch(index, start, length) {
    const startPosition = index.positions[start];
    const endPosition = index.positions[start + length - 1];
    if (!startPosition || !endPosition) return null;

    const range = document.createRange();
    try {
      range.setStart(startPosition.node, startPosition.offset);
      range.setEnd(endPosition.node, endPosition.offset + 1);
    } catch {
      return null;
    }
    return range;
  }

  function isInsideExistingMark(range) {
    const element =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? range.startContainer
        : range.startContainer.parentElement;
    return Boolean(element && element.closest("mark.custom-web-highlight"));
  }

  function pickBestMatch(index, matches) {
    for (const match of matches) {
      const range = rangeFromMatch(index, match.start, match.length);
      if (!range || isInsideExistingMark(range)) continue;
      return range;
    }
    return null;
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
        restoreHighlightsOnPage();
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

  function highlightTextInDOM(text, color, id, comment, decoration) {
    if (!text || document.querySelector(`[data-highlight-id="${id}"]`)) return;

    const needle = normalizeSpace(text);
    if (!needle) return;

    const index = buildTextIndex();
    const matches = findMatches(index, needle);
    if (matches.length === 0) return;

    const range = pickBestMatch(index, matches);
    if (!range) return;

    const mark = document.createElement("mark");
    mark.className = "custom-web-highlight";
    mark.dataset.highlightId = id;
    applyHighlightAppearance(mark, {
      color,
      decoration,
      comment,
    });

    try {
      applyRange(range, mark);
    } catch (error) {
      console.warn("[Evidenziatore] Ripristino non riuscito:", error);
    }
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
      restoreHighlightsOnPage();
    }
  });

  // Avvio iniziale e al caricamento completo di immagini/script
  restoreHighlightsOnPage();
  checkAndScrollToTarget();

  window.addEventListener("load", () => {
    restoreHighlightsOnPage();
    checkAndScrollToTarget();
  });

  // Cambio di hash senza ricaricamento (anchor o route SPA): riallinea
  // le evidenziazioni al nuovo URL normalizzato.
  window.addEventListener("hashchange", () => {
    restoreHighlightsOnPage();
    checkAndScrollToTarget();
  });
})();
