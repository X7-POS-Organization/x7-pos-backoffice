import {
  MARKETING_CAMPAIGN_CHANNELS,
  MARKETING_CAMPAIGN_STATUSES,
  type MarketingCampaign,
} from './marketing-campaigns-types';
import { CAMPAIGN_STATUS_KPI_LABELS, channelLabel } from './marketing-campaigns-format';

// EXPORT CAMPAIGN ANALYTICS (Historia 2): el back-end no tiene un endpoint de exportación, así
// que el CSV se genera en el cliente a partir de todas las campañas del merchant (todas las
// páginas de GET /marketing-campaigns).

const EOL = '\r\n';

/**
 * Celda CSV (RFC 4180): entre comillas si lleva coma, comillas, saltos de línea o espacios en
 * los extremos. Los textos que empiezan por = + - @ se prefijan con ' para que una hoja de
 * cálculo no los ejecute como fórmula (nombre y contenido los escribe el usuario).
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const row = (cells: Array<string | number | null | undefined>) => cells.map(csvCell).join(',');

const share = (part: number, total: number) => (total > 0 ? `${((part / total) * 100).toFixed(1)}%` : '0.0%');

/** Nombre del archivo: marketing-campaign-analytics-YYYY-MM-DD.csv (fecha local). */
export function campaignAnalyticsFileName(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `marketing-campaign-analytics-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.csv`;
}

/**
 * CSV de analítica: resumen (totales, activas), desglose por estado, desglose por canal con el
 * cruce canal × estado y, al final, una fila por campaña con todos los campos de la entidad.
 * Las campañas eliminadas no se exportan (el listado del back-end ya las excluye).
 */
export function buildCampaignAnalyticsCsv(campaigns: MarketingCampaign[], generatedAt: Date = new Date()): string {
  const visible = campaigns.filter((campaign) => campaign.status !== 'deleted');
  const total = visible.length;
  const countBy = (predicate: (campaign: MarketingCampaign) => boolean) => visible.filter(predicate).length;
  const byStatus = Object.fromEntries(
    MARKETING_CAMPAIGN_STATUSES.map((status) => [status, countBy((campaign) => campaign.status === status)]),
  ) as Record<(typeof MARKETING_CAMPAIGN_STATUSES)[number], number>;
  const merchants = [...new Set(visible.map((campaign) => campaign.merchant_id))].join(' ');

  const lines: string[] = [
    row(['Marketing Campaign Analytics']),
    row(['Generated At', generatedAt.toISOString()]),
    row(['Merchant ID', merchants]),
    row(['Total Campaigns', total]),
    row(['Active Campaigns', total - byStatus.cancelled]),
    '',
    row(['Status', 'Campaigns', 'Share']),
    ...MARKETING_CAMPAIGN_STATUSES.map((status) =>
      row([CAMPAIGN_STATUS_KPI_LABELS[status], byStatus[status], share(byStatus[status], total)]),
    ),
    '',
    row(['Channel', 'Campaigns', 'Share', ...MARKETING_CAMPAIGN_STATUSES.map((s) => CAMPAIGN_STATUS_KPI_LABELS[s])]),
    ...MARKETING_CAMPAIGN_CHANNELS.map((channel) => {
      const count = countBy((campaign) => campaign.channel === channel);
      return row([
        channelLabel(channel),
        count,
        share(count, total),
        ...MARKETING_CAMPAIGN_STATUSES.map((status) =>
          countBy((campaign) => campaign.channel === channel && campaign.status === status),
        ),
      ]);
    }),
    '',
    row([
      'ID',
      'Merchant ID',
      'Name',
      'Channel',
      'Status',
      'Scheduled At',
      'Created At',
      'Updated At',
      'Content Length',
      'Content',
    ]),
    ...visible.map((campaign) =>
      row([
        campaign.id,
        campaign.merchant_id,
        campaign.name,
        channelLabel(campaign.channel),
        campaign.status.toUpperCase(),
        campaign.scheduled_at ?? '',
        campaign.created_at,
        campaign.updated_at,
        campaign.content.length,
        campaign.content,
      ]),
    ),
  ];
  return lines.join(EOL) + EOL;
}

/** Descarga un CSV en el navegador (Blob con BOM UTF-8 para Excel + enlace temporal). */
export function downloadCsvFile(content: string, fileName: string): void {
  const blob = new Blob(['﻿', content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
