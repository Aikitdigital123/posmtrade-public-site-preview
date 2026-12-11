// Generates the HTML pages in pages/ from the texts in src/content/.
// Texts are edited in src/content/<lang>.json and src/content/legal/; this file only builds the layout.
// Run by `npm run dev` and `npm run build` automatically.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agentIcons } from "./agent-icons.mjs";
import { icons } from "./icons.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "pages");
const read = (p) => readFileSync(join(root, p), "utf8");
const site = JSON.parse(read("src/content/site.json"));
const clients = JSON.parse(read("src/content/clients.json"));
const langs = ["uk", "cs", "en"];
const t = Object.fromEntries(langs.map((l) => [l, JSON.parse(read(`src/content/${l}.json`))]));

// Directory of each language. Ukrainian is the default at the root; uk/ keeps older links working.
const variants = [
  { lang: "uk", dir: "" },
  { lang: "uk", dir: "uk/" },
  { lang: "cs", dir: "cs/" },
  { lang: "en", dir: "en/" },
];
const pageNames = ["index", "privacy", "terms"];

// A one-letter word (в, з, і, v, s, a, …) never ends a line: it is glued to the next word.
const nb = (s) => String(s).replace(/(?<=^|[\s(«„">])([A-Za-zА-Яа-яІіЇїЄєҐґ]) /gu, "$1\u00a0");
const esc = (s) =>
  nb(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Fields that allow a little inline markup (<em>) are marked with html(); everything else is escaped.
const html = (s) => String(s).replace(/<(?!\/?em>)/g, "&lt;");

function langSwitch(lang, dir, page) {
  const up = dir ? "../" : "";
  const target = { uk: `${up}${page}.html`, cs: `${up}cs/${page}.html`, en: `${up}en/${page}.html` };
  return langs
    .map((l) => {
      const current = l === lang ? ' aria-current="page"' : "";
      return `<a href="${target[l]}" lang="${l}"${current}>${t[l].label}</a>`;
    })
    .join("");
}

// Order form in the hero: visible at once (Marina 2026-12-10). The site is static, so sending opens the
// visitor's e-mail app with a ready message to the POSMTRADE mailbox (agents' inbox, owner 2026-12-10) (main.js builds the mailto link).
function orderForm(c) {
  const o = c.order;
  // what the client needs: one tap on a chip (radio buttons), nothing chosen = "not said"
  const chip = (label) => `<label class="order-chip"><input type="radio" name="type" value="${esc(label)}"><span>${esc(label)}</span></label>`;
  const types = [...c.make.items.map((t) => t.title), o.other].map(chip).join("");
  // floating label: the label sits in the field and moves up when the field has text (placeholder=" ")
  const field = (name, label, attrs, cls = "") =>
    `<label class="order-field${cls}"><input name="${name}" placeholder=" " data-label="${esc(label)}" ${attrs}><span>${esc(label)}</span></label>`;
  return `<form class="order reveal" id="order" data-order data-to="${esc(site.orderEmail)}" data-subject="${esc(o.subject)}" data-required="${esc(o.required)}" data-sending="${esc(o.sending)}" data-from="${esc(o.fromName)}"${site.orderFormKey ? ` data-key="${esc(site.orderFormKey)}"` : ""} novalidate>
          <div class="order-head">
            <h2 class="order-title">${esc(o.title)}</h2>
            <p class="order-badge"><span class="order-pulse" aria-hidden="true"></span>${esc(o.badge)}</p>
          </div>
          <p class="order-text">${esc(o.text)}</p>
          <div class="order-body">
            <fieldset class="order-types" data-label="${esc(o.type)}">
              <legend>${esc(o.type)}</legend>
              <div class="order-chips">${types}</div>
            </fieldset>
            <div class="order-grid">
              ${field("name", `${o.name} *`, 'autocomplete="name" required')}
              ${field("contact", `${o.contact} *`, 'autocomplete="tel" required')}
            </div>
            <details class="order-more">
              <summary><span class="order-plus" aria-hidden="true"></span>${esc(o.more)}</summary>
              <div class="order-grid order-grid-more">
                ${field("qty", o.qty, 'inputmode="numeric"')}
                <label class="order-field order-wide"><textarea name="note" rows="2" placeholder=" " data-label="${esc(o.note)}"></textarea><span>${esc(o.note)}</span></label>
              </div>
            </details>
            <p class="order-error" role="alert" hidden></p>
            <button class="button magnetic order-send" type="submit">${esc(o.send)}<span class="arrow" aria-hidden="true">→</span></button>
            <p class="order-hint"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>${esc(site.orderFormKey ? o.hintService : o.hint)}</p>
          </div>
          <input class="order-trap" type="checkbox" name="botcheck" tabindex="-1" autocomplete="off" aria-hidden="true">
          <div class="order-ok" role="status" hidden>
            <span class="order-check" aria-hidden="true"></span>
            <h3>${esc(o.okTitle)}</h3>
            <p>${esc(o.okText)}</p>
            <div class="order-done-actions"><button class="button small ghost" type="button" data-order-again>${esc(o.again)}</button></div>
          </div>
          <div class="order-done" role="status" hidden>
            <span class="order-check" aria-hidden="true"></span>
            <h3>${esc(o.doneTitle)}</h3>
            <p>${esc(o.doneText)} <a href="mailto:${esc(site.orderEmail)}">${esc(site.orderEmail)}</a></p>
            <div class="order-done-actions">
              <button class="button small" type="button" data-order-copy data-done="${esc(c.contact.copied)}">${esc(c.order.copyText)}</button>
              <button class="button small ghost" type="button" data-order-again>${esc(o.again)}</button>
            </div>
          </div>
        </form>`;
}

function header(c, lang, dir, page) {
  const home = page === "index" ? "" : "index.html";
  const links = [
    ["home", c.nav.home],
    ["portfolio", c.nav.portfolio],
    ["agents", c.nav.agents],
    ["contact", c.nav.contact],
  ]
    .map(([id, label]) => `<a href="${home}#${id}">${esc(label)}</a>`)
    .join("");
  return `
  <a class="skip-link" href="#content">${esc(c.nav.skip)}</a>
  <div class="scroll-progress" aria-hidden="true"></div>
  <header class="site-header" data-header>
    <a class="brand" href="index.html" aria-label="POSMTRADE — ${esc(c.nav.home)}">
      <img src="/brand/logo.svg" alt="POSM TRADE" width="168" height="37">
    </a>
    <nav class="main-nav" id="main-nav" aria-label="${esc(c.nav.menu)}">${links}</nav>
    <div class="header-tools">
      <a class="button small order-link" href="${home}#request">${esc(c.nav.request)}</a>
      <nav class="language-switch" aria-label="Language">${langSwitch(lang, dir, page)}</nav>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="main-nav">
        <span class="sr-only">${esc(c.nav.menu)}</span><span></span><span></span>
      </button>
    </div>
  </header>`;
}

function footer(c) {
  return `
  <footer class="site-footer">
    <div class="footer-brand">
      <img src="/brand/logo-inverse.svg" alt="POSM TRADE" width="160" height="35">
      <p>${esc(c.footer3.tagline)}</p>
    </div>
    <nav aria-label="Footer">
      <a href="index.html">${esc(c.nav.home)}</a>
      <a href="privacy.html">${esc(c.nav.privacy)}</a>
      <a href="terms.html">${esc(c.nav.terms)}</a>
    </nav>
    <span class="footer-rights">${esc(c.footer.rights)}</span>
  </footer>`;
}

// Headings appear word by word: every word sits in a mask and slides up. <em> keeps its gradient.
function words(text, start = 0) {
  const tokens = nb(text).match(/<em>.*?<\/em>|[^ ]+/g) ?? [];
  let i = start;
  return tokens
    .map((tok) => {
      const em = tok.startsWith("<em>");
      const inner = em ? tok.slice(4, -5) : tok;
      return inner
        .split(/ +/)
        .map((w) => `<span class="w"><span class="${em ? "em" : ""}" style="--w:${i++}">${esc(w)}</span></span>`)
        .join(" ");
    })
    .join(" ");
}

// The 3D section shows the flat die-line being cut, printed and turned into a model.
const shelvesPrint = [0, 1, 2, 3]
  .map(
    (i) =>
      `<g style="--p:${3 + i}"><rect x="386" y="${62 + i * 66}" width="130" height="54" rx="2" fill="#dff4fd"/><rect x="386" y="${62 + i * 66}" width="130" height="16" fill="#0b2540"/><rect x="396" y="${67 + i * 66}" width="46" height="6" rx="3" fill="#2cc4f4"/></g>`,
  )
  .join("");
const shelvesCut = [0, 1, 2, 3]
  .map((i) => `<path pathLength="1" style="--c:${3 + i * 0.5}" d="M386 ${62 + i * 66}h130v54H386z"/>`)
  .join("");
const dieline = `
<svg class="dieline-svg" viewBox="0 0 540 430" aria-hidden="true">
  <defs>
    <linearGradient id="dl-side" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2cc4f4"/><stop offset="1" stop-color="#0a8fd0"/></linearGradient>
    <linearGradient id="dl-top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d0ff"/><stop offset="1" stop-color="#0779b8"/></linearGradient>
  </defs>
  <g class="dl-print">
    <rect style="--p:0" x="24" y="74" width="84" height="300" rx="2" fill="url(#dl-side)"/>
    <rect style="--p:1" x="120" y="56" width="150" height="318" rx="2" fill="#e6f6fd"/>
    <rect style="--p:2" x="282" y="74" width="84" height="300" rx="2" fill="url(#dl-side)"/>
    ${shelvesPrint}
    <g style="--p:7"><path d="M120 56V34c0-14 12-24 26-24h98c14 0 26 10 26 24v22z" fill="url(#dl-top)"/><circle cx="160" cy="34" r="14" fill="#fff"/><path d="M155 27h6a5 5 0 0 1 0 10h-2v6h-4z" fill="#0a8fd0"/><rect x="184" y="27" width="66" height="7" rx="3.5" fill="#fff"/></g>
    <g style="--p:8" fill="#ffffff66"><circle cx="66" cy="300" r="22"/><circle cx="324" cy="300" r="22"/><rect x="38" y="110" width="56" height="8" rx="4"/><rect x="296" y="110" width="56" height="8" rx="4"/></g>
  </g>
  <g class="dl-cut" fill="none" stroke="#0b2540" stroke-width="2.2" stroke-linejoin="round">
    <path pathLength="1" style="--c:0" d="M24 74h84v300H24z"/>
    <path pathLength="1" style="--c:1" d="M120 56h150v318H120zM120 56V34c0-14 12-24 26-24h98c14 0 26 10 26 24v22"/>
    <path pathLength="1" style="--c:2" d="M282 74h84v300h-84z"/>
    ${shelvesCut}
  </g>
  <g class="dl-fold" fill="none" stroke="#ff7a59" stroke-width="1.6" stroke-dasharray="6 5">
    <path d="M38 74v300M352 74v300M120 74h150M386 78h130M386 144h130M386 210h130M386 276h130"/>
  </g>
  <rect class="dl-laser" x="0" y="0" width="3" height="430" rx="1.5" fill="#ff7a59"/>
  <g class="dl-chip"><rect x="404" y="350" width="112" height="44" rx="22" fill="#0b2540"/><text x="460" y="378" text-anchor="middle">→ 3D</text></g>
</svg>`;

const ICON_PHONE = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>`;
const ICON_MAIL = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/></svg>`;

function home(c, lang) {
  const stats = c.stats
    .map(
      (s, i) => `<div class="stat reveal" style="--i:${i}">
        <strong><span data-count="${s.value}">${s.value}</span><em class="suffix">${esc(s.suffix)}</em></strong>
        <span>${esc(s.label)}</span>
      </div>`,
    )
    .join("");
  const services = c.services.items
    .map(
      (s, i) => `<article class="service-card reveal" style="--i:${i}">
        <div class="service-icon">${icons[s.icon] ?? ""}</div>
        <h3>${esc(s.title)}</h3>
        <p>${esc(s.text)}</p>
      </article>`,
    )
    .join("");
  const steps = c.process.steps
    .map(
      (s, i) => `<li class="step reveal" style="--i:${i}">
        <span class="step-num">${String(i + 1).padStart(2, "0")}</span>
        <h3>${esc(s.title)}</h3>
        <p>${esc(s.text)}</p>
      </li>`,
    )
    .join("");
  // About: who we are + why work with us (general, no machine names - owner 2026-11-24)
  const why = c.about.items
    .map(
      (w, i) => `<article class="why-card reveal" style="--i:${i}">
        <span class="why-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
        <h3>${esc(w.title)}</h3>
        <p>${esc(w.text)}</p>
      </article>`,
    )
    .join("");
  const faq = c.faq.items
    .map(
      (f, i) => `<details class="faq-item reveal" style="--i:${i}">
        <summary><span>${esc(f.q)}</span><i aria-hidden="true"></i></summary>
        <p>${esc(f.a)}</p>
      </details>`,
    )
    .join("");
  const points = c.mockup.points.map((p) => `<li>${esc(p)}</li>`).join("");
  const materials = c.materials.map((m) => `<span>${esc(m)}</span>`).join("");
  const auto = c.agents.points
    .map(
      (p, i) => `<article class="auto-card reveal" style="--i:${i}">
        <span class="auto-num">0${i + 1}</span>
        <h3>${esc(p.title)}</h3>
        <p>${esc(p.text)}</p>
      </article>`,
    )
    .join("");
  // What the digital assistants do – by task, never by (internal) name.
  const agents = c.agents.items
    .map(
      (a, i) => `<article class="agent-card reveal" style="--i:${i % 5}">
        <div class="agent-face">${agentIcons[a.icon] ?? ""}</div>
        <h3>${esc(a.title)}</h3>
        <p>${esc(a.text)}</p>
      </article>`,
    )
    .join("");

  // Recently delivered stands: a carousel of the current 3D views (side 3/4, front, back) with arrows, dots and swipe.
  const sc = c.projects.showcase;
  const VIEWS = ["right", "front", "back"];
  const showcase = sc.items
    .map(
      (p, i) => `<article class="case reveal" style="--i:${i}" data-carousel aria-roledescription="carousel" aria-label="${esc(p.name)} — ${esc(p.type)}">
        <div class="case-art">
          ${VIEWS.map(
            (v, k) =>
              `<img class="case-img${k === 0 ? " is-active" : ""}" src="/projects/${p.key}-${v}.webp" alt="${esc(p.name)} — ${esc(sc.views[k])}" width="640" height="800" loading="lazy"${k === 0 ? "" : ' aria-hidden="true"'}>`,
          ).join("")}
          <button class="case-nav case-prev" type="button" aria-label="${esc(sc.prev)}">‹</button>
          <button class="case-nav case-next" type="button" aria-label="${esc(sc.next)}">›</button>
          <div class="case-dots">${VIEWS.map(
            (_v, k) =>
              `<button type="button" class="case-dot${k === 0 ? " is-active" : ""}" aria-label="${esc(sc.views[k])}" aria-current="${k === 0}"></button>`,
          ).join("")}</div>
          <span class="case-view" aria-live="polite">${esc(sc.views[0])}</span>
        </div>
        <div class="case-info">
          <h4>${esc(p.name)}</h4>
          <p>${esc(p.type)}</p>
          <div class="case-brief">
            <p><b>${esc(sc.labels.task)}</b>${esc(p.task)}</p>
            <p><b>${esc(sc.labels.solution)}</b>${esc(p.solution)}</p>
          </div>
          <dl>
            <div><dt>${esc(sc.labels.size)}</dt><dd>${esc(p.size)}</dd></div>
            <div><dt>${esc(sc.labels.shelves)}</dt><dd>${esc(p.shelves)}</dd></div>
            <div><dt>${esc(sc.labels.date)}</dt><dd>${esc(p.date)}</dd></div>
          </dl>
        </div>
      </article>`,
    )
    .join("");

  // Projects: tabs with the project types (real counts from the project archive) + projects per year.
  const pt = c.projects.types;
  const tabs = pt
    .map(
      (t, i) => `<button class="proj-tab" type="button" role="tab" id="pt-${t.key}" aria-controls="pp-${t.key}" aria-selected="${i === 0}" data-i="${i}">
        <span class="proj-tab-label">${esc(t.label)}</span><span class="proj-tab-count">${esc(t.count)}</span><i class="proj-tab-bar"></i>
      </button>`,
    )
    .join("");
  const panels = pt
    .map(
      (t, i) => `<div class="proj-panel${i === 0 ? " is-active" : ""}" role="tabpanel" tabindex="0" id="pp-${t.key}" aria-labelledby="pt-${t.key}">
        <div class="proj-art">${(icons[t.key === "display" ? "floor" : t.key] ?? "").replaceAll("iso-shadow-", "iso-shadow-p-")}</div>
        <div class="proj-info"><strong class="proj-count">${esc(t.count)}</strong><span class="proj-unit">${esc(c.projects.unit)}</span>
        <h3>${esc(t.label)}</h3><p>${esc(t.text)}</p></div>
      </div>`,
    )
    .join("");
  const years = site.projectsByYear;
  const maxYear = Math.max(...years.map(([, n]) => n));
  const bars = years
    .map(
      ([y, n], i) => `<div class="year" style="--h:${((n / maxYear) * 100).toFixed(1)}%;--i:${i}">
        <span class="year-col"><span class="year-val">${n}</span><span class="year-bar"></span></span><span class="year-label">${y}${i === years.length - 1 ? `<small>${esc(c.projects.partial)}</small>` : ""}</span>
      </div>`,
    )
    .join("");

  // Contact: people from site.json, drawn initials instead of photos; call / write / copy.
  const telHref = (t) => `tel:${t.replace(/[^+\d]/g, "")}`;
  // Marina 2026-12-10: the sales department first (as one highlighted group), then the director, then
  // logistics and accounting (phone only). Everyone sits at the same office address.
  const person = (p, i) => {
    const name = p.name[lang];
    const initials = name
      .split(/\s+/)
      .map((w) => [...w][0])
      .join("");
    return `<article class="person reveal" style="--i:${i}">
        <div class="person-avatar" aria-hidden="true"><span>${esc(initials)}</span></div>
        <div class="person-body">
          <h3>${esc(name)}</h3>
          ${p.role ? `<p class="person-role">${esc(p.role[lang])}</p>` : ""}
          <a class="person-line" href="${telHref(p.phone)}">${ICON_PHONE}${esc(p.phone)}</a>
          <span class="person-line"><a href="mailto:${esc(p.email)}">${ICON_MAIL}${esc(p.email)}</a>
            <button class="copy" type="button" data-copy="${esc(p.email)}" data-done="${esc(c.contact.copied)}" aria-label="${esc(c.contact.copy)}: ${esc(p.email)}">${esc(c.contact.copy)}</button></span>
          <div class="person-actions">
            <a class="button small" href="${telHref(p.phone)}">${esc(c.contact.call)}</a>
            <a class="button small ghost" href="mailto:${esc(p.email)}">${esc(c.contact.write)}</a>
          </div>
        </div>
      </article>`;
  };
  const address = esc(site.office.address[lang]);
  const sales = site.people.filter((p) => p.group === "sales").map(person).join("");
  const others = site.people.filter((p) => p.group !== "sales").map(person).join("");
  const departments = site.departments
    .map(
      (d) => `<div class="dept reveal">
          <h3>${esc(c.contact[d.key])}</h3>
          <a class="person-line" href="${telHref(d.phone)}">${ICON_PHONE}${esc(d.phone)}</a>
          <p class="dept-address">${address}</p>
        </div>`,
    )
    .join("");
  const contacts = `<div class="contact-group reveal">
        <div class="contact-group-head"><h3>${esc(c.contact.sales)}</h3><p>${address}</p></div>
        <div class="people">${sales}</div>
      </div>
      <div class="contact-more">${others}<div class="depts">${departments}</div></div>`;

  // Brandbook 3.0 redesign (Pankevych 2026-12-10, pravky.pdf): hero, about, production, clients, portfolio,
  // what we make (3 × 3), digital assistants, request, contacts.
  const facts = c.intro.facts
    .map((f, i) => `<div class="fact reveal" style="--i:${i}"><strong>${esc(f.value)}</strong><span>${esc(f.label)}</span></div>`)
    .join("");
  const clientLogos = clients
    .map(
      (l, i) => `<li class="client reveal" style="--i:${i % 7}"><img src="/clients/${l.key}.webp" alt="${esc(l.name)}" width="${l.w}" height="${l.h}" loading="lazy"></li>`,
    )
    .join("");
  const photoSlot = (label, cls = "") =>
    `<div class="photo-slot${cls}"><span class="frame-tl" aria-hidden="true"></span><span class="frame-br" aria-hidden="true"></span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 8"/></svg><span>${esc(label)}</span></div>`;
  const works = c.projects.showcase.items
    .map(
      (p, i) => `<figure class="work work-${i} reveal" style="--i:${i}">
          <img src="/projects/${p.key}-store.webp" alt="${esc(p.name)} — ${esc(p.type)}" width="800" height="1000" loading="lazy">
          <figcaption><b>${esc(p.type)}</b><span>${esc(p.size)}</span></figcaption>
        </figure>`,
    )
    .join("");
  const slots = [3, 4, 5].map((i) => `<div class="work work-${i} reveal" style="--i:${i}">${photoSlot(c.portfolio.photo)}</div>`).join("");
  const make = c.make.items
    .map(
      (m, i) => `<article class="make-card reveal" style="--i:${i % 3}">
          <div class="make-art">${(icons[m.icon] ?? "").replaceAll("iso-shadow-", `iso-shadow-m${i}-`)}</div>
          <span class="make-num">${String(i + 1).padStart(2, "0")}</span>
          <h3>${esc(m.title)}</h3>
          <p>${esc(m.text)}</p>
        </article>`,
    )
    .join("");
  const manager = site.people.find((p) => p.group === "sales" && p.email.startsWith("o."));
  const mailto = `mailto:${manager.email}?subject=${encodeURIComponent(c.request.mailSubject)}`;

  return `
  <main id="content">
    <section class="hero hero3" id="home">
      <div class="hero3-bg" aria-hidden="true"><span class="hero3-glow"></span><span class="hero3-grid-lines"></span></div>
      <div class="hero-copy">
        <p class="eyebrow mono hero-in" style="--i:0"><span class="dot" aria-hidden="true"></span>${esc(c.hero3.eyebrow)}</p>
        <h1 class="split">${words(c.hero3.title)}</h1>
        <p class="lead hero-in" style="--i:3">${esc(c.hero3.lead)}</p>
        <div class="hero3-actions hero-in" style="--i:4">
          <a class="button lime magnetic" href="#request">${esc(c.hero3.cta1)}<span class="arrow" aria-hidden="true">→</span></a>
          <a class="button outline-light" href="#portfolio">${esc(c.hero3.cta2)}</a>
        </div>
      </div>
      <div class="hero-visual">
        <div class="stand-stage" data-stand3d>
          <div class="stand3d" aria-hidden="true"></div>
          <span class="chip chip-1" aria-hidden="true">3D</span>
          <span class="chip chip-2" aria-hidden="true">CMYK</span>
          <span class="chip chip-3" aria-hidden="true">✓</span>
          <div class="stand-controls">
            <div class="stand-dots" role="group" aria-label="${esc(c.hero.stepsLabel)}">${c.hero.steps.map((t, i) => `<button class="stand-dot" type="button" data-step="${i}" aria-label="${i + 1}/${c.hero.steps.length}: ${esc(t)}">${i + 1}</button>`).join("")}</div>
            <div class="stand-row">
              <button class="stand-play" type="button" aria-pressed="false" aria-label="${esc(c.hero.pause)}" data-pause="${esc(c.hero.pause)}" data-play="${esc(c.hero.play)}"></button>
              <button class="stand-toggle" type="button" data-apart="${esc(c.hero.apart)}" data-together="${esc(c.hero.together)}">${esc(c.hero.apart)}</button>
            </div>
          </div>
        </div>
      </div>
      <a class="scroll-hint" href="#about" aria-label="${esc(c.intro.title)}"><span></span></a>
    </section>

    <section class="section intro3" id="about">
      <div class="intro3-head reveal">
        <p class="eyebrow mono">${esc(c.intro.eyebrow)}</p>
        <h2 class="framed split">${words(c.intro.title)}</h2>
      </div>
      <div class="intro3-body">
        <p class="intro3-text reveal">${esc(c.intro.text)}</p>
        <div class="facts">${facts}</div>
      </div>
    </section>

    <section class="production3" aria-label="${esc(c.production.lead)}">
      <div class="production3-media reveal">${photoSlot(c.production.photo, " photo-slot-dark")}</div>
      <div class="production3-card reveal">
        <p>${esc(c.production.lead)}</p>
        <strong><span data-count="${c.production.count}">${c.production.count}</span><em>${esc(c.production.suffix)}</em></strong>
        <span>${esc(c.production.unit)}</span>
      </div>
    </section>

    <section class="section clients3" id="clients">
      <div class="section-heading center reveal">
        <p class="eyebrow mono">${esc(c.clients.eyebrow)}</p>
        <h2 class="split">${words(c.clients.title)}</h2>
      </div>
      <ul class="client-grid">${clientLogos}</ul>
    </section>

    <section class="section portfolio3" id="portfolio">
      <div class="section-heading reveal">
        <p class="eyebrow mono">${esc(c.portfolio.eyebrow)}</p>
        <h2 class="split">${words(c.portfolio.title)}</h2>
        <p class="section-intro">${esc(c.portfolio.text)}</p>
      </div>
      <div class="works">${works}${slots}</div>
    </section>

    <section class="section make3" id="products">
      <div class="section-heading reveal">
        <p class="eyebrow mono">${esc(c.make.eyebrow)}</p>
        <h2 class="split">${words(c.make.title)}</h2>
        <p class="section-intro">${esc(c.make.intro)}</p>
      </div>
      <div class="make-grid">${make}</div>
    </section>

    <section class="section automation" id="agents">
      <div class="section-heading reveal">
        <p class="eyebrow mono">${esc(c.agents.eyebrow)}</p>
        <h2 class="split">${words(c.agents.title)}</h2>
        <p class="section-intro">${esc(c.agents.intro)}</p>
        <p class="proven-badge"><span aria-hidden="true">✓</span>${esc(c.agents.proven)}</p>
      </div>
      <div class="agent-grid">${agents}</div>
      <div class="agents-cta reveal">
        <div><h3>${esc(c.quote.title)}</h3><p>${esc(c.quote.text)}</p></div>
        <a class="button lime" href="#request">${esc(c.quote.button)}<span class="arrow" aria-hidden="true">→</span></a>
      </div>
      <h3 class="principles-title reveal split">${words(c.agents.principlesTitle)}</h3>
      <div class="auto-grid">${auto}</div>
      <p class="auto-note reveal">${esc(c.agents.dataNote)}
        <a href="privacy.html">${esc(c.agents.privacyLink)}</a> · <a href="terms.html">${esc(c.agents.termsLink)}</a></p>
    </section>

    <section class="request3" id="request">
      <div class="request3-copy reveal">
        <p class="eyebrow mono"><span class="dot" aria-hidden="true"></span>${esc(c.request.eyebrow)}</p>
        <h2 class="split">${words(c.request.title)}</h2>
        <p>${esc(c.request.text)}</p>
        <div class="request3-mail">
          <p>${esc(c.request.mailNote)}</p>
          <a class="button outline-light" href="${esc(mailto)}">${ICON_MAIL}${esc(c.request.mail)}</a>
          <span class="request3-addr">${esc(manager.email)}</span>
        </div>
      </div>
      ${orderForm(c)}
    </section>

    <section class="section contact" id="contact">
      <div class="contact-card reveal">
        <p class="eyebrow mono">${esc(c.contact.eyebrow)}</p>
        <h2 class="split">${words(c.contact.title)}</h2>
        <p>${esc(c.contact.text)}</p>
      </div>
      ${contacts}
    </section>
  </main>`;
}

function legal(lang, page) {
  return `
  <main class="document" id="content">
    <div class="document-inner reveal">${read(`src/content/legal/${lang}-${page}.html`)}</div>
  </main>`;
}

const SITE = "https://aikitdigital123.github.io/posmtrade-public-site/";
const pathOf = (lang, page) => `${lang === "uk" ? "" : `${lang}/`}${page === "index" ? "" : `${page}.html`}`;

function render({ lang, dir }, page) {
  const c = t[lang];
  const up = dir ? "../" : "";
  const title = page === "index" ? c.meta.title : `${c.nav[page]} — POSMTRADE`;
  const description =
    page === "index"
      ? c.meta.description
      : (read(`src/content/legal/${lang}-${page}.html`).match(/<p class="lead">([^<]+)<\/p>/)?.[1] ?? c.meta.description);
  const alternates = langs
    .map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${pathOf(l, page)}">`)
    .join("\n  ");
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${esc(description)}">
  <link rel="canonical" href="${SITE}${pathOf(lang, page)}">
  ${alternates}
  <link rel="alternate" hreflang="x-default" href="${SITE}${pathOf("uk", page)}">
  <meta property="og:url" content="${SITE}${pathOf(lang, page)}">
  <meta name="theme-color" content="#252446">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <title>${esc(title)}</title>
  <link rel="icon" type="image/svg+xml" href="/brand/mark.svg">
  <link rel="apple-touch-icon" href="/brand/mark-180.png">
  <script type="module" src="${up}../src/main.js"></script>
</head>
<body class="page-${page}">
  ${header(c, lang, dir, page)}
  ${page === "index" ? home(c, lang) : legal(lang, page)}
  ${footer(c)}
</body>
</html>
`;
}

rmSync(out, { recursive: true, force: true });
const inputs = [];
for (const v of variants) {
  for (const page of pageNames) {
    const file = join(out, v.dir, `${page}.html`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, render(v, page));
    inputs.push(file);
  }
}
writeFileSync(join(out, "inputs.json"), JSON.stringify(inputs, null, 2));
console.log(`render: ${inputs.length} pages → pages/`);
