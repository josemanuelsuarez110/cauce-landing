"use client";

type Report = {
  title: string;
  headers: string[];
  rows: string[][];
};

type Props = {
  reports: Report[];
  currency: string;
  currentPeriod: string;
  previousPeriod: string;
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character] ?? character);
}

function csvCell(value: string): string {
  return '"' + value.replace(/"/g, '""') + '"';
}

export default function AccountingReportActions({
  reports,
  currency,
  currentPeriod,
  previousPeriod,
}: Props) {
  function exportCsv() {
    const rows: string[][] = [
      ["CAUCE · ESTADOS FINANCIEROS"],
      ["Moneda", currency],
      ["Período actual", currentPeriod],
      ["Período comparativo", previousPeriod],
      [],
    ];

    for (const report of reports) {
      rows.push([report.title]);
      rows.push(report.headers);
      rows.push(...report.rows);
      rows.push([]);
    }

    const content = "\uFEFF" + rows.map((row) =>
      row.map(csvCell).join(";")
    ).join("\r\n");

    const blob = new Blob([content], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cauce-estados-financieros.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function printPdf() {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      window.alert("El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes e inténtalo de nuevo.");
      return;
    }

    const sections = reports.map((report) => {
      const headers = report.headers.map((cell) =>
        `<th>${escapeHtml(cell)}</th>`
      ).join("");

      const body = report.rows.map((row) =>
        `<tr>${row.map((cell) =>
          `<td>${escapeHtml(cell)}</td>`
        ).join("")}</tr>`
      ).join("");

      return `<section>
        <h2>${escapeHtml(report.title)}</h2>
        <table><thead><tr>${headers}</tr></thead>
        <tbody>${body}</tbody></table>
      </section>`;
    }).join("");

    printWindow.document.write(`<!doctype html>
      <html lang="es">
      <head>
        <meta charset="utf-8">
        <title>CAUCE - Estados financieros</title>
        <style>
          body{font-family:Arial,sans-serif;color:#172033;margin:28px;font-size:10px}
          h1{font-size:20px;color:#102a43;margin-bottom:6px}
          h2{font-size:14px;color:#102a43;margin:24px 0 8px}
          p{margin:4px 0;color:#475569}
          table{width:100%;border-collapse:collapse;margin-bottom:18px}
          th,td{border:1px solid #cbd5e1;padding:7px;text-align:right}
          th:first-child,td:first-child{text-align:left}
          th{background:#f1f5f9}
          tr{page-break-inside:avoid}
          section{page-break-inside:auto}
          @media print{body{margin:12mm}@page{size:landscape;margin:12mm}}
        </style>
      </head>
      <body>
        <h1>CAUCE · Estados financieros</h1>
        <p>Moneda funcional: ${escapeHtml(currency)}</p>
        <p>Período actual: ${escapeHtml(currentPeriod)}</p>
        <p>Período comparativo: ${escapeHtml(previousPeriod)}</p>
        ${sections}
      </body>
      </html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={exportCsv}
        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
      >
        Exportar CSV
      </button>
      <button
        type="button"
        onClick={printPdf}
        className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
      >
        Imprimir / Guardar PDF
      </button>
    </div>
  );
}
