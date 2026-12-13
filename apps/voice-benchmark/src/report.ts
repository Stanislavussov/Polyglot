import { type TtsClip, type VoiceBenchmarkReport, voiceKey } from "./runner.js";

const pct = (part: number, total: number) => (total === 0 ? "—" : `${Math.round((part / total) * 100)}%`);

/** USD per million characters, from `--tts-price`; TTS reports no usage, so cost is chars × price. */
export type TtsPrices = Readonly<Record<string, number>>;

// A 10-minute conversation has about 5 minutes of tutor speech ≈ 4 500 characters (task 88, «Цена и качество»).
const TUTOR_CHARS_PER_TEN_MINUTES = 4500;

export function renderMarkdownReport(report: VoiceBenchmarkReport, prices: TtsPrices): string {
  const lines: string[] = [`# Voice benchmark — ${report.createdAt}`, ""];

  if (report.tts.voices.length > 0) {
    lines.push(
      "## Voice (TTS)",
      "",
      "Quality is judged by ear: open `listen.html` next to this report and rate blind.",
      "",
      "| Voice | Latency p50 | p95 | Failed | ≈ $ per 10-min talk |",
      "|---|---:|---:|---:|---:|",
    );
    for (const voice of report.tts.voices) {
      const key = voiceKey(voice);
      const stats = report.tts.latency[key];
      const price = prices[voice.model];
      const cost = price === undefined ? "—" : `$${((TUTOR_CHARS_PER_TEN_MINUTES * price) / 1_000_000).toFixed(2)}`;
      lines.push(`| ${key} | ${stats?.p50 ?? 0} ms | ${stats?.p95 ?? 0} ms | ${stats?.failed ?? 0} | ${cost} |`);
    }
    lines.push("");
  }

  if (report.stt.results.length > 0) {
    lines.push(
      "## Transcription keeps the learner's mistakes (STT)",
      "",
      `Fixtures read aloud by ${report.stt.speaker ? voiceKey(report.stt.speaker) : "—"}. **Tidied** is the failure that matters: the mistake vanished from the text.`,
      "",
      "| Model | Verbatim hint | Kept | Tidied | Lost (misheard) | Failed | p50 |",
      "|---|---|---:|---:|---:|---:|---:|",
    );
    for (const row of report.stt.summary) {
      const total = row.kept + row.tidied + row.lost + row.failed;
      lines.push(
        `| ${row.model} | ${row.prompted ? "yes" : "no"} | ${row.kept}/${total} (${pct(row.kept, total)}) | ${row.tidied} | ${row.lost} | ${row.failed} | ${row.p50} ms |`,
      );
    }
    lines.push(
      "",
      "<details><summary>Transcripts</summary>",
      "",
      "| Case | Model | Hint | Outcome | Transcript |",
      "|---|---|---|---|---|",
    );
    for (const r of report.stt.results) {
      const text = (r.error ?? r.transcript).replaceAll("|", "\\|");
      lines.push(`| ${r.caseId} | ${r.model} | ${r.prompted ? "yes" : "no"} | ${r.outcome} | ${text} |`);
    }
    lines.push("", "</details>", "");
  }

  if (report.repair.results.length > 0) {
    lines.push(
      "## Second look keeps the learner's mistakes (repair)",
      "",
      "Every transcript above, read once more by the repair model. **Erased** must be 0: a mistake the transcriber kept and the second look corrected away. **Recovered** is its gain: a mis-heard mistake it brought back.",
      "",
      "| Model | Transcripts | Erased | Recovered | Failed | p50 |",
      "|---|---:|---:|---:|---:|---:|",
    );
    for (const row of report.repair.summary) {
      lines.push(`| ${row.model} | ${row.total} | ${row.erased} | ${row.recovered} | ${row.failed} | ${row.p50} ms |`);
    }
    const changed = report.repair.results.filter((r) => r.after === "error" || r.transcript !== r.heard);
    if (changed.length > 0) {
      lines.push("", "| Case | Model | Outcome | Change |", "|---|---|---|---|");
      for (const r of changed) {
        const change = (r.error ?? `${r.heard} → ${r.transcript}`).replaceAll("|", "\\|");
        lines.push(`| ${r.caseId} | ${r.model} | ${r.before} → ${r.after} | ${change} |`);
      }
    }
    lines.push("");
  }

  if (report.turnEnd.results.length > 0) {
    lines.push(
      "## End of turn",
      "",
      "**Cut-offs** must be 0: the tutor answering while the learner is still thinking. Needless waits only cost a tap on «I'm done».",
      "",
      "| Model | Correct | Cut-offs | Needless waits | Failed | Model p50 | Answered by rule |",
      "|---|---:|---:|---:|---:|---:|---:|",
    );
    for (const row of report.turnEnd.summary) {
      lines.push(
        `| ${row.model} | ${row.correct}/${row.total} | ${row.cutOffs} | ${row.needlessWaits} | ${row.failed} | ${row.modelP50} ms | ${Math.round(row.ruleShare * 100)}% |`,
      );
    }
    const misses = report.turnEnd.results.filter((r) => r.expected !== r.predicted);
    if (misses.length > 0) {
      lines.push("", "Misses:", "");
      for (const r of misses) {
        lines.push(
          `- ${r.model} · ${r.caseId}: expected ${r.expected ? "finished" : "unfinished"}${r.error ? ` (error: ${r.error})` : ""}`,
        );
      }
    }
    lines.push("");
  }

  return `${lines.join("\n")}\n`;
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

/**
 * A self-contained page for blind rating. Ratings stay in this browser's localStorage and can be
 * downloaded as JSON; the model behind each label is revealed only on request, with averages.
 */
export function renderListeningPage(report: VoiceBenchmarkReport): string {
  const byCase = new Map<string, TtsClip[]>();
  for (const clip of report.tts.clips) byCase.set(clip.caseId, [...(byCase.get(clip.caseId) ?? []), clip]);

  const cards = [...byCase.values()].map((clips) => {
    const first = clips[0] as TtsClip;
    const stress =
      first.stress === "stressed" ? " · со знаками ударения" : first.stress === "plain" ? " · омограф без знаков" : "";
    const players = clips
      .map((clip) => {
        const name = `${clip.caseId}-${clip.label}`;
        const player = clip.error
          ? `<p class="err">Ошибка генерации</p>`
          : `<audio controls preload="none" src="audio/${escapeHtml(clip.fileName)}" aria-label="Вариант ${clip.label}"></audio>`;
        return `<fieldset><legend>Вариант ${clip.label}</legend>${player}
<label>Естественность <select data-key="${escapeHtml(name)}" data-field="score"><option value="">—</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option></select></label>
<label><input type="checkbox" data-key="${escapeHtml(name)}" data-field="stressError"> ошибка в ударении или произношении</label></fieldset>`;
      })
      .join("\n");
    return `<section><h2><span class="lang">${escapeHtml(first.lang)}</span> ${escapeHtml(first.text)}</h2><p class="meta">${escapeHtml(first.caseId)}${stress}</p>${players}</section>`;
  });

  const mapping = report.tts.clips.map((clip) => ({
    key: `${clip.caseId}-${clip.label}`,
    lang: clip.lang,
    voice: voiceKey(clip.voice),
  }));
  const storageKey = `voice-benchmark:${report.createdAt}`;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Слепое прослушивание голосов — ${escapeHtml(report.createdAt)}</title>
<style>
body{font:16px/1.5 system-ui,sans-serif;max-width:860px;margin:0 auto;padding:16px;color:#1a1a1a;background:#fafafa}
section{background:#fff;border:1px solid #ddd;border-radius:12px;padding:16px;margin:16px 0}
h2{font-size:1.15rem;margin:0}.lang{display:inline-block;background:#eef;border-radius:6px;padding:0 6px;margin-right:6px;font-size:.9rem}
.meta{color:#555;margin:4px 0 8px;font-size:.9rem}fieldset{border:1px solid #e5e5e5;border-radius:8px;margin:8px 0;padding:8px 12px}
audio{width:100%;max-width:420px;display:block;margin:4px 0}label{margin-right:16px;display:inline-block}
.err{color:#a40000}button{font:inherit;padding:8px 14px;margin-right:8px;border-radius:8px;border:1px solid #888;background:#fff;cursor:pointer}
button:focus-visible,select:focus-visible,input:focus-visible,audio:focus-visible{outline:3px solid #2457d6;outline-offset:2px}
table{border-collapse:collapse;margin-top:12px}td,th{border:1px solid #ccc;padding:4px 8px;text-align:right}td:first-child,th:first-child{text-align:left}
</style>
</head>
<body>
<h1>Слепое прослушивание голосов</h1>
<p>Слушайте варианты и ставьте оценку естественности от 1 до 5. Модели скрыты; оценки сохраняются в этом браузере.</p>
<p><button type="button" id="reveal">Показать модели и итоги</button><button type="button" id="download">Скачать оценки (JSON)</button></p>
<div id="results" aria-live="polite"></div>
${cards.join("\n")}
<script type="application/json" id="mapping">${JSON.stringify(mapping).replaceAll("<", "\\u003c")}</script>
<script>
const KEY=${JSON.stringify(storageKey)};
const state=JSON.parse(localStorage.getItem(KEY)||"{}");
const mapping=JSON.parse(document.getElementById("mapping").textContent);
for(const el of document.querySelectorAll("[data-key]")){
  const saved=(state[el.dataset.key]||{})[el.dataset.field];
  if(el.type==="checkbox")el.checked=saved===true;else if(saved!==undefined)el.value=String(saved);
  el.addEventListener("change",()=>{
    const entry=state[el.dataset.key]||(state[el.dataset.key]={});
    entry[el.dataset.field]=el.type==="checkbox"?el.checked:(el.value===""?undefined:Number(el.value));
    localStorage.setItem(KEY,JSON.stringify(state));
  });
}
document.getElementById("download").addEventListener("click",()=>{
  const blob=new Blob([JSON.stringify({createdAt:KEY,ratings:state,mapping},null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="voice-ratings.json";a.click();
});
document.getElementById("reveal").addEventListener("click",()=>{
  const totals={};
  for(const m of mapping){
    const r=state[m.key]||{};const t=totals[m.voice]||(totals[m.voice]={sum:0,n:0,stress:0,byLang:{}});
    if(typeof r.score==="number"){t.sum+=r.score;t.n++;const l=t.byLang[m.lang]||(t.byLang[m.lang]={sum:0,n:0});l.sum+=r.score;l.n++;}
    if(r.stressError)t.stress++;
  }
  const langs=[...new Set(mapping.map(m=>m.lang))];
  const avg=(s,n)=>n?(s/n).toFixed(2):"—";
  const table=document.createElement("table");
  const head=table.insertRow();for(const h of ["Голос","Среднее","Ошибок ударения",...langs]){const th=document.createElement("th");th.textContent=h;head.appendChild(th);}
  for(const [voice,t] of Object.entries(totals)){
    const row=table.insertRow();
    for(const v of [voice,avg(t.sum,t.n),String(t.stress),...langs.map(l=>avg(t.byLang[l]?.sum??0,t.byLang[l]?.n??0))])row.insertCell().textContent=v;
  }
  const out=document.getElementById("results");out.replaceChildren(table);
  for(const m of mapping){const fs=document.querySelector('[data-key="'+CSS.escape(m.key)+'"]')?.closest("fieldset");const lg=fs?.querySelector("legend");if(lg&&!lg.dataset.revealed){lg.dataset.revealed="1";lg.textContent+=" — "+m.voice;}}
  table.tabIndex=-1;table.focus();
});
</script>
</body>
</html>
`;
}
