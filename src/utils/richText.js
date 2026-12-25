// Minimal rich-text support for tenant-entered descriptions (product/service/rental —
// all store types, not just service).
//
// Tenants type the description in the admin's Store Builder, using a small toolbar
// (Bold/Italic/Underline/Header) that wraps the selected text in a safe tag. What
// gets stored is real HTML, but ONLY from that safe set — never whatever a tenant
// pastes — because this HTML is rendered straight into this public storefront with
// dangerouslySetInnerHTML. No sanitization = any tenant could put a <script> or an
// onerror= handler in their own description and run it in every customer's browser
// who views that product. sanitizeRichText() is the guard: it rebuilds the markup
// from scratch, keeping only tags/structure on the allow list and dropping every
// attribute, so there is nothing left for a tenant to smuggle in.
//
// This file must stay in sync with the matching src/utils/richText.js in the
// ApaneStore-Frontend (admin) repo — same allow list, same logic. They are
// separate repos with no shared package, so a change to one needs the other too.

const ALLOWED_TAGS = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'H1', 'H2', 'H3', 'H4', 'P', 'BR', 'UL', 'OL', 'LI']);
// Dropped whole, contents included — their inner text is never meant to be read
// as page copy (script/style source, or markup for an embedded document).
const STRIP_WITH_CONTENTS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'NOSCRIPT']);

// Turns a tenant-entered description (plain text, or HTML containing only the tags
// the admin's toolbar can produce) into HTML that is safe to render with
// dangerouslySetInnerHTML. Call this at every place a description is displayed —
// never render product.description directly once it may contain markup.
export function sanitizeRichText(input) {
  if (!input) return '';
  const doc = new DOMParser().parseFromString(`<div>${input}</div>`, 'text/html');
  const clean = (node) => {
    const out = [];
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) {
        const span = document.createElement('span');
        span.textContent = child.textContent;
        out.push(span.innerHTML); // text-escaped
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const tag = child.tagName;
        if (STRIP_WITH_CONTENTS.has(tag)) continue;
        const innerHtml = clean(child);
        if (ALLOWED_TAGS.has(tag)) {
          if (tag === 'BR') {
            out.push('<br>');
          } else {
            out.push(`<${tag.toLowerCase()}>${innerHtml}</${tag.toLowerCase()}>`);
          }
        } else {
          // Unknown/disallowed tag (e.g. <script>, <img>, <a>) — keep its text, drop the tag.
          out.push(innerHtml);
        }
      }
    }
    return out.join('');
  };
  return clean(doc.body.firstChild);
}
