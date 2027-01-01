const DATA_URL = "scrapper/output.json";
const FALLBACK_COVER = "nocover.jpg";
const BOOKMARK_STORAGE_KEY = "textbook-index:bookmarks:v1";

const state = {
  books: [],
  filtered: [],
  selected: null,
  view: "home",
  layout: "list",
  bookmarks: new Set(),
  filters: {
    grade: new Set(),
    type: new Set(),
    syllabus: new Set(),
  },
  fuse: null,
};

const el = (id) => document.getElementById(id);

function bookmarkKey(book) {
  if (book.pdf) return `pdf:${book.pdf}`;
  return `book:${[
    book.title,
    book.grade,
    book.type,
    book.syllabus,
    book.size,
  ].map((value) => String(value ?? "").trim().toLocaleLowerCase()).join("|")}`;
}

function loadBookmarks() {
  try {
    const saved = JSON.parse(localStorage.getItem(BOOKMARK_STORAGE_KEY) || "[]");
    return new Set(Array.isArray(saved) ? saved.filter((key) => typeof key === "string") : []);
  } catch (error) {
    console.warn("Could not load saved bookmarks from localStorage:", error);
    return new Set();
  }
}

function persistBookmarks() {
  try {
    localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify([...state.bookmarks]));
    return true;
  } catch (error) {
    console.warn("Could not save bookmarks to localStorage:", error);
    return false;
  }
}

const escapeText = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));

function coverFor(book) {
  return book.cover || FALLBACK_COVER;
}

function formatSize(size) {
  const value = Number(size);
  return Number.isFinite(value) ? `${Number(value.toFixed(1))} MB` : "Size unavailable";
}

function populateFilters(books) {
  const types = [...new Set(books.map((book) => book.type).filter(Boolean))].sort();
  const syllabuses = [...new Set(books.map((book) => book.syllabus).filter(Boolean))].sort();
  renderFilterPills("typeFilter", "type", types);
  renderFilterPills("syllabusFilter", "syllabus", syllabuses);
}

function renderFilterPills(containerId, group, values) {
  const container = el(containerId);
  container.replaceChildren();
  values.forEach((value) => {
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "filter-pill";
    pill.dataset.filterGroup = group;
    pill.dataset.filterValue = String(value);
    pill.textContent = value;
    pill.setAttribute("aria-pressed", String(state.filters[group].has(String(value))));
    pill.addEventListener("click", () => toggleFilter(group, String(value), pill));
    container.append(pill);
  });
}

function toggleFilter(group, value, pill) {
  const selected = state.filters[group];
  if (selected.has(value)) selected.delete(value);
  else selected.add(value);
  pill.setAttribute("aria-pressed", String(selected.has(value)));
  applyFilters();
}

function clearFilterSelections() {
  Object.values(state.filters).forEach((selected) => selected.clear());
  document.querySelectorAll(".filter-pill").forEach((pill) => pill.setAttribute("aria-pressed", "false"));
}

function updateFilterSummary() {
  const summary = el("appliedFiltersSummary");
  summary.replaceChildren();

  const applied = [
    ...[...state.filters.grade].sort((a, b) => Number(a) - Number(b)).map((value) => `Form ${value}`),
    ...[...state.filters.type].sort().map((value) => `Type: ${value}`),
    ...[...state.filters.syllabus].sort().map((value) => `Curriculum: ${value}`),
  ];

  if (!applied.length) {
    const empty = document.createElement("span");
    empty.className = "filter-summary-empty";
    empty.textContent = "No filters applied";
    summary.append(empty);
    return;
  }

  applied.forEach((label) => {
    const chip = document.createElement("span");
    chip.className = "filter-summary-item";
    chip.textContent = label;
    summary.append(chip);
  });
}

function setFiltersCollapsed(collapsed) {
  const panel = el("filterPanel");
  const toggle = el("filterToggle");
  const summary = el("appliedFiltersSummary");

  panel.classList.toggle("is-collapsed", collapsed);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  toggle.querySelector(".filter-toggle-label").textContent = collapsed ? "Show filters" : "Hide filters";
  toggle.querySelector(".filter-toggle-icon").textContent = collapsed ? "⌄" : "⌃";
  summary.hidden = !collapsed;
  updateFilterSummary();
}

function renderBooks(books) {
  const container = el("books");
  container.replaceChildren();
  if (!books.length) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = state.view === "bookmarks"
      ? "No saved textbooks yet. Bookmark a book to keep it here."
      : "No textbooks match these filters. Try another search.";
    container.append(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  books.forEach((book) => {
    const index = state.books.indexOf(book);
    const card = document.createElement("article");
    card.className = `book-card${state.selected === book ? " selected" : ""}`;
    card.tabIndex = 0;
    card.setAttribute("role", "button");
    card.setAttribute("aria-label", `View details for ${book.title}`);

    const cover = document.createElement("img");
    cover.className = "book-cover";
    cover.src = coverFor(book);
    cover.alt = `Cover of ${book.title}`;
    cover.loading = "lazy";
    cover.onerror = () => { cover.onerror = null; cover.src = FALLBACK_COVER; };

    const main = document.createElement("div");
    main.className = "book-main";
    const title = document.createElement("div");
    title.className = "book-title";
    title.textContent = book.title || "Untitled textbook";

    const tags = document.createElement("div");
    tags.className = "book-tags";
    [book.grade ? `Form ${book.grade}` : null, book.type, book.syllabus]
      .filter(Boolean).forEach((value) => {
        const tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = value;
        tags.append(tag);
      });
    main.append(title, tags);

    const tail = document.createElement("div");
    tail.className = "book-tail";
    const size = document.createElement("span");
    size.className = "book-size";
    size.textContent = formatSize(book.size);
    const download = document.createElement("a");
    download.className = "card-download";
    download.href = book.pdf || "#";
    download.target = "_blank";
    download.rel = "noopener noreferrer";
    download.title = "Open textbook PDF";
    download.setAttribute("aria-label", `Open PDF for ${book.title}`);
    download.textContent = "↓";
    download.addEventListener("click", (event) => {
      if (!book.pdf) event.preventDefault();
      event.stopPropagation();
    });
    tail.append(size, download);

    card.append(cover, main, tail);
    const selectBook = () => select(book, true);
    card.addEventListener("click", selectBook);
    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        selectBook();
      }
    });
    card.dataset.index = String(index);
    fragment.append(card);
  });
  container.append(fragment);
}

function updateCount(books) {
  const count = books.length;
  el("resultCount").textContent = `${count.toLocaleString()} of ${state.books.length.toLocaleString()} textbooks`;
  el("sidebarBookCount").textContent = state.books.length.toLocaleString();
  el("bookmarkCount").textContent = state.bookmarks.size.toLocaleString();
}

function applyFilters() {
  updateFilterSummary();
  const query = el("search").value.trim();
  const normalizedQuery = query.toLocaleLowerCase();
  let results = query
    ? state.fuse
      ? state.fuse.search(query).map((result) => result.item)
      : state.books.filter((book) => [book.title, book.type, book.syllabus]
        .some((value) => String(value || "").toLocaleLowerCase().includes(normalizedQuery)))
    : [...state.books];

  // Multiple values within one group use OR; different groups are combined with AND.
  if (state.filters.grade.size) {
    results = results.filter((book) => state.filters.grade.has(String(book.grade)));
  }
  if (state.filters.type.size) {
    results = results.filter((book) => state.filters.type.has(String(book.type)));
  }
  if (state.filters.syllabus.size) {
    results = results.filter((book) => state.filters.syllabus.has(String(book.syllabus)));
  }
  if (state.view === "bookmarks") results = results.filter((book) => state.bookmarks.has(bookmarkKey(book)));

  const [sortField, sortDirection] = el("sortBy").value.split("-");
  if (sortField !== "default") {
    const direction = sortDirection === "desc" ? -1 : 1;
    results.sort((a, b) => {
      let comparison = 0;
      if (sortField === "title") comparison = String(a.title || "").localeCompare(String(b.title || ""));
      if (sortField === "grade") comparison = Number(a.grade || 0) - Number(b.grade || 0);
      if (sortField === "size") comparison = Number(a.size || 0) - Number(b.size || 0);
      if (comparison === 0) comparison = String(a.title || "").localeCompare(String(b.title || ""));
      return comparison * direction;
    });
  }

  state.filtered = results;
  el("sectionTitle").textContent = state.view === "bookmarks" ? "Saved textbooks" : "All textbooks";
  renderBooks(results);
  updateCount(results);
}

function setDetailLinks(book) {
  el("downloadButton").href = book.pdf || "#";
  el("downloadButton").style.opacity = book.pdf ? "1" : ".45";
  el("downloadButton").setAttribute("aria-disabled", String(!book.pdf));
  el("pdfLink").href = book.pdf || "#";
  el("pdfLink").hidden = !book.pdf;
  el("coverLink").href = book.cover || "#";
  el("coverLink").hidden = !book.cover;
}

function select(book, showOnMobile = false) {
  state.selected = book;
  el("detailCover").src = coverFor(book);
  el("detailCover").alt = `Cover of ${book.title}`;
  el("detailCover").onerror = () => { el("detailCover").onerror = null; el("detailCover").src = FALLBACK_COVER; };
  el("detailTitle").textContent = book.title || "Untitled textbook";
  const meta = [
    book.grade ? `Form ${book.grade}` : "Form not specified",
    book.type || "Type not specified",
    book.syllabus || "Curriculum not specified",
    formatSize(book.size),
  ];
  el("detailMeta").replaceChildren();
  meta.forEach((label) => {
    const line = document.createElement("span");
    const text = document.createElement("span");
    text.textContent = label;
    line.append(text);
    el("detailMeta").append(line);
  });
  el("detailTable").innerHTML = [
    ["Level", book.grade ? `Form ${escapeText(book.grade)}` : "Not specified"],
    ["Type", escapeText(book.type || "Not specified")],
    ["Curriculum", escapeText(book.syllabus || "Not specified")],
    ["File size", escapeText(formatSize(book.size))],
  ].map(([label, value]) => `<dt>${label}</dt><dd>${value}</dd>`).join("");
  const saved = state.bookmarks.has(bookmarkKey(book));
  el("bookmarkButton").classList.toggle("bookmarked", saved);
  el("bookmarkButton").textContent = saved ? "★" : "☆";
  el("bookmarkButton").setAttribute("aria-label", saved ? "Remove bookmark" : "Bookmark textbook");
  setDetailLinks(book);
  document.querySelectorAll(".book-card").forEach((card) => {
    card.classList.toggle("selected", Number(card.dataset.index) === state.books.indexOf(book));
  });
  if (showOnMobile && window.matchMedia("(max-width: 760px)").matches) {
    document.body.classList.add("show-detail");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
}

function notify(message) {
  const toast = el("toast");
  toast.textContent = message;
  toast.classList.add("visible");
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => toast.classList.remove("visible"), 2200);
}

function setView(view) {
  state.view = view;
  document.body.classList.remove("show-detail");
  el("sidebar").classList.remove("mobile-open");
  el("menuButton").setAttribute("aria-expanded", "false");
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  document.body.classList.remove("show-detail");
  applyFilters();
}

function setLayout(layout) {
  state.layout = layout;
  el("books").classList.toggle("grid-layout", layout === "grid");
  el("books").classList.toggle("list-layout", layout === "list");
  el("listView").classList.toggle("active", layout === "list");
  el("gridView").classList.toggle("active", layout === "grid");
  el("listView").setAttribute("aria-pressed", String(layout === "list"));
  el("gridView").setAttribute("aria-pressed", String(layout === "grid"));
}

function bindEvents() {
  // Form pills are present in the HTML, so bind their toggle handlers here.
  el("gradeFilter").querySelectorAll(".filter-pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      toggleFilter("grade", pill.dataset.filterValue, pill);
    });
  });

  el("filterToggle").addEventListener("click", () => {
    const collapsed = !el("filterPanel").classList.contains("is-collapsed");
    setFiltersCollapsed(collapsed);
  });

  ["search", "sortBy"].forEach((id) => {
    el(id).addEventListener(id === "search" ? "input" : "change", applyFilters);
  });
  el("clearFilters").addEventListener("click", () => {
    el("search").value = "";
    clearFilterSelections();
    el("sortBy").value = "default";
    applyFilters();
    el("search").focus();
  });
  el("listView").addEventListener("click", () => setLayout("list"));
  el("gridView").addEventListener("click", () => setLayout("grid"));
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => setView(button.dataset.view));
  });
  el("bookmarkButton").addEventListener("click", () => {
    if (!state.selected) return;
    const key = bookmarkKey(state.selected);
    if (state.bookmarks.has(key)) state.bookmarks.delete(key);
    else state.bookmarks.add(key);

    const saved = persistBookmarks();
    select(state.selected);
    applyFilters();
    notify(saved
      ? (state.bookmarks.has(key) ? "Added to bookmarks" : "Removed from bookmarks")
      : "Bookmark changed for this session; storage is unavailable");
  });
  el("shareButton").addEventListener("click", async () => {
    if (!state.selected) return;
    const url = state.selected.pdf || window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: state.selected.title, url });
      else if (navigator.clipboard) { await navigator.clipboard.writeText(url); notify("Textbook link copied"); }
      else notify("Sharing is unavailable in this browser");
    } catch (error) {
      if (error.name !== "AbortError") notify("Unable to share this textbook");
    }
  });
  el("backToList").addEventListener("click", () => document.body.classList.remove("show-detail"));
  el("menuButton").addEventListener("click", () => {
    const active = el("menuButton").getAttribute("aria-expanded") === "true";
    el("menuButton").setAttribute("aria-expanded", String(!active));
    el("sidebar").classList.toggle("mobile-open", !active);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
      event.preventDefault(); el("search").focus();
    }
    if (event.key === "Escape") {
      document.body.classList.remove("show-detail");
      el("sidebar").classList.remove("mobile-open");
      el("menuButton").setAttribute("aria-expanded", "false");
    }
  });
}

async function init() {
  bindEvents();
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(`Could not load textbook data (${response.status})`);
    const payload = await response.json();
    state.books = Array.isArray(payload.books) ? payload.books : [];
    state.bookmarks = loadBookmarks();
    if (typeof Fuse !== "undefined") {
      state.fuse = new Fuse(state.books, { keys: ["title", "type", "syllabus"], threshold: .32, ignoreLocation: true });
    }
    populateFilters(state.books);
    if (state.books.length) select(state.books[0]);
    applyFilters();
    const total = Number(payload.metadata?.total_book || state.books.length);
    el("sidebarBookCount").textContent = total.toLocaleString();
    if (state.books.length) el("resultCount").textContent = `${state.books.length.toLocaleString()} textbooks available`;
  } catch (error) {
    console.error(error);
    el("books").innerHTML = '<div class="empty-state">The textbook library could not be loaded. Refresh the page to try again.</div>';
    el("resultCount").textContent = "Library unavailable";
  }
}

init();
