// Reglas y exportación de las acciones del Quick Launch de Campaign Audience (Historia 15).
import type { MarketingCampaignAudience } from './marketing-campaign-audience-types';

/** Fila con un despacho fallido (candidata a RETRY FAILED DISPATCHES). */
export const isFailedAudience = (row: MarketingCampaignAudience): boolean => row.status === 'failed';

/**
 * Fila rebotada (candidata a CLEAR BOUNCED). El enum del back-end no tiene un estado "bounced":
 * un rebote es un envío FAILED que nunca llegó al cliente, es decir, status `failed` sin
 * `delivered_at`. Un FAILED con fecha de entrega (falló más adelante en el embudo) no es un
 * rebote y se conserva.
 */
export const isBouncedAudience = (row: MarketingCampaignAudience): boolean =>
  row.status === 'failed' && !row.delivered_at;

const CSV_COLUMNS: Array<{ header: string; value: (row: MarketingCampaignAudience) => string | number | null }> = [
  { header: 'ID', value: (row) => row.id },
  { header: 'Campaign ID', value: (row) => row.marketing_campaign_id },
  { header: 'Campaign', value: (row) => row.campaign_name },
  { header: 'Customer ID', value: (row) => row.customer_id },
  { header: 'Customer', value: (row) => row.customer_name },
  { header: 'Status', value: (row) => row.status.toUpperCase() },
  { header: 'Sent At', value: (row) => row.sent_at },
  { header: 'Delivered At', value: (row) => row.delivered_at },
  { header: 'Opened At', value: (row) => row.opened_at },
  { header: 'Clicked At', value: (row) => row.clicked_at },
  { header: 'Error Message', value: (row) => row.error_message },
];

/**
 * Celda CSV: comillas si hace falta (comas, comillas, saltos de línea) y un apóstrofo delante del
 * texto que empieza por = + - @ (evita que una hoja de cálculo lo ejecute como fórmula).
 */
function csvCell(value: string | number | null): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV de los logs de audiencia (cabecera + una línea por fila; timestamps en ISO 8601). */
export function buildAudienceCsv(rows: readonly MarketingCampaignAudience[]): string {
  const lines = [
    CSV_COLUMNS.map((column) => csvCell(column.header)).join(','),
    ...rows.map((row) => CSV_COLUMNS.map((column) => csvCell(column.value(row))).join(',')),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/** campaign-audience-logs-YYYY-MM-DD.csv (fecha local). */
export function audienceCsvFilename(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `campaign-audience-logs-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

/** Descarga el CSV en el navegador (BOM UTF-8 para que Excel respete los acentos). Devuelve el nombre. */
export function downloadAudienceCsv(rows: readonly MarketingCampaignAudience[], filename = audienceCsvFilename()): string {
  const blob = new Blob(['﻿', buildAudienceCsv(rows)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Se libera después: algunos navegadores leen el blob de forma asíncrona tras el clic.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
