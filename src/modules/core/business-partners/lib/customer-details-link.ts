/**
 * Enlace directo a la ficha de un cliente: /customers?customerId=42 abre Customers (ruta core /
 * customers de merchant-routes) y CustomersView abre el drawer de detalle de ese cliente al
 * cargar el listado. Lo usan otras pantallas que muestran un ID de cliente (p. ej. el grid de
 * Marketing Campaign Audience).
 */
export const CUSTOMERS_PATH = '/customers';
export const CUSTOMER_DETAILS_PARAM = 'customerId';

/** ID de cliente válido (entero positivo) o null. */
export function parseCustomerId(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const id = typeof value === 'number' ? value : Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function customerDetailsPath(customerId: number | string): string {
  return `${CUSTOMERS_PATH}?${CUSTOMER_DETAILS_PARAM}=${encodeURIComponent(String(customerId))}`;
}

/** Cliente pedido en la query string (`?customerId=42`) o null. */
export function readCustomerDetailsParam(search: string): number | null {
  return parseCustomerId(new URLSearchParams(search).get(CUSTOMER_DETAILS_PARAM));
}
