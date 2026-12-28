import { openApiSpec } from "./openapi.js";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderOpenApiDocsHtml(): string {
  const rows: string[] = [];
  for (const [pathKey, methods] of Object.entries(openApiSpec.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      const m = method.toUpperCase();
      const tag = (op as { tags?: readonly string[] }).tags?.[0] ?? "General";
      const summary = (op as { summary?: string }).summary ?? "";
      const secured = Boolean((op as { security?: readonly unknown[] }).security?.length);
      rows.push(`
        <div class="ep">
          <div class="ep-head">
            <span class="badge m-${m.toLowerCase()}">${escapeHtml(m)}</span>
            <code class="path">/api/v1${escapeHtml(pathKey)}</code>
            ${secured ? '<span class="auth">Bearer JWT</span>' : '<span class="pub">Public</span>'}
            <span class="tag">${escapeHtml(tag)}</span>
          </div>
          <p class="sum">${escapeHtml(summary)}</p>
        </div>
      `);
    }
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(openApiSpec.info.title)} — API Docs</title>
  <style>
    :root { color-scheme: dark light; }
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #061712; color: #f4f1ea; line-height: 1.5; }
    .wrap { max-width: 980px; margin: 0 auto; padding: 40px 20px 64px; }
    .hero { border: 1px solid rgba(212,175,55,0.28); background: rgba(10,36,27,0.85); border-radius: 20px; padding: 28px; margin-bottom: 24px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 16px; }
    h1 { margin: 4px 0 8px; font-size: 1.65rem; }
    .sub { margin: 0; color: rgba(244,241,234,0.72); font-size: 0.92rem; max-width: 680px; }
    .pill { display: inline-block; font-size: 0.72rem; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: #e7c267; background: rgba(231,194,103,0.14); border: 1px solid rgba(231,194,103,0.35); border-radius: 999px; padding: 3px 10px; }
    .btn { text-decoration: none; color: #061712; background: #e7c267; font-weight: 800; font-size: 0.82rem; padding: 10px 16px; border-radius: 12px; }
    .ep { border: 1px solid rgba(255,255,255,0.11); background: rgba(255,255,255,0.03); border-radius: 14px; padding: 14px 18px; margin-bottom: 10px; }
    .ep-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
    .badge { font-family: ui-monospace, monospace; font-size: 0.74rem; font-weight: 900; padding: 3px 9px; border-radius: 8px; min-width: 54px; text-align: center; }
    .m-get { background: rgba(16,185,129,0.18); color: #34d399; border: 1px solid rgba(52,211,153,0.35); }
    .m-post { background: rgba(14,165,233,0.18); color: #38bdf8; border: 1px solid rgba(56,189,248,0.35); }
    .m-patch, .m-put { background: rgba(245,158,11,0.18); color: #fbbf24; border: 1px solid rgba(251,191,36,0.35); }
    .m-delete { background: rgba(239,68,68,0.18); color: #f87171; border: 1px solid rgba(248,113,113,0.35); }
    .path { font-size: 0.9rem; font-weight: 700; color: #ffffff; }
    .auth { font-size: 0.68rem; font-weight: 800; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: rgba(231,194,103,0.15); color: #e7c267; }
    .pub { font-size: 0.68rem; font-weight: 800; text-transform: uppercase; padding: 2px 8px; border-radius: 999px; background: rgba(52,211,153,0.14); color: #6ee7b7; }
    .tag { margin-left: auto; font-size: 0.74rem; color: rgba(244,241,234,0.6); }
    .sum { margin: 6px 0 0; font-size: 0.83rem; color: rgba(244,241,234,0.72); }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="hero">
      <div>
        <span class="pill">OpenAPI ${escapeHtml(openApiSpec.openapi)} · v${escapeHtml(openApiSpec.info.version)}</span>
        <h1>${escapeHtml(openApiSpec.info.title)}</h1>
        <p class="sub">${escapeHtml(openApiSpec.info.description)}</p>
      </div>
      <a class="btn" href="/api/v1/openapi.json">Raw openapi.json</a>
    </div>
    ${rows.join("\n")}
  </div>
</body>
</html>`;
}
